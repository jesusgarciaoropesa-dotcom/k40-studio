"""
k40core: construcción de trabajos para el K40 SIN tocar el USB.

Es Python puro (sin FastAPI ni pydantic), para poder usarlo igual en:
  - server.py (PC junto al láser)
  - el navegador de la tablet (Pyodide), donde el USB lo maneja JavaScript (WebUSB)

Todas las funciones lanzan CoreError(mensaje) si algo no es válido.
Coordenadas: mm desde HOME, x a la derecha, y hacia ABAJO.
"""
import base64
import io

from egv import egv


class CoreError(Exception):
    pass


MAX_JOG_MM = 100.0


def _check(cond, msg):
    if not cond:
        raise CoreError(msg)


def _rng(v, lo, hi, name):
    _check(lo <= v <= hi, "%s fuera de rango (%s a %s)." % (name, lo, hi))
    return v


# ---------------------------------------------------------------- vectores ---
def build_vector_egv(job, bed, board, start, stop=None):
    """job: dict con paths, feed_mm_s, passes, cut, offset_x_mm, offset_y_mm."""
    bed_w, bed_h = bed
    feed = _rng(float(job.get("feed_mm_s", 10)), 0.5, 200, "Velocidad")
    passes = int(_rng(int(job.get("passes", 1)), 1, 20, "Pasadas"))
    cut = bool(job.get("cut", True))
    ox = float(job.get("offset_x_mm", 0)); oy = float(job.get("offset_y_mm", 0))
    ecoords = []
    for loop_id, path in enumerate(job["paths"]):
        for pt in path:
            x = pt[0] + ox
            y = pt[1] + oy
            _check(0 <= x <= bed_w and 0 <= y <= bed_h,
                   "El punto (%.1f, %.1f) mm queda fuera del área de trabajo." % (x, y))
            ecoords.append([x, -y, loop_id])
    _check(len(ecoords) >= 2, "El trabajo no tiene puntos suficientes.")

    sx, sy = start
    data_one = []
    inst = egv(target=lambda s: data_one.append(s))
    inst.make_egv_data(ecoords, startX=sx, startY=-sy, units="mm",
                       Feed=feed, board_name=board, Raster_step=0,
                       stop_calc=stop if stop is not None else [False],
                       Rapid_Feed_Rate=0, use_laser=cut)
    data = [ord("I")]
    for _ in range(passes):
        if len(data) > 4:
            data[-4] = ord("@")
        data.extend(data_one)
    return data


def vector_preview(job, bed, board, start):
    length = 0.0
    for p in job["paths"]:
        for a, b in zip(p, p[1:]):
            length += ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5
    data = build_vector_egv(job, bed, board, start)
    feed = float(job.get("feed_mm_s", 10)); passes = int(job.get("passes", 1))
    return {"egv_bytes": len(data), "cut_length_mm": round(length, 1),
            "est_seconds": round(length * passes / feed, 1)}


# ------------------------------------------------------------------ imagen ---
def _bitmap_from_image(job, width_mm, bed, x_mm, y_mm, step_mm, dpi, mode, threshold):
    """Camino del servidor: decodifica la imagen con Pillow y la trama. Devuelve (pix, px_w, n_lines, height_mm)."""
    from PIL import Image, ImageOps
    bed_w, bed_h = bed
    try:
        raw = job["image_b64"].split(",", 1)[-1]
        im = Image.open(io.BytesIO(base64.b64decode(raw)))
        im.load()
    except Exception:
        raise CoreError("No se pudo leer la imagen.")
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGBA", im.size, "white")
        im = Image.alpha_composite(bg, im)
    im = im.convert("L")
    if job.get("invert"):
        im = ImageOps.invert(im)
    if job.get("mirror"):
        im = ImageOps.mirror(im)
    wpx0, hpx0 = im.size
    height_mm = width_mm * hpx0 / wpx0
    _check(x_mm >= 0 and y_mm >= 0 and x_mm + width_mm <= bed_w and y_mm + height_mm <= bed_h,
           "La imagen (%.0f x %.0f mm) no cabe en esa posición de la mesa (%.0f x %.0f mm)."
           % (width_mm, height_mm, bed_w, bed_h))
    n_lines = max(1, int(round(height_mm / step_mm)))
    px_w = max(2, int(round(width_mm / 25.4 * dpi)))
    im = im.resize((px_w, n_lines), Image.NEAREST if mode == "binary" else Image.LANCZOS)
    if mode == "floyd":
        im = im.convert("1")  # tramado Floyd-Steinberg
    else:
        im = im.point(lambda v: 0 if v < threshold else 255, "1")
    return im.convert("L").tobytes(), px_w, n_lines, height_mm


def _bitmap_from_js(job, width_mm, bed, x_mm, y_mm):
    """Camino de la tablet: el navegador ya redimensionó y tramó la imagen (1 byte por píxel, 0 = grabar)."""
    bed_w, bed_h = bed
    bm = job["bitmap"]
    px_w = int(bm["w"]); n_lines = int(bm["h"])
    pix = base64.b64decode(bm["data_b64"])
    _check(px_w >= 2 and n_lines >= 1 and len(pix) == px_w * n_lines, "Imagen preparada no válida.")
    height_mm = float(job["height_mm"])
    _check(height_mm > 0, "Alto de imagen no válido.")
    _check(x_mm >= 0 and y_mm >= 0 and x_mm + width_mm <= bed_w and y_mm + height_mm <= bed_h,
           "La imagen (%.0f x %.0f mm) no cabe en esa posición de la mesa (%.0f x %.0f mm)."
           % (width_mm, height_mm, bed_w, bed_h))
    return pix, px_w, n_lines, height_mm


def build_raster_egv(job, bed, board, stop=None):
    width_mm = float(job["width_mm"])
    _check(width_mm > 1, "Ancho demasiado pequeño.")
    x_mm = float(job.get("x_mm", 0)); y_mm = float(job.get("y_mm", 0))
    feed = _rng(float(job.get("feed_mm_s", 100)), 5, 500, "Velocidad")
    step_mils = int(_rng(int(job.get("line_step_mils", 10)), 2, 40, "Separación de líneas"))
    dpi = int(_rng(int(job.get("dpi", 254)), 50, 500, "DPI"))
    mode = job.get("mode", "floyd")
    _check(mode in ("floyd", "threshold", "binary"), "Modo de imagen no válido.")
    threshold = int(job.get("threshold", 128))
    passes = int(_rng(int(job.get("passes", 1)), 1, 10, "Pasadas"))
    step_mm = step_mils * 0.0254

    if job.get("bitmap"):
        pix, px_w, n_lines, height_mm = _bitmap_from_js(job, width_mm, bed, x_mm, y_mm)
    else:
        pix, px_w, n_lines, height_mm = _bitmap_from_image(job, width_mm, bed, x_mm, y_mm, step_mm, dpi, mode, threshold)
    mm_per_px = width_mm / px_w

    ecoords, loop = [], 1
    total_run_mm = 0.0
    for r in range(n_lines):
        y = height_mm - r * step_mm
        row = pix[r * px_w:(r + 1) * px_w]
        c = 0
        while c < px_w:
            if row[c] == 0:
                c0 = c
                while c < px_w and row[c] == 0:
                    c += 1
                x0, x1 = c0 * mm_per_px, c * mm_per_px
                loop += 1
                ecoords.append([x0, y, loop])
                ecoords.append([x1, y, loop])
                total_run_mm += x1 - x0
            else:
                c += 1
    _check(ecoords, "La imagen no tiene píxeles oscuros que grabar (¿invertir?).")

    data_one = []
    inst = egv(target=lambda s: data_one.append(s))
    inst.make_egv_data(ecoords, startX=0, startY=height_mm, units="mm",
                       Feed=feed, board_name=board, Raster_step=-step_mils,
                       stop_calc=stop if stop is not None else [False],
                       Rapid_Feed_Rate=0, use_laser=True)
    data_one = inst.strip_redundant_codes(data_one)
    data = [ord("I")]
    for _ in range(passes):
        if len(data) > 4:
            data[-4] = ord("@")
        data.extend(data_one)
    info = {"height_mm": round(height_mm, 1), "lines": n_lines, "egv_bytes": len(data),
            "est_seconds": round(passes * (n_lines * (width_mm / feed + 0.04)), 0),
            "engraved_mm": round(total_run_mm, 0)}
    return data, info


# ----------------------------------------------------------------- combo -----
def build_combo(job, bed, board, stop=None):
    """job: dict {x_mm,y_mm,raster?,engrave?,cut?}. Devuelve (stages, info)."""
    x0 = float(job.get("x_mm", 0)); y0 = float(job.get("y_mm", 0))
    stages, info = [], {}
    est = 0.0
    if job.get("raster"):
        r = dict(job["raster"]); r["x_mm"] = x0; r["y_mm"] = y0
        data, rinfo = build_raster_egv(r, bed, board, stop)
        stages.append(("grabado de imagen", data)); est += rinfo["est_seconds"]; info["raster"] = rinfo
    for key, label in (("engrave", "grabado vectorial (azul)"), ("cut", "corte (rojo)")):
        layer = job.get(key)
        if not layer or not layer.get("paths"):
            continue
        vj = {"paths": layer["paths"], "feed_mm_s": layer.get("feed_mm_s", 10),
              "passes": layer.get("passes", 1), "cut": True, "offset_x_mm": x0, "offset_y_mm": y0}
        data = build_vector_egv(vj, bed, board, (x0, y0), stop)
        length = sum(((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5
                     for p in layer["paths"] for a, b in zip(p, p[1:]))
        secs = length * vj["passes"] / vj["feed_mm_s"] + 0.3 * len(layer["paths"])
        stages.append((label, data)); est += secs
        info[key] = {"paths": len(layer["paths"]), "length_mm": round(length, 1), "est_seconds": round(secs)}
    _check(stages, "No hay nada que grabar o cortar.")
    info["est_seconds"] = round(est)
    return stages, info


def build_frame(f, bed, board, stop=None):
    """Marco: rectángulo con el láser APAGADO. Devuelve datos EGV (el cabezal debe estar ya en x,y)."""
    x = float(f["x_mm"]); y = float(f["y_mm"]); w = float(f["w_mm"]); h = float(f["h_mm"])
    _check(w > 0 and h > 0, "Tamaño del marco no válido.")
    feed = _rng(float(f.get("feed_mm_s", 40)), 5, 200, "Velocidad")
    rect = [[0, 0], [w, 0], [w, h], [0, h], [0, 0]]
    if f.get("path_mm"):   # marco con la forma del diseño (puntos absolutos; el primero es x,y)
        pts = [[float(p[0]) - x, float(p[1]) - y] for p in f["path_mm"]]
        if len(pts) >= 3:
            rect = pts
    job = {"paths": [rect], "feed_mm_s": feed, "passes": 1, "cut": False,
           "offset_x_mm": x, "offset_y_mm": y}
    return build_vector_egv(job, bed, board, (x, y), stop)


# ------------------------------------------------------------ movimientos ----
def move_data(dx_mils, dy_mils):
    """Datos EGV de un movimiento rápido (dy_mils: + = ARRIBA)."""
    data = []
    inst = egv(target=lambda s: data.append(s))
    inst.make_move_data(dx_mils, dy_mils)
    return data


def clamp_move(cur, dx_mm, dy_mm, bed):
    """Limita al área de trabajo. Devuelve (nuevo_x, nuevo_y, dx_mils, dy_mils)."""
    nx = min(max(cur[0] + dx_mm, 0.0), bed[0])
    ny = min(max(cur[1] + dy_mm, 0.0), bed[1])
    dx_mils = int(round((nx - cur[0]) / 25.4 * 1000))
    dy_mils = int(round(-(ny - cur[1]) / 25.4 * 1000))
    return nx, ny, dx_mils, dy_mils

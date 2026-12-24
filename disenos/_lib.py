"""Utilidades comunes para generar los packs de diseños de K40 Studio.
Convención: trazo ROJO = corte, AZUL = línea grabada, relleno NEGRO = grabado de imagen. Todo en mm.
Cada pack es una carpeta con generar.py que llama a guardar_pack(); al final, indice.py rehace disenos/index.json."""
import json, math, pathlib, re
from shapely.geometry import Polygon, Point, LineString, box, MultiPolygon
from shapely.ops import unary_union
from shapely import affinity

R, B, K = "#ff0000", "#0000ff", "#000000"

def _rings(g):
    for p in getattr(g, "geoms", [g]):
        if p.is_empty: continue
        yield list(p.exterior.coords)
        for r in p.interiors: yield list(r.coords)
def d_poly(g): return "".join("M" + " L".join(f"{x:.2f},{y:.2f}" for x, y in c) + "Z " for c in _rings(g))
def cut(g): return f'<path d="{d_poly(g)}" fill="none" stroke="{R}" stroke-width="0.25"/>'
def fill(g): return f'<path d="{d_poly(g)}" fill="{K}" fill-rule="evenodd" stroke="none"/>'
def line(pts, closed=False):
    pts = list(pts)
    return f'<path d="M{" L".join(f"{x:.2f},{y:.2f}" for x, y in pts)}{"Z" if closed else ""}" fill="none" stroke="{B}" stroke-width="0.25"/>'
def lines_of(g):
    """Contornos de una geometría como líneas grabadas (azul)."""
    return "".join(line(c) for c in _rings(g))
def lclip(pts, shape):
    r = LineString(pts).intersection(shape)
    return "".join(line(list(x.coords)) for x in getattr(r, "geoms", [r]) if x.length > 1)
def svg(w, h, body, title):
    import html; title = html.escape(title)
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}mm" height="{h}mm" viewBox="0 0 {w} {h}"><title>{title}</title>{body}</svg>'
def biggest(g, min_hole=3):
    p = max(getattr(g, "geoms", [g]), key=lambda p: p.area)
    return Polygon(p.exterior, [r for r in p.interiors if Polygon(r).area > min_hole])
def ajustar(body, m=2):
    nums = [tuple(map(float, x)) for x in re.findall(r"(-?[\d.]+),(-?[\d.]+)", body)]
    x0 = min(a for a, b in nums) - m; y0 = min(b for a, b in nums) - m; x1 = max(a for a, b in nums) + m; y1 = max(b for a, b in nums) + m
    return round(x1 - x0, 1), round(y1 - y0, 1), f'<g transform="translate({-x0:.2f} {-y0:.2f})">{body}</g>'

# formas
def estrella(cx, cy, ro, ri, n=5, rot=-90):
    return Polygon([(cx + (ro if i % 2 == 0 else ri) * math.cos(math.radians(rot + i * 180 / n)),
                     cy + (ro if i % 2 == 0 else ri) * math.sin(math.radians(rot + i * 180 / n))) for i in range(2 * n)])
def corazon(cx, cy, s, n=160):
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        x = 16 * math.sin(t) ** 3; y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x * s / 16, cy - y * s / 16 - s * 0.1))
    g = Polygon(pts).buffer(0); g = max(getattr(g, "geoms", [g]), key=lambda p: p.area)
    return Polygon(g.exterior)
def rrect(x0, y0, x1, y1, r):
    return box(x0 + r, y0 + r, x1 - r, y1 - r).buffer(r, 16) if r > 0 else box(x0, y0, x1, y1)
def agujero(x, y, d): return Point(x, y).buffer(d / 2, 40)

# ------------------------------------------------------------------ figuras con ranuras ----
def ranuras(poly, slots, w):
    """Resta a un polígono las ranuras (x, y, ángulo, profundidad) con ancho w (para la miniatura).
    Con h=1 es una mortaja: agujero rectangular centrado en (x, y), de largo d en la dirección del ángulo."""
    g = poly
    for s in slots:
        if s.get("h"):
            a = math.radians(s["a"]); dx, dy = math.cos(a) * s["d"] / 2, math.sin(a) * s["d"] / 2; nx, ny = -math.sin(a) * w / 2, math.cos(a) * w / 2
            g = g.difference(Polygon([(s["x"] - dx + nx, s["y"] - dy + ny), (s["x"] + dx + nx, s["y"] + dy + ny), (s["x"] + dx - nx, s["y"] + dy - ny), (s["x"] - dx - nx, s["y"] - dy - ny)]))
            continue
        a = math.radians(s["a"]); dx, dy = math.cos(a), math.sin(a); nx, ny = -dy * w / 2, dx * w / 2
        x0, y0 = s["x"] - dx * 2, s["y"] - dy * 2; x1, y1 = s["x"] + dx * s["d"], s["y"] + dy * s["d"]
        g = g.difference(Polygon([(x0 + nx, y0 + ny), (x1 + nx, y1 + ny), (x1 - nx, y1 - ny), (x0 - nx, y0 - ny)]))
    return g
def slot(x, y, a, d): return {"x": round(x, 3), "y": round(y, 3), "a": a, "d": round(d, 3)}
def mortaja(x, y, a, d): return {"x": round(x, 3), "y": round(y, 3), "a": a, "d": round(d, 3), "h": 1}

# números de un solo trazo (para reglas y plantillas): cada dígito en una caja de 0.6 x 1 (alto h)
_DIG = {"0": [[(0, 0), (.6, 0), (.6, 1), (0, 1), (0, 0)]], "1": [[(.15, .2), (.35, 0), (.35, 1)], [(.1, 1), (.6, 1)]],
        "2": [[(0, .15), (.15, 0), (.5, 0), (.6, .15), (.6, .4), (0, 1), (.6, 1)]], "3": [[(0, 0), (.6, 0), (.25, .45), (.6, .6), (.6, .9), (.5, 1), (0, 1)]],
        "4": [[(.45, 1), (.45, 0), (0, .7), (.6, .7)]], "5": [[(.6, 0), (0, 0), (0, .45), (.5, .45), (.6, .6), (.6, .9), (.5, 1), (0, 1)]],
        "6": [[(.55, 0), (.1, 0), (0, .15), (0, 1), (.6, 1), (.6, .5), (0, .5)]], "7": [[(0, 0), (.6, 0), (.2, 1)]],
        "8": [[(0, 0), (.6, 0), (.6, .45), (0, .45), (0, 0)], [(0, .45), (0, 1), (.6, 1), (.6, .45)]], "9": [[(.6, .5), (0, .5), (0, 0), (.6, 0), (.6, .85), (.45, 1), (.05, 1)]],
        ".": [[(.25, .95), (.35, .95), (.35, 1), (.25, 1), (.25, .95)]], ",": [[(.3, .9), (.3, 1.1)]], "-": [[(.1, .5), (.5, .5)]]}
def numero(txt, x, y, h, centrado=True):
    """Texto de números como líneas grabadas (lista de polilíneas)."""
    ancho = len(txt) * h * .85 - h * .25; x0 = x - ancho / 2 if centrado else x; out = []
    for k, c in enumerate(txt):
        for pl in _DIG.get(c, []): out.append([(x0 + k * h * .85 + px * h, y + py * h) for px, py in pl])
    return out

class Pack:
    def __init__(self, carpeta, nombre, cat, desc, info=""):
        self.dir = pathlib.Path(carpeta); self.n = nombre; self.cat = cat; self.d = desc; self.info = info; self.items = []
    def add(self, fid, nombre, body, titulo, margen=2, textos=None):
        """Diseño normal: un SVG. textos = campos de texto editables que la app pone encima al colocar el diseño:
        [(cx, cy, alto, "texto de ejemplo", fuente, ancho_max)] con (cx, cy) el centro del texto."""
        w, h, b = ajustar(body, margen)
        (self.dir / f"{fid}.svg").write_text(svg(w, h, b, titulo))
        it = {"f": f"{fid}.svg", "n": nombre, "d": titulo, "w": w, "h": h}
        if textos:
            m = re.search(r"translate\((-?[\d.]+) (-?[\d.]+)\)", b); dx, dy = float(m.group(1)), float(m.group(2))
            it["tx"] = [{"x": round(t[0] + dx, 2), "y": round(t[1] + dy, 2), "s": t[2], "t": t[3], "f": t[4] if len(t) > 4 else "greatvibes", "w": t[5] if len(t) > 5 else 0} for t in textos]
        self.items.append(it)
        return b, w, h
    def add_fig(self, fid, nombre, piezas, titulo, info="", t0=3.0, montaje=None):
        """Figura para montar. piezas = [(poligono, [ranuras], [líneas grabadas como listas de puntos])].
        Guarda el JSON que usa la app (ranuras a la medida del material) y un SVG de miniatura a 3 mm."""
        body, js = "", []
        for poly, sl, lns in piezas:
            poly = biggest(poly, 0.5)
            body += cut(ranuras(poly, sl, t0)) + "".join(line(l) for l in lns)
            rings = list(_rings(poly))
            js.append({"cut": [[[round(x, 3), round(y, 3)] for x, y in r] for r in rings],
                       "line": [[[round(x, 3), round(y, 3)] for x, y in l] for l in lns], "slots": sl})
        w, h, b = ajustar(body, 2)
        (self.dir / f"{fid}.svg").write_text(svg(w, h, b, titulo))
        doc = {"t0": t0, "pieces": js}
        if montaje: doc["montaje"] = montaje
        (self.dir / f"{fid}.json").write_text(json.dumps(doc, separators=(",", ":")))
        self.items.append({"f": f"{fid}.svg", "fig": f"{fid}.json", "n": nombre, "d": titulo, "info": info, "w": w, "h": h, **({"m3d": 1} if montaje else {})})
    def guardar(self, cover=None):
        meta = {"id": self.dir.name, "n": self.n, "cat": self.cat, "d": self.d, "info": self.info, "items": self.items}
        cover = cover or getattr(self, "_cover", None)
        if cover: meta["cover"] = cover
        (self.dir / "pack.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))
        print("ok", self.dir.name, len(self.items))

# ------------------------------------------------------------------ texto con las fuentes de la app ----
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen
_FONTS = {}
class _Pen(BasePen):
    def __init__(self, gs): super().__init__(gs); self.rings = []; self.cur = []
    def _moveTo(self, p): self.cur = [p]
    def _lineTo(self, p): self.cur.append(p)
    def _curveToOne(self, a, b, c):
        p0 = self.cur[-1]
        for i in range(1, 9):
            t = i / 8; u = 1 - t
            self.cur.append((u**3 * p0[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t**3 * c[0], u**3 * p0[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t**3 * c[1]))
    def _qCurveToOne(self, a, b):
        p0 = self.cur[-1]
        for i in range(1, 7):
            t = i / 6; u = 1 - t
            self.cur.append((u * u * p0[0] + 2 * u * t * a[0] + t * t * b[0], u * u * p0[1] + 2 * u * t * a[1] + t * t * b[1]))
    def _closePath(self):
        if len(self.cur) > 2: self.rings.append(self.cur)
        self.cur = []
    _endPath = _closePath
def texto(txt, fuente, x, y, alto, centrado=True, espacio=0):
    """Texto como polígono shapely: `alto` = altura de las mayúsculas en mm; (x, y) = centro (o izquierda) de la línea base."""
    if fuente not in _FONTS: _FONTS[fuente] = TTFont(str(pathlib.Path(__file__).parent.parent / "fonts" / f"{fuente}.woff"))
    f = _FONTS[fuente]; gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f["head"].unitsPerEm
    cap = getattr(f["OS/2"], "sCapHeight", 0) or upm * .7; k = alto / cap
    geoms, pen_x = [], 0
    for ch in txt:
        gn = cmap.get(ord(ch))
        if not gn: pen_x += upm * .3; continue
        p = _Pen(gs); gs[gn].draw(p)
        # contornos exteriores y huecos según su sentido (el del contorno más grande es el exterior)
        rs = [r for r in p.rings if len(r) > 2]
        if rs:
            def area(r): return sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r))) / 2
            sg = 1 if area(max(rs, key=lambda r: abs(area(r)))) > 0 else -1
            mk = lambda r: Polygon([(pen_x + px, -py) for px, py in r]).buffer(0)
            outer = unary_union([mk(r) for r in rs if area(r) * sg > 0]); holes = unary_union([mk(r) for r in rs if area(r) * sg < 0])
            geoms.append(outer.difference(holes) if not holes.is_empty else outer)
        pen_x += gs[gn].width + espacio * upm
    if not geoms: return Polygon()
    g = unary_union(geoms); g = affinity.scale(g, k, k, origin=(0, 0))
    w = pen_x * k
    return affinity.translate(g, x - (w / 2 if centrado else 0), y)


# ------------------------------------------------------------------ montaje en 3D ----
# Cada pieza: {"ops": [["x"|"y"|"z", grados], ...], "p": [x, y, z], "pt": [a, b, c]}; posición final = p + grosor·pt.
# En 3D: (x, y) del dibujo -> (x, -y); la pieza tiene el grueso centrado en z. Y es hacia arriba (el suelo es y = 0 si se coloca así).
def M_id(): return {"ops": [], "p": [0, 0, 0], "pt": [0, 0, 0]}
def M_cruce(ax, ag, bx, bg):
    """Pieza B cruzada a 90° con la A: la ranura de B (x=bx) encaja en la de A (x=ax); los dos apoyan en el suelo (y máx. ag y bg)."""
    return {"ops": [["y", 90]], "p": [ax, bg - ag, bx], "pt": [0, 0, 0]}
def M_base():
    """Pieza tumbada en el suelo (su y del dibujo pasa a profundidad)."""
    return {"ops": [["x", -90]], "p": [0, 0, 0], "pt": [0, .5, 0]}
def M_pie(mx, my, a, xt, ymax, tab=6):
    """Pieza de pie clavada por su pestaña (centro xt, fondo ymax, largo tab) en una mortaja (mx, my, a) de la base tumbada."""
    ys = ymax - tab
    if a == 0: return {"ops": [], "p": [mx - xt, ys, my], "pt": [0, 1, 0]}
    return {"ops": [["y", -90]], "p": [mx, ys, my - xt], "pt": [0, 1, 0]}
def M_raw(ops, p, pt=(0, 0, 0)): return {"ops": ops, "p": list(p), "pt": list(pt)}
def M_ref(m, ag):
    """Desplaza un montaje para que el suelo (y máx. ag de la pieza de referencia) quede en y = 0."""
    return m

def ampliar(carpeta):
    """Abre un pack ya hecho para añadirle diseños nuevos (los añadidos llevan nombres que empiezan por «x»; al repetir se rehacen)."""
    p = pathlib.Path(carpeta); m = json.loads((p / "pack.json").read_text())
    for it in m["items"]:
        if it["f"].startswith("x"):
            for k in ("f", "fig"):
                if it.get(k) and (p / it[k]).exists(): (p / it[k]).unlink()
    pk = Pack(p, m["n"], m["cat"], m["d"], m.get("info", "")); pk.items = [it for it in m["items"] if not it["f"].startswith("x")]
    pk._cover = m.get("cover"); return pk

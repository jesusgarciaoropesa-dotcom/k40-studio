"""Pack de San Valentín para K40 Studio (22-12-2026). Diseños propios, en mm.
Convención: trazo ROJO = corte, trazo AZUL = línea grabada, relleno NEGRO = grabado de imagen."""
import math, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / "navidad"))
from shapely.geometry import Polygon, Point, LineString, box
from shapely.ops import unary_union
from shapely import affinity
OUT = pathlib.Path(__file__).parent
R, B, K = "#ff0000", "#0000ff", "#000000"
def d_poly(g):
    geoms = getattr(g, "geoms", [g]); s = ""
    for p in geoms:
        for ring in [p.exterior, *p.interiors]:
            s += "M" + " L".join(f"{x:.2f},{y:.2f}" for x, y in ring.coords) + "Z "
    return s
def cut(g): return f'<path d="{d_poly(g)}" fill="none" stroke="{R}" stroke-width="0.2"/>'
def fill(g): return f'<path d="{d_poly(g)}" fill="{K}" fill-rule="evenodd" stroke="none"/>'
def line(pts, closed=False): return f'<path d="M{" L".join(f"{x:.2f},{y:.2f}" for x, y in pts)}{"Z" if closed else ""}" fill="none" stroke="{B}" stroke-width="0.2"/>'
def svg(w, h, body, title): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}mm" height="{h}mm" viewBox="0 0 {w} {h}"><title>{title}</title>{body}</svg>'

def corazon(cx, cy, s, n=160):
    """Corazón clásico (curva paramétrica), ancho aprox. 2*s, centrado en (cx, cy)."""
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x * s / 16, cy - y * s / 16 - s * 0.1))
    g = Polygon(pts).buffer(0)
    g = max(getattr(g, 'geoms', [g]), key=lambda p: p.area)
    return Polygon(g.exterior)
def colgador(g, cx, top, r_hole=2.2, tab=6.5):
    t = Point(cx, top + 1).buffer(tab, 48)
    return unary_union([g, t]).difference(Point(cx, top - 1.2).buffer(r_hole, 32))
def top_y(g): return g.bounds[1]
def biggest(g):
    p = max(getattr(g, "geoms", [g]), key=lambda p: p.area)
    return Polygon(p.exterior, [r for r in p.interiors if Polygon(r).area > 3])
def lclip(pts, shape):
    """Línea grabada recortada para que quede dentro de la forma."""
    r = LineString(pts).intersection(shape)
    return "".join(line(list(x.coords)) for x in getattr(r, "geoms", [r]) if x.length > 1)

P = {}
# 1. Corazón colgante con corazón interior grabado en línea y franja para nombres
h = corazon(40, 42, 34); cy0 = top_y(h) + 7
h = unary_union([h, Point(40, cy0).buffer(7, 48)]).difference(Point(40, cy0).buffer(2.4, 32))
h = biggest(h)
inner = corazon(40, 44, 26); band = inner.buffer(-3)
body = cut(h) + line(list(inner.exterior.coords), True) + lclip([(0, 38), (80, 38)], band) + lclip([(0, 50), (80, 50)], band)
P["01-corazon-nombres"] = (80, 76, body, "Corazón colgante con franja para dos nombres (añade el texto en K40 Studio)")
# 2. Llaveros de pareja: un corazón partido en dos piezas que encajan (corte en zigzag)
big = corazon(50, 32, 30)
zig = [(50, -5)] + [(50 + (4 if i % 2 else -4), 2 + i * 6.5) for i in range(1, 11)] + [(50, 80)]
left = Polygon([(-5, -5)] + zig + [(-5, 80)]); right = Polygon([(105, -5)] + zig + [(105, 80)])
L = biggest(big.intersection(left)).difference(Point(30, 18).buffer(2, 32)); Rr = biggest(big.intersection(right)).difference(Point(70, 18).buffer(2, 32))
L = biggest(L.buffer(-0.6, 8).buffer(0.6, 8)); Rr = biggest(Rr.buffer(-0.6, 8).buffer(0.6, 8))
Rr = affinity.translate(Rr, 6, 0)
P["02-llaveros-pareja"] = (112, 62, cut(L) + cut(Rr), "Llaveros de pareja: corazón partido en dos piezas que encajan (separadas 6 mm)")
# 3. Posavasos corazón con borde de corazoncitos grabados
pos = corazon(50, 50, 46)
guia = corazon(50, 50, 34).exterior
mini = [corazon(*guia.interpolate(f, normalized=True).coords[0], 2.6) for f in [i / 14 for i in range(14) if i not in (0, 7)]]
body = cut(pos) + line(list(corazon(50, 50, 40).exterior.coords), True) + "".join(fill(m) for m in mini) + fill(corazon(50, 56, 12))
P["03-posavasos-corazon"] = (100, 96, body, "Posavasos en forma de corazón con borde grabado")
# 4. Cartel «Te quiero» no lleva texto (se añade en la app): base de nube de corazones para colgar
base = unary_union([corazon(x, y, s) for x, y, s in ((30, 40, 22), (60, 34, 26), (92, 40, 22))])
base = base.difference(Point(30, 32).buffer(2.2, 32)).difference(Point(92, 32).buffer(2.2, 32))
body = cut(base) + lclip([(0, 38), (122, 38)], base.buffer(-3))
P["04-tres-corazones-cartel"] = (122, 68, body, "Tres corazones unidos para colgar; escribe el mensaje sobre la línea en K40 Studio")
# 5. Marco de fotos pequeño 10x15: marco con corazones calados en las esquinas (todo corte)
fr = box(0, 0, 130, 180).buffer(4, 16).difference(box(15, 20, 115, 160))
for x, y in ((8, 10), (122, 10), (8, 170), (122, 170)): fr = fr.difference(corazon(x, y, 4.2))
fr = affinity.translate(fr, 4, 4)
P["05-marco-foto"] = (138, 188, cut(fr), "Marco para foto de 10x15 (hueco 100x140) con corazones calados; en DM de 3 mm")
# 6. Caja-sobre: tarjeta con corazón calado en el centro y línea de doblez (para cartulina o madera fina)
card = box(2, 2, 102, 72).buffer(2, 8)
card = card.difference(corazon(52, 37, 14))
body = cut(card) + line(list(box(7, 7, 97, 67).exterior.coords), True)
P["06-tarjeta-corazon"] = (106, 76, body, "Tarjeta con corazón calado y marco grabado (cartulina, chapa fina o DM de 1,5 mm)")

import re as _re
def ajustar(w, hh, body, m=2):
    """Recorta el lienzo a lo que ocupa el diseño (+m mm) para que entre en la mesa a su tamaño justo."""
    nums = [tuple(map(float, x)) for x in _re.findall(r"(-?[\d.]+),(-?[\d.]+)", body)]
    x0 = min(a for a, b in nums) - m; y0 = min(b for a, b in nums) - m; x1 = max(a for a, b in nums) + m; y1 = max(b for a, b in nums) + m
    return round(x1 - x0, 1), round(y1 - y0, 1), f'<g transform="translate({-x0:.2f} {-y0:.2f})">{body}</g>'
for k in list(P):
    w, hh, body, t = P[k]; P[k] = (*ajustar(w, hh, body), t)
for k, (w, hh, body, t) in P.items(): (OUT / f"{k}.svg").write_text(svg(w, hh, body, t))
pos = {"01-corazon-nombres": "translate(2 2)", "02-llaveros-pareja": "translate(80 6)", "03-posavasos-corazon": "translate(156 2)",
       "04-tres-corazones-cartel": "translate(2 96)", "06-tarjeta-corazon": "translate(120 96)"}
hoja = "".join(f'<g transform="{tr}">{P[k][2]}</g>' for k, tr in pos.items())
(OUT / "00-hoja-completa-300x200.svg").write_text(svg(300, 200, hoja, "Pack de San Valentín: piezas pequeñas en una hoja de 300x200 mm (el marco va aparte)"))
print("ok")

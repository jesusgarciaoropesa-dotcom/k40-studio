"""Pack de Navidad para K40 Studio (22-12-2026). Diseños propios, en mm.
Convención de K40 Studio: trazo ROJO = corte, trazo AZUL = línea grabada, relleno NEGRO = grabado de imagen.
Salida: un SVG por pieza + una hoja combinada para la mesa (300x200) + vista previa PNG."""
import math, pathlib
from shapely.geometry import Polygon, Point, LineString, box
from shapely.ops import unary_union
from shapely import affinity
OUT = pathlib.Path(__file__).parent / "svg"; OUT.mkdir(exist_ok=True)
R, B, K = "#ff0000", "#0000ff", "#000000"

def d_poly(g):
    """Polígono (o multipolígono) shapely → atributo d."""
    geoms = getattr(g, "geoms", [g]); s = ""
    for p in geoms:
        for ring in [p.exterior, *p.interiors]:
            c = list(ring.coords); s += "M" + " L".join(f"{x:.2f},{y:.2f}" for x, y in c) + "Z "
    return s
def cut(g): return f'<path d="{d_poly(g)}" fill="none" stroke="{R}" stroke-width="0.2"/>'
def fill(g): return f'<path d="{d_poly(g)}" fill="{K}" fill-rule="evenodd" stroke="none"/>'
def line(pts, closed=False): return f'<path d="M{" L".join(f"{x:.2f},{y:.2f}" for x, y in pts)}{"Z" if closed else ""}" fill="none" stroke="{B}" stroke-width="0.2"/>'
def svg(w, h, body, title):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}mm" height="{h}mm" viewBox="0 0 {w} {h}"><title>{title}</title>{body}</svg>'

def colgador(g, cx, top, r_hole=2.2, tab=7):
    """Añade una pestaña arriba con agujero para la cinta."""
    t = Point(cx, top + 1).buffer(tab, 48)
    return unary_union([g, t]).difference(Point(cx, top - 1.5).buffer(r_hole, 32))
def estrella(cx, cy, ro, ri, n=5, rot=-90):
    pts = []
    for i in range(2 * n):
        r = ro if i % 2 == 0 else ri; a = math.radians(rot + i * 180 / n)
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return Polygon(pts)
def copo(cx, cy, r, w=1.6, ramas=True):
    """Copo de nieve de 6 brazos como polígono (unión de trazos gruesos)."""
    parts = []
    for k in range(6):
        a = math.radians(k * 60 - 90); ex, ey = cx + r * math.cos(a), cy + r * math.sin(a)
        parts.append(LineString([(cx, cy), (ex, ey)]).buffer(w / 2, cap_style=1))
        if ramas:
            for f, L in ((.5, .32), (.75, .22)):
                bx, by = cx + r * f * math.cos(a), cy + r * f * math.sin(a)
                for s in (-1, 1):
                    b = a + s * math.radians(45)
                    parts.append(LineString([(bx, by), (bx + r * L * math.cos(b), by + r * L * math.sin(b))]).buffer(w / 2, cap_style=1))
    parts.append(Point(cx, cy).buffer(w * 1.2, 24))
    return unary_union(parts)
def copo_lineas(cx, cy, r):
    out = []
    for k in range(6):
        a = math.radians(k * 60 - 90)
        out.append(line([(cx, cy), (cx + r * math.cos(a), cy + r * math.sin(a))]))
        for f, L in ((.5, .32), (.75, .22)):
            bx, by = cx + r * f * math.cos(a), cy + r * f * math.sin(a)
            for s in (-1, 1):
                b = a + s * math.radians(45); out.append(line([(bx, by), (bx + r * L * math.cos(b), by + r * L * math.sin(b))]))
    return "".join(out)

P = {}
# 1. Bola clásica con copos y hueco para el nombre (el nombre se añade en K40 Studio con la herramienta de texto)
g = colgador(Point(40, 46).buffer(36, 128), 40, 10)
body = cut(g) + line([(10, 58), (70, 58)]) + line([(10, 34), (70, 34)])
body += "".join(fill(copo(x, y, 7, .9, True)) for x, y in ((22, 25), (40, 21), (58, 25), (22, 68), (40, 72), (58, 68)))
P["01-bola-copos-nombre"] = (80, 84, body, "Bola con copos y franja para el nombre (añadir texto en K40 Studio entre las dos líneas)")
# 2. Árbol de Navidad colgante con bolitas grabadas
pts = [(40, 6)]
for y, w in ((26, 14), (24, 9), (46, 24), (44, 16), (68, 34)): pass
tree = Polygon([(40, 6), (56, 28), (49, 28), (63, 48), (55, 48), (70, 70), (10, 70), (25, 48), (17, 48), (31, 28), (24, 28)])
tree = unary_union([tree, box(35, 69, 45, 80)])
tree = colgador(tree, 40, 6, 2, 5.5)
body = cut(tree) + fill(estrella(40, 14, 4.2, 1.8))
body += "".join(fill(Point(x, y).buffer(2.1, 24)) for x, y in ((36, 26), (45, 34), (31, 42), (48, 46), (38, 52), (27, 60), (52, 62), (40, 64)))
body += line([(26, 37), (54, 31)]) + line([(22, 57), (58, 51)])
P["02-arbol-colgante"] = (80, 84, body, "Árbol de Navidad colgante con bolitas y guirnaldas grabadas")
# 3. Estrella con estrella interior grabada
s = colgador(estrella(40, 45, 36, 15), 40, 9, 2.2, 6)
body = cut(s) + line(list(estrella(40, 45, 26, 11).exterior.coords), True) + fill(estrella(40, 45, 9, 4))
P["03-estrella"] = (80, 80, body, "Estrella de cinco puntas con estrella interior")
# 4. Copo de nieve calado (todo corte)
c = copo(40, 44, 34, 4.2)
c = unary_union([c, Point(40, 44).buffer(7, 48)]).difference(Point(40, 44).buffer(3, 32))
c = colgador(c, 40, 13, 1.5, 5.5)
P["04-copo-calado"] = (80, 82, cut(c), "Copo de nieve calado (solo corte); en DM de 3 mm o metacrilato")
# 5. Posavasos con copo grabado y borde de puntos
body = cut(Point(50, 50).buffer(47, 160)) + fill(copo(50, 50, 30, 2.4))
body += "".join(fill(Point(50 + 41 * math.cos(math.radians(a)), 50 + 41 * math.sin(math.radians(a))).buffer(1.3, 16)) for a in range(0, 360, 12))
P["05-posavasos-copo"] = (100, 100, body, "Posavasos de 94 mm con copo grabado y borde de puntos")
# 6. Etiqueta de regalo con acebo
tag = Polygon([(12, 2), (70, 2), (70, 40), (12, 40), (2, 21)]).buffer(1.5, 16).difference(Point(10, 21).buffer(2.2, 32))
holly = []
for ang in (-40, 40):
    leaf = Polygon([(0, 0), (4, -3), (8, -2), (12, -4), (16, -1), (20, 0), (16, 1), (12, 4), (8, 2), (4, 3)])
    holly.append(affinity.translate(affinity.rotate(leaf, ang + 180, origin=(0, 0)), 62, 12))
holly += [Point(x, y).buffer(1.4, 20) for x, y in ((60.5, 12), (63.5, 13), (61.5, 15))]
body = cut(tag) + fill(unary_union(holly)) + line([(18, 30), (64, 30)])
P["06-etiqueta-regalo"] = (74, 44, body, "Etiqueta de regalo con acebo; escribe el nombre sobre la línea en K40 Studio")
# 7. Casita de jengibre con ventanas caladas
house = Polygon([(10, 34), (40, 8), (70, 34), (64, 34), (64, 72), (16, 72), (16, 34)])
house = house.difference(box(24, 42, 34, 52)).difference(box(46, 42, 56, 52)).difference(box(35, 56, 45, 72.01))
house = colgador(house, 40, 8, 2, 5)
body = cut(house)
body += line([(20, 30), (40, 14), (60, 30)])
body += "".join(fill(Point(x, 32).buffer(1.6, 16)) for x in range(22, 60, 6))
P["07-casita-jengibre"] = (80, 80, body, "Casita de jengibre con ventanas y puerta caladas")

for k, (w, h, body, t) in P.items():
    (OUT / f"{k}.svg").write_text(svg(w, h, body, t))
# hoja combinada para la mesa del K40 (300 x 200 mm)
order = ["01-bola-copos-nombre", "02-arbol-colgante", "03-estrella", "07-casita-jengibre", "04-copo-calado", "05-posavasos-copo", "06-etiqueta-regalo"]
pos = {"01-bola-copos-nombre": "translate(2 4)", "02-arbol-colgante": "translate(84 4)", "03-estrella": "translate(166 6)", "06-etiqueta-regalo": "translate(296 6) rotate(90)", "07-casita-jengibre": "translate(2 108)", "04-copo-calado": "translate(84 106)", "05-posavasos-copo": "translate(170 98)"}
hoja = "".join(f'<g transform="{tr}">{P[k][2]}</g>' for k, tr in pos.items())
(OUT / "00-hoja-completa-300x200.svg").write_text(svg(300, 200, hoja, "Pack de Navidad: todas las piezas en una hoja de 300x200 mm"))
print("ok", len(P) + 1)

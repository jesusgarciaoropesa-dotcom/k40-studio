"""Decoración para montar: piezas que se cruzan por ranuras (cruce a media madera)."""
import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Decoración para montar", "Figuras para montar",
          "Árbol, estrella, reno y bola que se montan cruzando piezas",
          "Corta las piezas y encájalas por las ranuras, sin pegamento.")

def arbol(x0, H=150, W=110, top_cut=0):
    """Silueta de abeto de 4 pisos con tronco. top_cut: recorta la punta (mm desde arriba) para la pieza que lleva la ranura arriba."""
    cx = x0 + W / 2; pisos = [(0, .30), (.22, .55), (.45, .78), (.66, 1.0)]
    tiers = []
    for i, (ytop, wf) in enumerate(pisos):
        yt = ytop * (H - 18); yb = yt + (H - 18) * .40 if i < 3 else H - 18
        tiers.append(Polygon([(cx, yt), (cx + W * wf / 2, yb), (cx - W * wf / 2, yb)]))
    g = unary_union(tiers + [box(cx - 9, H - 20, cx + 9, H)])
    if top_cut: g = g.difference(box(x0 - 1, -1, x0 + W + 1, top_cut))
    return g, cx
# 1. Árbol de Navidad de dos piezas
H = 150
a, cxa = arbol(0, H); a = unary_union([a, estrella(cxa, 4, 12, 5)])
b, cxb = arbol(125, H, top_cut=18)
yt = 18; base = H; m = (yt + base) / 2
pa = (a, [slot(cxa, base, -90, base - m)], [])
pb = (b, [slot(cxb, yt, 90, m - yt)], [])
pk.add_fig("01-arbol-cruzado", "Árbol de Navidad", [pa, pb], "Árbol de Navidad de dos piezas que se cruzan (unos 15 cm de alto)", montaje=[M_id(), M_cruce(cxa, base, cxb, base)])

# 2. Estrella 3D de seis puntas (dos piezas)
R0, ri = 55, 30
s1 = estrella(60, 60, R0, ri, 6, -60); s2 = estrella(185, 60, R0, ri, 6, -60)
top_notch = 60 - ri; bot_notch = 60 + ri
d1 = list(estrella(60, 60, R0 - 9, ri - 6, 6, -60).exterior.coords)
pk.add_fig("02-estrella-3d", "Estrella 3D", [(s1, [slot(60, bot_notch, -90, ri)], [d1]), (s2, [slot(185, top_notch, 90, ri)], [list(estrella(185, 60, R0 - 9, ri - 6, 6, -60).exterior.coords)])],
           "Estrella de seis puntas en 3D, de dos piezas cruzadas (11 cm)", montaje=[M_id(), M_cruce(60, s1.bounds[3], 185, s2.bounds[3])])

# 3. Bola de Navidad 3D (dos discos cruzados con calados)
def bola(cx, cy, r, slot_from):
    g = Point(cx, cy).buffer(r, 128)
    for k in range(6):
        ang = math.radians(k * 60); g = g.difference(Point(cx + r * .55 * math.cos(ang), cy + r * .55 * math.sin(ang)).buffer(r * .16, 48))
    return g
c1 = bola(50, 60, 45, "b"); c1 = unary_union([c1, box(44, 6, 56, 18)]).difference(agujero(50, 11, 3.5))
c2 = bola(160, 60, 45, "t")
pk.add_fig("03-bola-3d", "Bola 3D", [(c1, [slot(50, 105, -90, 45)], []), (c2, [slot(160, 15, 90, 45)], [])],
           "Bola de Navidad 3D de dos discos calados; cuelga del aro de arriba (9 cm)", montaje=[M_id(), M_cruce(50, 105, 160, 105)])

# 4. Reno de pie: silueta + dos patas cruzadas
body = unary_union([
    Polygon([(20, 60), (95, 58), (105, 66), (100, 80), (25, 82), (15, 72)]),            # cuerpo
    Polygon([(92, 60), (108, 30), (118, 32), (106, 66)]),                                 # cuello
    Polygon([(104, 22), (128, 24), (132, 32), (118, 38), (104, 34)]),                     # cabeza
    Polygon([(14, 62), (6, 54), (10, 50), (20, 60)]),                                     # cola
    Polygon([(26, 80), (48, 80), (46, 118), (28, 118)]), Polygon([(80, 80), (102, 80), (100, 118), (82, 118)])])  # patas (cada par en un bloque)
cuerno = []
for sx, base_x in ((-1, 108), (1, 116)):
    pts = [(base_x, 24), (base_x + sx * 4, 8), (base_x + sx * 10, 2)]
    cuerno.append(LineString(pts).buffer(2, cap_style=1)); cuerno.append(LineString([(base_x + sx * 3, 14), (base_x + sx * 11, 12)]).buffer(1.8, cap_style=1))
body = unary_union([body] + cuerno).buffer(1.2).buffer(-1.2)
ojo = [list(Point(122, 28).buffer(1.3, 16).exterior.coords)]
# dos soportes transversales que cruzan las patas delanteras y traseras
H2 = 38
def soporte(x0):
    return Polygon([(x0, 0), (x0 + 60, 0), (x0 + 60, 6), (x0 + 50, H2), (x0 + 10, H2), (x0, 6)]).buffer(1.5).buffer(-1.5)
sop1 = affinity.translate(soporte(0), 150, 40); sop2 = affinity.translate(soporte(0), 150, 90)
yb = 118
pk.add_fig("04-reno", "Reno de pie", [
    (body, [slot(37, yb, -90, 19), slot(91, yb, -90, 19)], ojo),
    (sop1, [slot(180, 40, 90, 19)], []), (sop2, [slot(180, 90, 90, 19)], [])],
    "Reno que se sostiene de pie con dos soportes cruzados (13 cm)", "Cada soporte se encaja de arriba abajo en un par de patas.", montaje=[M_id(), M_cruce(37, yb, 180, 78), M_cruce(91, yb, 180, 128)])
pk.guardar("01-arbol-cruzado.svg")

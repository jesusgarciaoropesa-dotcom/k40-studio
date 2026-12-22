"""Marcos de fotos. Medidas de foto: 10x15 = 100x150 mm, 13x18 = 127x178 (se usa 9x13 y 10x15 para que quepan en la mesa)."""
import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Marcos de fotos", "Fiestas y regalos", "Marcos de 10x15 y 9x13: lisos, decorados, polaroid, de pie y de tres capas",
          "La ventana es 3 mm más pequeña que la foto por cada lado para que no se salga. Pega la foto por detrás o usa el marco de tres capas.")
def marco(ow, oh, pw, ph, r=6, top=None):
    """Marco de ow x oh con ventana para foto pw x ph (3 mm de solape por lado). top = margen de arriba (si no, centrado)."""
    vw, vh = pw - 6, ph - 6; x0 = (ow - vw) / 2; y0 = (oh - vh) / 2 if top is None else top
    return rrect(0, 0, ow, oh, r).difference(box(x0, y0, x0 + vw, y0 + vh)), (x0, y0, vw, vh)
def colgar(g, ow): return g.difference(agujero(ow / 2, 6, 4.5))
# 1. Liso con filete grabado (10x15)
g, (x0, y0, vw, vh) = marco(130, 180, 100, 150)
pk.add("01-marco-liso-10x15", "Liso 10x15", cut(colgar(g, 130)) + line(list(rrect(6, 6, 124, 174, 4).exterior.coords)) + line(list(box(x0 - 4, y0 - 4, x0 + vw + 4, y0 + vh + 4).exterior.coords)),
       "Marco liso para foto de 10x15 con doble filete grabado y agujero para colgar")
# 2. Corazones (10x15)
g, (x0, y0, vw, vh) = marco(130, 180, 100, 150)
hs = unary_union([corazon(cx, cy, 5) for cx, cy in ((65, 7.5), (65, 172.5), (7.5, 90), (122.5, 90))] + [corazon(10 + k * 27.5, 7.5, 3.2) for k in range(5) if k != 2] + [corazon(10 + k * 27.5, 172.5, 3.2) for k in range(5) if k != 2])
pk.add("02-marco-corazones-10x15", "Corazones 10x15", cut(g) + fill(hs), "Marco de 10x15 con corazones grabados alrededor")
# 3. Estrellas infantil (10x15)
g, _ = marco(130, 180, 100, 150, 14)
st = unary_union([estrella(x, y, r, r * .45) for x, y, r in ((10, 10, 6), (120, 12, 5), (8, 60, 4), (122, 70, 6), (9, 120, 5), (121, 130, 4), (12, 168, 6), (118, 170, 5), (40, 9, 3), (90, 171, 3))])
g2 = g.difference(unary_union([estrella(65, 8, 5, 2.2), estrella(65, 172, 5, 2.2)]))
pk.add("03-marco-estrellas-10x15", "Estrellas 10x15", cut(g2) + fill(st), "Marco infantil de 10x15 con estrellas grabadas y dos estrellas caladas")
# 4. Hojas en las esquinas (10x15)
g, _ = marco(130, 180, 100, 150, 4)
def hoja(x, y, ang, L=16):
    h = Polygon([(0, 0), (L * .3, -L * .22), (L * .7, -L * .2), (L, 0), (L * .7, L * .2), (L * .3, L * .22)])
    return affinity.translate(affinity.rotate(h, ang, origin=(0, 0)), x, y)
ramas = []
for cx, cy, a0 in ((4, 4, 0), (126, 4, 90), (126, 176, 180), (4, 176, 270)):
    ramas += [hoja(cx + 3 * math.cos(math.radians(a0 + 45)), cy + 3 * math.sin(math.radians(a0 + 45)), a0 + a, 14 - abs(a - 45) / 6) for a in (10, 45, 80)]
pk.add("04-marco-hojas-10x15", "Hojas 10x15", cut(g) + fill(unary_union(ramas)), "Marco de 10x15 con ramitas de hojas grabadas en las esquinas")
# 5. Polaroid con línea para escribir (9x13 en vertical, margen grande abajo)
g, (x0, y0, vw, vh) = marco(115, 165, 89, 127, 3, top=10)
pk.add("05-marco-polaroid-9x13", "Polaroid 9x13", cut(colgar(g, 115).difference(agujero(57.5, 6, 0.1))) + line([(20, 150), (95, 150)]),
       "Marco estilo polaroid para foto de 9x13, con espacio abajo para escribir una fecha o un nombre")
# 6. Redondo (foto recortada en círculo de 10 cm)
g = Point(70, 70).buffer(68, 160).difference(Point(70, 70).buffer(47, 160))
pk.add("06-marco-redondo", "Redondo", cut(colgar(g, 140)) + line(list(Point(70, 70).buffer(63, 160).exterior.coords)) + "".join(fill(Point(70 + 57 * math.cos(math.radians(a)), 70 + 57 * math.sin(math.radians(a))).buffer(1.3, 16)) for a in range(0, 360, 15)),
       "Marco redondo de 13,6 cm para foto recortada en círculo de 10 cm")
# 7. Collage de 3 fotos pequeñas (6x9 cada una) en horizontal
G = rrect(0, 0, 250, 120, 8)
for k in range(3): G = G.difference(box(14 + k * 78, 20, 14 + k * 78 + 64 - 6 + 6, 20 + 84))
pk.add("07-marco-collage-3", "Collage de 3 fotos", cut(G.difference(agujero(125, 8, 4.5))) + line([(80, 112), (170, 112)]), "Marco horizontal de 25 cm para 3 fotos de 6x9 (o recortes), con línea para un texto")
# 8. Marco «Familia» con texto grabado
g, (x0, y0, vw, vh) = marco(150, 190, 100, 150, 6, top=12)
pk.add("08-marco-familia", "«Familia»", cut(g) + fill(texto("Familia", "greatvibes", 75, 182, 9)), "Marco de 10x15 con «Familia» grabado abajo")
# 9-11. Marco de tres capas para meter la foto por arriba (10x15): delante, en medio, detrás con pie
g1, _ = marco(130, 180, 100, 150)
pk.add("09-tres-capas-delante", "3 capas · delante", cut(g1) + line(list(rrect(6, 6, 124, 174, 4).exterior.coords)), "Marco de tres capas (10x15): pieza de delante con la ventana")
mid = rrect(0, 0, 130, 180, 6).difference(box(14.5, -1, 115.5, 165.5))
pk.add("10-tres-capas-medio", "3 capas · en medio", cut(mid), "Marco de tres capas (10x15): pieza del medio, abierta por arriba para meter la foto deslizando")
back = rrect(0, 0, 130, 180, 6).difference(agujero(65, 10, 4.5))
pie = rrect(150, 150, 210, 168, 3)
pk.add_fig("11-tres-capas-detras", "3 capas · detrás con pie", [(back, [slot(65, 180, -90, 9)], []), (pie, [slot(180, 150, 90, 9)], [])],
           "Marco de tres capas (10x15): pieza de detrás con agujero para colgar y pie cruzado para tenerlo de pie",
           "Pega las tres capas por los bordes (delante, medio, detrás) y la foto entra por arriba. El pie es opcional.",
           montaje=[M_id(), M_cruce(65, 180, 180, 168)])
pk.guardar("02-marco-corazones-10x15.svg")

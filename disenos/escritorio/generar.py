import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Escritorio", "Cosas útiles", "Portalápices, soporte de auriculares, organizador y separadores de libros")
# 1. Portalápices: tapa con agujeros + base + dos laterales que se cruzan con un tabique central
tapa = rrect(0, 0, 90, 60, 5); base = rrect(100, 0, 190, 60, 5)
for i in range(3):
    for j in range(2): tapa = tapa.difference(agujero(18 + i * 27, 17 + j * 26, 14))
def lado(x0, y0): return unary_union([box(x0, y0 + 6, x0 + 50, y0 + 76), box(x0 + 10, y0, x0 + 40, y0 + 6.5), box(x0 + 10, y0 + 75.5, x0 + 40, y0 + 82)])
l1, l2 = lado(0, 70), lado(60, 70)
ms_t = [mortaja(5, 30, 90, 30.6), mortaja(85, 30, 90, 30.6)]; ms_b = [mortaja(105, 30, 90, 30.6), mortaja(185, 30, 90, 30.6)]
pk.add_fig("01-portalapices", "Portalápices", [(tapa, ms_t, []), (base, ms_b, []), (l1, [], []), (l2, [], [])],
           "Portalápices de 9x6 cm con 6 huecos: tapa, base y dos laterales que encajan por sus pestañas",
           "Las pestañas de los laterales entran en los agujeros de la tapa y de la base.")
# 2. Soporte de auriculares: columna con gancho + pie cruzado
col = unary_union([box(0, 20, 16, 200), Polygon([(0, 20), (0, 6), (8, 0), (70, 0), (78, 6), (78, 18), (70, 22), (62, 22), (62, 12), (16, 12), (16, 20)])]).buffer(2, 8).buffer(-2, 8)
col = unary_union([col, Polygon([(-30, 200), (46, 200), (40, 186), (16, 170), (0, 170), (-24, 186)])]).buffer(2, 8).buffer(-2, 8)
pie = Polygon([(100, 200), (176, 200), (170, 186), (146, 176), (130, 176), (106, 186)]).buffer(2, 8).buffer(-2, 8)
pk.add_fig("02-soporte-auriculares", "Soporte de auriculares", [(col, [slot(8, 200, -90, 12)], []), (pie, [slot(138, 176, 90, 12)], [])],
           "Soporte de auriculares de 20 cm: columna con brazo y un pie que se cruza para que no vuelque", montaje=[M_id(), M_cruce(8, 200, 138, 200)])
# 3. Organizador de cartas: base con 3 mortajas y 3 tabiques
base = rrect(0, 0, 140, 60, 5); ms = [mortaja(30 + 40 * k, 30, 90, 40.6) for k in range(3)]
tabs = []
for k, h in enumerate([50, 70, 90]):
    x = 150 + k * 70
    t = unary_union([Polygon([(x, 6), (x + 60, 6), (x + 60, 6 + h * .5), (x + 30, 6 + h), (x, 6 + h * .5)]).buffer(3, 8).buffer(-3, 8), box(x + 10, 0, x + 50, 6.5)])
    tabs.append((affinity.scale(t, 1, -1, origin=(x + 30, 3 + h / 2 + 3)), [], []))
pk.add_fig("03-organizador-cartas", "Organizador de cartas", [(base, ms, [])] + tabs,
           "Organizador de cartas y sobres de tres alturas (14 cm)", "Cada tabique se mete por su pestaña en un agujero de la base, del más bajo al más alto.")
# 4. Separadores de libros (3)
body = ""
for k in range(3):
    x = k * 45
    b = rrect(x, 0, x + 38, 140, 4).difference(agujero(x + 19, 10, 5))
    body += cut(b)
    if k == 0: body += "".join(line(list(Point(x + 19, 40 + i * 22).buffer(7, 40).exterior.coords)) for i in range(4))
    if k == 1: body += fill(unary_union([estrella(x + 19, 40 + i * 25, 8, 3.4) for i in range(4)]))
    if k == 2: body += "".join(line([(x + 6, 30 + i * 6), (x + 32, 30 + i * 6 + 8)]) for i in range(16))
pk.add("04-separadores-libros", "Separadores de libros", body, "Tres separadores de libros de 14 cm con agujero para cinta: círculos, estrellas y rayas")
pk.guardar("04-separadores-libros.svg")

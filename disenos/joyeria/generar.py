import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Joyeros", "Cosas útiles", "Árbol para joyas, soporte de pendientes y bandeja de anillos")
# 1. árbol para joyas: dos piezas cruzadas con ramas
def arbol(x0, slot_top):
    g = unary_union([box(x0 + 37, 20, x0 + 43, 150)] + [LineString([(x0 + 40, y), (x0 + 40 + s * 32, y - 18)]).buffer(2.5, cap_style=1) for y, s in ((50, -1), (70, 1), (90, -1), (110, 1), (60, 1), (100, -1))]
                    + [Point(x0 + 40 + s * 32, y - 18).buffer(4, 24) for y, s in ((50, -1), (70, 1), (90, -1), (110, 1), (60, 1), (100, -1))]
                    + [Point(x0 + 40, 18).buffer(6, 32), Polygon([(x0, 150), (x0 + 80, 150), (x0 + 56, 132), (x0 + 24, 132)])])
    return g.buffer(1, 8).buffer(-1, 8)
a = arbol(0, False); b = Polygon([(100, 150), (180, 150), (174, 132), (106, 132)]).buffer(2, 8).buffer(-2, 8)
pk.add_fig("01-arbol-joyas", "Árbol para joyas", [(a, [slot(40, 150, -90, 9)], []), (b, [slot(140, 132, 90, 9)], [])],
           "Árbol para colgar collares, pulseras y anillos, de 15 cm, con pie cruzado", "Encaja el pie por debajo de la base del árbol.",
           montaje=[M_id(), M_cruce(40, 150, 140, 150)])
# 2. soporte de pendientes: placa con agujeros + pie cruzado
pl = rrect(0, 0, 120, 100, 8)
for i in range(9):
    for j in range(5): pl = pl.difference(agujero(14 + i * 11.5, 14 + j * 11, 1.6))
pl = unary_union([pl, Polygon([(30, 100), (90, 100), (96, 112), (24, 112)])])
pie = rrect(140, 96, 200, 112, 3)
pk.add_fig("02-soporte-pendientes", "Soporte de pendientes", [(pl, [slot(60, 112, -90, 8)], []), (pie, [slot(170, 96, 90, 8)], [])],
           "Placa de 12x10 cm con 45 agujeros para pendientes y un pie cruzado", "Encaja el pie por debajo de la placa.",
           montaje=[M_id(), M_cruce(60, 112, 170, 112)])
# 3. bandeja de anillos: base con ranuras finas
g = rrect(0, 0, 120, 60, 6)
for k in range(5): g = g.difference(rrect(12, 8 + k * 9.5, 108, 10.5 + k * 9.5, 1.2))
pk.add("03-bandeja-anillos", "Bandeja de anillos", cut(g) + line(list(rrect(4, 4, 116, 56, 4).exterior.coords)),
       "Bandeja de 12x6 cm con 5 ranuras para anillos (pégala sobre otra base lisa del mismo tamaño)")
pk.guardar("01-arbol-joyas.svg")

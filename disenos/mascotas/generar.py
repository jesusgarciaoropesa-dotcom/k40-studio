import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _fiestas import *
pk = Pack(pathlib.Path(__file__).parent, "Mascotas", "Fiestas y regalos", "Chapas, cartel de la caseta, colgador de correas y marco de fotos")
def huella(cx, cy, s):
    return unary_union([affinity.scale(Point(cx, cy + s * .25).buffer(s * .42, 40), 1.15, 1)] +
                       [affinity.rotate(affinity.scale(Point(cx + dx * s, cy + dy * s).buffer(s * .18, 24), 1, 1.3), r, origin=(cx + dx * s, cy + dy * s))
                        for dx, dy, r in ((-.48, -.22, -25), (-.18, -.5, -8), (.18, -.5, 8), (.48, -.22, 25))])
def hueso(cx, cy, L, r):
    return unary_union([box(cx - L / 2, cy - r * .6, cx + L / 2, cy + r * .6)] + [Point(cx + sx * L / 2, cy + sy * r * .7).buffer(r * .75, 32) for sx in (-1, 1) for sy in (-1, 1)])
body = ""
h = hueso(30, 20, 34, 12).difference(agujero(12, 20, 3)); body += cut(h) + line([(20, 20), (42, 20)])
c = Point(90, 20).buffer(16, 64); c = biggest(unary_union([c, Point(90, 3).buffer(4.5, 32)]).difference(agujero(90, 2.5, 3))); body += cut(c) + fill(huella(90, 21, 16))
c2 = Point(130, 20).buffer(16, 64); c2 = biggest(unary_union([c2, Point(130, 3).buffer(4.5, 32)]).difference(agujero(130, 2.5, 3))); body += cut(c2) + line([(119, 21), (141, 21)]) + line([(121, 28), (139, 28)])
pk.add("01-chapas", "Chapas", body, "Tres chapas para el collar: hueso, huella y redonda con líneas para el nombre y el teléfono")
placa = rrect(0, 0, 200, 70, 10).difference(agujero(10, 10, 4)).difference(agujero(190, 10, 4))
pk.add("02-cartel-caseta", "Cartel de la caseta", cut(placa) + line([(40, 42), (160, 42)]) + fill(unary_union([huella(20, 44, 18), huella(180, 44, 18)])) + fill(hueso(100, 18, 40, 9)),
       "Cartel de 20 cm para la caseta o la puerta; escribe el nombre sobre la línea")
placa = rrect(0, 0, 180, 70, 8).difference(agujero(12, 12, 4.5)).difference(agujero(168, 12, 4.5))
ms = [mortaja(45 + 45 * k, 50, 90, 15) for k in range(3)]
ganchos = []
for k in range(3):
    x = 200 + k * 40
    g = unary_union([box(x, 3, x + 6, 17.6), Polygon([(x + 6, 0), (x + 12, 0), (x + 12, 12), (x + 26, 12), (x + 26, 4), (x + 32, 4), (x + 32, 20), (x + 6, 20)])])
    ganchos.append((g.buffer(.8, 8).buffer(-.8, 8), [], []))
pk.add_fig("03-colgador-correas", "Colgador de correas", [(placa, ms, [list(c) for c in [list(huella(90, 24, 16).exterior.coords)]] if False else [])] + ganchos,
           "Colgador de 18 cm con 3 ganchos para correas y arneses", "Mete cada gancho por su agujero desde delante.")
mar = rrect(0, 0, 130, 180, 6).difference(box(15, 20, 115, 160))
body = cut(mar) + fill(unary_union([huella(12 + (k % 2) * 106, 12 + (k // 2) * 156, 11) for k in range(4)])) + fill(hueso(65, 170, 30, 7))
pk.add("04-marco-mascota", "Marco de fotos", body, "Marco para foto de 10x15 con huellas y hueso grabados")
pk.guardar("02-cartel-caseta.svg")

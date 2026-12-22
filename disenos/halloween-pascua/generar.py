import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _fiestas import *
pk = Pack(pathlib.Path(__file__).parent, "Halloween y Pascua", "Fiestas y regalos", "Calabaza, murciélago, fantasma, conejo y huevos para colgar")
def colgar(g, d=3.5):
    x = (g.bounds[0] + g.bounds[2]) / 2; y = g.bounds[1]
    return biggest(unary_union([g, Point(x, y + 2).buffer(6, 40)]).difference(agujero(x, y + 1, d)))
# calabaza con cara calada
cal = unary_union([Point(40, 50).buffer(30, 64), Point(24, 52).buffer(22, 64), Point(56, 52).buffer(22, 64), box(36, 12, 44, 24)])
cara = unary_union([Polygon([(22, 40), (32, 40), (27, 32)]), Polygon([(48, 40), (58, 40), (53, 32)]), Polygon([(37, 46), (43, 46), (40, 41)]),
                    Polygon([(18, 54), (62, 54), (56, 66), (46, 62), (40, 68), (34, 62), (24, 66)])])
g = colgar(cal.difference(cara))
pk.add("01-calabaza", "Calabaza", cut(g) + lclip([(30, 26), (30, 80)], g.buffer(-2)) + lclip([(50, 26), (50, 80)], g.buffer(-2)), "Calabaza de Halloween de 8 cm con la cara calada")
# murciélago
mur = Polygon([(0, 20), (14, 8), (22, 16), (30, 6), (36, 14), (38, 4), (42, 12), (46, 4), (48, 14), (54, 6), (62, 16), (70, 8), (84, 20), (74, 26), (66, 22), (58, 30), (50, 26), (42, 34), (34, 26), (26, 30), (18, 22), (10, 26)])
g = colgar(mur.buffer(.8, 8).buffer(-.8, 8))
pk.add("02-murcielago", "Murciélago", cut(g) + fill(Point(39, 16).buffer(1.4, 16)) + fill(Point(45, 16).buffer(1.4, 16)), "Murciélago colgante de 8,4 cm")
# fantasma
fan = unary_union([Point(30, 26).buffer(22, 64).intersection(box(0, 0, 60, 30)), box(8, 26, 52, 60)])
for k in range(4): fan = fan.difference(Point(13.5 + k * 11, 62).buffer(5.5, 32))
fan = fan.buffer(1, 8).buffer(-1, 8)
g = colgar(fan)
pk.add("03-fantasma", "Fantasma", cut(g) + fill(Point(23, 28).buffer(3, 24)) + fill(Point(37, 28).buffer(3, 24)) + fill(Point(30, 40).buffer(4, 24).intersection(box(20, 40, 40, 50))),
       "Fantasma colgante de 6 cm")
# conejo de Pascua (silueta sentada)
oreja = lambda cx, ang: affinity.rotate(affinity.scale(Point(cx, 14).buffer(6, 40), 1, 2.6), ang, origin=(cx, 30))
con = unary_union([affinity.scale(Point(40, 74).buffer(24, 64), 1, 1.05), Point(40, 42).buffer(15, 64), Point(63, 88).buffer(7, 32), oreja(33, -10), oreja(47, 10)])
con = con.buffer(1, 8).buffer(-1, 8).difference(agujero(40, 33, 3.5))
pk.add("04-conejo", "Conejo de Pascua", cut(biggest(con)) + fill(Point(34, 42).buffer(1.6, 16)) + fill(Point(46, 42).buffer(1.6, 16)) + fill(Point(40, 48).buffer(1.6, 16))
       + line(list(affinity.rotate(affinity.scale(Point(33, 14).buffer(2.5, 30), 1, 3.4), -10, origin=(33, 30)).exterior.coords))
       + line(list(affinity.rotate(affinity.scale(Point(47, 14).buffer(2.5, 30), 1, 3.4), 10, origin=(47, 30)).exterior.coords)),
       "Conejo de Pascua colgante de 10 cm")
# huevos decorados (3)
body = ""
for k in range(3):
    cx = 30 + k * 56
    egg = affinity.scale(Point(0, 0).buffer(22, 64), 1, 1.3).union(affinity.scale(Point(0, 6).buffer(22, 64), 1, 1.15))
    egg = affinity.translate(affinity.scale(Point(0, 0).buffer(22, 64), 1, 1.3), cx, 40)
    egg = colgar(egg)
    deco = ""
    for j, y in enumerate((24, 40, 56)):
        if k == 0: deco += lclip([(cx - 30 + i * 6, y + (3 if i % 2 else -3)) for i in range(11)], egg.buffer(-2))
        if k == 1: deco += "".join(fill(Point(cx - 12 + i * 8, y).buffer(2, 16)) for i in range(4) if egg.buffer(-3).contains(Point(cx - 12 + i * 8, y)))
        if k == 2: deco += lclip([(cx - 30, y), (cx + 30, y)], egg.buffer(-2)) + lclip([(cx - 30, y + 3), (cx + 30, y + 3)], egg.buffer(-2))
    body += cut(egg) + deco
pk.add("05-huevos", "Huevos de Pascua", body, "Tres huevos de Pascua colgantes de 6 cm con decoraciones distintas")
pk.guardar("01-calabaza.svg")

import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Navidad 2", "Fiestas y regalos", "Muñeco de nieve, campana, bastón, gorro, regalo y letrero")
def colgar(g, d=3.5):
    x = (g.bounds[0] + g.bounds[2]) / 2; y = g.bounds[1]
    return biggest(unary_union([g, Point(x, y + 2).buffer(6, 40)]).difference(agujero(x, y + 1, d)))
# muñeco de nieve
m = unary_union([Point(35, 70).buffer(24, 80), Point(35, 34).buffer(16, 64), box(23, 14, 47, 21), box(27, 0, 43, 16)])
g = colgar(m)
pk.add("01-muneco-nieve", "Muñeco de nieve", cut(g) + fill(Point(30, 32).buffer(1.6, 16)) + fill(Point(40, 32).buffer(1.6, 16))
       + fill(Polygon([(35, 36), (46, 38), (35, 39)])) + "".join(fill(Point(35, y).buffer(2, 16)) for y in (60, 70, 80)) + lclip([(18, 50), (52, 50)], g.buffer(-1)), "Muñeco de nieve colgante de 10 cm")
# campana
cam = unary_union([Polygon([(10, 60), (14, 50), (16, 26), (24, 12), (36, 12), (44, 26), (46, 50), (50, 60)]), Point(30, 64).buffer(5, 32)]).buffer(1.5, 8).buffer(-1.5, 8)
g = colgar(cam)
pk.add("02-campana", "Campana", cut(g) + lclip([(10, 50), (50, 50)], g.buffer(-1)) + lclip([(12, 44), (48, 44)], g.buffer(-1)), "Campana colgante de 7 cm")
# bastón de caramelo con rayas
arc = [(30 + 12 * math.cos(math.radians(a)), 20 + 12 * math.sin(math.radians(a))) for a in range(180, 361, 10)]
bas = LineString(arc + [(42, 80)]).buffer(4.5, cap_style=1)
rayas = "".join(lclip([(0, y), (60, y - 14)], bas.buffer(-0.8)) for y in range(10, 110, 9))
pk.add("03-baston", "Bastón de caramelo", cut(bas) + rayas, "Bastón de caramelo de 8 cm con rayas grabadas (cuélgalo del gancho)")
# gorro de Papá Noel
gor = unary_union([Polygon([(8, 50), (20, 20), (40, 8), (60, 24), (54, 30), (44, 22), (52, 50)]), rrect(4, 46, 56, 58, 6), Point(60, 28).buffer(6, 40)])
g = biggest(gor.buffer(.5, 8).buffer(-.5, 8).difference(agujero(60, 28, 3)))
pk.add("04-gorro", "Gorro de Papá Noel", cut(g) + line(list(rrect(4, 46, 56, 58, 6).exterior.coords)), "Gorro de Papá Noel de 7 cm, se cuelga por la borla")
# regalo
reg = unary_union([box(6, 20, 54, 60), Point(22, 14).buffer(8, 32), Point(38, 14).buffer(8, 32)]).buffer(1, 8).buffer(-1, 8)
g = biggest(reg.difference(agujero(30, 27, 3.5)))
pk.add("05-regalo", "Regalo", cut(g) + line([(30, 32), (30, 60)]) + line([(6, 40), (54, 40)]), "Paquete de regalo colgante de 6 cm con lazo")
# letrero colgante «Feliz Navidad»
t = texto("Feliz Navidad", "greatvibes", 0, 0, 22)
x0, y0, x1, y1 = t.bounds
barra = rrect(x0 + 2, -1.5, x1 - 2, 4.5, 2)
ojos = [Point(x0 + 8, y0 + 6).buffer(5, 32), Point(x1 - 8, y0 + 6).buffer(5, 32)]
g = biggest(unary_union([t.buffer(1.2, 8), barra] + ojos).difference(agujero(x0 + 8, y0 + 6, 3)).difference(agujero(x1 - 8, y0 + 6, 3)), .8)
pk.add("06-letrero-feliz-navidad", "Letrero «Feliz Navidad»", cut(g), "Letrero colgante «Feliz Navidad» con dos agujeros para la cuerda")
pk.guardar("01-muneco-nieve.svg")

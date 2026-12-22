import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Pendientes", "Cosas útiles", "Pendientes por parejas en madera fina o metacrilato, con agujero para la anilla",
          "Mejor en contrachapado de 2-3 mm o metacrilato de 3 mm. Agujero de 1,5 mm para la anilla.")
def par(fid, nombre, forma, titulo, deco=None):
    body = ""
    for dx in (0, forma.bounds[2] - forma.bounds[0] + 6):
        g = affinity.translate(forma, dx, 0)
        x = (g.bounds[0] + g.bounds[2]) / 2; g = g.difference(agujero(x, g.bounds[1] + 2.5, 1.5))
        body += cut(g) + (fill(affinity.translate(deco, dx, 0)) if deco is not None else "")
    pk.add(fid, nombre, body, titulo)
par("01-gota-calada", "Gota calada", affinity.scale(Point(0, 0).buffer(10, 64), 1, 1).union(Polygon([(-8.7, -5), (0, -22), (8.7, -5)])).difference(affinity.scale(Point(0, -2).buffer(5, 48), 1, 1).union(Polygon([(-4.3, -4.5), (0, -14), (4.3, -4.5)]))),
    "Pareja de pendientes de gota calada de 3,2 cm")
par("02-hoja", "Hoja", Polygon([(0, 0), (8, 8), (10, 20), (6, 32), (0, 40), (-6, 32), (-10, 20), (-8, 8)]).buffer(.6), "Pendientes de hoja de 4 cm con nervios grabados",
    unary_union([LineString([(0, 4), (0, 37)]).buffer(.35)] + [LineString([(0, y), (s * 6, y - 5)]).buffer(.3) for y in (14, 20, 26, 32) for s in (-1, 1)]))
arco = unary_union([Point(0, 0).buffer(r, 64).difference(Point(0, 0).buffer(r - 3.2, 64)) for r in (18, 14.4, 10.8)]).intersection(box(-20, -20, 20, 0))
par("03-arcoiris", "Arcoíris", arco.buffer(.01), "Pendientes de arcoíris de 3,6 cm (tres arcos)")
par("04-media-luna", "Media luna", Point(0, 0).buffer(14, 64).difference(Point(6, -3).buffer(12, 64)), "Pendientes de media luna de 2,8 cm")
par("05-triangulo", "Triángulo geométrico", Polygon([(0, 0), (14, 26), (-14, 26)]).difference(Polygon([(0, 8), (8, 22), (-8, 22)])), "Pendientes de triángulo hueco de 2,6 cm")
par("06-corazon-calado", "Corazón calado", corazon(0, 0, 14).difference(corazon(0, 0.5, 9)), "Pendientes de corazón calado de 2,8 cm")
pk.guardar("02-hoja.svg")

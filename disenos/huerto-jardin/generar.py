"""Huerto y jardín: marcadores de plantas, cartel del huerto, etiquetas para macetas y tarros de semillas."""
import sys, math, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *; from _orn import *
P = Pack(pathlib.Path(__file__).parent, "Huerto y jardín", "Cosas útiles", "Marcadores de plantas, cartel del huerto y etiquetas",
         "Para el exterior usa contrachapado marino o dale aceite de linaza; el DM se hincha con el agua.")
def estacas(fid, nombre, nombres, desc, fuente="dancing"):
    body = ""
    for i, n in enumerate(nombres):
        x = i * 36
        g = unary_union([rrect(x, 0, x + 30, 60, 6), Polygon([(x + 9, 58), (x + 21, 58), (x + 21, 150), (x + 15, 162), (x + 9, 150)])])
        t = texto(n, fuente, 0, 0, 9)
        w = t.bounds[2] - t.bounds[0]; k = min(1, 50 / w)
        t = affinity.rotate(affinity.scale(t, k, k, origin=(0, 0)), -90, origin=(0, 0))
        tb = t.bounds; t = affinity.translate(t, x + 15 - (tb[0] + tb[2]) / 2, 30 - (tb[1] + tb[3]) / 2)
        body += cut(g) + fill(t) + lines_of(rrect(x + 3, 3, x + 27, 57, 4)) + fill(hoja(x + 15, 66, 10, 5, 90))
    P.add(fid, nombre, body, desc)
estacas("01-marcadores-huerto", "Marcadores de huerto", ["Tomate", "Lechuga", "Pimiento", "Calabacín", "Fresa", "Pepino", "Cebolla", "Judías"], "8 estacas de 162 mm para el huerto con el nombre grabado")
estacas("02-marcadores-aromaticas", "Marcadores de aromáticas", ["Albahaca", "Perejil", "Menta", "Romero", "Tomillo", "Cilantro", "Orégano", "Lavanda"], "8 estacas para aromáticas con el nombre grabado")
c = unary_union([rrect(0, 0, 180, 80, 10), box(80, 78, 100, 190), Polygon([(80, 188), (100, 188), (90, 200)])])
P.add("03-cartel-huerto", "Cartel «Mi huerto»", cut(c) + fill(texto("Mi huerto", "greatvibes", 90, 50, 24)) + fill(rama(bezier((20, 66), (50, 58), (80, 64)), .8, 6, 6, 2.6)) + fill(rama(bezier((160, 66), (130, 58), (100, 64)), .8, 6, 6, 2.6)) + lines_of(rrect(5, 5, 175, 75, 7)),
      "Cartel de 180 mm con estaca para clavar en la tierra")
body = ""
for i in range(10):
    x, y = (i % 5) * 56, (i // 5) * 96
    g = Polygon([(x + 10, y), (x + 40, y), (x + 50, y + 14), (x + 50, y + 86), (x, y + 86), (x, y + 14)]).buffer(2, 8).difference(Point(x + 25, y + 10).buffer(2.5, 24))
    body += cut(g) + fill(rama([(x + 12, y + 30), (x + 38, y + 30)], .5, 4, 4, 1.8))
P.add("04-etiquetas-macetas", "Etiquetas para macetas", body, "10 etiquetas de 50×86 mm para colgar de las macetas con la planta y la fecha (tócalas para cambiarlas)", textos=[t for i, pl in enumerate(["Tomate", "Pimiento", "Lechuga", "Fresa", "Albahaca", "Menta", "Romero", "Perejil", "Pepino", "Calabacín"]) for t in (((i % 5) * 56 + 25, (i // 5) * 96 + 50, 8, pl, "dancing", 40), ((i % 5) * 56 + 25, (i // 5) * 96 + 66, 5, "Marzo 2027", "lato", 38))])
body = ""
for i in range(12):
    x, y = (i % 4) * 70, (i // 4) * 62
    g = festoneado(Point(x + 32, y + 28).buffer(26, 64), 2)
    body += cut(g) + fill(hoja(x + 20, y + 16, 9, 4, -30)) + fill(hoja(x + 44, y + 16, 9, 4, 210)) 
P.add("05-etiquetas-semillas", "Tapas para tarros de semillas", body, "12 discos festoneados de 52 mm para las tapas de los tarros de semillas, con el nombre (tócalo para cambiarlo)", textos=[((i % 4) * 70 + 32, (i // 4) * 62 + 33, 7, n, "dancing", 38) for i, n in enumerate(["Tomate", "Pimiento", "Lechuga", "Calabaza", "Judía", "Guisante", "Zanahoria", "Rábano", "Albahaca", "Perejil", "Cilantro", "Girasol"])])
P.guardar("03-cartel-huerto.svg")

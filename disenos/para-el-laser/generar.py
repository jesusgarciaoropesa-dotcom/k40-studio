import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Para el láser", "Cosas útiles", "Prueba de kerf, topes de colocación, plantilla de posavasos y reglas de la mesa")
# 1. Prueba de ajuste (kerf): peine con ranuras de 2,6 a 3,6 mm y una pestaña de 3 mm de referencia
g = rrect(0, 0, 130, 34, 3); lns = []
for k, w in enumerate([2.6, 2.8, 2.9, 3.0, 3.1, 3.2, 3.4, 3.6]):
    x = 10 + k * 15.5; g = g.difference(box(x - w / 2, -1, x + w / 2, 16)); lns += numero(f"{w:.1f}".replace(".", ","), x, 22, 4)
pk.add("01-prueba-ajuste", "Prueba de ajuste de ranuras", cut(g) + "".join(line(l) for l in lns),
       "Peine de ranuras de 2,6 a 3,6 mm: córtalo en tu tablero y mira en cuál encaja otro trozo del mismo; ese es el grosor a poner en las figuras")
# 2. Topes en L para colocar piezas en la misma posición (2)
body = ""
for k in range(2):
    x = k * 75
    L = Polygon([(x, 0), (x + 70, 0), (x + 70, 12), (x + 12, 12), (x + 12, 70), (x, 70)]).difference(agujero(x + 6, 40, 4)).difference(agujero(x + 40, 6, 4))
    body += cut(L) + line([(x + 12, 12), (x + 22, 12)]) + line([(x + 12, 12), (x + 12, 22)])
pk.add("02-topes-L", "Topes en L", body, "Dos topes en L de 7 cm para apoyar las piezas siempre en la misma esquina (con agujeros para fijarlos)")
# 3. Plantilla para posavasos redondos de 90 mm (marco para centrar la pieza)
g = rrect(0, 0, 130, 130, 5).difference(Point(65, 65).buffer(45.2, 160))
lns = [[(65, 2), (65, 14)], [(65, 116), (65, 128)], [(2, 65), (14, 65)], [(116, 65), (128, 65)]]
pk.add("03-plantilla-posavasos", "Plantilla para posavasos", cut(g) + "".join(line(l) for l in lns),
       "Marco de 13 cm con hueco de 90 mm: fíjalo en la mesa y cada posavasos redondo cae siempre en el mismo sitio")
# 4. Reglas de 300 y 200 mm para la mesa del K40
body = cut(rrect(0, 0, 310, 22, 3)) + "".join(line(l) for l in marcas(5, 0, 300, 10, 1, 10, 4)) if False else ""
def reg(y, mm):
    out = cut(rrect(0, y, mm + 10, y + 22, 3))
    for i in range(mm + 1):
        Lm = 10 if i % 10 == 0 else (6.5 if i % 5 == 0 else 4); out += line([(5 + i, y), (5 + i, y + Lm)])
        if i % 10 == 0 and 0 < i < mm: out += "".join(line(l) for l in numero(str(i // 10), 5 + i, y + 12, 4))
    return out
pk.add("04-reglas-mesa", "Reglas de la mesa", reg(0, 280) + reg(28, 190),
       "Dos reglas (28 y 19 cm) para pegar en los bordes de la mesa del K40 y colocar las piezas a ojo")
pk.guardar()

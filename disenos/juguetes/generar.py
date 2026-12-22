import sys, pathlib, math, random; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Juguetes", "Figuras para montar", "Encajable de formas, damas, memoria y peonza de dedo",
          "Lija bien los bordes si son para niños pequeños.")
# 1. Encajable de formas: tablero con huecos + piezas (holgura de 0,6 mm)
formas = [Point(0, 0).buffer(16, 80), estrella(0, 0, 18, 8), corazon(0, 2, 17), box(-14, -14, 14, 14), Polygon([(0, -17), (16, 12), (-16, 12)])]
tab = rrect(0, 0, 200, 60, 8); piezas = ""
for k, f in enumerate(formas):
    cx = 22 + k * 39
    tab = tab.difference(affinity.translate(f, cx, 30).buffer(0.6, 16))
    piezas += cut(affinity.translate(f, cx, 82)) + fill(affinity.translate(Point(0, 0).buffer(3, 24), cx, 82))
pk.add("01-encajable-formas", "Encajable de formas", cut(tab) + piezas, "Tablero de 20 cm con 5 formas para encajar (círculo, estrella, corazón, cuadrado y triángulo)")
# 2. Damas: tablero 8x8 grabado + 24 fichas
S = 20; body = cut(rrect(0, 0, 8 * S + 10, 8 * S + 10, 4)) + line(list(box(5, 5, 5 + 8 * S, 5 + 8 * S).exterior.coords))
for i in range(8):
    for j in range(8):
        if (i + j) % 2: body += fill(box(5 + i * S, 5 + j * S, 5 + (i + 1) * S, 5 + (j + 1) * S))
pk.add("02-tablero-damas", "Tablero de damas", body, "Tablero de damas o ajedrez de 17 cm con las casillas grabadas")
body = ""
for k in range(24):
    cx, cy = 10 + (k % 8) * 20, 10 + (k // 8) * 20
    body += cut(Point(cx, cy).buffer(8.5, 64)) + (line(list(Point(cx, cy).buffer(5.5, 48).exterior.coords)) if k >= 12 else fill(Point(cx, cy).buffer(4, 40)))
pk.add("03-fichas-damas", "Fichas de damas", body, "24 fichas de 17 mm: 12 con círculo grabado y 12 con punto")
# 3. Memoria: 16 fichas con 8 parejas de dibujos
iconos = [lambda c: corazon(c[0], c[1] + 1, 9), lambda c: estrella(c[0], c[1], 10, 4.2), lambda c: Point(*c).buffer(8, 48),
          lambda c: box(c[0] - 7, c[1] - 7, c[0] + 7, c[1] + 7), lambda c: Polygon([(c[0], c[1] - 9), (c[0] + 9, c[1] + 7), (c[0] - 9, c[1] + 7)]),
          lambda c: Point(*c).buffer(9, 48).difference(Point(*c).buffer(5, 48)), lambda c: estrella(c[0], c[1], 10, 5, 6),
          lambda c: unary_union([box(c[0] - 2.5, c[1] - 9, c[0] + 2.5, c[1] + 9), box(c[0] - 9, c[1] - 2.5, c[0] + 9, c[1] + 2.5)])]
random.seed(4); orden = list(range(8)) * 2; random.shuffle(orden); body = ""
for k, ic in enumerate(orden):
    x, y = (k % 4) * 34, (k // 4) * 34
    body += cut(rrect(x, y, x + 30, y + 30, 4)) + fill(iconos[ic]((x + 15, y + 15)))
pk.add("04-juego-memoria", "Juego de memoria", body, "Juego de memoria: 16 fichas de 3 cm con 8 parejas de dibujos")
# 4. Peonza de dedo: disco + eje (encajan a presión en el agujero)
d1 = Point(30, 30).buffer(28, 120).difference(Point(30, 30).buffer(0.1)).difference(box(28.5, 28.5, 31.5, 31.5))
for k in range(6): d1 = d1.difference(Point(30 + 16 * math.cos(math.radians(k * 60)), 30 + 16 * math.sin(math.radians(k * 60))).buffer(4, 32))
eje = Polygon([(75, 0), (78, 0), (78, 34), (76.5, 38), (75, 34)])
pk.add("05-peonza", "Peonza", cut(d1) + cut(eje) + "".join(line(list(Point(30, 30).buffer(r, 80).exterior.coords)) for r in (10, 22)),
       "Peonza: disco de 5,6 cm y eje que entra a presión en el agujero cuadrado (si queda flojo, una gota de cola)")
pk.guardar("01-encajable-formas.svg")

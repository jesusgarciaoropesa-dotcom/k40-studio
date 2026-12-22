"""Encaje y mandalas: piezas caladas finas (adornos, salvamanteles, atrapasueños, puntos de libro)."""
import sys, math, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *; from _orn import *
P = Pack(pathlib.Path(__file__).parent, "Encaje y mandalas", "Decoración", "Piezas caladas finas que parecen de encaje",
         "Quedan mejor en DM de 3 mm o contrachapado fino. Son muchos cortes pequeños: corta con aire y algo más de velocidad para que no se queme el borde.")
def colgador(g, cx, top, r=2, tab=6.5):
    t = Point(cx, top + 2).buffer(tab, 48); g = g.union(t)
    g = g.union(t.buffer(3, 32).intersection(Polygon(mayor(g).exterior)))   # macizo alrededor de la anilla
    return g.difference(Point(cx, top - .5).buffer(r, 32))
def calado(forma, dibujo, margen=3):
    """La forma con huecos donde no hay dibujo (el dibujo queda en madera)."""
    hue = forma.buffer(-margen, 16).difference(dibujo)
    keep = [p for p in getattr(hue, "geoms", [hue]) if p.area > 1.5]
    return mayor(forma.difference(unary_union(keep)))

c = Point(40, 40).buffer(36, 96)
P.add("01-bola-encaje", "Bola de encaje", cut(colgador(encaje(c, 3.5, 1.3, 6.5, 5), 40, 4)), "Adorno redondo calado como un encaje, 72 mm")
P.add("02-corazon-encaje", "Corazón de encaje", cut(colgador(encaje(corazon(40, 42, 38), 3.5, 1.3, 6, 7), 40, 22, 2, 7.5)), "Corazón calado tipo encaje para colgar")
P.add("03-estrella-encaje", "Estrella de encaje", cut(colgador(encaje(estrella(40, 42, 38, 17).buffer(1.2, 8), 3.5, 1.3, 6, 9), 40, 4)), "Estrella de 5 puntas calada")
md = calado(Point(40, 40).buffer(38, 128), roseton(40, 40, 33, 4, 12).union(Point(40, 40).buffer(38, 128).difference(Point(40, 40).buffer(35.5, 128))), 1)
P.add("04-mandala-calado", "Mandala calado", cut(colgador(md, 40, 2)), "Mandala de pétalos calado, 76 mm, para colgar en la ventana")
P.add("05-tapete-redondo", "Salvamanteles de tapete", cut(encaje_radial(Point(80, 80).buffer(78, 160), 80, 80, 5, 10, 1.8, 6, 9)), "Salvamanteles redondo de 156 mm calado como un tapete")
hexa = Polygon([(75 + 72 * math.cos(math.radians(60 * i)), 75 + 72 * math.sin(math.radians(60 * i))) for i in range(6)]).buffer(3, 16)
P.add("06-salvamanteles-hexagono", "Salvamanteles hexagonal", cut(encaje(hexa, 6, 2, 11, 13)), "Salvamanteles hexagonal de 150 mm con encaje orgánico")
# atrapasueños: aro con red, y 3 plumas que se cuelgan con hilo
aro = Point(45, 45).buffer(40, 128).difference(Point(45, 45).buffer(35, 128))
red = []
for k in range(3):
    r = 31 - k * 9; n = 9; pts = [(45 + r * math.cos(2 * math.pi * (i + k * .5) / n), 45 + r * math.sin(2 * math.pi * (i + k * .5) / n)) for i in range(n)]
    red.append(LineString(pts + [pts[0]]).buffer(.6))
for i in range(9):
    a = 2 * math.pi * i / 9; red.append(LineString([(45 + 5 * math.cos(a), 45 + 5 * math.sin(a)), (45 + 36 * math.cos(a), 45 + 36 * math.sin(a))]).buffer(.6))
    a2 = a + math.pi / 9; red.append(LineString([(45 + 31 * math.cos(a), 45 + 31 * math.sin(a)), (45 + 36 * math.cos(a2), 45 + 36 * math.sin(a2))]).buffer(.6))
centro = Point(45, 45).buffer(6, 48).difference(Point(45, 45).buffer(3.5, 48))
atr = unary_union([aro, centro] + red)
atr = colgador(atr, 45, 6)
for x in (25, 45, 65):
    y = 45 + math.sqrt(max(0, 40 ** 2 - (x - 45) ** 2)) - 3.5; atr = atr.difference(Point(x, y).buffer(1.3, 16))
def pluma(x, y, L=34, W=12):
    f = affinity.translate(affinity.rotate(hoja_forma(L, W), 90, origin=(0, 0)), x, y)
    cortes = [affinity.translate(affinity.rotate(LineString([(0, 0), (W * .45, -W * .3)]).buffer(.4), 0, origin=(0, 0)), x + (1 if s > 0 else -1) * .8, y + yy) for yy in range(9, L - 6, 4) for s in (1,)]
    cortes += [affinity.translate(affinity.scale(c, -1, 1, origin=(0, 0)), 0, 0) for c in []]
    venas = []
    for yy in range(10, L - 6, 3):
        for s in (-1, 1): venas.append(LineString([(x + s * .9, y + yy), (x + s * W * .42, y + yy - W * .28)]).buffer(.35))
    return f.difference(unary_union(venas)).difference(Point(x, y + 3).buffer(1.2, 16))
plumas = unary_union([pluma(105, 8), pluma(125, 8), pluma(145, 8)])
P.add("07-atrapasuenos", "Atrapasueños", cut(atr) + cut(plumas), "Atrapasueños de 80 mm con red calada y tres plumas para colgar con hilo")
lib = encaje(rrect(0, 0, 40, 150, 6), 4, 1.2, 6, 17)
P.add("08-punto-libro", "Punto de libro de encaje", cut(lib.difference(Point(20, 9).buffer(2.2, 24))), "Punto de libro de 40×150 mm calado")
luna = Point(40, 40).buffer(36, 96).difference(Point(54, 32).buffer(30, 96))
P.add("09-luna-encaje", "Luna de encaje", cut(colgador(encaje(luna, 3, 1.2, 5.5, 23), 22, 7)), "Luna creciente calada para colgar")
P.add("10-copo-grande", "Copo fractal", cut(copo_fractal(45, 45, 42, 2.4, 3).union(Point(45, 45).buffer(5, 32)).difference(Point(45, 3.5 + 1).buffer(.01))), "Copo de nieve de 84 mm con ramas en tres niveles")
P.guardar("04-mandala-calado.svg")

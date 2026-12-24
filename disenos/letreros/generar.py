"""Letreros decorativos: carteles con letra caligráfica, palabras recortadas, coronas de hojas."""
import sys, math, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *; from _orn import *
P = Pack(pathlib.Path(__file__).parent, "Letreros decorativos", "Decoración", "Carteles, palabras recortadas y coronas de hojas",
         "Las palabras recortadas llevan una barra por debajo que une las letras y los puntos. Donde hay un hueco libre, pon tu nombre o inicial con la herramienta Texto.")
def palabra(txt, fuente, alto, y=0, barra=1.8):
    """Palabra recortada de una pieza: barra bajo la línea base y puntales a las partes sueltas (mayúsculas, puntos)."""
    t = texto(txt, fuente, 0, y, alto).buffer(.2, 8)
    x0, y0, x1, y1 = t.bounds
    bar = rrect(x0 + 1, y - .6, x1 - 1, y + barra, barra / 2)
    g = t.union(bar)
    for _ in range(3):
        ps = sorted(getattr(g, "geoms", [g]), key=lambda p: -p.area)
        if len(ps) == 1: break
        for p in ps[1:]:
            if p.area < 1: continue
            bx0, by0, bx1, by1 = p.bounds; cx = (bx0 + bx1) / 2
            # puntal vertical desde lo más bajo de la parte suelta hasta la barra
            col = box(cx - .9, by1 - 2, cx + .9, y + .5) if by1 < y else box(cx - .9, y - .5, cx + .9, by0 + 2)
            g = g.union(col.union(p))
    return mayor(g.buffer(.3, 8).buffer(-.3, 8))
# 1. Hogar dulce hogar
sign = rrect(0, 0, 200, 80, 10)
casa = unary_union([Polygon([(88, 30), (100, 19), (112, 30)]), box(91, 29, 109, 42)]).difference(box(98, 34, 102, 42)).difference(box(93.5, 32, 96.5, 35))
body = cut(sign) + fill(texto("Hogar dulce hogar", "greatvibes", 100, 64, 15)) + fill(casa)
body += fill(rama(bezier((80, 36), (55, 30), (30, 36)), .9, 6, 7, 3.2)) + fill(rama(bezier((120, 36), (145, 30), (170, 36)), .9, 6, 7, 3.2))
body += "".join(line(l) for l in [[(8, 8), (192, 8)]][:0])
body += lines_of(rrect(5, 5, 195, 75, 7))
P.add("01-hogar-dulce-hogar", "Hogar dulce hogar", body, "Cartel de 200×80 mm con letra caligráfica, casita y ramas grabadas")
# 2. Corona para monograma
c = Point(60, 60).buffer(58, 128)
P.add("02-corona-monograma", "Corona para inicial", cut(c.difference(Point(60, 5).buffer(2, 24))) + fill(corona_hojas(60, 60, 44, 15, 9, 4.2, 50)) + lines_of(Point(60, 60).buffer(55, 128)),
      "Placa redonda de 116 mm con corona de laurel y tu inicial en el centro", textos=[(60, 60, 44, "A", "greatvibes", 50)])
# 3. Bienvenidos con festón
f = festoneado(rrect(0, 0, 170, 70, 8), 3.5)
fl = unary_union([affinity.translate(roseton(0, 0, 9, 2, 8), x, 35) for x in (18, 152)])
P.add("03-bienvenidos", "Bienvenidos", cut(f.difference(Point(12, 8).buffer(2, 24)).difference(Point(158, 8).buffer(2, 24))) + fill(texto("Bienvenidos", "allura", 85, 44, 14)) + fill(fl) + lines_of(rrect(4, 4, 166, 66, 6)),
      "Cartel de puerta de 170×70 mm con borde de ondas y flores grabadas")
# 4. Palabras recortadas
for i, (fid, txt, fuente, alto, nombre) in enumerate([("04-familia", "Familia", "greatvibes", 40, "«Familia» recortada"), ("05-home", "Home", "pinyon", 42, "«Home» recortada"),
                                                      ("06-amor", "Amor", "greatvibes", 44, "«Amor» recortada"), ("07-gracias", "Gracias", "allura", 38, "«Gracias» recortada")]):
    g = palabra(txt, fuente, alto)
    P.add(fid, nombre, cut(g), f"Palabra «{txt}» en letra caligráfica para recortar y colgar en la pared o poner en una caja")
# 8. Corona de hojas recortada (para la puerta)
circ = [(90 + 74 * math.cos(2 * math.pi * i / 120 + math.pi / 2), 90 + 74 * math.sin(2 * math.pi * i / 120 + math.pi / 2)) for i in range(121)]
cor = rama(circ, 5, 40, 17, 7.5, 34, alterna=False, puntas=False)
cor = Polygon(mayor(cor).exterior, [r for r in mayor(cor).interiors if Polygon(r).area > 2000])
hojas = []
lazo = unary_union([Point(90, 168).buffer(7, 32), Polygon([(90, 168), (72, 158), (70, 178)]), Polygon([(90, 168), (108, 158), (110, 178)]), Polygon([(86, 170), (78, 192), (84, 190)]), Polygon([(94, 170), (102, 192), (96, 190)])])
P.add("08-corona-puerta", "Corona de hojas", cut(cor.union(lazo).difference(Point(90, 16).buffer(2.5, 24))) + "".join(lines_of(h.buffer(-1.2)) for h in hojas[::3] if not h.buffer(-1.2).is_empty),
      "Corona de hojas de 180 mm con lazo, toda de una pieza, para la puerta")
# 9. Nube para bebé
nube = unary_union([Point(x, y).buffer(r, 48) for x, y, r in ((40, 50, 26), (75, 38, 32), (112, 48, 26), (60, 62, 22), (95, 62, 22))] + [box(30, 55, 125, 75)]).buffer(4, 16).buffer(-4, 16)
est = unary_union([estrella(x, y, r, r * .45) for x, y, r in ((22, 20, 5), (135, 18, 4), (128, 85, 3.5))])
P.add("09-nube-bebe", "Nube para bebé", cut(nube.union(est.buffer(0)).difference(Point(75, 12).buffer(2, 24))) + cut(est) + lines_of(nube.buffer(-3)), "Placa de nube de 140 mm con el nombre del bebé y estrellas sueltas", textos=[(75, 56, 22, "Lucía", "dancing", 92)])
P.guardar("01-hogar-dulce-hogar.svg")

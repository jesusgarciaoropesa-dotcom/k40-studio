"""Bebés y niños: tablero de hitos, hucha por capas, móvil de cuna, reloj para aprender, abecedario…"""
import sys, math, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *; from _orn import *
P = Pack(pathlib.Path(__file__).parent, "Bebés y niños", "Fiestas y regalos", "Tablero de hitos, hucha, móvil de cuna, reloj para aprender, abecedario",
         "Para juguetes de niños pequeños usa contrachapado sin tóxicos y lija los bordes. Las piezas pequeñas no son para menores de 3 años.")
# 1. Tablero de hitos «Mi primer año»
c = Point(95, 95).buffer(94, 160)
body = cut(c) + lines_of(Point(95, 95).buffer(90, 160)) + lines_of(Point(95, 95).buffer(52, 128))
for i in range(12):
    a = -math.pi / 2 + 2 * math.pi * (i + .5) / 12
    body += line([(95 + 52 * math.cos(a - math.pi / 12), 95 + 52 * math.sin(a - math.pi / 12)), (95 + 90 * math.cos(a - math.pi / 12), 95 + 90 * math.sin(a - math.pi / 12))])
    body += fill(texto(str(i + 1), "baloo", 95 + 74 * math.cos(a), 95 + 74 * math.sin(a) + 6, 17))
    body += lines_of(Point(95 + 60 * math.cos(a), 95 + 60 * math.sin(a)).buffer(2.4, 24))
body += fill(texto("Mi primer", "dancing", 95, 88, 13)) + fill(texto("año", "dancing", 95, 106, 13)) + fill(unary_union([estrella(78, 116, 3, 1.3), estrella(112, 116, 3, 1.3), corazon(95, 120, 3)]))
P.add("01-tablero-hitos", "Tablero «Mi primer año»", body, "Disco de 188 mm con los 12 meses para las fotos mes a mes del bebé (una ficha marca el mes)")
# Discos de hitos: lo que más se vende para las fotos mes a mes (un disco por mes, todos iguales, con corona de hojas)
def disco(cx, cy, top, num, sub):
    d = festoneado(Point(cx, cy).buffer(45, 96), 2.2)
    g = corona_hojas(cx, cy + 2, 37, 11, 7, 3, 70)
    if num: g = g.union(texto(num, "playfair", cx, cy + 12, 30)); g = g.union(texto(sub, "greatvibes", cx, cy + 27, 9))
    else: g = g.union(texto(top[0], "greatvibes", cx, cy - 1, 11)); g = g.union(texto(top[1], "greatvibes", cx, cy + 15, 11))
    g = g.union(corazon(cx, cy - 28, 3.2))
    return cut(d) + fill(g)
hitos = [(None, ("Recién", "nacido"))] + [(str(i), "mes" if i == 1 else "meses") for i in range(1, 12)] + [("1", "año"), (None, ("Mi primer", "cumple"))]
for k in range(0, 14, 6):
    grupo = hitos[k:k + 6]; body = ""
    for j, (n, t) in enumerate(grupo):
        cx, cy = 48 + (j % 3) * 98, 48 + (j // 3) * 98
        body += disco(cx, cy, t if n is None else None, n, t if n else None)
    nombres = [("Recién nacido" if n is None and t[0] == "Recién" else ("1 año" if t == "año" else ("Mi primer cumple" if n is None else f"{n} {t}"))) for n, t in grupo]
    P.add(f"01{'abc'[k // 6]}-discos-hitos", f"Discos de hitos: {nombres[0]} – {nombres[-1]}", body, "Discos de 94 mm con borde de ondas y corona de hojas para la foto de cada mes del bebé (pon el nombre arriba con Texto si quieres)")
# 2. Hucha cerdito por capas
def cerdo():
    g = unary_union([Point(60, 55).buffer(40, 96).intersection(box(0, 0, 200, 200)), affinity.scale(Point(60, 55).buffer(40, 96), 1.2, .95), Point(98, 46).buffer(22, 64),
                     Polygon([(84, 26), (88, 6), (100, 22)]), Polygon([(28, 26), (22, 8), (40, 20)]),
                     rrect(108, 40, 126, 60, 7), box(30, 80, 46, 104).buffer(3), box(70, 80, 86, 104).buffer(3), LineString(bezier((14, 50), (2, 44), (6, 34))).buffer(2.5)])
    return affinity.scale(g, .9, .9, origin=(0, 0)).buffer(1.5).buffer(-1.5)
cer = cerdo(); hueco = cer.buffer(-8)
layers = [cer.difference(Point(54, 48).buffer(12, 48)), cer.difference(hueco), cer.difference(hueco).difference(box(46, 0, 72, 30)), cer.difference(hueco).difference(box(46, 0, 72, 30)), cer.difference(hueco), cer]
body = ""
for i, L in enumerate(layers):
    ox, oy = (i % 3) * 122, (i // 3) * 100
    L2 = mayor(L) if L.geom_type == "MultiPolygon" else L
    if i in (2, 3): L2 = unary_union([p for p in getattr(L, "geoms", [L])])
    body += cut(affinity.translate(L2, ox, oy)) + "".join(line(l) for l in numero(str(i + 1), ox + 60, oy + 72, 6))
front = layers[-1]
body += fill(affinity.translate(unary_union([Point(98, 38).buffer(2.5, 24), Point(105, 46).buffer(1, 12), Point(109, 46).buffer(1, 12)]), 244, 100).intersection(affinity.translate(front, 244, 100)))
tapon = Point(0, 0).buffer(12.6, 64)
body += cut(affinity.translate(tapon, 30, 12)) + cut(affinity.translate(rrect(-4, -10, 4, 10, 3), 55, 12))
P.add("02-hucha-cerdito", "Hucha cerdito por capas", body, "Cerdito de 6 capas (unos 11 cm) que se pegan: las capas 3 y 4 llevan la ranura para las monedas, la 1 un tapón para sacarlas")
# 3. Móvil de cuna
aro = Point(80, 80).buffer(78, 128).difference(Point(80, 80).buffer(66, 128))
for i in range(6):
    a = 2 * math.pi * i / 6; aro = aro.difference(Point(80 + 72 * math.cos(a), 80 + 72 * math.sin(a)).buffer(1.6, 16))
for a in (math.pi / 6, math.pi * 5 / 6, math.pi * 1.5): aro = aro.difference(Point(80 + 72 * math.cos(a), 80 + 72 * math.sin(a)).buffer(1.4, 16))
nube = unary_union([Point(x, y).buffer(r, 32) for x, y, r in ((0, 4, 9), (12, -2, 12), (24, 4, 9))] + [box(-6, 4, 30, 13)]).buffer(1).buffer(-1)
pcs = [luna := Point(0, 0).buffer(20, 64).difference(Point(9, -5).buffer(17, 64)), estrella(0, 0, 18, 8), nube, estrella(0, 0, 14, 6), nube, Point(0, 0).buffer(15, 64)]
body = cut(aro)
for i, p in enumerate(pcs):
    x0, y0, x1, y1 = p.bounds; tx, ty = 175 + (i % 2) * 58 - x0, 8 + (i // 2) * 52 - y0
    q = affinity.translate(p, tx, ty); top = q.bounds[1]; cx = (q.bounds[0] + q.bounds[2]) / 2
    pt = Point(cx, top + 3)
    if not q.contains(pt.buffer(1.5)): q = q.union(Point(cx, top + 1).buffer(4, 24))
    body += cut(q.difference(Point(cx, q.bounds[1] + 3).buffer(1.2, 16)))
P.add("03-movil-cuna", "Móvil de cuna", body, "Aro de 156 mm con 6 agujeros y luna, estrellas, nubes y sol para colgar con hilo")
# 4. Reloj para aprender
r = Point(95, 95).buffer(94, 160)
body = cut(r.difference(Point(95, 95).buffer(4.2, 32))) + lines_of(Point(95, 95).buffer(66, 128))
for i in range(60):
    a = -math.pi / 2 + 2 * math.pi * i / 60
    L = 6 if i % 5 == 0 else 3
    body += line([(95 + 66 * math.cos(a), 95 + 66 * math.sin(a)), (95 + (66 + L) * math.cos(a), 95 + (66 + L) * math.sin(a))])
for i in range(12):
    a = -math.pi / 2 + 2 * math.pi * (i + 1) / 12
    body += fill(texto(str(i + 1), "baloo", 95 + 50 * math.cos(a), 95 + 50 * math.sin(a) + 5.5, 15))
    body += "".join(line(l) for l in numero(f"{((i + 1) * 5) % 60:02d}", 95 + 82 * math.cos(a), 95 + 82 * math.sin(a) - 3, 7))
hm = Polygon([(0, -4), (40, -2), (48, 0), (40, 2), (0, 4)]).buffer(1.5).union(Point(0, 0).buffer(8, 32)).difference(Point(0, 0).buffer(4.2, 32))
hh = Polygon([(0, -5), (26, -3), (34, 0), (26, 3), (0, 5)]).buffer(1.5).union(Point(0, 0).buffer(9, 32)).difference(Point(0, 0).buffer(4.2, 32))
body += cut(affinity.translate(hm, 200, 30)) + cut(affinity.translate(hh, 200, 60))
P.add("04-reloj-aprender", "Reloj para aprender la hora", body, "Esfera de 188 mm con horas grandes y minutos de 5 en 5, y dos agujas (agujero de 8,4 mm para la máquina de reloj)")
# 5. Placas de habitación
cor = unary_union([Polygon([(0, 30), (8, 0), (22, 18), (35, -4), (48, 18), (62, 0), (70, 30)]), box(0, 28, 70, 38)]).union(unary_union([Point(x, y).buffer(3.5, 24) for x, y in ((8, 0), (35, -4), (62, 0))]))
pl = unary_union([rrect(0, 40, 170, 110, 14), affinity.translate(cor, 50, 6)])
P.add("05-placa-corona", "Placa con corona", cut(pl.difference(Point(14, 54).buffer(2.2, 24)).difference(Point(156, 54).buffer(2.2, 24))) + lines_of(rrect(6, 46, 164, 104, 10)) + fill(unary_union([estrella(22, 75, 5, 2.2), estrella(148, 75, 5, 2.2)])),
      "Placa de puerta de 170×110 mm con corona y el nombre (tócalo para cambiarlo)", textos=[(85, 75, 24, "Lucía", "dancing", 110)])
arc = unary_union([Point(85, 90).buffer(84 - 12 * i, 128).difference(Point(85, 90).buffer(84 - 12 * i - 10, 128)) for i in range(4)]).intersection(box(0, 0, 170, 90))
arc = unary_union([arc, rrect(0, 82, 170, 120, 10)])
P.add("06-placa-arcoiris", "Placa arcoíris", cut(arc.difference(Point(10, 110).buffer(2, 24)).difference(Point(160, 110).buffer(2, 24))) + lines_of(rrect(8, 88, 162, 114, 6)), "Arcoíris de 170 mm con el nombre en la franja (para pintar cada arco de un color)", textos=[(85, 101, 16, "Mario", "dancing", 140)])
# 7. Caja del ratoncito Pérez
def diente(cx, cy, s):
    return Polygon([(cx - s, cy - s * .7), (cx - s * .5, cy - s * 1.05), (cx, cy - s * .8), (cx + s * .5, cy - s * 1.05), (cx + s, cy - s * .7), (cx + s * .85, cy + s * .2), (cx + s * .55, cy + s * 1.1), (cx + s * .2, cy + s * .4), (cx - s * .2, cy + s * .4), (cx - s * .55, cy + s * 1.1), (cx - s * .85, cy + s * .2)]).buffer(s * .12)
body = ""
for i in range(5):
    x = 30 + i * 60; d = Point(x, 30).buffer(26, 96)
    if i == 0: g = d                                      # fondo
    elif i in (1, 2): g = d.difference(Point(x, 30).buffer(20, 96))   # aros
    elif i == 3: g = Point(x, 30).buffer(19.6, 96)        # tapa interior (encaja)
    else: g = d.difference(diente(x, 30, 9))              # tapa con ventana de diente
    body += cut(g)
body += fill(texto("Mi diente", "dancing", 270, 64, 7))
P.add("07-caja-diente", "Caja del ratoncito Pérez", body, "Cajita redonda de 52 mm por capas: fondo, 2 aros y tapa doble con ventana de diente (pega la tapa interior bajo la de arriba)")
# 8-9. Abecedario
for k, (fid, letras) in enumerate((("08-abecedario-a-m", "ABCDEFGHIJKLM"), ("09-abecedario-n-z", "NÑOPQRSTUVWXYZ"))):
    body = ""
    for i, ch in enumerate(letras):
        x, y = 22 + (i % 5) * 52, 50 + (i // 5) * 62
        g = texto(ch, "baloo", x, y, 48).buffer(.6)
        ps = sorted(getattr(g, "geoms", [g]), key=lambda q: -q.area)
        for q in ps[1:]:   # la tilde de la Ñ: un puente para que no se caiga
            cx = (q.bounds[0] + q.bounds[2]) / 2; g = g.union(box(cx - 1.6, q.bounds[3] - 1, cx + 1.6, ps[0].bounds[1] + 1.5))
        body += cut(g)
    P.add(fid, f"Abecedario {letras[0]}–{letras[-1]}", body, f"Letras de la {letras[0]} a la {letras[-1]} de unos 45 mm, gruesas y redondeadas para jugar y aprender")
P.guardar("01-tablero-hitos.svg")

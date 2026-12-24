"""Detalles para bodas y eventos: lo que más ofrecen las tiendas de corte láser (números de mesa, meseros, abanicos, perchas, minutas…)."""
import sys, math, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *; from _orn import *
P = Pack(pathlib.Path(__file__).parent, "Detalles para invitados", "Fiestas y regalos", "Números de mesa, meseros, abanicos, perchas, minutas y más",
         "Para marcasitios y nombres de invitados usa Plantillas → «Nombres recortados»: hace cada nombre de una pieza. Donde hay una línea o un hueco va el texto (con Texto).")
# 1. Número de mesa en arco con borde de ratán (el más vendido): trasera lisa, marco de ratán delante y número aparte para pegar
AW, AH = 84, 126
def arco(x, y, w=AW, h=AH): return unary_union([Point(x + w / 2, y + w / 2).buffer(w / 2, 96).intersection(box(x, y, x + w, y + w / 2)), box(x, y + w / 2, x + w, y + h)])
def raton(banda, paso=4.6, d=3.4):
    """Rejilla de octógonos como la rejilla de ratán (solo los huecos que caben enteros en la banda)."""
    x0, y0, x1, y1 = banda.bounds; hs = []
    oc = Polygon([(math.cos(math.pi / 8 + k * math.pi / 4) * d / 2 / math.cos(math.pi / 8), math.sin(math.pi / 8 + k * math.pi / 4) * d / 2 / math.cos(math.pi / 8)) for k in range(8)])
    yy = y0
    while yy < y1:
        xx = x0
        while xx < x1:
            h = affinity.translate(oc, xx, yy)
            if banda.buffer(-.4).contains(h): hs.append(h)
            dm = Polygon([(xx + paso / 2, yy + paso / 2 - d * .22), (xx + paso / 2 + d * .22, yy + paso / 2), (xx + paso / 2, yy + paso / 2 + d * .22), (xx + paso / 2 - d * .22, yy + paso / 2)])
            if banda.buffer(-.4).contains(dm): hs.append(dm)
            xx += paso
        yy += paso
    return unary_union(hs)
tras = arco(0, 0).difference(box(AW / 2 - 1.6, AH - 12, AW / 2 + 1.6, AH + 1))
marco = arco(100, 0).difference(arco(112, 12, AW - 24, AH - 24))
marco = marco.difference(raton(marco.buffer(-1.5), 3.7, 2.9))
pie = rrect(200, 0, 260, 16, 4).difference(box(230 - 1.6, -1, 230 + 1.6, 8))
num1 = texto("1", "playfair", 242, 110, 50).buffer(.5)
P.add("01-numero-mesa-raton", "Número de mesa en arco de ratán", cut(tras) + cut(marco) + cut(pie) + cut(num1),
      "Arco de 84×126 mm: trasera con ranura, marco delantero con rejilla de ratán, pie cruzado y el número recortado para pegar en el centro (haz uno por mesa)")
body = ""
for i in range(12):
    x, y = (i % 4) * 74, (i // 4) * 64
    body += cut(texto(str(i + 1), "playfair", x + 36, y + 54, 46).buffer(.5))
P.add("02-numeros-para-pegar", "Números 1–12 para pegar", body, "Números de 46 mm en letra clásica para pegar sobre los arcos, placas o espejos de las mesas")
# 3. Mesero «Encuentra tu mesa»
m = rrect(0, 0, 280, 190, 10)
body = cut(m.difference(Point(14, 12).buffer(2.2, 24)).difference(Point(266, 12).buffer(2.2, 24))) + lines_of(rrect(70, 12, 210, 44, 4))
body += fill(rama(bezier((40, 38), (70, 46), (100, 42)), .8, 6, 6, 2.6)) + fill(rama(bezier((240, 38), (210, 46), (180, 42)), .8, 6, 6, 2.6))
for i in range(6):
    x, y = 16 + (i % 3) * 86, 58 + (i // 3) * 64
    body += lines_of(rrect(x, y, x + 76, y + 56, 5)) + "".join(line(l) for l in numero(f"MESA {i + 1}" if False else str(i + 1), x + 38, y + 6, 7))
P.add("03-mesero", "Mesero «Encuentra tu mesa»", body + lines_of(rrect(6, 6, 274, 184, 7)), "Panel de 280×190 mm con 6 mesas para los invitados; el título va recortado aparte para pegarlo en relieve en el recuadro de arriba")
def palabra(txt, fuente, alto, x=0, y=0):
    t = texto(txt, fuente, x, y, alto).buffer(.3, 8); x0, y0, x1, y1 = t.bounds
    g = t.union(rrect(x0 + 1, y - .6, x1 - 1, y + 2, 1))
    for _ in range(3):
        ps = sorted(getattr(g, "geoms", [g]), key=lambda q: -q.area)
        if len(ps) == 1: break
        for q in ps[1:]:
            bx0, by0, bx1, by1 = q.bounds; cx = (bx0 + bx1) / 2
            g = g.union(q).union(box(cx - .9, by1 - 2, cx + .9, y + .5) if by1 < y else box(cx - .9, y - .5, cx + .9, by0 + 2))
    return mayor(g)
P.add("03b-titulo-mesero", "Título «Encuentra tu mesa» recortado", cut(palabra("Encuentra tu mesa", "greatvibes", 22, 140, 30)), "Las letras del mesero en una pieza para pegar en relieve (en otro color o en espejo)")
# 4. Abanico calado de madera: 14 varillas + 2 caberas; eje (remache) abajo y una cinta que pasa por las ranuras de arriba
def varilla(x, ancho_top, cabera=False, sem=1):
    L = 190
    v = Polygon([(x - 3, L), (x + 3, L), (x + ancho_top / 2, 18), (x + ancho_top / 2 * .9, 6), (x, 0), (x - ancho_top / 2 * .9, 6), (x - ancho_top / 2, 18)]).buffer(1, 8)
    v = v.difference(Point(x, L - 6).buffer(1.6, 24))                       # eje
    v = v.difference(rrect(x - ancho_top * .3, 12, x + ancho_top * .3, 14.4, 1))   # ranura de la cinta
    zona = v.intersection(box(x - 20, 22, x + 20, 120))
    if not cabera:
        enc = encaje(zona, 1.6, .9, 3.6, sem)
        v = v.difference(zona).union(enc)
    return v
body = ""
for i in range(14): body += cut(varilla(12 + i * 19, 15, sem=40 + i))
cab = [varilla(12 + 14 * 19 + 2, 19, True), varilla(12 + 15 * 19 + 6, 19, True)]
body += "".join(cut(c) for c in cab) + "".join(fill(rama(bezier((cx, 112), (cx - 4, 70), (cx, 30)), .6, 6, 5, 2.2)) for cx in (12 + 14 * 19 + 2, 12 + 15 * 19 + 6))
P.add("04-abanico", "Abanico calado", body, "Abanico de 19 cm: 14 varillas caladas y 2 caberas (las de fuera, más anchas, con rama grabada; pon los nombres en ellas). Se unen con un remache por el agujero de abajo y una cinta por las ranuras de arriba")
# 5. Nombres en relieve para perchas (se pegan encima de una percha de madera comprada)
body = ""
for i, (t, f) in enumerate((("Novia", "greatvibes"), ("Novio", "greatvibes"), ("Mamá", "allura"), ("Madrina", "allura"))):
    body += cut(palabra(t, f, 28, 120, 34 + i * 46))
P.add("05-percha-relieve", "Nombres para percha en relieve", body, "Palabras de unos 13 cm para pegar sobre una percha de madera; para otros nombres usa Plantillas → «Nombres recortados»")
# 6. Minuta / menú
mn = festoneado(rrect(0, 0, 110, 190, 6), 2.6)
body = cut(mn) + fill(texto("Menú", "greatvibes", 55, 38, 22)) + fill(rama(bezier((25, 50), (55, 44), (85, 50)), .7, 6, 5, 2.4))
for y in (64, 84, 104, 124, 144): body += line([(20, y), (90, y)])
P.add("06-minuta", "Minuta de menú", body + fill(rama(bezier((25, 168), (55, 160), (85, 168)), .7, 6, 5, 2.4)), "Minuta de 110×190 mm con borde de ondas y líneas para escribir los platos")
# 7. Llavero-marcasitios
body = ""
for i in range(8):
    x, y = (i % 4) * 66, (i // 4) * 40
    g = rrect(x, y, x + 60, y + 32, 6).union(Point(x + 6, y + 16).buffer(7, 32)).difference(Point(x + 4, y + 16).buffer(2, 24))
    body += cut(g) + fill(corazon(x + 50, y + 9, 3))
P.add("07-llavero-marcasitios", "Llaveros marcasitios", body, "8 llaveros de 66×32 mm que sirven de marcasitios: toca cada nombre para cambiarlo", textos=[((i % 4) * 66 + 34, (i // 4) * 40 + 19, 9, "Nombre", "dancing", 34) for i in range(8)])
# 8. Tapa de libro de firmas
lt = rrect(0, 0, 160, 200, 8)
body = cut(lt.difference(Point(14, 50).buffer(3, 24)).difference(Point(14, 150).buffer(3, 24))) + fill(corona_hojas(88, 90, 46, 15, 9, 4, 50)) + fill(texto("&", "greatvibes", 88, 100, 22))
body += lines_of(rrect(30, 150, 146, 184, 6))
P.add("08-libro-firmas", "Tapa de libro de firmas", body, "Tapa de 160×200 mm con corona, iniciales y fecha (tócalas para cambiarlas); dos agujeros para anillas", textos=[(64, 92, 24, "L", "greatvibes", 24), (112, 92, 24, "M", "greatvibes", 24), (88, 167, 12, "12 · 06 · 2027", "playfair", 104)])
# 9. Servilleteros
body = ""
for i in range(4):
    x = i * 72
    g = rrect(x, 0, x + 64, 46, 10).difference(rrect(x + 10, 14, x + 54, 32, 9))
    body += cut(g) + fill(rama(bezier((x + 12, 9), (x + 32, 5), (x + 52, 9)), .6, 5, 4, 1.8))
P.add("09-servilleteros", "Servilleteros", body, "4 servilleteros planos de 64×46 mm: la servilleta pasa por el hueco; toca el nombre para cambiarlo", textos=[(i * 72 + 32, 38.5, 7, "Nombre", "dancing", 36) for i in range(4)])
P.guardar("03-mesero.svg")

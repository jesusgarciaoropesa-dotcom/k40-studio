"""Negocios y empresas: carteles de mesa con QR, portatarjetas, abierto/cerrado, placas de puerta, trofeos, llaveros con logo."""
import sys, math, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *; from _orn import *
P = Pack(pathlib.Path(__file__).parent, "Negocios y empresas", "Cosas útiles", "Carteles con QR, portatarjetas, abierto/cerrado, placas, trofeos, llaveros con logo",
         "Donde hay un cuadrado marcado va un código QR: ponlo con la herramienta QR de K40 Studio. El logo o el nombre del negocio, con Texto o importando su imagen.")
def wifi(cx, cy, s):
    g = [Point(cx, cy).buffer(s * .12, 24)]
    for k in (1, 2, 3):
        r = s * .3 * k; arco = Point(cx, cy).buffer(r + s * .06, 64).difference(Point(cx, cy).buffer(r - s * .06, 64))
        g.append(arco.intersection(Polygon([(cx, cy), (cx - 2 * s, cy - 2 * s), (cx + 2 * s, cy - 2 * s)])))
    return unary_union(g)
# 1. Cartel de mesa con QR
pl = rrect(0, 0, 90, 130, 8)
lin = [list(rrect(15, 32, 75, 92, 2).exterior.coords), [(20, 104), (70, 104)], [(28, 112), (62, 112)]]
lin += txt_lineas("Escanéame", "dancing", 45, 22, 12)
de_pie(P, "01-cartel-qr", "Cartel de mesa con QR", pl, 130, "Cartel de pie de 90×130 mm con hueco para un QR (carta, reseñas, Bizum…)", "Pon el QR en el cuadrado con la herramienta QR y encaja el pie por debajo.", lin)
# 2. Letrero wifi
pl = rrect(0, 0, 100, 140, 8)
lin = [list(rrect(20, 52, 80, 112, 2).exterior.coords), [(14, 122), (86, 122)], [(14, 132), (86, 132)]] + [list(p.exterior.coords) for p in getattr(wifi(50, 40, 26), "geoms", [wifi(50, 40, 26)])]
de_pie(P, "02-letrero-wifi", "Letrero WiFi", pl, 140, "Cartel de pie con el símbolo del wifi, hueco para el QR de la red y líneas para el nombre y la clave", "", lin)
# 3. Portatarjetas de visita
base = rrect(0, 0, 100, 44, 4)
ms = [mortaja(50, 10, 0, 60.6), mortaja(50, 34, 0, 60.6)]
frente = unary_union([rrect(0, 0, 96, 16, 3), box(18, 15, 78, 22)])
atras = unary_union([rrect(0, 0, 96, 52, 5), box(18, 51, 78, 58)])
P.add_fig("03-portatarjetas", "Portatarjetas de visita", [(base, ms, []), (affinity.translate(frente, 110, 0), [], []), (affinity.translate(atras, 110, 30), [], [])],
          "Portatarjetas de mesa: base con dos ranuras, frente bajo y respaldo (pon el logo en el respaldo)", "Clava las pestañas del frente y del respaldo en las ranuras de la base; un punto de cola si queda flojo.",
          montaje=[M_base(), M_pie(50, 10, 0, 160, 22), M_pie(50, 34, 0, 160, 88)])
# 4. Abierto / Cerrado
body = ""
for i, (txt, fuente) in enumerate((("Abierto", "pinyon"), ("Cerrado", "pinyon"))):
    y = i * 80
    g = rrect(0, y, 180, y + 70, 10).difference(Point(20, y + 10).buffer(2.5, 24)).difference(Point(160, y + 10).buffer(2.5, 24))
    body += cut(g) + fill(texto(txt, fuente, 90, y + 48, 26)) + lines_of(rrect(5, y + 5, 175, y + 65, 7))
P.add("04-abierto-cerrado", "Abierto / Cerrado", body, "Dos placas de 180×70 mm para pegar espalda con espalda y colgar en la puerta con un cordón")
# 5. Placa de puerta
pp = rrect(0, 0, 200, 60, 6).difference(Point(10, 30).buffer(2, 24)).difference(Point(190, 30).buffer(2, 24))
P.add("05-placa-puerta", "Placa de puerta", cut(pp) + lines_of(rrect(18, 6, 182, 54, 4)), "Placa de 200×60 mm con dos agujeros para tornillo; toca el nombre y el cargo para cambiarlos", textos=[(100, 26, 13, "Nombre Apellido", "playfair", 150), (100, 43, 7, "Cargo o departamento", "lato", 120)])
# 6. Reservado
r = Polygon([(0, 70), (10, 0), (110, 0), (120, 70)]).buffer(3, 8).intersection(box(-5, -5, 125, 70))
de_pie(P, "06-reservado", "Cartel «Reservado»", r, 70, "Cartel de mesa «Reservado» de 120 mm de pie", "", txt_lineas("Reservado", "greatvibes", 60, 40, 18))
# 7. Trofeo estrella
tr = unary_union([estrella(50, 50, 48, 21), rrect(30, 90, 70, 130, 4), box(44, 66, 56, 95)])
de_pie(P, "07-trofeo-estrella", "Trofeo estrella", tr, 130, "Trofeo de reconocimiento de 13 cm con estrella y placa para el nombre", "", [list(estrella(50, 50, 40, 17).exterior.coords), [(36, 112), (64, 112)]], pie_largo=70)
# 8. Llaveros con hueco para logo
body = ""
for i in range(10):
    x, y = (i % 5) * 52, (i // 5) * 66
    g = rrect(x, y + 8, x + 44, y + 58, 10).union(Point(x + 22, y + 8).buffer(8, 32)).difference(Point(x + 22, y + 5).buffer(2.4, 24))
    body += cut(g) + lines_of(Point(x + 22, y + 34).buffer(14, 48))
P.add("08-llaveros-logo", "Llaveros con logo", body, "10 llaveros de 44×58 mm con círculo para el logo y el nombre o la web debajo", textos=[((i % 5) * 52 + 22, (i // 5) * 66 + 52, 5, "minegocio.es", "lato", 32) for i in range(10)])
# 9. Posavasos con logo
body = ""
for i in range(6):
    x, y = (i % 3) * 96 + 46, (i // 3) * 96 + 46
    body += cut(Point(x, y).buffer(45, 96)) + lines_of(Point(x, y).buffer(41, 96)) + lines_of(Point(x, y).buffer(22, 64))
P.add("09-posavasos-logo", "Posavasos con logo", body, "6 posavasos de 90 mm con círculo central para el logo del bar o la empresa")
P.guardar("01-cartel-qr.svg")

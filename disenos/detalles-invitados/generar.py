"""Detalles para bodas y eventos: lo que más ofrecen las tiendas de corte láser (números de mesa, meseros, abanicos, perchas, minutas…)."""
import sys, math, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *; from _orn import *
P = Pack(pathlib.Path(__file__).parent, "Detalles para invitados", "Fiestas y regalos", "Números de mesa, meseros, abanicos, perchas, minutas y más",
         "Pon los nombres o la fecha con la herramienta Texto donde está la línea o el hueco. Con «Llaveros y chapas en serie» puedes sacar un detalle por invitado.")
# 1-2. Números de mesa de pie (1-6 y 7-12)
for k, (a, b) in enumerate(((1, 6), (7, 12))):
    body = ""; 
    pl = []
    for i, n in enumerate(range(a, b + 1)):
        x, y = (i % 3) * 64, (i // 3) * 96
        g = festoneado(rrect(x, y, x + 56, y + 80, 8), 2.4).intersection(box(x - 5, y - 5, x + 61, y + 80))
        g = g.difference(box(x + 28 - 1.6, y + 74, x + 28 + 1.6, y + 81))     # ranura de 3,2 mm para el pie
        body += cut(g) + fill(texto(str(n), "playfair", x + 28, y + 50, 34)) + fill(rama(bezier((x + 10, y + 64), (x + 28, y + 58), (x + 46, y + 64)), .7, 6, 5, 2.4))
        pie = rrect(200 + (i % 3) * 32, 10 + (i // 3) * 22, 226 + (i % 3) * 32, 22 + (i // 3) * 22, 3).difference(box(213 + (i % 3) * 32 - 1.6, 10 + (i // 3) * 22 - 1, 213 + (i % 3) * 32 + 1.6, 16 + (i // 3) * 22))
        pl.append(pie)
    body += cut(unary_union(pl))
    P.add(f"0{k + 1}-numeros-mesa-{a}-{b}", f"Números de mesa {a}–{b}", body, f"Números de mesa del {a} al {b} con borde de ondas y su pie (ranuras para madera de 3 mm)")
# 3. Mesero «Encuentra tu mesa»
m = rrect(0, 0, 280, 190, 10)
body = cut(m.difference(Point(14, 12).buffer(2.2, 24)).difference(Point(266, 12).buffer(2.2, 24))) + fill(texto("Encuentra tu mesa", "greatvibes", 140, 32, 18)) + fill(corona_hojas(140, 20, 0.01, 1, .1, .1)) 
body += fill(rama(bezier((40, 38), (70, 46), (100, 42)), .8, 6, 6, 2.6)) + fill(rama(bezier((240, 38), (210, 46), (180, 42)), .8, 6, 6, 2.6))
for i in range(6):
    x, y = 16 + (i % 3) * 86, 58 + (i // 3) * 64
    body += lines_of(rrect(x, y, x + 76, y + 56, 5)) + "".join(line(l) for l in numero(f"MESA {i + 1}" if False else str(i + 1), x + 38, y + 6, 7))
P.add("03-mesero", "Mesero «Encuentra tu mesa»", body + lines_of(rrect(6, 6, 274, 184, 7)), "Panel de 280×190 mm con 6 mesas para escribir los invitados (en Texto o a mano)")
# 4. Abanico de varillas
var = []
for i in range(9):
    x = i * 22
    v = unary_union([rrect(x, 0, x + 18, 150, 4), Point(x + 9, 136).buffer(9, 32)])
    v = v.difference(Point(x + 9, 140).buffer(1.6, 24))
    v = encaje(v.intersection(box(x - 1, 0, x + 19, 86)), 2.2, .9, 4.2, 30 + i).union(v.intersection(box(x - 1, 84, x + 19, 160))) if True else v
    var.append(v)
P.add("04-abanico", "Abanico de varillas", "".join(cut(v) for v in var), "9 varillas de abanico con encaje arriba; se unen por el agujero con un remache y se pegan a tela o papel")
# 5. Percha con nombre
per = LineString(bezier((8, 78), (150, -2), (292, 78), 80)).buffer(12, 16).intersection(box(0, 0, 300, 100))
per = per.union(Point(150, 22).buffer(12, 48)).difference(Point(150, 18).buffer(2.5, 24))
P.add("05-percha", "Percha para nombre", cut(per) + line(bezier((70, 54), (150, 22), (230, 54), 40)), "Percha de 30 cm para el vestido de novia, damas o niños: el nombre va sobre la línea curva y el gancho de alambre por el agujero")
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
    body += cut(g) + line([(x + 16, y + 21), (x + 54, y + 21)]) + fill(corazon(x + 50, y + 9, 3))
P.add("07-llavero-marcasitios", "Llaveros marcasitios", body, "8 llaveros de 66×32 mm que sirven de marcasitios: nombre sobre la línea y luego se lo llevan")
# 8. Tapa de libro de firmas
lt = rrect(0, 0, 160, 200, 8)
body = cut(lt.difference(Point(14, 50).buffer(3, 24)).difference(Point(14, 150).buffer(3, 24))) + fill(corona_hojas(88, 90, 46, 15, 9, 4, 50)) + fill(texto("&", "greatvibes", 88, 100, 22))
body += lines_of(rrect(30, 150, 146, 184, 6))
P.add("08-libro-firmas", "Tapa de libro de firmas", body, "Tapa de 160×200 mm con corona y «&» (iniciales a los lados) y hueco para la fecha; dos agujeros para anillas")
# 9. Servilleteros
body = ""
for i in range(4):
    x = i * 72
    g = rrect(x, 0, x + 64, 46, 10).difference(rrect(x + 10, 14, x + 54, 32, 9))
    body += cut(g) + fill(rama(bezier((x + 12, 9), (x + 32, 5), (x + 52, 9)), .6, 5, 4, 1.8)) + line([(x + 14, 39), (x + 50, 39)])
P.add("09-servilleteros", "Servilleteros", body, "4 servilleteros planos de 64×46 mm: la servilleta pasa por el hueco; nombre sobre la línea")
P.guardar("03-mesero.svg")

import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Taller", "Cosas útiles", "Regla, plantilla de brocas, escuadra, galga y etiquetas para cajones",
          "Las marcas de medida salen exactas si no cambias el tamaño del diseño en la mesa.")
def marcas(x0, y0, mm, alto=12, sentido=1, cada_num=10, hnum=4.5):
    """Marcas de regla cada mm (largas cada 10, medias cada 5) con números cada `cada_num` mm (en cm)."""
    out = []
    for i in range(mm + 1):
        L = alto if i % 10 == 0 else (alto * .65 if i % 5 == 0 else alto * .4)
        out.append([(x0 + i, y0), (x0 + i, y0 + sentido * L)])
        if i % cada_num == 0 and 0 < i < mm: out += numero(str(i // 10), x0 + i, y0 + sentido * (alto + 2) - (hnum if sentido < 0 else 0), hnum)
    return out
# 1. Regla de 20 cm
body = cut(rrect(0, 0, 214, 32, 4).difference(agujero(207, 16, 5))) + "".join(line(l) for l in marcas(5, 0, 200))
pk.add("01-regla-20cm", "Regla de 20 cm", body, "Regla de 20 cm grabada al milímetro, con agujero para colgar")
# 2. Plantilla de brocas 1-10 mm
body = ""; g = rrect(0, 0, 160, 48, 5)
for k, d in enumerate([1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 10]):
    x = 8 + sum([1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 10][:k]) * 0 + k * 11.5 + (d / 2)
    x = 8 + k * 11.6; g = g.difference(agujero(x, 20, d))
    body += "".join(line(l) for l in numero(f"{d:g}".replace(".", ","), x, 32, 4.5 if d < 10 else 4))
body = cut(g) + body
pk.add("02-plantilla-brocas", "Plantilla de brocas", body, "Plantilla para comprobar brocas y tornillos de 1 a 10 mm (ajusta el kerf de corte para que los agujeros salgan exactos)")
# 3. Escuadra 90/45 con marcas cada cm
tri = Polygon([(0, 0), (120, 120), (0, 120)]).buffer(3, 8).buffer(-3, 8).difference(Polygon([(18, 58), (62, 102), (18, 102)]).buffer(4, 8).buffer(-4, 8))
lns = [[(1, 120 - i), (1 + (8 if i % 10 == 0 else 4), 120 - i)] for i in range(0, 115, 5)] + [[(i, 119), (i, 119 - (8 if i % 10 == 0 else 4))] for i in range(5, 115, 5)]
body = cut(tri) + "".join(line(l) for l in lns)
pk.add("03-escuadra", "Escuadra 45°", body, "Escuadra de 12 cm a 90° y 45° con marcas cada 5 mm")
# 4. Galga de espesores para comprobar tableros (ranuras de 2 a 6 mm)
g = rrect(0, 0, 150, 40, 4); lns = []
for k, w in enumerate([2, 2.5, 3, 3.2, 3.5, 4, 5, 6]):
    x = 10 + k * 17.5
    g = g.difference(box(x - w / 2, -1, x + w / 2, 18))
    lns += numero(f"{w:g}".replace(".", ","), x, 24, 4.5)
pk.add("04-galga-espesores", "Galga de espesores", cut(g) + "".join(line(l) for l in lns), "Galga con ranuras de 2 a 6 mm para saber el grosor real de un tablero")
# 5. Etiquetas para cajones (6) con 2 agujeros para tornillo
body = ""
for k in range(6):
    x, y = (k % 2) * 76, (k // 2) * 34
    body += cut(rrect(x, y, x + 70, y + 28, 4).difference(agujero(x + 6, y + 14, 3)).difference(agujero(x + 64, y + 14, 3))) + line(list(rrect(x + 12, y + 4, x + 58, y + 24, 2).exterior.coords))
pk.add("05-etiquetas-cajones", "Etiquetas para cajones", body, "6 etiquetas de 7x2,8 cm para cajones; escribe el contenido en K40 Studio")
pk.guardar("02-plantilla-brocas.svg")

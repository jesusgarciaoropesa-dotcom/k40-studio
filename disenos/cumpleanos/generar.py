import sys, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _fiestas import *
pk = Pack(pathlib.Path(__file__).parent, "Cumpleaños", "Fiestas y regalos", "Topper de tarta, números, banderines y marcasitios")
pk.add("01-topper-feliz-cumple", "Topper «Feliz cumple»", cut(topper("Feliz cumple", "script", 26, extra=estrella(0, 0, 1, .5))),
       "Topper de tarta «Feliz cumple» de 17 cm con dos palitos (DM de 3 mm o metacrilato)")
body = ""
for k in range(10):
    g = topper(str(k), "bebas", 40, 60, 1)
    body += cut(affinity.translate(g, -g.bounds[0] + (k % 5) * 34, -g.bounds[1] + (k // 5) * 122))
pk.add("02-numeros-tarta", "Números para tarta", body, "Números del 0 al 9 de 4 cm con palito, para formar la edad")
body = ""; letras = "FELIZ CUMPLE".replace(" ", "")
for k, c in enumerate(letras):
    x, y = (k % 5) * 52, (k // 5) * 62
    flag = Polygon([(x, y), (x + 48, y), (x + 24, y + 56)])
    flag = flag.difference(agujero(x + 6, y + 5, 3)).difference(agujero(x + 42, y + 5, 3))
    body += cut(flag) + fill(texto(c, "bebas", x + 24, y + 34, 20)) + line([(x + 4, y + 10), (x + 44, y + 10)]) if False else cut(flag) + fill(texto(c, "bebas", x + 24, y + 33, 20))
pk.add("03-banderines", "Banderines «Feliz cumple»", body, "11 banderines de 5 cm con las letras de FELIZ CUMPLE, con agujeros para la cuerda")
marcasitios(pk, "04-marcasitios-globo", "Marcasitios globo",
            unary_union([Point(50, 26).buffer(24, 64), Polygon([(46, 48), (54, 48), (58, 60), (42, 60)]), rrect(10, 44, 90, 60, 3)]),
            "Marcasitios de pie con forma de globo para la mesa del cumpleaños")
pk.guardar("01-topper-feliz-cumple.svg")

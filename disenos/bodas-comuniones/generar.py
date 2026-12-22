import sys, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _fiestas import *
pk = Pack(pathlib.Path(__file__).parent, "Bodas y comuniones", "Fiestas y regalos", "Toppers, marcasitios, números de mesa y llaveros recuerdo")
pk.add("01-topper-si-quiero", "Topper «Sí, quiero»", cut(topper("Sí, quiero", "greatvibes", 30)), "Topper de tarta de boda «Sí, quiero» de 17 cm")
cruz = unary_union([box(-3, -34, 3, 2), box(-11, -26, 11, -20)])
pk.add("02-topper-comunion", "Topper «Mi Comunión»", cut(topper("Mi Comunión", "dancing", 24, extra=affinity.translate(cruz, 0, -12))),
       "Topper de tarta «Mi Comunión» con una cruz, de 17 cm")
marcasitios(pk, "03-marcasitios-corazon", "Marcasitios corazón", unary_union([corazon(50, 30, 26), rrect(10, 44, 90, 60, 3)]),
            "Marcasitios de pie con forma de corazón para los invitados")
body = ""
for k in range(12):
    cx, cy = 36 + (k % 4) * 74, 36 + (k // 4) * 74
    body += cut(Point(cx, cy).buffer(34, 96)) + line(list(Point(cx, cy).buffer(30, 96).exterior.coords))
    body += fill(texto("Mesa", "dancing", cx, cy - 8, 9)) + fill(texto(str(k + 1), "playfair", cx, cy + 20, 20))
pk.add("04-numeros-mesa", "Números de mesa", body, "Números de mesa del 1 al 12 en discos de 7 cm")
body = ""
for k in range(8):
    cx, cy = 26 + (k % 4) * 52, 28 + (k // 4) * 54
    h = corazon(cx, cy, 24); h = unary_union([h, Point(cx, h.bounds[1] + 4).buffer(5, 32)]).difference(agujero(cx, h.bounds[1] + 3, 3))
    body += cut(biggest(h)) + line([(cx - 12, cy), (cx + 12, cy)])
pk.add("05-llaveros-recuerdo", "Llaveros recuerdo", body, "8 llaveros corazón para los invitados; escribe los nombres o la fecha sobre la línea")
pk.guardar("01-topper-si-quiero.svg")

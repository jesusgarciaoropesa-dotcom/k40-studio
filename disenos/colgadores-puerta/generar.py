import sys, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Colgadores de puerta", "Fiestas y regalos", "Para el pomo o la manilla: no molestar, bienvenidos, bebé durmiendo y Navidad")
def colgador(txt1, txt2, fuente, deco=None, w=90, h=230 - 30):
    g = rrect(0, 0, w, h, 14)
    # agujero para el pomo con ranura para meterlo
    g = g.difference(Point(w / 2, 30, ).buffer(19, 96)).difference(box(w / 2 - 4, 0 - 1, w / 2 + 4, 20))
    body = cut(g) + line(list(rrect(6, 58, w - 6, h - 6, 10).exterior.coords))
    body += fill(texto(txt1, fuente, w / 2, 110, 13)) + (fill(texto(txt2, fuente, w / 2, 135, 13)) if txt2 else "")
    if deco is not None: body += fill(deco)
    return body
pk.add("01-no-molestar", "No molestar", colgador("No", "molestar", "dancing", corazon(45, 165, 10)), "Colgador de puerta «No molestar» de 9x20 cm")
pk.add("02-bienvenidos", "Bienvenidos", colgador("Bienvenidos", None, "dancing", unary_union([estrella(30, 160, 6, 2.6), estrella(45, 150, 8, 3.4), estrella(60, 160, 6, 2.6)])), "Colgador de puerta «Bienvenidos»")
pk.add("03-bebe-durmiendo", "Bebé durmiendo", colgador("Bebé", "durmiendo", "fredoka", unary_union([Point(45, 165).buffer(11, 48).difference(Point(50, 161).buffer(10, 48)), estrella(62, 152, 3, 1.3), estrella(30, 176, 2.5, 1.1)])), "Colgador de puerta «Bebé durmiendo» con luna y estrellas")
pk.add("04-feliz-navidad", "Feliz Navidad", colgador("Feliz", "Navidad", "greatvibes", estrella(45, 165, 11, 4.8)), "Colgador de puerta «Feliz Navidad»")
pk.guardar("01-no-molestar.svg")

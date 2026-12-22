"""Lámparas nocturnas: base de 3 capas para una tira LED y paneles calados que se encajan arriba."""
import sys, math, pathlib, random; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *; from _orn import *
P = Pack(pathlib.Path(__file__).parent, "Lámparas nocturnas", "Decoración", "Base con luz LED y paneles calados intercambiables",
         "La base son 3 capas pegadas: la de abajo con salida para el cable, la del medio hueca para una tira LED a pilas o USB, y la de arriba con la ranura donde se clava el panel. La ranura es para madera de 3 mm.")
W, H, T = 120, 150, 3.2
def base():
    b = []
    b.append(rrect(0, 0, 130, 46, 8).difference(box(10, 18, 22, 28)))
    b.append(rrect(0, 0, 130, 46, 8).difference(rrect(8, 8, 122, 38, 4)).difference(box(0, 18, 9, 28)))
    b.append(rrect(0, 0, 130, 46, 8).difference(box(65 - 51, 23 - T / 2, 65 + 51, 23 + T / 2)))
    return "".join(cut(affinity.translate(g, 0, i * 52)) for i, g in enumerate(b))
def panel(sil):
    """Panel con pestaña abajo; sil = lo que queda de madera dentro del marco."""
    marco = rrect(0, 0, W, H, 8).difference(rrect(6, 6, W - 6, H - 6, 4))
    g = unary_union([marco, sil.intersection(rrect(0, 0, W, H, 8)), box(W / 2 - 50, H - 1, W / 2 + 50, H + 6)])
    g = mayor(g.buffer(-.3).buffer(.3)); return affinity.translate(g, 140, 0)
def lampara(fid, nombre, sil, desc, extra=""):
    P.add(fid, nombre, base() + cut(panel(sil)) + extra, desc + " (con su base de 3 capas para la luz)")
rnd = random.Random(3)
st = unary_union([Point(rnd.uniform(12, W - 12), rnd.uniform(12, 80)).buffer(rnd.uniform(.9, 2), 12) for _ in range(30)])
luna = Point(70, 50).buffer(24, 96).difference(Point(82, 42).buffer(21, 96))
ridge = Polygon(perfil(-5, W + 5, 122, 30, .5, 7) + [(W + 5, H + 5), (-5, H + 5)])
s1 = rrect(0, 0, W, H, 8).difference(st).difference(luna).difference(ridge.buffer(1.2).difference(ridge).intersection(box(8, 0, W - 8, H)))
lampara("01-luna-estrellas", "Luna y estrellas", s1, "Panel calado de 120×150 mm: cielo de estrellas, luna creciente y montañas")
s2 = unary_union([Polygon([(-5, 130), (W + 5, 126), (W + 5, H + 5), (-5, H + 5)])] + [pino(x, 130, rnd.uniform(60, 110), rnd.uniform(24, 34)) for x in (14, 38, 60, 84, 106)])
lampara("02-bosque", "Bosque", s2, "Panel de 120×150 mm con siluetas de pinos que se recortan contra la luz")
s3 = calado(rrect(0, 0, W, H, 8), roseton(60, 75, 50, 4, 12).union(rrect(0, 0, W, H, 8).difference(rrect(6, 6, W - 6, H - 6, 4))), 0) if False else None
md = roseton(60, 72, 50, 4, 12)
s3 = rrect(0, 0, W, H, 8).difference(Point(60, 72).buffer(49.8, 128)).union(md)
lampara("03-mandala", "Mandala", s3, "Panel de 120×150 mm con mandala calado: proyecta sombras en la pared")
hearts = unary_union([corazon(rnd.uniform(15, W - 15), rnd.uniform(15, H - 20), rnd.uniform(5, 12)) for _ in range(16)])
s4 = rrect(0, 0, W, H, 8).difference(hearts)
lampara("04-corazones", "Corazones", s4, "Panel de 120×150 mm con corazones calados de varios tamaños")
nube = unary_union([Point(x, y).buffer(r, 48) for x, y, r in ((34, 90, 20), (60, 78, 26), (88, 90, 20))] + [box(18, 90, 104, 110)]).buffer(2).buffer(-2)
s5 = rrect(0, 0, W, H, 8).difference(nube.difference(nube.buffer(-0.01))).difference(st.intersection(box(0, 0, W, 60)))
s5 = rrect(0, 0, W, H, 8).difference(st.intersection(box(0, 0, W, 58))).difference(nube.buffer(-3).difference(box(0, 88, W, 104)))
lampara("05-nube-nombre", "Nube para nombre", s5, "Panel de 120×150 mm con estrellas y nube calada con una franja para el nombre del niño")
P.guardar("01-luna-estrellas.svg")

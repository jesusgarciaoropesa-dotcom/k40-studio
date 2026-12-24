"""Lámparas nocturnas: placas de metacrilato grabadas que se iluminan desde abajo (luz de canto) en una base LED.
Es el formato que más se vende: la base LED se compra hecha o se corta con la base de 3 capas de este pack."""
import sys, math, pathlib, random; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *; from _orn import *
P = Pack(pathlib.Path(__file__).parent, "Lámparas nocturnas", "Decoración", "Placas de metacrilato grabadas para base LED (luz de canto)",
         "Corta en metacrilato transparente de 3 mm (mejor colado que extruido: el grabado queda blanco y brilla más). El grabado es lo que se ilumina. La pestaña de abajo (100×6 mm) entra en la ranura de una base LED comprada o en la base de 3 capas de este pack. Graba primero y corta después sin mover la plancha.")
W, H = 150, 150          # placa (sin pestaña)
def placa(contorno, grabado, fid, nombre, desc, lineas=None, textos=None):
    tab = box(W / 2 - 50, H - 1, W / 2 + 50, H + 6)
    g = mayor(unary_union([contorno.intersection(box(-5, -5, W + 5, H)), box(W / 2 - 55, H - 8, W / 2 + 55, H), tab]).buffer(.4).buffer(-.4))
    body = cut(g) + fill(grabado.intersection(g.buffer(-1.5)))
    if lineas: body += "".join(line(l) for l in lineas)
    P.add(fid, nombre, body, desc, textos=textos)
rnd = random.Random(5)
def estrellitas(n, zona, rmin=1.2, rmax=3.2):
    out = []
    x0, y0, x1, y1 = zona.bounds
    while len(out) < n:
        x, y = rnd.uniform(x0, x1), rnd.uniform(y0, y1)
        if zona.contains(Point(x, y)): r = rnd.uniform(rmin, rmax); out.append(estrella(x, y, r, r * .42, 4 if rnd.random() < .4 else 5) if r > 2 else Point(x, y).buffer(r * .45, 12))
    return unary_union(out)
# 1. Luna con estrellas y nubes
luna = Point(72, 70).buffer(62, 128).difference(Point(100, 50).buffer(52, 128))
nubes = unary_union([Point(x, y).buffer(r, 48) for x, y, r in ((50, 128, 16), (72, 120, 20), (96, 130, 14), (112, 136, 10))] + [box(36, 132, 122, 146)])
cont = unary_union([luna, nubes, Point(118, 30).buffer(9), Point(132, 62).buffer(6)]).buffer(2)
gr = unary_union([luna.difference(luna.buffer(-2.2)), estrellitas(9, luna.buffer(-6), 1, 2.5), nubes.difference(nubes.buffer(-1.6)), estrella(118, 30, 9, 3.8), estrella(132, 62, 6, 2.6)])
placa(cont, gr, "01-luna-nubes", "Luna con nubes", "Placa de 150 mm: luna creciente, nubes y estrellas, con el nombre en la nube", textos=[(80, 136, 11, "Lucía", "dancing", 62)])
# 2. Montañas y pinos
ridge = Polygon([(-5, 150)] + perfil(-5, W + 5, 128, 46, .55, 21) + [(W + 5, 150)])
ridge2 = Polygon([(-5, 150)] + perfil(-5, W + 5, 140, 30, .5, 9) + [(W + 5, 150)])
cont = unary_union([Point(75, 75).buffer(75, 128).intersection(box(0, 0, W, 75)), box(0, 74, W, H)]).buffer(-6).buffer(6)
gr = unary_union([ridge.exterior.buffer(1).intersection(box(3, 0, W - 3, 146)), ridge2.exterior.buffer(.8).intersection(box(3, 0, W - 3, 146)),
                  Point(100, 42).buffer(15, 64).difference(Point(100, 42).buffer(13, 64)), cont.difference(cont.buffer(-2.2)),
                  estrellitas(16, cont.buffer(-8).intersection(box(0, 0, W, 70)).difference(Point(100, 42).buffer(19))),
                  unary_union([pino(x, 150, rnd.uniform(26, 44), rnd.uniform(11, 16), tronco=False) for x in (16, 29, 42, 108, 122, 135)])])
placa(cont, gr, "02-montanas", "Montañas y pinos", "Placa en arco: montañas, luna llena, estrellas y bosque grabados")
# 3. Corazón para nombres
h = corazon(75, 82, 70)
gr = unary_union([h.buffer(-3).difference(h.buffer(-4.2)), h.buffer(-7).difference(h.buffer(-7.8)), rama(bezier((40, 112), (75, 104), (110, 112)), .8, 8, 7, 3)])
placa(h, gr, "03-corazon", "Corazón para nombres", "Corazón de 150 mm con doble borde, rama y los nombres", textos=[(75, 84, 16, "Lucía & Mario", "greatvibes", 80)])
# 4. Osito en la luna (silueta propia)
lun = Point(75, 72).buffer(64, 128).difference(Point(104, 54).buffer(54, 128))
oso = unary_union([Point(54, 96).buffer(13, 48), Point(54, 78).buffer(10, 48), Point(46, 70).buffer(4, 24), Point(62, 70).buffer(4, 24), affinity.scale(Point(40, 104).buffer(6), 1.4, .8)])
gr = unary_union([lun.difference(lun.buffer(-2)), oso.difference(oso.buffer(-1.4)), Point(50, 77).buffer(1, 12), Point(58, 77).buffer(1, 12), estrellitas(6, lun.buffer(-5).difference(oso.buffer(4)), 1, 2.4)])
placa(lun.buffer(3).union(oso.buffer(3)), gr, "04-osito-luna", "Osito en la luna", "Placa para la habitación del bebé: osito durmiendo sobre la luna y estrellas")
# 5. Mandala
c = Point(75, 75).buffer(74, 160)
placa(c, roseton(75, 75, 62, 5, 12), "05-mandala", "Mandala", "Placa redonda de 148 mm con mandala de pétalos grabado")
# 6. Base LED de 3 capas (por si no la compras)
def base():
    b = [rrect(0, 0, 130, 46, 8).difference(box(10, 18, 22, 28)),
         rrect(0, 0, 130, 46, 8).difference(rrect(8, 8, 122, 38, 4)).difference(box(0, 18, 9, 28)),
         rrect(0, 0, 130, 46, 8).difference(box(65 - 51, 23 - 1.6, 65 + 51, 23 + 1.6))]
    return "".join(cut(affinity.translate(g, 0, i * 52)) for i, g in enumerate(b))
P.add("06-base-led", "Base de madera para la luz", base(), "Base de 3 capas de 130×46 mm: la de abajo con salida de cable, la del medio hueca para una tira LED y la de arriba con la ranura para la placa (3,2 mm)")
P.guardar("01-luna-nubes.svg")

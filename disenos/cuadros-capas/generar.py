"""Cuadros por capas (efecto 3D): 6 piezas de 90x90 mm que se pegan una encima de otra, del fondo (1) al frente (6)."""
import sys, math, random, pathlib; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *; from _orn import *
S = 90; B = 6
P = Pack(pathlib.Path(__file__).parent, "Cuadros por capas", "Decoración",
         "Paisajes de 6 capas que dan efecto de profundidad",
         "Corta las 6 piezas en DM o contrachapado de 3 mm y pégalas en orden: 1 es el fondo y 6 el frente. Puedes pintar cada capa de un tono para más profundidad. El número va grabado en el borde, por detrás no se ve.")
def suelo(pts): return Polygon(pts + [(S + 5, S + 5), (-5, S + 5)])
def olas(base, amp, n, fase, sem):
    rnd = random.Random(sem); pts = [(x, base + amp * math.sin(2 * math.pi * n * x / S + fase) + amp * .35 * math.sin(2 * math.pi * n * 2.3 * x / S + sem)) for x in [i * S / 120 for i in range(121)]]
    return suelo([(-5, pts[0][1])] + pts + [(S + 5, pts[-1][1])])
def estrellas(sem, n=22, ymax=55, evita=None):
    rnd = random.Random(sem); g = []
    for _ in range(n):
        x, y = rnd.uniform(B + 3, S - B - 3), rnd.uniform(B + 3, ymax)
        if evita and evita.distance(Point(x, y)) < 3: continue
        g.append(estrella(x, y, rnd.uniform(.9, 1.8), .45, 4 if rnd.random() < .5 else 5) if rnd.random() < .35 else Point(x, y).buffer(rnd.uniform(.35, .7), 8))
    return unary_union(g)
def edificios(base, hmin, hmax, wmin, wmax, sem, ventanas=False):
    rnd = random.Random(sem); x = -3; g = []; huecos = []
    while x < S + 3:
        w = rnd.uniform(wmin, wmax); h = rnd.uniform(hmin, hmax); b = box(x, base - h, x + w, S + 5)
        if rnd.random() < .3: b = b.union(box(x + w * .4, base - h - rnd.uniform(3, 8), x + w * .5, base - h + 1))
        if rnd.random() < .25: b = b.union(Polygon([(x, base - h), (x + w, base - h), (x + w / 2, base - h - w * .45)]))
        g.append(b)
        if ventanas and w > 6:
            for yy in range(int(base - h + 3), int(base - 3), 4):
                for xx in range(int(x + 2), int(x + w - 2), 3):
                    if rnd.random() < .55: huecos.append(box(xx, yy, xx + 1.4, yy + 2))
        x += w - rnd.uniform(.3, 1.5)
    return unary_union(g).difference(unary_union(huecos)) if huecos else unary_union(g)
def pinos(xs, base, alto, ancho, sem):
    rnd = random.Random(sem)
    return unary_union([pino(x, base + rnd.uniform(-2, 2), alto * rnd.uniform(.75, 1.15), ancho * rnd.uniform(.8, 1.1)) for x in xs])
def corazon_ventana(): return corazon(S / 2, S / 2 + 3, 36)

def escena(fid, nombre, desc, fondo, capas, ventana=None):
    """fondo: relleno a grabar en la pieza 1; capas: 4 siluetas; ventana: forma del hueco del frente."""
    piezas = [(box(0, 0, S, S), fondo)]
    for sil in capas: piezas.append((capa_cuadro(S, S, sil, B), None))
    fr = box(0, 0, S, S).difference(ventana if ventana is not None else box(B + 2, B + 2, S - B - 2, S - B - 2))
    piezas.append((mayor(fr), None))
    body = ""
    for i, (pz, gr) in enumerate(piezas):
        ox, oy = (i % 3) * (S + 5), (i // 3) * (S + 5)
        body += cut(affinity.translate(pz, ox, oy))
        if gr is not None and not gr.is_empty: body += fill(affinity.translate(gr.intersection(box(B, B, S - B, S - B)), ox, oy))
        body += "".join(line(l) for l in numero(str(i + 1), ox + S - 3.5, oy + S - 4.6, 2.6))
    P.add(fid, nombre, body, desc)

# 1. Montañas y luna
luna = Point(63, 26).buffer(9, 64)
escena("01-montanas-luna", "Montañas y luna", "Cuadro de 6 capas: montañas, pinos y luna llena",
       unary_union([luna, estrellas(4, 26, 50, luna)]),
       [suelo(perfil(-5, S + 5, 52, 34, .55, 11)),
        suelo(perfil(-5, S + 5, 62, 26, .5, 23)),
        unary_union([suelo(perfil(-5, S + 5, 72, 14, .5, 5)), pinos([16, 24, 33, 62, 70, 78], 70, 24, 11, 2)]),
        unary_union([suelo([(-5, 82), (30, 78), (60, 81), (S + 5, 77)]), pinos([10, 19], 82, 56, 22, 7), pinos([80], 79, 48, 20, 9)])])
# 2. Bosque de pinos
sol = Point(30, 30).buffer(11, 64)
escena("02-bosque", "Bosque de pinos", "Cuadro de 6 capas: filas de pinos cada vez más cerca",
       unary_union([sol] + [LineString([(30 + 13.5 * math.cos(a), 30 + 13.5 * math.sin(a)), (30 + 18 * math.cos(a), 30 + 18 * math.sin(a))]).buffer(.6) for a in [i * math.pi / 8 for i in range(16)]]),
       [unary_union([suelo([(-5, 62), (S + 5, 60)]), pinos(range(5, 92, 8), 62, 24, 9, 1)]),
        unary_union([suelo([(-5, 70), (S + 5, 69)]), pinos(range(2, 92, 12), 70, 34, 13, 2)]),
        unary_union([suelo([(-5, 78), (S + 5, 77)]), pinos([6, 20, 35, 55, 70, 86], 78, 44, 17, 3)]),
        unary_union([suelo([(-5, 85), (40, 83), (S + 5, 85)]), pinos([11, 79], 85, 70, 27, 4)])])
# 3. Mar y velero
sol2 = Point(45, 40).buffer(14, 64)
velero = unary_union([Polygon([(48, 52.5), (48, 26), (62, 52.5)]), Polygon([(46, 52.5), (46, 32), (36, 52.5)]), Polygon([(34, 52), (64, 52), (60, 60), (38, 60)]), box(46.6, 24, 47.6, 55)])
escena("03-mar-velero", "Mar y velero", "Cuadro de 6 capas: sol, olas y un velero, con ventana redonda",
       unary_union([sol2] + [LineString([(10, y), (80, y)]).buffer(.35) for y in (58, 62)]).difference(box(0, 56, S, S)),
       [olas(56, 1.5, 3, 0, 1), unary_union([olas(64, 2, 2.5, 1, 2), affinity.translate(velero, 0, 6)]), olas(72, 2.6, 2, 2, 3), olas(80, 3.2, 1.6, 3.5, 4)],
       ventana=Point(S / 2, S / 2).buffer(S / 2 - B - 3, 96))
# 4. Corazón de bosque
escena("04-corazon-bosque", "Corazón de bosque", "Cuadro de 6 capas con ventana de corazón: luna, montañas y pinos",
       unary_union([Point(45, 30).buffer(8, 64), estrellas(8, 18, 48, Point(45, 30).buffer(8))]),
       [suelo(perfil(-5, S + 5, 54, 28, .55, 31)), unary_union([suelo(perfil(-5, S + 5, 66, 14, .5, 17)), pinos([20, 30, 60, 70], 66, 26, 10, 5)]),
        unary_union([suelo([(-5, 76), (S + 5, 74)]), pinos([16, 27, 63, 74], 76, 38, 14, 6)]), unary_union([suelo([(-5, 84), (S + 5, 84)]), pinos([24, 66], 84, 50, 19, 8)])],
       ventana=corazon_ventana())
# 5. Ciudad de noche
escena("05-ciudad", "Ciudad de noche", "Cuadro de 6 capas: edificios con ventanas iluminadas y luna",
       unary_union([Point(70, 22).buffer(7, 64).difference(Point(73, 20).buffer(6, 64)), estrellas(12, 20, 40)]),
       [edificios(52, 8, 30, 7, 13, 1), edificios(62, 6, 26, 8, 14, 2, True), edificios(72, 4, 20, 9, 16, 3, True), suelo([(-5, 82), (S + 5, 82)]).union(edificios(84, 2, 12, 12, 20, 4))])
# 6. Ciervo en el bosque (silueta propia sencilla)
def ciervo(x, y, s):
    cuerpo = Polygon([(0, 0), (10, -1), (14, -6), (16, -14), (18, -15), (19, -12), (17, -5), (16, 0), (15, 8), (14, 15), (12.6, 15), (13, 8), (6, 8), (4, 15), (2.6, 15), (2.5, 7), (-1, 6), (-2, 2)])
    cuernos = unary_union([LineString(p).buffer(.55, cap_style=1) for p in ([(17, -14), (15, -20), (13, -23)], [(15.5, -18), (12, -19)], [(18, -14), (20, -20), (23, -22)], [(19.5, -18), (22.5, -17)])])
    return affinity.translate(affinity.scale(unary_union([cuerpo, cuernos]), s, s, origin=(0, 0)), x, y)
escena("06-ciervo", "Ciervo en el bosque", "Cuadro de 6 capas: un ciervo entre pinos bajo la luna",
       unary_union([Point(28, 26).buffer(9, 64), estrellas(21, 20, 46, Point(28, 26).buffer(9))]),
       [suelo(perfil(-5, S + 5, 56, 26, .55, 41)), unary_union([suelo([(-5, 68), (S + 5, 67)]), pinos(range(5, 92, 11), 68, 28, 11, 11)]),
        unary_union([suelo([(-5, 78), (S + 5, 77)]), ciervo(36, 61.5, 1.15), pinos([10, 82], 78, 44, 17, 12)]), unary_union([suelo([(-5, 86), (S + 5, 85)]), pinos([6, 86], 86, 64, 24, 13)])])
P.guardar("01-montanas-luna.svg")

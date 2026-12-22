"""Puzles y juegos: tres en raya, tangram, puzle de piezas, laberinto y rompecabezas."""
import sys, pathlib, math, random; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Puzles y juegos", "Figuras para montar",
          "Tres en raya, tangram, puzle de piezas y laberintos", "En DM o contrachapado de 3 mm.")

# 1. Tres en raya: tablero con cuadrícula grabada + 5 X y 5 O
tab = rrect(0, 0, 110, 110, 6)
body = cut(tab) + line([(40, 10), (40, 100)]) + line([(70, 10), (70, 100)]) + line([(10, 40), (100, 40)]) + line([(10, 70), (100, 70)])
for i in range(5):
    x = 120 + (i % 3) * 34; y = 4 + (i // 3) * 34
    xg = unary_union([LineString([(x, y), (x + 24, y + 24)]).buffer(3.5, cap_style=2), LineString([(x + 24, y), (x, y + 24)]).buffer(3.5, cap_style=2)]).buffer(1, 8).buffer(-1, 8)
    body += cut(xg)
    cx, cy = 132 + (i % 3) * 34, 84 + (i // 3) * 30
    body += cut(Point(cx, cy).buffer(12, 64).difference(Point(cx, cy).buffer(6.5, 48)))
pk.add("01-tres-en-raya", "Tres en raya", body, "Tres en raya: tablero de 11 cm con 5 cruces y 5 círculos")

# 2. Tangram clásico de 7 piezas (cuadrado de 100 mm) con marco
L = 100
piezas = [Polygon([(0, 0), (L, 0), (L / 2, L / 2)]), Polygon([(0, 0), (L / 2, L / 2), (0, L)]),
          Polygon([(L, 0), (L, L / 2), (3 * L / 4, 3 * L / 4), (3 * L / 4, L / 4)]),
          Polygon([(3 * L / 4, L / 4), (3 * L / 4, 3 * L / 4), (L / 2, L / 2)]),
          Polygon([(L / 2, L / 2), (3 * L / 4, 3 * L / 4), (L / 2, L), (L / 4, 3 * L / 4)]),
          Polygon([(L / 4, 3 * L / 4), (L / 2, L), (0, L)]), Polygon([(L, L / 2), (L, L), (L / 2, L)])]
body = "".join(cut(affinity.translate(p, L + 26, 8)) for p in piezas)
body += cut(rrect(0, 0, L + 16, L + 16, 5).difference(box(7.5, 7.5, L + 8.5, L + 8.5)))
pk.add("02-tangram", "Tangram", body, "Tangram de 7 piezas (10 cm) y su marco para guardarlo")

# 3. Puzle de piezas 4x3 con pestañas clásicas (150x100)
def borde_pieza(p0, p1, sign):
    """Lado con pestaña redondeada entre p0 y p1; sign = +1/-1 hacia un lado u otro, 0 recto."""
    (x0, y0), (x1, y1) = p0, p1
    if sign == 0: return [p0, p1]
    dx, dy = x1 - x0, y1 - y0; Ln = math.hypot(dx, dy); ux, uy = dx / Ln, dy / Ln; nx, ny = -uy * sign, ux * sign
    pts = []
    prof = [(0, 0), (.35, 0), (.37, .05), (.34, .14), (.33, .22), (.38, .30), (.5, .32), (.62, .30), (.67, .22), (.66, .14), (.63, .05), (.65, 0), (1, 0)]
    for t, h in prof: pts.append((x0 + dx * t + nx * h * Ln, y0 + dy * t + ny * h * Ln))
    return pts
random.seed(7); C, Rw, cw, ch = 4, 3, 37.5, 33.3
hs = {(i, j): random.choice((-1, 1)) for i in range(C) for j in range(Rw)}
vs = {(i, j): random.choice((-1, 1)) for i in range(C) for j in range(Rw)}
body = cut(rrect(0, 0, C * cw, Rw * ch, 3))
for j in range(1, Rw):
    pts = []
    for i in range(C): pts += borde_pieza((i * cw, j * ch), ((i + 1) * cw, j * ch), hs[(i, j)])
    body += line(pts).replace('stroke="#0000ff"', 'stroke="#ff0000"')
for i in range(1, C):
    pts = []
    for j in range(Rw): pts += borde_pieza((i * cw, j * ch), (i * cw, (j + 1) * ch), vs[(i, j)])
    body += line(pts).replace('stroke="#0000ff"', 'stroke="#ff0000"')
pk.add("03-puzle-12-piezas", "Puzle de 12 piezas", body, "Puzle de 12 piezas (15x10 cm). Graba antes una foto encima con la misma medida y luego corta")

# 4. Laberinto grabado (para recorrer con el dedo o un lápiz), 120x120 con agujero para colgar
def laberinto(n, celda, x0, y0, seed):
    random.seed(seed); vis = set(); paredes = set()
    for i in range(n):
        for j in range(n): paredes |= {("h", i, j), ("v", i, j)}
    stack = [(0, 0)]; vis.add((0, 0))
    while stack:
        i, j = stack[-1]; nb = [(i + di, j + dj) for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= i + di < n and 0 <= j + dj < n and (i + di, j + dj) not in vis]
        if not nb: stack.pop(); continue
        a, b = random.choice(nb)
        if a != i: paredes.discard(("v", max(i, a), j))
        else: paredes.discard(("h", i, max(j, b)))
        vis.add((a, b)); stack.append((a, b))
    out = []
    for k, i, j in paredes:
        if k == "v" and i > 0: out.append([(x0 + i * celda, y0 + j * celda), (x0 + i * celda, y0 + (j + 1) * celda)])
        if k == "h" and j > 0: out.append([(x0 + i * celda, y0 + j * celda), (x0 + (i + 1) * celda, y0 + j * celda)])
    return out
n, ce = 12, 8.5; x0 = y0 = 9
paredes = laberinto(n, ce, x0, y0, 3)
marco = unary_union([LineString(p).buffer(1.1, cap_style=2) for p in paredes] +
                    [LineString([(x0 + ce, y0), (x0 + n * ce, y0), (x0 + n * ce, y0 + (n - 1) * ce)]).buffer(1.1, cap_style=2),
                     LineString([(x0 + (n - 1) * ce, y0 + n * ce), (x0, y0 + n * ce), (x0, y0 + ce)]).buffer(1.1, cap_style=2)])
body = cut(rrect(0, 0, n * ce + 18, n * ce + 18, 6)) + fill(marco)
body += fill(estrella(x0 + ce / 2, y0 - 4.5, 3, 1.3)) + fill(corazon(x0 + (n - .5) * ce, y0 + n * ce + 4.5, 3))
pk.add("04-laberinto", "Laberinto", body, "Laberinto grabado de 12x12 casillas: de la estrella al corazón (12 cm)")

pk.guardar("04-laberinto.svg")

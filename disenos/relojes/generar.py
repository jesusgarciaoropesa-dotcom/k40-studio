import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Relojes", "Cosas útiles", "Esferas de reloj de pared para mecanismo de cuarzo",
          "Agujero central de 8 mm: comprueba que coincide con el eje de tu mecanismo antes de cortar.")
R = 90
def base(cx, cy, r=R): return Point(cx, cy).buffer(r, 180).difference(agujero(cx, cy, 8))
# 1. Clásico con números
cx = cy = R; body = cut(base(cx, cy)) + line(list(Point(cx, cy).buffer(R - 5, 180).exterior.coords))
for h in range(1, 13):
    a = math.radians(h * 30 - 90); tx, ty = cx + (R - 20) * math.cos(a), cy + (R - 20) * math.sin(a)
    body += fill(texto(str(h), "playfair", tx, ty + 6, 12))
for m in range(60):
    a = math.radians(m * 6); r1_, r2_ = R - 9, R - (12 if m % 5 == 0 else 10)
    body += line([(cx + r1_ * math.cos(a), cy + r1_ * math.sin(a)), (cx + r2_ * math.cos(a), cy + r2_ * math.sin(a))])
pk.add("01-reloj-clasico", "Reloj clásico", body, "Reloj de 18 cm con números y minutos grabados")
# 2. Minimalista con rayas (sin números)
body = cut(base(cx, cy))
for h in range(12):
    a = math.radians(h * 30); L = 22 if h % 3 == 0 else 12
    body += fill(LineString([(cx + (R - 8) * math.cos(a), cy + (R - 8) * math.sin(a)), (cx + (R - 8 - L) * math.cos(a), cy + (R - 8 - L) * math.sin(a))]).buffer(2.2 if h % 3 == 0 else 1.4, cap_style=2))
pk.add("02-reloj-minimalista", "Reloj minimalista", body, "Reloj de 18 cm con rayas grabadas, sin números")
# 3. Calado con números romanos (las horas cortadas)
rom = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"]
g = base(cx, cy).difference(Point(cx, cy).buffer(R - 30, 160).difference(Point(cx, cy).buffer(18, 80)))
spokes = unary_union([LineString([(cx, cy), (cx + R * math.cos(math.radians(k * 90 + 45)), cy + R * math.sin(math.radians(k * 90 + 45)))]).buffer(3) for k in range(4)])
g = unary_union([g, spokes.intersection(Point(cx, cy).buffer(R - 25, 160))]).difference(agujero(cx, cy, 8))
body = cut(biggest(g))
for h, t in enumerate(rom):
    a = math.radians(h * 30 - 90); tx, ty = cx + (R - 15) * math.cos(a), cy + (R - 15) * math.sin(a)
    body += fill(affinity.rotate(texto(t, "cinzel", tx, ty + 4, 8), h * 30, origin=(tx, ty)))
pk.add("03-reloj-romano", "Reloj romano calado", body, "Reloj de 18 cm con aro de números romanos y centro calado")
pk.guardar("01-reloj-clasico.svg")

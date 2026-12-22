import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Casa y cocina", "Cosas útiles", "Soporte de móvil, posavasos con caja, colgador de llaves y etiquetas")

# 1. Soporte de móvil o tablet: dos perfiles + travesaño (ranuras cruzadas)
def perfil(x0):
    g = Polygon([(x0, 70), (x0 + 80, 70), (x0 + 80, 56), (x0 + 34, 56), (x0 + 52, 6), (x0 + 44, 2), (x0 + 24, 56), (x0 + 14, 56), (x0 + 12, 44), (x0 + 4, 44), (x0 + 4, 56), (x0, 58)])
    return g.buffer(1.5, 8).buffer(-1.5, 8)
p1, p2 = perfil(0), perfil(90)
trav = rrect(180, 46, 290, 70, 3)
pk.add_fig("01-soporte-movil", "Soporte de móvil o tablet", [
    (p1, [slot(60, 70, -90, 7)], []), (p2, [slot(150, 70, -90, 7)], []),
    (trav, [slot(200, 46, 90, 17), slot(270, 46, 90, 17)], [])],
    "Soporte para móvil o tablet: dos perfiles y un travesaño que se encajan (inclinación de unos 70°)",
    "Encaja el travesaño por debajo en los dos perfiles; el móvil se apoya en el gancho delantero.",
    montaje=[M_id(), M_raw([], [60 - 150, 0, -70]), M_cruce(60, 70, 200, 70)])

# 2. Posavasos hexagonales (4) y su soporte con mortajas
body_hex = []
def hexa(cx, cy, r): return Polygon([(cx + r * math.cos(math.radians(30 + 60 * k)), cy + r * math.sin(math.radians(30 + 60 * k))) for k in range(6)])
piezas = []
for k in range(4):
    cx, cy = 42 + (k % 2) * 84, 46 + (k // 2) * 94
    h = hexa(cx, cy, 45).buffer(2, 8).buffer(-2, 8)
    piezas.append((h, [], [list(hexa(cx, cy, 39).exterior.coords)]))
base = rrect(180, 0, 280, 60, 4)
def pared(x0, y0):
    return unary_union([Polygon([(x0, y0), (x0 + 60, y0), (x0 + 54, y0 + 30), (x0 + 6, y0 + 30)]).buffer(2, 8).buffer(-2, 8), box(x0 + 10, y0 + 29, x0 + 50, y0 + 35)])
lat1 = pared(200, 72); lat2 = pared(200, 116)
pk.add_fig("02-posavasos-con-caja", "Posavasos con soporte", piezas + [
    (base, [mortaja(189, 30, 90, 40.6), mortaja(271, 30, 90, 40.6)], []),
    (lat1, [], []), (lat2, [], [])],
    "4 posavasos hexagonales de 9 cm y un soporte para guardarlos de pie",
    "Las dos paredes se meten en los agujeros de la base por su pestaña; los posavasos se apilan entre ellas.",
    montaje=[M_raw([["x", -90]], [230 - (42 + (k % 2) * 84), 0, 30 - (46 + (k // 2) * 94)], [0, k + 1.5, 0]) for k in range(4)] + [M_base(), M_pie(189, 30, 90, 230, 107), M_pie(271, 30, 90, 230, 151)])

# 3. Colgador de llaves con 4 ganchos (mortajas)
placa = rrect(0, 0, 180, 70, 8).difference(agujero(12, 12, 4.5)).difference(agujero(168, 12, 4.5))
ms = [mortaja(30 + 40 * k, 48, 90, 15) for k in range(4)]
ganchos = []
for k in range(4):
    x = 200 + k * 40
    g = unary_union([box(x, 3, x + 6, 17.6), Polygon([(x + 6, 0), (x + 12, 0), (x + 12, 12), (x + 26, 12), (x + 26, 4), (x + 32, 4), (x + 32, 20), (x + 6, 20)])])
    ganchos.append((g.buffer(.8, 8).buffer(-.8, 8), [], []))
pk.add_fig("03-colgador-llaves", "Colgador de llaves", [(placa, ms, [[(40, 24), (140, 24)]])] + ganchos,
           "Colgador de llaves de 18 cm con 4 ganchos que se encajan; escribe el texto sobre la línea",
           "Mete cada gancho por su agujero desde delante; si queda flojo, una gota de cola.")

# 4. Etiquetas redondas para botes (12) con línea para el nombre
body = ""
for k in range(12):
    cx, cy = 22 + (k % 4) * 44, 22 + (k // 4) * 44
    body += cut(Point(cx, cy).buffer(20, 80)) + line(list(Point(cx, cy).buffer(17, 80).exterior.coords)) + line([(cx - 12, cy + 3), (cx + 12, cy + 3)])
pk.add("04-etiquetas-botes", "Etiquetas para botes", body, "12 etiquetas redondas de 4 cm para botes de especias o conservas; escribe el nombre en K40 Studio")
pk.guardar("02-posavasos-con-caja.svg")

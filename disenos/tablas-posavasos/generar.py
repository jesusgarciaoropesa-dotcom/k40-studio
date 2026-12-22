"""Diseños para grabar en tablas de cortar, bandejas y posavasos (comprados o cortados). Casi todo es grabado; el contorno es solo de referencia."""
import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Tablas y posavasos", "Fiestas y regalos", "Grabados para tablas de cortar, bandejas y juegos de posavasos",
          "En los grabados para tablas compradas, borra el contorno rojo antes de empezar (o apaga la capa de corte) y coloca el diseño sobre la tabla con «Marco».")
def rama(cx, cy, L, ang, n=6, lado=1):
    """Rama de olivo: tallo + hojas alternas."""
    out = [LineString([(cx, cy), (cx + L * math.cos(ang), cy + L * math.sin(ang))]).buffer(.6)]
    for i in range(1, n + 1):
        t = i / (n + 1); px, py = cx + L * t * math.cos(ang), cy + L * t * math.sin(ang)
        for s in (-1, 1):
            a = ang + s * math.radians(40); hl = L * .22
            leaf = Polygon([(0, 0), (hl * .4, -hl * .18), (hl, 0), (hl * .4, hl * .18)])
            out.append(affinity.translate(affinity.rotate(leaf, math.degrees(a), origin=(0, 0)), px, py))
    return unary_union(out)
# 1. Tabla redonda: corona de olivo + línea para nombre
R = 120
def corona(cx, cy, r):
    """Corona de laurel: dos ramas que suben por los lados desde abajo."""
    parts = []
    for side in (-1, 1):
        angs = [math.radians(90 + side * d) for d in range(15, 160, 3)]
        pts = [(cx + r * math.cos(a), cy + r * math.sin(a)) for a in angs]
        parts.append(LineString(pts).buffer(.7))
        for i, a in enumerate(angs[2::4]):
            px, py = cx + r * math.cos(a), cy + r * math.sin(a); tang = a + side * math.pi / 2
            for s2 in (-1, 1):
                aa = tang + s2 * math.radians(35) * side; hl = 11
                leaf = Polygon([(0, 0), (hl * .4, -hl * .2), (hl, 0), (hl * .4, hl * .2)])
                parts.append(affinity.translate(affinity.rotate(leaf, math.degrees(aa), origin=(0, 0)), px, py))
    return unary_union(parts)
cor = corona(R, R, 82)
pk.add("01-tabla-redonda-olivo", "Tabla redonda · olivo", line(list(Point(R, R).buffer(R - 2, 180).exterior.coords)).replace("#0000ff", "#ff0000") + fill(cor) + fill(texto("Cocina de", "dancing", R, R - 6, 12)) + line([(R - 55, R + 20), (R + 55, R + 20)]),
       "Grabado para tabla redonda de 24 cm: ramas de olivo y «Cocina de» con línea para el nombre")
# 2. Tabla rectangular: marco con esquinas y receta/frase
body = line(list(rrect(0, 0, 280, 180, 12).exterior.coords)).replace("#0000ff", "#ff0000") + line(list(rrect(14, 14, 266, 166, 6).exterior.coords)) + line(list(rrect(19, 19, 261, 161, 4).exterior.coords))
body += fill(texto("Hecho con amor", "greatvibes", 140, 85, 22)) + fill(rama(80, 120, 50, 0, 6)) + fill(rama(200, 120, 50, math.pi, 6))
pk.add("02-tabla-rectangular", "Tabla rectangular · frase", body, "Grabado para tabla rectangular de 28x18 cm con doble marco, «Hecho con amor» y ramitas")
# 3. Bandeja: «Buenos días» con taza
taza = unary_union([rrect(0, 0, 30, 34, 4), Point(30, 16).buffer(9, 40).difference(Point(30, 16).buffer(5, 40))]).difference(box(-1, -1, 31, 4))
humo = [LineString([(8 + k * 7 + 2 * math.sin(y / 3), -2 - y) for y in range(0, 12)]).buffer(.7) for k in range(3)]
body = line(list(rrect(0, 0, 260, 160, 10).exterior.coords)).replace("#0000ff", "#ff0000") + fill(texto("Buenos días", "dancing", 130, 70, 20)) + fill(affinity.translate(unary_union([taza] + humo), 115, 95))
pk.add("03-bandeja-buenos-dias", "Bandeja «Buenos días»", body, "Grabado para bandeja de 26x16 cm: «Buenos días» y una taza")
# 4-6. Juegos de posavasos de 9 cm (4 por hoja), cortados y grabados
def juego(fid, nombre, deco_fn, titulo, redondo=True):
    body = ""
    for k in range(4):
        cx, cy = 48 + (k % 2) * 100, 48 + (k // 2) * 100
        body += cut(Point(cx, cy).buffer(45, 160) if redondo else rrect(cx - 45, cy - 45, cx + 45, cy + 45, 8)) + deco_fn(cx, cy, k)
    pk.add(fid, nombre, body, titulo)
def mandala(cx, cy, k):
    g = unary_union([affinity.rotate(Polygon([(cx, cy - 8), (cx + 6, cy - 22), (cx, cy - 38), (cx - 6, cy - 22)]), a, origin=(cx, cy)) for a in range(0, 360, 30)])
    g = g.difference(unary_union([affinity.rotate(Polygon([(cx, cy - 14), (cx + 2.5, cy - 22), (cx, cy - 32), (cx - 2.5, cy - 22)]), a, origin=(cx, cy)) for a in range(0, 360, 30)]))
    return fill(g) + line(list(Point(cx, cy).buffer(41, 120).exterior.coords)) + fill(Point(cx, cy).buffer(5, 40))
juego("04-posavasos-mandala", "Posavasos mandala", mandala, "4 posavasos de 9 cm con mandala grabado")
def inicial(cx, cy, k):
    return line(list(Point(cx, cy).buffer(40, 120).exterior.coords)) + line(list(Point(cx, cy).buffer(37, 120).exterior.coords)) + fill(texto("ABCD"[k], "playfair", cx, cy + 14, 30))
juego("05-posavasos-iniciales", "Posavasos con inicial", inicial, "4 posavasos de 9 cm con una inicial grande (cámbiala con el texto si quieres otras letras)")
def geom(cx, cy, k):
    out = ""
    for i in range(-9, 10):
        if k % 2 == 0: out += lclip([(cx - 45, cy + i * 9), (cx + 45, cy + i * 9 + 20)], rrect(cx - 39, cy - 39, cx + 39, cy + 39, 5))
        else: out += line(list(rrect(cx - 4 * abs(i) - 4, cy - 4 * abs(i) - 4, cx + 4 * abs(i) + 4, cy + 4 * abs(i) + 4, 1).exterior.coords)) if 0 < i < 5 else ""
    return out
juego("06-posavasos-geometricos", "Posavasos geométricos", geom, "4 posavasos cuadrados de 9 cm con rayas y cuadrados grabados", redondo=False)
pk.guardar("04-posavasos-mandala.svg")

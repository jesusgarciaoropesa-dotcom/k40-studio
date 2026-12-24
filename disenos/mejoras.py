"""Diseños más elaborados añadidos a los packs que ya había (archivos que empiezan por «x»). Se puede repetir."""
import sys, math, pathlib, random; sys.path.insert(0, str(pathlib.Path(__file__).parent))
from _lib import *; from _orn import *
D = pathlib.Path(__file__).parent
def colgador(g, cx, top, r=2, tab=6.5):
    t = Point(cx, top + 2).buffer(tab, 48); g = g.union(t)
    g = g.union(t.buffer(3, 32).intersection(Polygon(mayor(g).exterior)))
    return g.difference(Point(cx, top - .5).buffer(r, 32))
def calado(forma, dibujo, margen=3):
    hue = forma.buffer(-margen, 16).difference(dibujo)
    return mayor(forma.difference(unary_union([p for p in getattr(hue, "geoms", [hue]) if p.area > 1.5])))
def arbol_sil(cx, top, H, W):
    t = [Polygon([(cx, top + H * a), (cx + W * w / 2, top + H * b), (cx - W * w / 2, top + H * b)]) for a, b, w in ((0, .38, .45), (.2, .62, .72), (.42, .88, 1))]
    return unary_union(t + [box(cx - W * .08, top + H * .86, cx + W * .08, top + H)])

# ----------------------------------------------------------------- Navidad
pk = ampliar(D / "navidad")
b = Point(40, 44).buffer(36, 128)
pk.add("x01-bola-mandala", "Bola con mandala", cut(colgador(b, 40, 6)) + fill(roseton(40, 44, 27, 4, 10)) + lines_of(Point(40, 44).buffer(33, 128)), "Bola de 72 mm con mandala de pétalos grabado")
cf = copo_fractal(45, 47, 40, 2.4, 3).union(Point(45, 47).buffer(6, 32))
pk.add("x02-copo-fractal", "Copo de ramas", cut(colgador(cf, 45, 5, 1.8, 5)), "Copo de nieve calado con ramas en tres niveles, 80 mm")
ar = arbol_sil(40, 6, 84, 70)
ar = encaje(ar, 3, 1.2, 5.5, 31).union(estrella(40, 8, 8, 3.5)).difference(Point(40, 8).buffer(1.6, 16))
pk.add("x03-arbol-encaje", "Árbol de encaje", cut(ar), "Árbol de Navidad calado como un encaje, con estrella y agujero para colgar")
pl = Point(60, 60).buffer(58, 128)
pk.add("x04-corona-feliz-navidad", "Corona «Feliz Navidad»", cut(pl.difference(Point(60, 6).buffer(2, 24))) + fill(corona_hojas(60, 62, 44, 14, 9, 4.2, 70)) + fill(texto("Feliz", "greatvibes", 60, 58, 13)) + fill(texto("Navidad", "greatvibes", 60, 78, 13)) + fill(estrella(60, 22, 6, 2.6)),
       "Placa redonda de 116 mm con corona de laurel y «Feliz Navidad»")
fb = festoneado(Point(40, 44).buffer(34, 96), 3)
pk.add("x05-bola-festoneada", "Bola festoneada para nombre", cut(colgador(fb, 40, 7)) + fill(unary_union([copo_fractal(x, 26, 6, .9, 2) for x in (26, 40, 54)])) + fill(unary_union([copo_fractal(x, 64, 5, .8, 2) for x in (30, 50)])),
       "Bola con borde de ondas, copos grabados y el nombre (tócalo para cambiarlo)", textos=[(40, 46, 14, "Lucía", "greatvibes", 54)])
# árbol 3D de encaje: dos piezas cruzadas
H, W = 140, 100
def arbol3d(cx, slot_top):
    g = arbol_sil(cx, 0, H, W)
    lace = encaje(g, 3.2, 1.3, 7, 40 + int(slot_top))
    fran = box(cx - 4, 0, cx + 4, H)          # macizo donde va la ranura
    return lace.union(fran.intersection(g))
a1 = arbol3d(W / 2, 0); a2 = arbol3d(W * 1.5 + 10, 1)
m = H / 2
pk.add_fig("x06-arbol-3d-encaje", "Árbol 3D de encaje", [(a1, [slot(W / 2, H, -90, H - m)], []), (a2, [slot(W * 1.5 + 10, 0, 90, m)], [])],
           "Árbol de 14 cm de dos piezas caladas que se cruzan y se tienen de pie", montaje=[M_id(), M_cruce(W / 2, H, W * 1.5 + 10, H)])
pk.guardar("x04-corona-feliz-navidad.svg")

# ----------------------------------------------------------------- Navidad 2
pk = ampliar(D / "navidad-2")
cam = unary_union([Polygon([(30, 15), (50, 15), (58, 60), (70, 72), (10, 72), (22, 60)]).buffer(3, 16), Point(40, 76).buffer(6, 32)])
pk.add("x01-campana-encaje", "Campana de encaje", cut(colgador(encaje(cam, 3, 1.2, 5.5, 3), 40, 11)), "Campana calada para colgar")
reno = unary_union([Point(40, 50).buffer(18, 64), Polygon([(28, 58), (52, 58), (40, 78)]).buffer(4, 16)])
cuer = unary_union([rama([(30, 38), (24, 26), (16, 14)], 2.4, 3, 8, 4, 50, puntas=True), rama([(50, 38), (56, 26), (64, 14)], 2.4, 3, 8, 4, 50, puntas=True)])
rn = reno.union(cuer).difference(Point(33, 48).buffer(2.4, 16)).difference(Point(47, 48).buffer(2.4, 16))
pk.add("x02-reno", "Cabeza de reno", cut(rn) + fill(Point(40, 72).buffer(4, 32)) + lines_of(Point(40, 63).buffer(5, 32).difference(box(0, 0, 80, 63))), "Cabeza de reno con cuernos de ramas y nariz grabada")
cal = rrect(0, 0, 200, 140, 8); body = cut(cal)
for i in range(24):
    x, y = 12 + (i % 6) * 31, 12 + (i // 6) * 30
    body += lines_of(rrect(x, y, x + 25, y + 24, 3)) + "".join(line(l) for l in numero(str(i + 1), x + 12.5, y + 8, 7))
pk.add("x03-calendario-adviento", "Calendario de adviento", body, "Tablero de 200×140 mm con 24 casillas numeradas (para pegar sobres o cajitas)")
pk.guardar()

# ----------------------------------------------------------------- San Valentín
pk = ampliar(D / "san-valentin")
h = corazon(40, 42, 38)
pk.add("x01-corazon-mandala", "Corazón con mandala", cut(colgador(h, 40, 22, 2, 7.5)) + fill(roseton(40, 43, 13, 3, 10)) + lines_of(h.buffer(-3)), "Corazón con mandala grabado y borde fino")
hr = unary_union([rama(bezier((14, 64), (8, 30), (40, 14)), 1, 8, 8, 3.6), rama(bezier((66, 64), (72, 30), (40, 14)), 1, 8, 8, 3.6)])
pk.add("x02-corazon-ramas", "Corazón de ramas", cut(calado(h, hr.union(h.difference(h.buffer(-2.5))), 0).difference(Point(40, 26).buffer(1.6, 16))), "Corazón calado hecho de dos ramas con hojas")
hc = unary_union([affinity.rotate(corazon(40 + 31 * math.cos(2 * math.pi * i / 9), 40 + 31 * math.sin(2 * math.pi * i / 9), 11), math.degrees(2 * math.pi * i / 9) + 90, origin=(40 + 31 * math.cos(2 * math.pi * i / 9), 40 + 31 * math.sin(2 * math.pi * i / 9))) for i in range(9)] + [Point(40, 40).buffer(27, 96).difference(Point(40, 40).buffer(24.5, 96))])
pk.add("x03-corona-corazones", "Corona de corazones", cut(hc), "Corona de 9 corazones unidos, 90 mm")
pk.guardar()

# ----------------------------------------------------------------- Cumpleaños
pk = ampliar(D / "cumpleanos")
def topper(txt, fuente, alto, extra=None):
    t = texto(txt, fuente, 0, 0, alto).buffer(.3, 8); x0, y0, x1, y1 = t.bounds
    g = t.union(rrect(x0 + 2, -.5, x1 - 2, 2.2, 1))
    if extra is not None: g = g.union(extra)
    for x in (x0 + (x1 - x0) * .25, x0 + (x1 - x0) * .75): g = g.union(Polygon([(x - 2.5, 1), (x + 2.5, 1), (x + 2.5, 60), (x, 66), (x - 2.5, 60)]))
    return mayor(g)
e = unary_union([estrella(x, y, r, r * .45) for x, y, r in ((-30, -34, 6), (30, -36, 6), (0, -42, 7))] + [LineString([(x, y + r * .4), (x * .9, -6)]).buffer(.9) for x, y, r in ((-30, -34, 6), (30, -36, 6), (0, -42, 7))])
pk.add("x01-topper-estrellas", "Topper «Feliz cumpleaños» con estrellas", cut(topper("Cumpleaños", "allura", 22, e)), "Topper para tarta con estrellas sobre la palabra")
gl = unary_union([Point(30, 30).buffer(24, 64), Polygon([(26, 53), (34, 53), (30, 58)]), LineString(bezier((30, 58), (22, 75), (34, 95))).buffer(.9)])
pk.add("x02-globo-encaje", "Globo de encaje", cut(encaje(Point(30, 30).buffer(24, 64), 2.6, 1.1, 5, 5).union(gl.difference(Point(30, 30).buffer(24, 64)))), "Globo calado con cuerda, 95 mm (para colgar o pegar a un palito)")
pk.guardar()

# ----------------------------------------------------------------- Bodas y comuniones
pk = ampliar(D / "bodas-comuniones")
cor = corona_hojas(0, -28, 22, 12, 7, 3.2, 60)
pk.add("x01-topper-corona", "Topper con corona de laurel", cut(topper("Mr & Mrs", "greatvibes", 20, cor.buffer(.4))), "Topper de boda con corona de laurel encima")
ms = rrect(0, 0, 90, 50, 6)
pk.add("x02-marcasitios-rama", "Marcasitios con rama", cut(ms) + fill(rama(bezier((10, 40), (30, 30), (80, 38)), .8, 7, 6, 2.8)) + lines_of(rrect(3, 3, 87, 47, 4)), "Tarjeta de 90×50 mm con rama grabada y el nombre del invitado", textos=[(45, 22, 14, "Nombre", "greatvibes", 72)])
pk.add("x03-monograma", "Corona para iniciales", cut(Point(50, 50).buffer(48, 128).difference(Point(50, 5).buffer(1.8, 24))) + fill(corona_hojas(50, 52, 37, 13, 7.5, 3.4, 40)) + fill(texto("&", "greatvibes", 50, 60, 16)), "Placa de 96 mm con corona, «&» y las dos iniciales", textos=[(31, 54, 26, "A", "greatvibes", 22), (69, 54, 26, "B", "greatvibes", 22)])
pk.guardar()

# ----------------------------------------------------------------- Halloween
pk = ampliar(D / "halloween-pascua")
web = [Point(50, 50).buffer(46, 8)]
bars = []
for i in range(8):
    a = math.pi * i / 4; bars.append(LineString([(50, 50), (50 + 48 * math.cos(a), 50 + 48 * math.sin(a))]).buffer(.8))
for k, r in enumerate((10, 18, 27, 37, 46)):
    pts = []
    for i in range(8):
        a0, a1 = math.pi * i / 4, math.pi * (i + 1) / 4
        p0 = (50 + r * math.cos(a0), 50 + r * math.sin(a0)); p1 = (50 + r * math.cos(a1), 50 + r * math.sin(a1)); mid = (50 + r * .86 * math.cos((a0 + a1) / 2), 50 + r * .86 * math.sin((a0 + a1) / 2))
        pts += bezier(p0, mid, p1, 10)
    bars.append(LineString(pts).buffer(.8 if r < 46 else 1.6))
arana = unary_union([Point(68, 74).buffer(4, 24), Point(68, 68).buffer(2.6, 24)] + [LineString([(68, 74), (68 + s * 8, 74 + d)]).buffer(.6) for s in (-1, 1) for d in (-6, -2, 2, 6)] + [LineString([(68, 65.4), (68, 60)]).buffer(.4)])
pk.add("x01-telarana", "Telaraña con araña", cut(colgador(unary_union(bars + [arana]), 50, 6)), "Telaraña calada de 96 mm con una araña colgando")
cab = unary_union([Point(40, 45).buffer(30, 64).union(Point(25, 47).buffer(20, 48)).union(Point(55, 47).buffer(20, 48)), box(37, 10, 43, 20)])
pk.add("x02-calabaza-encaje", "Calabaza de encaje", cut(encaje(cab, 3, 1.2, 5.5, 8).union(box(37, 8, 43, 20))), "Calabaza calada con encaje, 85 mm")
hv = Point(30, 40).buffer(26, 64); hv = affinity.scale(hv, .8, 1.05)
pk.add("x03-huevo-mandala", "Huevo con mandala", cut(colgador(hv, 30, 13)) + fill(roseton(30, 41, 16, 3, 8)), "Huevo de Pascua con mandala grabado")
pk.guardar()

# ----------------------------------------------------------------- Mascotas
pk = ampliar(D / "mascotas")
pata = unary_union([Point(0, 4).buffer(5, 32)] + [Point(x, y).buffer(2.2, 24) for x, y in ((-6, -3), (-2, -6.5), (2, -6.5), (6, -3))])
ch = festoneado(Point(18, 18).buffer(16, 64), 2)
pk.add("x01-chapa-festoneada", "Chapa festoneada", cut(colgador(ch, 18, 1, 1.6, 4)) + fill(affinity.translate(affinity.scale(pata, .5, .5, origin=(0, 0)), 18, 18)) + lines_of(Point(18, 18).buffer(12.5, 64)), "Chapa de 36 mm con borde de ondas y huella; nombre o teléfono por detrás con Texto")
sg = rrect(0, 0, 180, 60, 8); hu = unary_union([affinity.translate(affinity.rotate(affinity.scale(pata, .6, .6, origin=(0, 0)), 90, origin=(0, 0)), x, 24 if i % 2 else 36) for i, x in enumerate(range(18, 168, 17))])
pk.add("x02-camino-huellas", "Cartel con huellas", cut(sg.difference(Point(10, 8).buffer(2, 24)).difference(Point(170, 8).buffer(2, 24))) + fill(hu) + lines_of(rrect(4, 4, 176, 56, 6)), "Cartel de 180×60 mm con un camino de huellas grabado")
pk.guardar()

# ----------------------------------------------------------------- Colgadores de puerta
pk = ampliar(D / "colgadores-puerta")
base = rrect(0, 0, 90, 230, 10).difference(Point(45, 32).buffer(17, 64)).difference(box(42, 0, 48, 20))
flor = unary_union([roseton(45, 120, 22, 3, 10), rama(bezier((20, 190), (40, 160), (45, 145)), 1, 6, 8, 3.6), rama(bezier((70, 190), (50, 165), (45, 145)), 1, 6, 8, 3.6)])
pk.add("x01-colgador-flor", "Colgador con mandala", cut(base) + fill(flor) + lines_of(rrect(5, 58, 85, 225, 7)), "Colgador de puerta con mandala y ramas; añade un texto debajo si quieres")
pk.guardar()

# ----------------------------------------------------------------- Tablas y posavasos
pk = ampliar(D / "tablas-posavasos")
body = ""
for i in range(4):
    x, y = (i % 2) * 96 + 46, (i // 2) * 96 + 46
    body += cut(encaje_radial(Point(x, y).buffer(45, 128), x, y, 3, 8 + 2 * i, 1.6, 5, 7))
pk.add("x01-posavasos-encaje", "Posavasos de encaje", body, "4 posavasos de 90 mm calados como tapetes, cada uno distinto")
tb = rrect(0, 0, 260, 160, 18).union(rrect(250, 60, 290, 100, 12)).difference(Point(278, 80).buffer(6, 32))
pk.add("x02-tabla-mandalas", "Tabla con mandalas", cut(tb) + fill(roseton(65, 80, 38, 4, 12)) + fill(texto("Buen provecho", "allura", 170, 88, 16)) + fill(rama(bezier((120, 105), (170, 112), (220, 105)), .8, 8, 6, 2.6)),
       "Tabla de 290×160 mm con mandala y «Buen provecho»")
pk.guardar()

# ----------------------------------------------------------------- Relojes
pk = ampliar(D / "relojes")
rc = Point(100, 100).buffer(98, 160)
dib = roseton(100, 100, 60, 3, 12).union(Point(100, 100).buffer(98, 160).difference(Point(100, 100).buffer(94, 160)))
for i in range(12):
    a = math.pi * 2 * i / 12; dib = dib.union(Point(100 + 80 * math.cos(a), 100 + 80 * math.sin(a)).buffer(6 if i % 3 == 0 else 4, 32).difference(Point(100 + 80 * math.cos(a), 100 + 80 * math.sin(a)).buffer(4.4 if i % 3 == 0 else 2.6, 32)))
    dib = dib.union(LineString([(100 + 52 * math.cos(a), 100 + 52 * math.sin(a)), (100 + 94 * math.cos(a), 100 + 94 * math.sin(a))]).buffer(1.2))
pk.add("x01-reloj-mandala", "Reloj mandala calado", cut(calado(rc, dib, 0).difference(Point(100, 100).buffer(4.2, 32)).union(Point(100, 100).buffer(9, 32).difference(Point(100, 100).buffer(4.2, 32)))), "Reloj de 196 mm calado con mandala (agujero de 8,4 mm para la máquina)")
rr = Point(100, 100).buffer(95, 160)
pk.add("x02-reloj-ramas", "Reloj con corona de hojas", cut(rr.difference(Point(100, 100).buffer(4.2, 32))) + fill(corona_hojas(100, 104, 78, 18, 14, 6, 50)) + "".join(line(l) for i in range(12) for l in numero(str(12 if i == 0 else i), 100 + 50 * math.sin(math.pi * 2 * i / 12), 100 - 50 * math.cos(math.pi * 2 * i / 12) - 4.5, 9)),
       "Reloj de 190 mm con corona de hojas grabada y números")
pk.guardar()

# ----------------------------------------------------------------- Joyería
pk = ampliar(D / "joyeria")
pk.add("x01-plato-mandala", "Plato de anillos con mandala", cut(festoneado(Point(55, 55).buffer(52, 128), 3)) + fill(roseton(55, 55, 40, 4, 12)), "Platito de 110 mm para anillos con mandala y borde de ondas")
pk.guardar()

# ----------------------------------------------------------------- Pendientes
pk = ampliar(D / "pendientes")
def par(fn, w):
    return cut(fn(0)) + cut(fn(w))
gota = lambda x: colgador(encaje(Polygon([(x + 15, 2), (x + 27, 30), (x + 15, 48), (x + 3, 30)]).buffer(3, 16), 2, .9, 3.6, 3), x + 15, 2, 1, 3)
pk.add("x01-gota-encaje", "Gota de encaje", par(gota, 34), "Par de pendientes de gota calada de 50 mm")
md = lambda x: colgador(calado(Point(x + 16, 20).buffer(15, 64), roseton(x + 16, 20, 12, 2, 8, trazo=.7).union(Point(x + 16, 20).buffer(15, 64).difference(Point(x + 16, 20).buffer(13.8, 64))), .3), x + 16, 3.5, 1, 3)
pk.add("x02-mandala", "Mandala", par(md, 36), "Par de pendientes redondos de mandala calado, 30 mm")
hj = lambda x: colgador(calado(hoja_forma(46, 20).buffer(.01).union(Point(0, 0).buffer(.1)), rama([(2, 0), (44, 0)], .8, 8, 9, 3.4, 45, alterna=False).union(hoja_forma(46, 20).difference(hoja_forma(46, 20).buffer(-1.4))), .2), 0, 0, 1, 2.5)
hj2 = lambda x: affinity.translate(affinity.rotate(hj(0), 90, origin=(0, 0)), x + 12, 2)
pk.add("x03-hoja-ramas", "Hoja de ramas", par(hj2, 26), "Par de pendientes de hoja calada con nervios, 48 mm")
pk.guardar()

# ----------------------------------------------------------------- Marcos de fotos
pk = ampliar(D / "marcos-fotos")
W, Hh = 140, 190; ph = box(20, 20, W - 20, Hh - 20)    # foto 10x15
mk = rrect(0, 0, W, Hh, 6).difference(box(23, 23, W - 23, Hh - 23))
esq = unary_union([esquina_floritura(10, 10, 32, 0), esquina_floritura(W - 10, 10, 32, 90), esquina_floritura(W - 10, Hh - 10, 32, 180), esquina_floritura(10, Hh - 10, 32, 270)])
pk.add("x01-marco-florituras", "Marco con florituras 10×15", cut(mk) + fill(esq.intersection(mk.buffer(-1.5))) + lines_of(rrect(3, 3, W - 3, Hh - 3, 4)), "Marco para foto 10×15 con florituras de hojas grabadas en las esquinas")
mk2 = rrect(0, 0, W, Hh, 6)
lace = encaje(mk2, 3, 1.3, 7, 12).union(box(18, 18, W - 18, Hh - 18)).difference(box(23, 23, W - 23, Hh - 23))
pk.add("x02-marco-encaje", "Marco de encaje 10×15", cut(lace), "Marco para foto 10×15 con borde de encaje calado")
pk.guardar()

# ----------------------------------------------------------------- Casa y cocina
pk = ampliar(D / "casa-cocina")
sv = Polygon([(50 + 46 * math.cos(math.radians(60 * i + 30)), 50 + 46 * math.sin(math.radians(60 * i + 30))) for i in range(6)]).buffer(3, 16)
pk.add("x01-salvamanteles", "Salvamanteles de encaje", cut(encaje(sv, 5, 2, 9, 3)), "Salvamanteles hexagonal de 100 mm con encaje orgánico")
lp = unary_union([rrect(0, 0, 160, 50, 8), box(60, 50, 100, 55)])
pk.add("x02-letrero-cocina", "Letrero «Cocina»", cut(lp.difference(Point(10, 10).buffer(2, 24)).difference(Point(150, 10).buffer(2, 24))) + fill(texto("Cocina", "greatvibes", 80, 33, 16)) + fill(rama(bezier((15, 40), (30, 34), (50, 38)), .7, 5, 5, 2.4)) + fill(rama(bezier((145, 40), (130, 34), (110, 38)), .7, 5, 5, 2.4)),
       "Letrero de 160×50 mm para la cocina con ramitas")
pk.guardar()
print("hecho")

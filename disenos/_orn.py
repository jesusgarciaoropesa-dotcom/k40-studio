"""Adornos para diseños más elaborados: encaje (Voronoi), mandalas, copos fractales, hojas y ramas,
bordes festoneados, marcos ornamentales, paisajes por capas. Todo shapely y en mm."""
import math, random
from shapely.geometry import Polygon, Point, LineString, MultiPoint, box
from shapely.ops import unary_union, voronoi_diagram
from shapely import affinity

def _parts(g): return [p for p in getattr(g, "geoms", [g]) if not p.is_empty]
def mayor(g):
    return max(_parts(g), key=lambda p: p.area)

def suave(g, r=0.6):
    return g.buffer(-r, 12).buffer(r, 12) if r > 0 else g

# ------------------------------------------------------------- encaje
def encaje(forma, margen=4, barra=1.4, celda=7, semilla=1, redondeo=0.8, min_hueco=2.0):
    """Calado tipo encaje dentro de `forma`: deja un borde de `margen` y barras de `barra` mm entre huecos.
    Devuelve la forma calada (una pieza)."""
    rnd = random.Random(semilla)
    inner = forma.buffer(-margen, 16)
    if inner.is_empty: return forma
    x0, y0, x1, y1 = inner.bounds
    pts = []
    y = y0 - celda; fila = 0
    while y < y1 + celda:
        x = x0 - celda + (celda / 2 if fila % 2 else 0)
        while x < x1 + celda:
            pts.append((x + rnd.uniform(-.35, .35) * celda, y + rnd.uniform(-.35, .35) * celda)); x += celda
        y += celda * .87; fila += 1
    vor = voronoi_diagram(MultiPoint(pts), envelope=box(x0 - 2 * celda, y0 - 2 * celda, x1 + 2 * celda, y1 + 2 * celda))
    huecos = []
    for c in vor.geoms:
        h = c.intersection(inner).buffer(-barra / 2, 8)
        if h.is_empty: continue
        h = suave(h, redondeo)
        for p in _parts(h):
            if p.area >= min_hueco: huecos.append(p)
    return mayor(forma.difference(unary_union(huecos)))

def encaje_radial(forma, cx, cy, anillos=4, n0=8, barra=1.4, margen=4, r0=4, redondeo=0.8):
    """Calado en anillos alrededor de (cx, cy), como un tapete."""
    inner = forma.buffer(-margen, 16)
    x0, y0, x1, y1 = inner.bounds; R = max(math.hypot(x - cx, y - cy) for x, y in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)))
    huecos = []
    dr = (R - r0) / anillos
    for k in range(anillos):
        ra, rb = r0 + k * dr, r0 + (k + 1) * dr; n = n0 * (k + 1) // 1 if k else n0
        n = int(n0 * (1 + k * .6))
        for i in range(n):
            a0 = 2 * math.pi * i / n + (math.pi / n if k % 2 else 0); a1 = a0 + 2 * math.pi / n
            pts = [(cx + ra * math.cos(a0 + (a1 - a0) * t / 8), cy + ra * math.sin(a0 + (a1 - a0) * t / 8)) for t in range(9)]
            pts += [(cx + rb * math.cos(a1 - (a1 - a0) * t / 8), cy + rb * math.sin(a1 - (a1 - a0) * t / 8)) for t in range(9)]
            h = Polygon(pts).intersection(inner).buffer(-barra / 2, 8)
            h = suave(h, redondeo)
            for p in _parts(h):
                if p.area > 2: huecos.append(p)
    return mayor(forma.difference(unary_union(huecos)).difference(Point(cx, cy).buffer(r0 * .45, 24)))

# ------------------------------------------------------------- mandala / rosetón
def petalo(largo, ancho, n=24):
    pts = [(largo * (1 - math.cos(math.pi * t / n)) / 2, ancho / 2 * math.sin(math.pi * t / n) ** .9) for t in range(n + 1)]
    pts += [(x, -y) for x, y in reversed(pts[1:-1])]
    return Polygon(pts)

def roseton(cx, cy, r, capas=4, n=12, semilla=3, trazo=0.9):
    """Mandala de pétalos perfilados (polígono para grabar en relleno o cortar como calado)."""
    g = Point(cx, cy).buffer(r * .1, 32).difference(Point(cx, cy).buffer(r * .05, 32))
    m = n
    for k in range(capas):
        r0 = r * (.1 + .9 * k / capas); r1 = r * (.1 + .9 * (k + 1) / capas)
        m = n * (1 + (k % 2)) if k < 2 else n * 2
        L = (r1 - r0) * 1.08; W = min(L * .62, 2 * math.pi * r0 / m * 1.15 + L * .2)
        for i in range(m):
            a = 360 * i / m + (180 / m if k % 2 else 0)
            p = affinity.rotate(affinity.translate(petalo(L, W), cx + r0, cy), a, origin=(cx, cy))
            g = g.union(p.difference(p.buffer(-trazo, 8)))
            if L > 5: g = g.union(affinity.rotate(Point(cx + r0 + L * .55, cy).buffer(min(W * .14, 1.4), 12), a, origin=(cx, cy)))
        g = g.union(Point(cx, cy).buffer(r1 + trazo * .2, 96).difference(Point(cx, cy).buffer(r1 - trazo * .5, 96)))
    for k in range(m):
        a = 2 * math.pi * (k + .5) / m
        g = g.union(Point(cx + (r + 2.2) * math.cos(a), cy + (r + 2.2) * math.sin(a)).buffer(1.1, 16))
    return g

# ------------------------------------------------------------- copos fractales
def copo_fractal(cx, cy, r, w=1.4, nivel=3, brazos=6, rot=-90):
    segs = []
    def rama(x, y, a, L, lv):
        ex, ey = x + L * math.cos(a), y + L * math.sin(a); segs.append(((x, y), (ex, ey), max(.6, w * (.75 ** (nivel - lv)))))
        if lv <= 0: return
        for f in (.38, .66):
            bx, by = x + L * f * math.cos(a), y + L * f * math.sin(a)
            for s in (-1, 1): rama(bx, by, a + s * math.radians(55), L * (.42 if f < .5 else .3), lv - 1)
    for k in range(brazos): rama(cx, cy, math.radians(rot + k * 360 / brazos), r, nivel - 1)
    g = unary_union([LineString([a, b]).buffer(ww / 2, 8, cap_style=1) for a, b, ww in segs])
    g = g.union(Point(cx, cy).buffer(w * 2.2, 6).difference(Point(cx, cy).buffer(w * .9, 6)))
    return g.union(Point(cx, cy).buffer(w * .5, 6))

# ------------------------------------------------------------- hojas y ramas
def hoja_forma(largo, ancho, n=24):
    """Hoja con punta: más ancha cerca de la base."""
    pts = [(largo * t / n, ancho / 2 * math.sin(math.pi * (t / n) ** .8)) for t in range(n + 1)]
    pts += [(x, -y) for x, y in reversed(pts[1:-1])]
    return Polygon(pts)
def hoja(x, y, largo, ancho, ang, vena=True):
    p = affinity.rotate(affinity.translate(hoja_forma(largo, ancho), x, y), ang, origin=(x, y))
    if vena and ancho > 2.2:
        v = affinity.rotate(affinity.translate(LineString([(largo * .18, 0), (largo * .7, 0)]).buffer(.22), x, y), ang, origin=(x, y))
        p = p.difference(v)
    return p

def bezier(p0, p1, p2, n=60):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]) for t in (i / n for i in range(n + 1))]

def rama(pts, tallo=1.0, hojas=9, largo=7, ancho=4, ang=42, alterna=True, puntas=True):
    """Rama con hojas a lo largo de una polilínea. Devuelve polígono para grabar (relleno) o cortar."""
    ls = LineString(pts); g = ls.buffer(tallo / 2, 8, cap_style=1); L = ls.length
    for i in range(hojas):
        t = (i + .6) / (hojas + .2); p = ls.interpolate(t * L); q = ls.interpolate(min(L, t * L + .5))
        dirr = math.degrees(math.atan2(q.y - p.y, q.x - p.x)); s = (1 if i % 2 else -1) if alterna else 1
        k = .65 + .35 * (1 - abs(t - .45))
        g = g.union(hoja(p.x, p.y, largo * k, ancho * k, dirr + s * ang))
        if not alterna: g = g.union(hoja(p.x, p.y, largo * k, ancho * k, dirr - ang))
    if puntas:
        e = ls.interpolate(L); f = ls.interpolate(L - .5); d = math.degrees(math.atan2(e.y - f.y, e.x - f.x))
        g = g.union(hoja(e.x, e.y, largo * .9, ancho * .9, d))
    return g

def corona_hojas(cx, cy, r, hojas=14, largo=8, ancho=3.4, abierta=40):
    """Corona de laurel: dos ramas en arco que se abren arriba `abierta` grados."""
    out = []
    for s in (-1, 1):
        a0, a1 = 90, 90 + s * (180 - abierta / 2)
        pts = [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * t / 40)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * t / 40))) for t in range(41)]
        out.append(rama(pts, 1.0, hojas, largo, ancho, 38, alterna=False))
    return unary_union(out)

# ------------------------------------------------------------- bordes
def festoneado(forma, r=3, paso=None):
    """Borde de ondas (festón) alrededor de una forma."""
    paso = paso or r * 1.6
    ring = forma.exterior; n = max(8, int(ring.length / paso))
    circ = [ring.interpolate(ring.length * i / n).buffer(r, 16) for i in range(n)]
    return unary_union([forma.buffer(-r * .3)] + circ)

def marco_motivos(x0, y0, x1, y1, motivo, paso=10, tam=4):
    """Fila de motivos (función (x, y, tam) -> polígono) siguiendo un rectángulo."""
    out = []
    for (ax, ay, bx, by) in ((x0, y0, x1, y0), (x1, y0, x1, y1), (x1, y1, x0, y1), (x0, y1, x0, y0)):
        L = math.hypot(bx - ax, by - ay); n = max(1, round(L / paso))
        for i in range(n):
            t = i / n; out.append(motivo(ax + (bx - ax) * t, ay + (by - ay) * t, tam))
    return unary_union(out)

def esquina_floritura(x, y, s, rot=0):
    """Floritura de esquina: dos ramitas curvas con hojas."""
    g = unary_union([
        rama(bezier((0, 0), (s * .5, -s * .1), (s, -s * .05)), .8, 4, s * .22, s * .1, 45),
        rama(bezier((0, 0), (-s * .1, s * .5), (-s * .05, s)), .8, 4, s * .22, s * .1, 45),
        Point(0, 0).buffer(s * .07, 16)])
    return affinity.translate(affinity.rotate(g, rot, origin=(0, 0)), x, y)

# ------------------------------------------------------------- paisajes (cuadros por capas)
def perfil(x0, x1, base, alto, rug, semilla, puntos=7):
    """Línea de montañas por desplazamiento del punto medio."""
    rnd = random.Random(semilla)
    pts = [(x0, base - alto * rnd.uniform(.2, .6)), (x1, base - alto * rnd.uniform(.2, .6))]
    amp = alto * .8
    for _ in range(puntos):
        nue = [pts[0]]
        for a, b in zip(pts, pts[1:]):
            m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + rnd.uniform(-amp, amp) * .5)
            nue += [m, b]
        pts = nue; amp *= rug
    return [(x, min(base - 2, max(base - alto * 1.4, y))) for x, y in pts]

def pino(x, ybase, alto, ancho, pisos=5, tronco=True):
    """Pino de pisos con el pie metido 3 mm en el suelo (para que quede unido)."""
    pts = []
    for i in range(pisos):
        t0 = i / pisos; t1 = (i + 1) / pisos
        yb = ybase - alto * (.08 + .82 * t0); yt = ybase - alto * (.08 + .92 * t1)
        wb = ancho * (1 - t0 * .8) / 2
        pts.append(Polygon([(x - wb, yb), (x + wb, yb), (x + wb * .3, yb - (yb - yt) * .45), (x, yt), (x - wb * .3, yb - (yb - yt) * .45)]))
    return unary_union(pts + [box(x - ancho * .07, ybase - alto * .2, x + ancho * .07, ybase + 3)])

def capa_cuadro(w, h, silueta, borde=6, r=3):
    """Una capa del cuadro: marco de `borde` mm más la silueta pegada al marco (todo una pieza)."""
    marco = box(0, 0, w, h).difference(box(borde, borde, w - borde, h - borde))
    g = unary_union([marco, silueta.intersection(box(0, 0, w, h))])
    g = mayor(g.buffer(-.3).buffer(.3))
    return Polygon(g.exterior, [r for r in g.interiors if Polygon(r).area > 1.5])

def de_pie(pk, fid, nombre, placa, base_y, titulo, ayuda="", lineas=None, pie_largo=None, prof=None):
    """Placa que se tiene de pie con un pie cruzado por debajo (ranuras a media madera).
    placa: polígono con su base recta en y = base_y. lineas: listas de puntos que se graban."""
    from _lib import slot, rrect, M_id, M_cruce
    x0, y0, x1, y1 = placa.bounds; cx = (x0 + x1) / 2; h = base_y - y0
    d = min(12, h * .25); L = pie_largo or max(40, (x1 - x0) * .55); P = prof or 16
    px = x1 + 15; pie = rrect(px, base_y - P, px + L, base_y, 3)
    pk.add_fig(fid, nombre, [(placa, [slot(cx, base_y, -90, d)], lineas or []), (pie, [slot(px + L / 2, base_y - P, 90, P - d if P - d > 4 else P / 2)], [])], titulo,
               ayuda or "Encaja el pie por debajo, cruzado.", montaje=[M_id(), M_cruce(cx, base_y, px + L / 2, base_y)])

def txt_lineas(txt, fuente, x, y, alto):
    """Texto como contornos para grabar en línea (sirve dentro de las figuras, que solo graban líneas)."""
    from _lib import texto
    g = texto(txt, fuente, x, y, alto); out = []
    for p in getattr(g, "geoms", [g]):
        out.append(list(p.exterior.coords)); out += [list(r.coords) for r in p.interiors]
    return out

"""Piezas comunes a los packs de fiestas."""
from _lib import *
def topper(txt, fuente, alto, ancho_max=170, palitos=2, extra=None):
    """Topper de tarta: texto unido a una barra y con palitos para clavar."""
    t = texto(txt, fuente, 0, 0, alto)
    if extra is not None: t = unary_union([t, extra])
    x0, y0, x1, y1 = t.bounds
    k = min(1, ancho_max / (x1 - x0)); t = affinity.scale(t, k, k, origin=(0, 0)); x0, y0, x1, y1 = t.bounds
    barra = rrect(x0 + 2, -1.5, x1 - 2, 4.5, 2)   # justo bajo la línea base: une todas las letras
    y1 = 4
    pal = [rrect(x, y1, x + 5, y1 + 70, 1.5) for x in ([(x0 + x1) / 2 - 2.5] if palitos == 1 else [x0 + (x1 - x0) * .25 - 2.5, x0 + (x1 - x0) * .75 - 2.5])]
    pal = [unary_union([p, Polygon([(p.bounds[0], p.bounds[3] - 2), (p.bounds[2], p.bounds[3] - 2), ((p.bounds[0] + p.bounds[2]) / 2, p.bounds[3] + 6)])]) for p in pal]
    g = unary_union([t.buffer(1.2, 8), barra] + pal)
    return biggest(g, 0.8)
def marcasitios(pk, fid, nombre, forma, titulo):
    """Marcasitios de pie: placa con ranura abajo + pie cruzado. forma = polígono de la placa (con su base en y=60)."""
    pie = rrect(120, 46, 170, 60, 3)
    pk.add_fig(fid, nombre, [(forma, [slot(forma.centroid.x, 60, -90, 7)], [[(forma.centroid.x - 22, 36), (forma.centroid.x + 22, 36)]]),
                             (pie, [slot(145, 46, 90, 7)], [])], titulo, "Encaja el pie por debajo; escribe el nombre sobre la línea en K40 Studio.",
               montaje=[M_id(), M_cruce(forma.centroid.x, 60, 145, 60)])

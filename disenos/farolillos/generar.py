"""Farolillos de cuatro paredes que se encajan en las esquinas (ranuras a media madera) + base. Para velas LED."""
import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Farolillos", "Figuras para montar", "Farolillos de 4 paredes caladas que encajan en las esquinas, para vela LED",
          "Usa solo velas LED: dentro de la madera una vela de verdad es peligrosa.")
S, E, H = 62, 7, 92      # lado interior entre ranuras, saliente de las esquinas, alto
W = S + 2 * E
POS = [(0, 0), (W + 6, 0), (2 * (W + 6), 0), (0, H + 6)]     # dónde va cada pared en la plancha (cabe en 300x200)
BASE = (W + 6, H + 6)
def pared(x0, y0, calado, desde_arriba):
    g = rrect(x0, y0, x0 + W, y0 + H, 3).difference(calado(x0 + E + S / 2, y0 + H / 2 + 4))
    ys = y0 if desde_arriba else y0 + H
    sl = [slot(x0 + E, ys, 90 if desde_arriba else -90, H / 2), slot(x0 + E + S, ys, 90 if desde_arriba else -90, H / 2)]
    return g, sl
def montaje4():
    c = [x0 + E + S / 2 for x0, y0 in POS]
    m = [M_raw([], [-c[0], POS[0][1], S / 2]), M_raw([], [-c[1], POS[1][1], -S / 2]),
         M_raw([["y", 90]], [-S / 2, POS[2][1], c[2]]), M_raw([["y", 90]], [S / 2, POS[3][1], c[3]])]
    bx, by = BASE; m.append(M_raw([["x", -90]], [-(bx + (S - 2) / 2), -H, -(by + (S - 2) / 2)], [0, .5, 0]))
    return m
def farol(fid, nombre, calado, titulo):
    ps = []
    for i, (x0, y0) in enumerate(POS):
        g, sl = pared(x0, y0, calado, i < 2)
        ps.append((g, sl, []))
    bx, by = BASE
    ps.append((rrect(bx, by, bx + S - 2, by + S - 2, 3), [], []))
    pk.add_fig(fid, nombre, ps, titulo, "Encaja las dos paredes con ranuras arriba sobre las que las tienen abajo, en cruz por las esquinas; la base va dentro, abajo.", montaje=montaje4())
farol("01-farol-estrellas", "Farol de estrellas", lambda cx, cy: unary_union([estrella(cx, cy - 10, 12, 5), estrella(cx - 14, cy + 15, 5, 2.2), estrella(cx + 14, cy + 18, 6, 2.6), estrella(cx + 2, cy + 26, 3.5, 1.6)]),
      "Farolillo de 7,6 x 9,2 cm con estrellas caladas en las cuatro caras")
farol("02-farol-corazones", "Farol de corazones", lambda cx, cy: unary_union([corazon(cx, cy - 6, 14), corazon(cx - 14, cy + 20, 5), corazon(cx + 14, cy + 20, 5)]),
      "Farolillo con corazones calados")
farol("03-farol-arboles", "Farol de abetos", lambda cx, cy: unary_union([Polygon([(x, cy - 25 + d), (x + 11, cy + 18), (x - 11, cy + 18)]).union(box(x - 2.5, cy + 17, x + 2.5, cy + 24)) for x, d in ((cx - 15, 10), (cx, 0), (cx + 15, 12))]),
      "Farolillo navideño con abetos calados")
pk.guardar("01-farol-estrellas.svg")

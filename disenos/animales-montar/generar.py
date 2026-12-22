"""Animales para montar: silueta con pestañas en las patas que se clavan en una peana con mortajas."""
import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Animales para montar", "Figuras para montar",
          "Dinosaurio, elefante, jirafa y caballo de pie sobre su peana",
          "Cada animal lleva pestañas en las patas que se clavan en los agujeros de la peana.")
def suave(g, r=2): return g.buffer(r, 12).buffer(-2 * r, 12).buffer(r, 12)
def animal(fid, nombre, sil, patas, ojo, titulo, y_suelo):
    """patas = lista de (x_centro, ancho_pestaña). La pestaña sale 6 mm por debajo del suelo."""
    sil = suave(sil)
    tabs = [box(x - w / 2, y_suelo - 1, x + w / 2, y_suelo + 6) for x, w in patas]
    g = unary_union([sil] + tabs)
    x0, x1 = g.bounds[0], g.bounds[2]
    py = y_suelo + 20
    peana = rrect(x0 - 8, py, x1 + 8, py + 40, 6)
    ms = [mortaja(x, py + 20, 0, w + .6) for x, w in patas]
    ln = [list(Point(*ojo).buffer(2, 20).exterior.coords)]
    x, w = patas[0]
    pk.add_fig(fid, nombre, [(g, [], ln), (peana, ms, [])], titulo, "Clava las pestañas de las patas en los agujeros de la peana.",
               montaje=[M_pie(x, py + 20, 0, x, y_suelo + 6), M_base()])

# Dinosaurio (T-Rex), mirando a la derecha. Suelo en y = 130
trex = Polygon([(0, 70), (30, 56), (62, 44), (92, 38), (112, 36), (126, 28), (130, 10), (150, 4), (176, 8), (186, 18), (186, 26), (168, 28), (176, 32), (164, 36), (148, 38),
                (140, 50), (138, 60), (152, 64), (156, 72), (150, 74), (140, 68), (132, 80), (126, 92), (130, 118), (140, 124), (140, 130), (114, 130), (112, 118),
                (106, 100), (98, 104), (90, 120), (96, 124), (96, 130), (72, 130), (74, 116), (78, 96), (70, 82), (44, 74), (14, 76)])
animal("01-dinosaurio", "Dinosaurio", trex, [(127, 18), (85, 16)], (162, 16), "Tiranosaurio de 19 cm con su peana", 130)

# Elefante, mirando a la izquierda. Suelo en y = 110
ele = unary_union([
    Point(95, 52).buffer(48, 64).intersection(box(40, 0, 150, 80)),           # lomo
    box(52, 50, 140, 80),                                                      # cuerpo
    Point(50, 42).buffer(28, 48),                                              # cabeza
    Polygon([(30, 50), (22, 70), (16, 92), (12, 104), (20, 106), (26, 94), (34, 74), (42, 62)]),  # trompa
    box(56, 74, 76, 110), box(116, 74, 136, 110),                              # patas
    Polygon([(143, 52), (152, 66), (149, 68), (140, 56)])])                    # cola
oreja = list(Polygon([(58, 26), (82, 20), (90, 44), (78, 66), (62, 60)]).exterior.coords)
ele_l = [list(Point(40, 36).buffer(2, 20).exterior.coords)]
def animal2(fid, nombre, sil, patas, extra, titulo, y_suelo):
    sil = suave(sil)
    g = unary_union([sil] + [box(x - w / 2, y_suelo - 1, x + w / 2, y_suelo + 6) for x, w in patas])
    x0, x1 = g.bounds[0], g.bounds[2]; py = y_suelo + 20
    peana = rrect(x0 - 8, py, x1 + 8, py + 40, 6)
    x, w = patas[0]
    pk.add_fig(fid, nombre, [(g, [], extra), (peana, [mortaja(px, py + 20, 0, pw + .6) for px, pw in patas], [])], titulo, "Clava las pestañas de las patas en los agujeros de la peana.",
               montaje=[M_pie(x, py + 20, 0, x, y_suelo + 6), M_base()])
animal2("02-elefante", "Elefante", ele, [(66, 16), (126, 16)], [oreja] + ele_l, "Elefante de 15 cm con su peana", 110)

# Jirafa, mirando a la derecha. Suelo en y = 190
jir = unary_union([
    Polygon([(30, 100), (100, 92), (108, 104), (104, 122), (36, 126), (24, 114)]),     # cuerpo
    Polygon([(94, 96), (124, 20), (136, 24), (108, 110)]),                             # cuello
    Polygon([(120, 14), (150, 18), (156, 26), (140, 32), (124, 28)]),                  # cabeza
    box(124, 2, 128, 16), box(132, 4, 136, 18),                                        # cuernos
    box(34, 118, 44, 190), box(52, 118, 62, 190), box(84, 118, 94, 190), box(102, 116, 112, 190),  # patas
    Polygon([(26, 104), (12, 136), (16, 138), (30, 112)])])                            # cola
manchas = [list(Point(x, y).buffer(r, 6).exterior.coords) for x, y, r in ((44, 106, 5), (62, 112, 5), (80, 104, 5), (96, 108, 4), (108, 70, 4), (116, 48, 3.5), (102, 92, 3))]
jir = jir.buffer(1, 8)
animal2("03-jirafa", "Jirafa", jir, [(39, 8), (107, 8)], manchas + [list(Point(142, 22).buffer(1.6, 16).exterior.coords)], "Jirafa de 19 cm con su peana", 190)

# Caballo, mirando a la derecha. Suelo en y = 140
cab = unary_union([
    Polygon([(30, 60), (110, 56), (124, 66), (120, 90), (40, 94), (26, 80)]),          # cuerpo
    Polygon([(100, 62), (126, 20), (146, 24), (130, 74)]),                             # cuello
    Polygon([(128, 18), (164, 30), (168, 40), (156, 44), (132, 36)]),                  # cabeza
    Polygon([(128, 18), (132, 6), (138, 18)]),                                         # oreja
    box(36, 88, 46, 140), box(54, 88, 64, 140), box(96, 86, 106, 140), box(114, 84, 124, 140),  # patas
    Polygon([(30, 64), (10, 80), (8, 104), (16, 102), (22, 84), (34, 76)])])           # cola
crin = [[(132, 26), (126, 38), (120, 50), (114, 62)]]
animal2("04-caballo", "Caballo", cab, [(41, 8), (119, 8)], crin + [list(Point(150, 28).buffer(1.8, 16).exterior.coords)], "Caballo de 17 cm con su peana", 140)
pk.guardar("01-dinosaurio.svg")

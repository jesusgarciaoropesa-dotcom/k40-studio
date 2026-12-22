"""Vehículos para montar: silueta + soportes cruzados (o piezas que atraviesan el fuselaje en el avión)."""
import sys, pathlib, math; sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from _lib import *
pk = Pack(pathlib.Path(__file__).parent, "Vehículos para montar", "Figuras para montar",
          "Avión, coche clásico, tractor y velero", "Sin pegamento: todo encaja por ranuras.")
def suave(g, r=1.5): return g.buffer(r, 12).buffer(-2 * r, 12).buffer(r, 12)
def soportes(x0, y0, n=2, w=56, h=16):
    return [rrect(x0 + k * (w + 8), y0, x0 + k * (w + 8) + w, y0 + h, 3) for k in range(n)]

# 1. Avión: fuselaje de perfil, ala y estabilizador que lo atraviesan por mortajas
fus = Polygon([(0, 30), (6, 22), (30, 18), (130, 16), (150, 0), (166, 0), (162, 18), (176, 22), (178, 28), (170, 34), (40, 38), (10, 36)])
fus = suave(affinity.scale(fus, 1, 1.6, origin=(0, 38)))
ventanas = [list(rrect(40 + k * 14, 14, 48 + k * 14, 22, 2).exterior.coords) for k in range(6)] + [list(Polygon([(10, 22), (22, 15), (26, 23), (12, 26)]).exterior.coords)]
ala = suave(Polygon([(0, 70), (60, 60), (100, 60), (160, 70), (160, 80), (100, 92), (60, 92), (0, 80)]))
ala = affinity.translate(ala, 0, 0)
estab = suave(Polygon([(180, 66), (200, 60), (214, 60), (234, 66), (234, 74), (214, 80), (200, 80), (180, 74)]))
pk.add_fig("01-avion", "Avión", [
    (fus, [mortaja(80, 29, 0, 32.6), mortaja(158, 16, 0, 20.6)], ventanas),
    (ala, [], [[(80, 60), (80, 92)]]), (estab, [], [])],
    "Avión de 18 cm: el ala y el estabilizador atraviesan el fuselaje por sus agujeros",
    "Mete el ala por el agujero grande del fuselaje hasta la línea del centro, y el estabilizador por el de la cola.",
    montaje=[M_id(), M_raw([["x", -90]], [0, -29, -76]), M_raw([["x", -90]], [158 - 207, -16, -70])])

# 2. Coche clásico con ruedas en el perfil y dos soportes cruzados
G = 70  # suelo
car = unary_union([Polygon([(0, 46), (4, 34), (34, 30), (54, 12), (104, 12), (124, 30), (158, 34), (164, 46), (160, 56), (4, 56)]),
                   Point(34, G - 14).buffer(14, 48), Point(130, G - 14).buffer(14, 48)])
car = suave(car)
det = [list(Polygon([(58, 16), (78, 16), (78, 30), (42, 30)]).exterior.coords), list(Polygon([(84, 16), (102, 16), (118, 30), (84, 30)]).exterior.coords),
       list(Point(34, G - 14).buffer(5, 32).exterior.coords), list(Point(130, G - 14).buffer(5, 32).exterior.coords), [(80, 32), (80, 54)], [(2, 40), (10, 40)]]
s1, s2 = soportes(0, G + 10)
pk.add_fig("02-coche", "Coche clásico", [(car, [slot(34, G, -90, 8), slot(130, G, -90, 8)], det),
                                          (s1, [slot(28, G + 10, 90, 8)], []), (s2, [slot(92, G + 10, 90, 8)], [])],
           "Coche clásico de 16 cm que se sostiene con dos soportes cruzados bajo las ruedas", "Encaja cada soporte por debajo de una rueda.", montaje=[M_id(), M_cruce(34, G, 28, G + 26), M_cruce(130, G, 92, G + 26)])

# 3. Tractor con rueda grande detrás
G = 90
trac = unary_union([box(44, 40, 120, 66), Polygon([(16, 10), (52, 10), (52, 50), (16, 50)]), box(96, 22, 104, 40),
                    Point(34, G - 26).buffer(26, 64), Point(110, G - 14).buffer(14, 48)])
trac = suave(trac).difference(box(22, 16, 46, 34))
det = [list(Point(34, G - 26).buffer(16, 48).exterior.coords), list(Point(34, G - 26).buffer(5, 24).exterior.coords),
       list(Point(110, G - 14).buffer(4.5, 32).exterior.coords), [(60, 46), (112, 46)], [(60, 52), (112, 52)], [(60, 58), (112, 58)]]
s1, s2 = soportes(0, G + 10)
pk.add_fig("03-tractor", "Tractor", [(trac, [slot(34, G, -90, 8), slot(110, G, -90, 8)], det),
                                      (s1, [slot(28, G + 10, 90, 8)], []), (s2, [slot(92, G + 10, 90, 8)], [])],
           "Tractor de 13 cm con rueda grande detrás y dos soportes cruzados", "Encaja cada soporte por debajo de una rueda.", montaje=[M_id(), M_cruce(34, G, 28, G + 26), M_cruce(110, G, 92, G + 26)])

# 4. Velero: casco con vela y dos soportes
G = 150
hull = Polygon([(0, 112), (150, 112), (138, 136), (120, 144), (30, 144), (12, 136)])
vela1 = Polygon([(78, 10), (78, 104), (20, 104)]); vela2 = Polygon([(84, 24), (84, 104), (128, 104)])
mast = box(78, 6, 84, 112); flag = Polygon([(84, 4), (100, 9), (84, 14)])
bote = suave(unary_union([hull, vela1, vela2, mast, flag, box(40, 140, 50, G), box(100, 140, 110, G)]))
det = [[(6, 120), (144, 120)]] + [list(Point(40 + k * 22, 128).buffer(3.5, 24).exterior.coords) for k in range(4)]
s1, s2 = soportes(0, G + 10, w=50)
pk.add_fig("04-velero", "Velero", [(bote, [slot(45, G, -90, 8), slot(105, G, -90, 8)], det),
                                    (s1, [slot(25, G + 10, 90, 8)], []), (s2, [slot(83, G + 10, 90, 8)], [])],
           "Velero de 15 cm con dos soportes cruzados que hacen de base", "Encaja cada soporte en una de las dos patas del casco.", montaje=[M_id(), M_cruce(45, G, 25, G + 26), M_cruce(105, G, 83, G + 26)])
pk.guardar("01-avion.svg")

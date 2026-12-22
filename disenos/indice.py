"""Rehace disenos/index.json a partir de los pack.json de cada carpeta y la lista del sw.js."""
import json, pathlib, re
D = pathlib.Path(__file__).parent
CATS = ["Fiestas y regalos", "Decoración", "Cosas útiles", "Figuras para montar"]
ORDEN = ["navidad", "navidad-2", "san-valentin", "cumpleanos", "bodas-comuniones", "halloween-pascua", "mascotas", "marcos-fotos", "colgadores-puerta", "tablas-posavasos",
         "cuadros-capas", "encaje", "letreros", "lamparas",
         "detalles-invitados", "bebes-ninos", "negocios", "huerto-jardin",
         "navidad-2", "casa-cocina", "taller", "escritorio", "para-el-laser", "relojes", "joyeria", "pendientes",
         "decoracion-montar", "puzles-juegos", "animales-montar", "vehiculos-montar", "juguetes", "farolillos"]
packs = [json.loads(p.read_text()) for p in D.glob("*/pack.json")]
packs.sort(key=lambda p: (ORDEN.index(p["id"]) if p["id"] in ORDEN else 99, p["n"]))
(D / "index.json").write_text(json.dumps({"cats": CATS, "packs": packs}, ensure_ascii=False, indent=1))
files = ["disenos/index.json"] + [f"disenos/{p['id']}/{x}" for p in packs for it in p["items"] for x in [it["f"]] + ([it["fig"]] if it.get("fig") else [])]
sw = D.parent / "sw.js"; s = sw.read_text()
s = re.sub(r'"disenos/index\.json"(, "disenos/[^"]+")*,\n  ', ", ".join(json.dumps(f) for f in files) + ",\n  ", s)
sw.write_text(s)
print(len(packs), "packs,", len(files), "archivos")

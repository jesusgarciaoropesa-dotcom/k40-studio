# Diseños listos de K40 Studio

Cada carpeta es un pack con su `generar.py` (diseños propios hechos con código, en mm) y su `pack.json`.
La app los muestra en **Diseños**, agrupados por tipo (Fiestas y regalos, Cosas útiles, Figuras para montar).

- Rojo = corte · azul = línea grabada · negro = grabado de imagen.
- Las **figuras para montar** tienen además un `.json` con las ranuras: la app pregunta el grosor del
  material y la holgura y hace las ranuras (y mortajas) a esa medida.
- Para añadir o cambiar un pack: edita su `generar.py`, ejecútalo y luego `python3 indice.py`
  (rehace `index.json` y la lista de archivos que se guardan para usar la app sin internet en `sw.js`).
- Adornos para diseños más elaborados en `_orn.py` (encaje, mandalas, copos, hojas y ramas, festones, paisajes por capas).
- `mejoras.py` añade a los packs antiguos sus diseños más elaborados (los archivos que empiezan por «x»); se puede repetir.
- Utilidades comunes en `_lib.py` (formas, ranuras, números de un trazo y texto con las fuentes de la app) y `_fiestas.py`.

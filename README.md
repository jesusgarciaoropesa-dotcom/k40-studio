# K40 Studio

App para grabar y cortar con un láser K40 (placa M2/M3 Nano) desde Chrome en una tablet Android (cable OTG) o en el ordenador.

Abre https://jesusgarciaoropesa-dotcom.github.io/k40-studio/ en Chrome y pulsa «Instalar app». Se actualiza sola.

El motor de trabajos usa código de K40 Whisperer (© Scorch Works, GPL).

## Publicar una versión nueva

La web (GitHub Pages) se sirve desde la rama **`gh-pages`**, no desde `main`. Después de subir a `main`:

```bash
git push origin main
git push origin main:gh-pages
```

Sube también el número de versión en `js/app.js` (`VERSION`) y en `sw.js` (`CACHE`) para que la tablet descargue la versión nueva.

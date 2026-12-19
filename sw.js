/* Guarda la aplicación en la tablet para que funcione sin internet después de la primera vez.
   v2: al instalarse guarda TODOS los archivos de la app (también las fuentes); los de pyodide se guardan al usarse. */
const CACHE = "k40studio-v2.7.0";
const APP = ["./", "index.html", "manifest.webmanifest", "icon.svg", "k40usb.js", "direct.js",
  "js/app.js", "js/geom.js", "js/raster.js", "js/text.js", "js/jobs.js", "js/tools.js", "lib/qrcode.js", "lib/clipper.js", "lib/opentype.min.js",
  "fonts/abril.woff", "fonts/allura.woff", "fonts/amatic.woff", "fonts/anton.woff", "fonts/baloo.woff", "fonts/bebas.woff", "fonts/bungee.woff", "fonts/caveat.woff", "fonts/cinzel.woff", "fonts/dancing.woff", "fonts/fredoka.woff", "fonts/gotica.woff", "fonts/greatvibes.woff", "fonts/kaushan.woff", "fonts/lobster.woff", "fonts/marker.woff", "fonts/merriweather.woff", "fonts/montserrat.woff", "fonts/oswald.woff", "fonts/pixel.woff", "fonts/playfair.woff", "fonts/poppins.woff", "fonts/righteous.woff", "fonts/sacramento.woff", "fonts/sairastencil.woff", "fonts/sans.woff", "fonts/satisfy.woff", "fonts/script.woff", "fonts/serif.woff", "fonts/stardos.woff", "fonts/stencil.woff",
  "py/egv.py", "py/interpolate.py", "py/LaserSpeed.py", "py/k40core.py", "py/k40web.py"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(APP.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  // se queda con lo ya guardado de pyodide (pesa mucho) y borra lo demás de versiones anteriores
  e.waitUntil((async () => {
    const keep = await caches.open(CACHE);
    for (const k of await caches.keys()) {
      if (k === CACHE) continue;
      const old = await caches.open(k);
      for (const req of await old.keys()) if (req.url.includes("/pyodide/") && !(await keep.match(req))) await keep.put(req, await old.match(req));
      await caches.delete(k);
    }
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    const heavy = url.pathname.includes("/pyodide/") || url.pathname.includes("/fonts/") || url.pathname.includes("/lib/");
    if (hit && heavy) return hit;
    try {
      const res = await fetch(req, { cache: "no-cache" });   // siempre la última versión publicada (sin la caché del navegador)
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (hit) return hit;
      throw err;
    }
  })());
});

/* Guarda la aplicación en la tablet para que funcione sin internet después de la primera vez.
   v2: al instalarse guarda TODOS los archivos de la app (también las fuentes); los de pyodide se guardan al usarse. */
const CACHE = "k40studio-v2.31.2";
const APP = ["./", "index.html", "manifest.webmanifest", "icon.svg", "k40usb.js", "direct.js",
  "js/app.js", "js/geom.js", "js/raster.js", "js/text.js", "js/jobs.js", "js/tools.js", "lib/qrcode.js", "lib/clipper.js", "lib/opentype.min.js", "lib/three/three.min.js", "lib/three/OrbitControls.js",
  "fonts/abril.woff", "fonts/alexbrush.woff", "fonts/allura.woff", "fonts/amatic.woff", "fonts/anton.woff", "fonts/archivoblack.woff", "fonts/audiowide.woff", "fonts/baloo.woff", "fonts/bangers.woff", "fonts/barlowcond.woff", "fonts/baskerville.woff", "fonts/bebas.woff", "fonts/bigstencil.woff", "fonts/blackops.woff", "fonts/bree.woff", "fonts/bungee.woff", "fonts/caveat.woff", "fonts/cinzel.woff", "fonts/cookie.woff", "fonts/cormorant.woff", "fonts/courgette.woff", "fonts/creepster.woff", "fonts/dancing.woff", "fonts/dmserif.woff", "fonts/fredericka.woff", "fonts/fredoka.woff", "fonts/gloria.woff", "fonts/gotica.woff", "fonts/greatvibes.woff", "fonts/indie.woff", "fonts/kaushan.woff", "fonts/lato.woff", "fonts/lobster.woff", "fonts/lora.woff", "fonts/marker.woff", "fonts/merriweather.woff", "fonts/montserrat.woff", "fonts/nunito.woff", "fonts/orbitron.woff", "fonts/oswald.woff", "fonts/parisienne.woff", "fonts/patrick.woff", "fonts/pinyon.woff", "fonts/pixel.woff", "fonts/playfair.woff", "fonts/poppins.woff", "fonts/quicksand.woff", "fonts/raleway.woff", "fonts/righteous.woff", "fonts/rubik.woff", "fonts/russo.woff", "fonts/rye.woff", "fonts/sacramento.woff", "fonts/sairastencil.woff", "fonts/sancreek.woff", "fonts/sans.woff", "fonts/satisfy.woff", "fonts/script.woff", "fonts/serif.woff", "fonts/shadows.woff", "fonts/specialelite.woff", "fonts/stardos.woff", "fonts/stencil.woff", "fonts/teko.woff", "fonts/yellowtail.woff",
  "disenos/index.json", "disenos/navidad/00-hoja-completa-300x200.svg", "disenos/navidad/01-bola-copos-nombre.svg", "disenos/navidad/02-arbol-colgante.svg", "disenos/navidad/03-estrella.svg", "disenos/navidad/04-copo-calado.svg", "disenos/navidad/05-posavasos-copo.svg", "disenos/navidad/06-etiqueta-regalo.svg", "disenos/navidad/07-casita-jengibre.svg", "disenos/navidad-2/01-muneco-nieve.svg", "disenos/navidad-2/02-campana.svg", "disenos/navidad-2/03-baston.svg", "disenos/navidad-2/04-gorro.svg", "disenos/navidad-2/05-regalo.svg", "disenos/navidad-2/06-letrero-feliz-navidad.svg", "disenos/san-valentin/00-hoja-completa-300x200.svg", "disenos/san-valentin/01-corazon-nombres.svg", "disenos/san-valentin/02-llaveros-pareja.svg", "disenos/san-valentin/03-posavasos-corazon.svg", "disenos/san-valentin/04-tres-corazones-cartel.svg", "disenos/san-valentin/05-marco-foto.svg", "disenos/san-valentin/06-tarjeta-corazon.svg", "disenos/cumpleanos/01-topper-feliz-cumple.svg", "disenos/cumpleanos/02-numeros-tarta.svg", "disenos/cumpleanos/03-banderines.svg", "disenos/cumpleanos/04-marcasitios-globo.svg", "disenos/cumpleanos/04-marcasitios-globo.json", "disenos/bodas-comuniones/01-topper-si-quiero.svg", "disenos/bodas-comuniones/02-topper-comunion.svg", "disenos/bodas-comuniones/03-marcasitios-corazon.svg", "disenos/bodas-comuniones/03-marcasitios-corazon.json", "disenos/bodas-comuniones/04-numeros-mesa.svg", "disenos/bodas-comuniones/05-llaveros-recuerdo.svg", "disenos/halloween-pascua/01-calabaza.svg", "disenos/halloween-pascua/02-murcielago.svg", "disenos/halloween-pascua/03-fantasma.svg", "disenos/halloween-pascua/04-conejo.svg", "disenos/halloween-pascua/05-huevos.svg", "disenos/mascotas/01-chapas.svg", "disenos/mascotas/02-cartel-caseta.svg", "disenos/mascotas/03-colgador-correas.svg", "disenos/mascotas/03-colgador-correas.json", "disenos/mascotas/04-marco-mascota.svg", "disenos/marcos-fotos/01-marco-liso-10x15.svg", "disenos/marcos-fotos/02-marco-corazones-10x15.svg", "disenos/marcos-fotos/03-marco-estrellas-10x15.svg", "disenos/marcos-fotos/04-marco-hojas-10x15.svg", "disenos/marcos-fotos/05-marco-polaroid-9x13.svg", "disenos/marcos-fotos/06-marco-redondo.svg", "disenos/marcos-fotos/07-marco-collage-3.svg", "disenos/marcos-fotos/08-marco-familia.svg", "disenos/marcos-fotos/09-tres-capas-delante.svg", "disenos/marcos-fotos/10-tres-capas-medio.svg", "disenos/marcos-fotos/11-tres-capas-detras.svg", "disenos/marcos-fotos/11-tres-capas-detras.json", "disenos/colgadores-puerta/01-no-molestar.svg", "disenos/colgadores-puerta/02-bienvenidos.svg", "disenos/colgadores-puerta/03-bebe-durmiendo.svg", "disenos/colgadores-puerta/04-feliz-navidad.svg", "disenos/tablas-posavasos/01-tabla-redonda-olivo.svg", "disenos/tablas-posavasos/02-tabla-rectangular.svg", "disenos/tablas-posavasos/03-bandeja-buenos-dias.svg", "disenos/tablas-posavasos/04-posavasos-mandala.svg", "disenos/tablas-posavasos/05-posavasos-iniciales.svg", "disenos/tablas-posavasos/06-posavasos-geometricos.svg", "disenos/casa-cocina/01-soporte-movil.svg", "disenos/casa-cocina/01-soporte-movil.json", "disenos/casa-cocina/02-posavasos-con-caja.svg", "disenos/casa-cocina/02-posavasos-con-caja.json", "disenos/casa-cocina/03-colgador-llaves.svg", "disenos/casa-cocina/03-colgador-llaves.json", "disenos/casa-cocina/04-etiquetas-botes.svg", "disenos/taller/01-regla-20cm.svg", "disenos/taller/02-plantilla-brocas.svg", "disenos/taller/03-escuadra.svg", "disenos/taller/04-galga-espesores.svg", "disenos/taller/05-etiquetas-cajones.svg", "disenos/escritorio/01-portalapices.svg", "disenos/escritorio/01-portalapices.json", "disenos/escritorio/02-soporte-auriculares.svg", "disenos/escritorio/02-soporte-auriculares.json", "disenos/escritorio/03-organizador-cartas.svg", "disenos/escritorio/03-organizador-cartas.json", "disenos/escritorio/04-separadores-libros.svg", "disenos/para-el-laser/01-prueba-ajuste.svg", "disenos/para-el-laser/02-topes-L.svg", "disenos/para-el-laser/03-plantilla-posavasos.svg", "disenos/para-el-laser/04-reglas-mesa.svg", "disenos/relojes/01-reloj-clasico.svg", "disenos/relojes/02-reloj-minimalista.svg", "disenos/relojes/03-reloj-romano.svg", "disenos/joyeria/01-arbol-joyas.svg", "disenos/joyeria/01-arbol-joyas.json", "disenos/joyeria/02-soporte-pendientes.svg", "disenos/joyeria/02-soporte-pendientes.json", "disenos/joyeria/03-bandeja-anillos.svg", "disenos/pendientes/01-gota-calada.svg", "disenos/pendientes/02-hoja.svg", "disenos/pendientes/03-arcoiris.svg", "disenos/pendientes/04-media-luna.svg", "disenos/pendientes/05-triangulo.svg", "disenos/pendientes/06-corazon-calado.svg", "disenos/decoracion-montar/01-arbol-cruzado.svg", "disenos/decoracion-montar/01-arbol-cruzado.json", "disenos/decoracion-montar/02-estrella-3d.svg", "disenos/decoracion-montar/02-estrella-3d.json", "disenos/decoracion-montar/03-bola-3d.svg", "disenos/decoracion-montar/03-bola-3d.json", "disenos/decoracion-montar/04-reno.svg", "disenos/decoracion-montar/04-reno.json", "disenos/puzles-juegos/01-tres-en-raya.svg", "disenos/puzles-juegos/02-tangram.svg", "disenos/puzles-juegos/03-puzle-12-piezas.svg", "disenos/puzles-juegos/04-laberinto.svg", "disenos/animales-montar/01-dinosaurio.svg", "disenos/animales-montar/01-dinosaurio.json", "disenos/animales-montar/02-elefante.svg", "disenos/animales-montar/02-elefante.json", "disenos/animales-montar/03-jirafa.svg", "disenos/animales-montar/03-jirafa.json", "disenos/animales-montar/04-caballo.svg", "disenos/animales-montar/04-caballo.json", "disenos/vehiculos-montar/01-avion.svg", "disenos/vehiculos-montar/01-avion.json", "disenos/vehiculos-montar/02-coche.svg", "disenos/vehiculos-montar/02-coche.json", "disenos/vehiculos-montar/03-tractor.svg", "disenos/vehiculos-montar/03-tractor.json", "disenos/vehiculos-montar/04-velero.svg", "disenos/vehiculos-montar/04-velero.json", "disenos/juguetes/01-encajable-formas.svg", "disenos/juguetes/02-tablero-damas.svg", "disenos/juguetes/03-fichas-damas.svg", "disenos/juguetes/04-juego-memoria.svg", "disenos/juguetes/05-peonza.svg", "disenos/farolillos/01-farol-estrellas.svg", "disenos/farolillos/01-farol-estrellas.json", "disenos/farolillos/02-farol-corazones.svg", "disenos/farolillos/02-farol-corazones.json", "disenos/farolillos/03-farol-arboles.svg", "disenos/farolillos/03-farol-arboles.json",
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
  // fotos o dibujos compartidos desde la galería, WhatsApp, etc. (Compartir → K40 Studio)
  if (req.method === "POST" && url.pathname.endsWith("/compartir")) {
    e.respondWith((async () => {
      try {
        const fd = await req.formData(), files = fd.getAll("files").filter(f => f && f.size), c = await caches.open("k40-compartido");
        for (const k of await c.keys()) await c.delete(k);
        let i = 0;
        for (const f of files) await c.put(new Request("./compartido/" + (i++) + "/" + encodeURIComponent(f.name || "imagen")), new Response(f, { headers: { "Content-Type": f.type || "application/octet-stream", "X-Nombre": encodeURIComponent(f.name || "imagen") } }));
      } catch (err) {}
      return Response.redirect(new URL("./?compartido=1", self.registration.scope).href, 303);
    })());
    return;
  }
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

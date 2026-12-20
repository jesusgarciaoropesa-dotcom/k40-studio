/* raster.js — imágenes: ajustes (brillo, contraste, gamma, nitidez), tramados y montaje de la capa de grabado.
   Convención de bits: 0 = grabar (oscuro), 255 = no grabar. */
(function () {
  "use strict";
  const R = {};
  // Nombres para la pantalla
  R.MODES = [
    ["jarvis", "Jarvis · fotos suaves"],
    ["stucki", "Stucki · fotos nítidas"],
    ["floyd", "Floyd–Steinberg · clásico"],
    ["atkinson", "Atkinson · contraste, dibujos"],
    ["sierra", "Sierra Lite · rápido"],
    ["bayer", "Bayer · trama de puntos"],
    ["halftone", "Semitono · puntos de periódico"],
    ["threshold", "Blanco y negro · logos y texto"],
    ["pass", "Tal cual · ya tramada"],
  ];
  const KERNELS = {
    floyd: [[1, 0, 7], [-1, 1, 3], [0, 1, 5], [1, 1, 1]].map(k => [k[0], k[1], k[2] / 16]),
    jarvis: [[1, 0, 7], [2, 0, 5], [-2, 1, 3], [-1, 1, 5], [0, 1, 7], [1, 1, 5], [2, 1, 3], [-2, 2, 1], [-1, 2, 3], [0, 2, 5], [1, 2, 3], [2, 2, 1]].map(k => [k[0], k[1], k[2] / 48]),
    stucki: [[1, 0, 8], [2, 0, 4], [-2, 1, 2], [-1, 1, 4], [0, 1, 8], [1, 1, 4], [2, 1, 2], [-2, 2, 1], [-1, 2, 2], [0, 2, 4], [1, 2, 2], [2, 2, 1]].map(k => [k[0], k[1], k[2] / 42]),
    atkinson: [[1, 0, 1], [2, 0, 1], [-1, 1, 1], [0, 1, 1], [1, 1, 1], [0, 2, 1]].map(k => [k[0], k[1], k[2] / 8]),
    sierra: [[1, 0, 2], [-1, 1, 1], [0, 1, 1]].map(k => [k[0], k[1], k[2] / 4]),
  };
  const BAYER8 = (() => { const m = [[0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26], [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22], [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25], [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21]]; return m.map(r => r.map(v => (v + 0.5) * 4)); })();

  R.defaults = () => ({ mode: "jarvis", brightness: 0, contrast: 0, gamma: 1, sharpen: 0, threshold: 128, invert: false, dotSize: 1, auto: false, white: 0, dotMm: 0, preset: "", multi: 0 });
  // Puntos de partida para fotos según el material. El láser quema algo más ancho que cada punto ("ganancia de punto"),
  // sobre todo en DM: por eso se aclaran los medios tonos, se protegen los blancos y se trama con un punto más grande.
  // Son valores orientativos: afínalos con la escala de grises de prueba.
  R.PRESETS = [
    ["", "Personalizado"],
    ["mdf", "DM / MDF", { mode: "jarvis", auto: true, gamma: 1.8, contrast: 15, brightness: 0, sharpen: 45, white: 6, dotMm: 0.2 }],
    ["ply", "Contrachapado o madera clara", { mode: "jarvis", auto: true, gamma: 1.5, contrast: 12, brightness: 0, sharpen: 40, white: 4, dotMm: 0.15 }],
    ["dark", "Madera oscura", { mode: "stucki", auto: true, gamma: 1.4, contrast: 25, brightness: 0, sharpen: 40, white: 5, dotMm: 0.15 }],
    ["leather", "Cuero", { mode: "jarvis", auto: true, gamma: 1.6, contrast: 10, brightness: 0, sharpen: 30, white: 5, dotMm: 0.2 }],
    ["card", "Cartón o papel", { mode: "atkinson", auto: true, gamma: 1.7, contrast: 20, brightness: 0, sharpen: 30, white: 8, dotMm: 0.25 }],
    ["slate", "Pizarra, vidrio o metal pintado (se invierte)", { mode: "stucki", auto: true, invert: true, gamma: 1.2, contrast: 20, brightness: 0, sharpen: 40, white: 0, dotMm: 0.15 }],
  ];
  R.DOTS = [[0, "Lo más fino (0,1 mm)"], [0.15, "0,15 mm"], [0.2, "0,2 mm · DM y cuero"], [0.25, "0,25 mm"], [0.3, "0,3 mm · grueso"]];

  // gris (Float32, 0..255) a partir de los píxeles RGBA; alfa 0 => fuera (mask=0)
  R.adjust = function (gray, w, h, s) {
    if (s.auto) {   // niveles automáticos: estira del 1 % más oscuro al 1 % más claro
      const hist = new Uint32Array(256); let n = 0;
      for (let i = 0; i < gray.length; i++) { const v = gray[i]; if (v < 254.5) { hist[Math.max(0, Math.min(255, Math.round(v)))]++; n++; } }
      if (n > 50) {
        let lo = 0, hi = 255, acc = 0; const cut = n * 0.01;
        for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > cut) { lo = v; break; } }
        acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > cut) { hi = v; break; } }
        if (hi - lo > 10) for (let i = 0; i < gray.length; i++) { if (gray[i] < 254.5) gray[i] = Math.max(0, Math.min(255, (gray[i] - lo) * 255 / (hi - lo))); }
      }
    }
    const b = (s.brightness || 0) * 2.55, c = s.contrast || 0, f = (259 * (c + 255)) / (255 * (259 - c)), g = s.gamma || 1, inv = !!s.invert;
    const lut = new Float32Array(256);
    for (let v = 0; v < 256; v++) {
      let x = f * (v - 128) + 128 + b; x = Math.min(255, Math.max(0, x));
      x = 255 * Math.pow(x / 255, 1 / g);
      lut[v] = inv ? 255 - x : x;
    }
    if (s.sharpen > 0) {   // máscara de enfoque con radio ~2 px (realza rasgos sin ruido)
      const k = s.sharpen / 100 * 1.6, src = gray.slice(), tmp = new Float32Array(gray.length), bl = new Float32Array(gray.length), R2 = 2;
      for (let y = 0; y < h; y++) { let acc = 0; for (let x = -R2; x <= R2; x++) acc += src[y * w + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { tmp[y * w + x] = acc / (2 * R2 + 1); acc += src[y * w + Math.min(w - 1, x + R2 + 1)] - src[y * w + Math.max(0, x - R2)]; } }
      for (let x = 0; x < w; x++) { let acc = 0; for (let y = -R2; y <= R2; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { bl[y * w + x] = acc / (2 * R2 + 1); acc += tmp[Math.min(h - 1, y + R2 + 1) * w + x] - tmp[Math.max(0, y - R2) * w + x]; } }
      for (let i = 0; i < gray.length; i++) gray[i] = src[i] + k * (src[i] - bl[i]);
    }
    const wt = 255 - (s.white || 0) * 2.55;   // proteger los claros: lo más claro no se quema
    for (let i = 0; i < gray.length; i++) { let v = lut[Math.max(0, Math.min(255, Math.round(gray[i])))]; if (!inv && s.white && v >= wt) v = 255; gray[i] = v; }
    return gray;
  };
  // tramado: gray (se modifica), mask (Uint8 1 = dentro) -> Uint8 bits (0 = grabar)
  R.dither = function (gray, w, h, s, mask, aspectY, pxMm) {
    const mode = s.mode || "jarvis";
    // punto del láser más grande que el píxel: se trama a ese tamaño y luego se amplía (evita que los puntos se fundan)
    if (s.dotMm && pxMm && s.dotMm > pxMm * 1.4 && mode !== "halftone" && mode !== "pass") {
      const bx = Math.max(1, Math.round(s.dotMm / pxMm)), by = Math.max(1, Math.round(s.dotMm / (pxMm * (aspectY || 1))));
      const W = Math.ceil(w / bx), H = Math.ceil(h / by), g2 = new Float32Array(W * H), m2 = mask ? new Uint8Array(W * H) : null;
      for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
        let sum = 0, n = 0, mi = 0;
        for (let y = Y * by; y < Math.min(h, Y * by + by); y++) for (let x = X * bx; x < Math.min(w, X * bx + bx); x++) { const i = y * w + x; sum += gray[i]; n++; if (mask && mask[i]) mi++; }
        g2[Y * W + X] = n ? sum / n : 255; if (m2) m2[Y * W + X] = mi * 2 >= n ? 1 : 0;
      }
      const b2 = R.dither(g2, W, H, Object.assign({}, s, { dotMm: 0 }), m2, 1, 0), out = new Uint8Array(w * h).fill(255);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if ((!mask || mask[i]) && b2[Math.floor(y / by) * W + Math.floor(x / bx)] === 0) out[i] = 0; }
      return out;
    }
    const out = new Uint8Array(w * h).fill(255);
    const inM = i => !mask || mask[i];
    if (mode === "threshold" || mode === "pass") {
      const t = mode === "pass" ? 128 : (s.threshold || 128);
      for (let i = 0; i < out.length; i++) if (inM(i) && gray[i] < t) out[i] = 0;
      return out;
    }
    if (mode === "bayer") {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (inM(i) && gray[i] < BAYER8[y & 7][x & 7]) out[i] = 0; }
      return out;
    }
    if (mode === "halftone") {
      // celdas de 'cell' píxeles: punto redondo con área proporcional a la oscuridad
      const cell = Math.max(4, Math.round(6 * (s.dotSize || 1))), cy = Math.max(1, Math.round(cell / (aspectY || 1)));
      for (let by = 0; by < h; by += cy) for (let bx = 0; bx < w; bx += cell) {
        let sum = 0, n = 0;
        for (let y = by; y < Math.min(h, by + cy); y++) for (let x = bx; x < Math.min(w, bx + cell); x++) { const i = y * w + x; if (inM(i)) { sum += gray[i]; n++; } }
        if (!n) continue;
        const dark = 1 - sum / n / 255, r = Math.sqrt(dark / Math.PI) * 1.25; // radio relativo a la celda
        for (let y = by; y < Math.min(h, by + cy); y++) for (let x = bx; x < Math.min(w, bx + cell); x++) {
          const i = y * w + x; if (!inM(i)) continue;
          const dx = (x - bx + 0.5) / cell - 0.5, dy = (y - by + 0.5) / cy - 0.5;
          if (Math.hypot(dx, dy) < r) out[i] = 0;
        }
      }
      return out;
    }
    const K = KERNELS[mode] || KERNELS.floyd;
    for (let y = 0; y < h; y++) {
      const ltr = (y & 1) === 0; // serpentina: menos "gusanos"
      for (let xx = 0; xx < w; xx++) {
        const x = ltr ? xx : w - 1 - xx, i = y * w + x;
        if (!inM(i)) continue;
        const o = gray[i], n = o < 128 ? 0 : 255, e = o - n;
        if (n === 0) out[i] = 0;
        for (const [dx0, dy, kk] of K) {
          const dx = ltr ? dx0 : -dx0, nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < w && ny < h) gray[ny * w + nx] += e * kk;
        }
      }
    }
    return out;
  };

  // Grises por pasadas: nivel 0..N de cada punto (0 = no se quema, N = se quema en todas las pasadas).
  // Se reparte el error entre vecinos (como el tramado) para que el paso de un tono a otro sea suave.
  R.levels = function (gray, w, h, s, mask, aspectY, pxMm) {
    const N = Math.max(2, s.multi | 0), mode = s.mode || "jarvis";
    if (s.dotMm && pxMm && s.dotMm > pxMm * 1.4) {
      const bx = Math.max(1, Math.round(s.dotMm / pxMm)), by = Math.max(1, Math.round(s.dotMm / (pxMm * (aspectY || 1))));
      const W = Math.ceil(w / bx), H = Math.ceil(h / by), g2 = new Float32Array(W * H), m2 = mask ? new Uint8Array(W * H) : null;
      for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
        let sum = 0, n = 0, mi = 0;
        for (let y = Y * by; y < Math.min(h, Y * by + by); y++) for (let x = X * bx; x < Math.min(w, X * bx + bx); x++) { const i = y * w + x; sum += gray[i]; n++; if (mask && mask[i]) mi++; }
        g2[Y * W + X] = n ? sum / n : 255; if (m2) m2[Y * W + X] = mi * 2 >= n ? 1 : 0;
      }
      const l2 = R.levels(g2, W, H, Object.assign({}, s, { dotMm: 0 }), m2, 1, 0), out = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!mask || mask[i]) out[i] = l2[Math.floor(y / by) * W + Math.floor(x / bx)]; }
      return out;
    }
    const v = new Float32Array(w * h), out = new Uint8Array(w * h);
    for (let i = 0; i < v.length; i++) v[i] = (255 - gray[i]) / 255 * N;
    const K = mode === "threshold" ? null : (KERNELS[mode] || KERNELS.jarvis);
    for (let y = 0; y < h; y++) {
      const ltr = (y & 1) === 0;
      for (let xx = 0; xx < w; xx++) {
        const x = ltr ? xx : w - 1 - xx, i = y * w + x;
        if (mask && !mask[i]) continue;
        const q = Math.max(0, Math.min(N, Math.round(v[i]))), e = v[i] - q; out[i] = q;
        if (K) for (const [dx0, dy, kk] of K) { const dx = ltr ? dx0 : -dx0, nx = x + dx, ny = y + dy; if (nx >= 0 && nx < w && ny < h) v[ny * w + nx] += e * kk; }
      }
    }
    return out;
  };

  // Dibuja una fuente (canvas o imagen) con la matriz M (mm->mm) en una rejilla de pw x ph píxeles que cubre la caja 'box'
  // con px horizontales de pxW mm y verticales de pxH mm. Devuelve {gray, mask}.
  R.sample = function (src, M, box, pw, ph, srcW0, srcH0) {
    const c = document.createElement("canvas"); c.width = pw; c.height = ph;
    const g = c.getContext("2d"); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    const kx = pw / box.w, ky = ph / box.h;
    // mm de la mesa -> píxeles de la rejilla
    g.setTransform(kx, 0, 0, ky, -box.x * kx, -box.y * ky);
    // geometría natural (mm) -> mesa
    g.transform(M.a, M.b, M.c, M.d, M.e, M.f);
    // píxeles de la fuente -> geometría natural
    g.drawImage(src, 0, 0, srcW0, srcH0);
    const d = g.getImageData(0, 0, pw, ph).data, gray = new Float32Array(pw * ph), mask = new Uint8Array(pw * ph);
    for (let i = 0; i < pw * ph; i++) {
      const a = d[i * 4 + 3];
      if (a > 8) { mask[i] = 1; const v = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; gray[i] = 255 - (255 - v) * a / 255; }
      else gray[i] = 255;
    }
    return { gray, mask };
  };
  // Relleno de trazados cerrados (par-impar) en la rejilla -> bits
  R.fillPaths = function (paths, box, pw, ph, bits) {
    const c = document.createElement("canvas"); c.width = pw; c.height = ph;
    const g = c.getContext("2d"); const kx = pw / box.w, ky = ph / box.h;
    g.setTransform(kx, 0, 0, ky, -box.x * kx, -box.y * ky);
    g.beginPath();
    for (const p of paths) { g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.closePath(); }
    g.fillStyle = "#000"; g.fill("evenodd");
    const d = g.getImageData(0, 0, pw, ph).data;
    for (let i = 0; i < pw * ph; i++) if (d[i * 4 + 3] > 127) bits[i] = 0;
    return bits;
  };

  // Vista previa de una imagen ya tramada (color de la capa) para pintar en la mesa: canvas en la geometría natural
  R.previewCanvas = function (src, s, w0, h0, color, pxPerMm, bg) {
    const kk = Math.min(1, 1600 / Math.max(w0 * pxPerMm, h0 * pxPerMm)), ppm = pxPerMm * kk;
    const pw = Math.max(2, Math.round(w0 * ppm)), ph = Math.max(2, Math.round(h0 * ppm));
    const c = document.createElement("canvas"); c.width = pw; c.height = ph;
    const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, pw, ph);
    const d = g.getImageData(0, 0, pw, ph), gray = new Float32Array(pw * ph), mask = new Uint8Array(pw * ph);
    for (let i = 0; i < pw * ph; i++) {
      const a = d.data[i * 4 + 3]; mask[i] = a > 8 ? 1 : 0;
      const v = 0.299 * d.data[i * 4] + 0.587 * d.data[i * 4 + 1] + 0.114 * d.data[i * 4 + 2]; gray[i] = 255 - (255 - v) * a / 255;
    }
    R.adjust(gray, pw, ph, s);
    const [r, gg, b] = color;
    if (s.multi > 1) {   // grises por pasadas: cada nivel, un tono
      const lv = R.levels(gray, pw, ph, s, mask, 1, 1 / ppm), N = s.multi | 0;
      for (let i = 0; i < pw * ph; i++) {
        const k = i * 4, t = Math.pow(lv[i] / N, 0.85);
        if (!mask[i]) { d.data[k + 3] = 0; continue; }
        if (bg) { d.data[k] = bg[0] + (r - bg[0]) * t; d.data[k + 1] = bg[1] + (gg - bg[1]) * t; d.data[k + 2] = bg[2] + (b - bg[2]) * t; d.data[k + 3] = 255; }
        else { d.data[k] = r; d.data[k + 1] = gg; d.data[k + 2] = b; d.data[k + 3] = Math.round(255 * t); }
      }
      g.putImageData(d, 0, 0); return c;
    }
    const bits = R.dither(gray, pw, ph, s, mask, 1, 1 / ppm);
    for (let i = 0; i < pw * ph; i++) {
      const k = i * 4;
      if (bits[i] === 0) { d.data[k] = r; d.data[k + 1] = gg; d.data[k + 2] = b; d.data[k + 3] = 255; }
      else if (bg && mask[i]) { d.data[k] = bg[0]; d.data[k + 1] = bg[1]; d.data[k + 2] = bg[2]; d.data[k + 3] = 255; }   // material sin quemar
      else d.data[k + 3] = 0;
    }
    g.putImageData(d, 0, 0);
    return c;
  };
  R.hexToRgb = h => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h); return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [0, 0, 0]; };

  window.KR = R;
})();

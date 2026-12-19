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

  R.defaults = () => ({ mode: "jarvis", brightness: 0, contrast: 0, gamma: 1, sharpen: 0, threshold: 128, invert: false, dotSize: 1 });

  // gris (Float32, 0..255) a partir de los píxeles RGBA; alfa 0 => fuera (mask=0)
  R.adjust = function (gray, w, h, s) {
    const b = (s.brightness || 0) * 2.55, c = s.contrast || 0, f = (259 * (c + 255)) / (255 * (259 - c)), g = s.gamma || 1, inv = !!s.invert;
    const lut = new Float32Array(256);
    for (let v = 0; v < 256; v++) {
      let x = f * (v - 128) + 128 + b; x = Math.min(255, Math.max(0, x));
      x = 255 * Math.pow(x / 255, 1 / g);
      lut[v] = inv ? 255 - x : x;
    }
    for (let i = 0; i < gray.length; i++) gray[i] = lut[Math.max(0, Math.min(255, Math.round(gray[i])))];
    if (s.sharpen > 0) {
      const k = s.sharpen / 100, src = gray.slice();
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x, blur = (src[i - 1] + src[i + 1] + src[i - w] + src[i + w]) / 4;
        gray[i] = Math.min(255, Math.max(0, src[i] + k * 2 * (src[i] - blur)));
      }
    }
    return gray;
  };
  // tramado: gray (se modifica), mask (Uint8 1 = dentro) -> Uint8 bits (0 = grabar)
  R.dither = function (gray, w, h, s, mask, aspectY) {
    const mode = s.mode || "jarvis", out = new Uint8Array(w * h).fill(255);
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
  R.previewCanvas = function (src, s, w0, h0, color, pxPerMm) {
    const pw = Math.max(2, Math.min(1400, Math.round(w0 * pxPerMm))), ph = Math.max(2, Math.min(1400, Math.round(h0 * pxPerMm)));
    const c = document.createElement("canvas"); c.width = pw; c.height = ph;
    const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, pw, ph);
    const d = g.getImageData(0, 0, pw, ph), gray = new Float32Array(pw * ph), mask = new Uint8Array(pw * ph);
    for (let i = 0; i < pw * ph; i++) {
      const a = d.data[i * 4 + 3]; mask[i] = a > 8 ? 1 : 0;
      const v = 0.299 * d.data[i * 4] + 0.587 * d.data[i * 4 + 1] + 0.114 * d.data[i * 4 + 2]; gray[i] = 255 - (255 - v) * a / 255;
    }
    R.adjust(gray, pw, ph, s);
    const bits = R.dither(gray, pw, ph, s, mask, 1);
    const [r, gg, b] = color;
    for (let i = 0; i < pw * ph; i++) { const k = i * 4; d.data[k] = r; d.data[k + 1] = gg; d.data[k + 2] = b; d.data[k + 3] = bits[i] === 0 ? 255 : 0; }
    g.putImageData(d, 0, 0);
    return c;
  };
  R.hexToRgb = h => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h); return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [0, 0, 0]; };

  window.KR = R;
})();

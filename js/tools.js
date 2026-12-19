/* tools.js — generadores: plantillas, contorno de corte, cajas con dientes, códigos QR y paso de imagen a líneas.
   Todo trabaja en milímetros. Devuelve trazados (listas de puntos [x, y]). */
(function () {
  "use strict";
  const X = {};
  const circle = (cx, cy, r, n) => { n = n || Math.max(24, Math.round(r * 8)); const p = []; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / n; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return p; };
  X.circle = circle;
  const S = 1000; // escala para Clipper
  const toC = paths => paths.map(p => p.map(q => ({ X: Math.round(q[0] * S), Y: Math.round(q[1] * S) })));
  const fromC = paths => paths.map(p => { const r = p.map(q => [q.X / S, q.Y / S]); if (r.length) r.push(r[0].slice()); return r; });
  function union(paths, fill) {
    const C = ClipperLib, cl = new C.Clipper(), out = new C.Paths();
    cl.AddPaths(toC(paths), C.PolyType.ptSubject, true);
    cl.Execute(C.ClipType.ctUnion, out, fill, fill);
    return out;
  }
  function offsetC(cpaths, d) {
    const C = ClipperLib, co = new C.ClipperOffset(2, 0.02 * S), out = new C.Paths();
    co.AddPaths(cpaths, C.JoinType.jtRound, C.EndType.etClosedPolygon); co.Execute(out, d * S); return out;
  }

  // ------------------------------------------------------------------ plantillas ----
  // Cada plantilla: medidas por defecto, la caja donde va el texto y los trazados de corte (contorno + agujeros).
  X.TEMPLATES = {
    llavero: { name: "Llavero", w: 50, h: 20, text: "Nombre", build(w, h) { const r = Math.min(4, h / 3), hd = 5, hx = 3 + hd / 2 + 1; return { cut: [roundRect(0, 0, w, h, r), circle(hx, h / 2, hd / 2)], box: [hx + hd / 2 + 2.5, 2.5, w - 3, h - 2.5] }; } },
    etiqueta: { name: "Etiqueta colgante", w: 60, h: 30, text: "Regalo", build(w, h) { const c = Math.min(h / 2.5, 12), hd = 5; return { cut: [[[c, 0], [w - 3, 0], [w, 3], [w, h - 3], [w - 3, h], [c, h], [0, h / 2 + c * 0.25], [0, h / 2 - c * 0.25], [c, 0]], circle(c * 0.75, h / 2, hd / 2)], box: [c * 0.75 + hd / 2 + 3, 3, w - 3.5, h - 3] }; } },
    posavasos: { name: "Posavasos redondo", w: 90, h: 90, text: "Casa", build(w, h) { return { cut: [ellipse(w / 2, h / 2, w / 2, h / 2)], box: [w * 0.15, h * 0.3, w * 0.85, h * 0.7] }; } },
    posavasosCuadrado: { name: "Posavasos cuadrado", w: 90, h: 90, text: "Casa", build(w, h) { return { cut: [roundRect(0, 0, w, h, Math.min(8, w / 8))], box: [w * 0.1, h * 0.3, w * 0.9, h * 0.7] }; } },
    placa: { name: "Placa con 4 agujeros", w: 150, h: 50, text: "Taller", build(w, h) { const d = 4, m = 6; return { cut: [roundRect(0, 0, w, h, 5), circle(m, m, d / 2), circle(w - m, m, d / 2), circle(w - m, h - m, d / 2), circle(m, h - m, d / 2)], box: [m + d + 3, 5, w - m - d - 3, h - 5] }; } },
    cartel: { name: "Cartel de puerta", w: 200, h: 80, text: "Bienvenidos", build(w, h) { const d = 4; return { cut: [roundRect(0, 0, w, h, Math.min(10, h / 6)), circle(w * 0.15, 7, d / 2), circle(w * 0.85, 7, d / 2)], box: [w * 0.07, 14, w * 0.93, h - 8] }; } },
  };
  function roundRect(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2)); if (!r) return [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
    const p = [], arc = (cx, cy, a0) => { const n = Math.max(6, Math.round(r * 3)); for (let i = 0; i <= n; i++) { const a = a0 + i * Math.PI / 2 / n; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    arc(x + w - r, y + r, -Math.PI / 2); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, Math.PI / 2); arc(x + r, y + r, Math.PI); p.push(p[0].slice()); return p;
  }
  function ellipse(cx, cy, rx, ry) { const n = Math.max(48, Math.round((rx + ry) * 3)), p = []; for (let i = 0; i <= n; i++) { const a = i * 2 * Math.PI / n; p.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return p; }
  X.roundRect = roundRect;

  // Monta una plantilla: devuelve {cut, text} con el texto encajado en su caja (sin pasarse del alto pedido).
  X.buildTemplate = async function (t) {
    const T = X.TEMPLATES[t.kind], g = T.build(t.w, t.h), [x0, y0, x1, y1] = g.box, bw = x1 - x0, bh = y1 - y0;
    let text = [];
    if ((t.text || "").trim()) {
      const r = await KT.build({ text: t.text, font: t.font || "sans", size: 10, align: "center", lineHeight: 1.2 });
      const capMax = t.size || bh * 0.75;               // alto de mayúsculas deseado (mm)
      let k = capMax / 10;                              // KT.build con size 10 → 10 mm de mayúscula
      k = Math.min(k, bw / r.w0, bh / r.h0);            // que quepa en la caja
      const tw = r.w0 * k, th = r.h0 * k, dx = x0 + (bw - tw) / 2, dy = y0 + (bh - th) / 2;
      text = r.paths.map(p => p.map(q => [q[0] * k + dx, q[1] * k + dy]));
    }
    return { cut: g.cut, text };
  };

  // ------------------------------------------------------------------ contorno ----
  // Borde de corte alrededor de unos trazados (texto, logo...). d = distancia, join = unir las islas en una pieza,
  // ring = "left" | "top" | null para añadir una anilla con agujero de ringD mm.
  X.contour = function (paths, d, opt) {
    opt = opt || {}; const C = ClipperLib;
    const closed = paths.filter(p => p.length > 2).map(p => KG.isClosed(p) ? p : p.concat([p[0]]));
    if (!closed.length) throw new Error("Este diseño no tiene formas cerradas para hacerle contorno.");
    let u = union(closed, C.PolyFillType.pftNonZero);
    let o;
    if (opt.join !== false) { const R = Math.max(3, d * 1.5); o = offsetC(offsetC(u, d + R), -R); } // cierra los huecos entre letras
    else o = offsetC(u, d);
    let outer = o.filter(p => C.Clipper.Orientation(p));               // solo el borde exterior, sin agujeros
    let res = fromC(outer), holes = [];
    if (opt.ring) {
      const bb = KG.bbox(res), rd = opt.ringD || 5, R = rd / 2 + 3;
      const cx = opt.ring === "top" ? bb.x + bb.w / 2 : bb.x - R * 0.45, cy = opt.ring === "top" ? bb.y - R * 0.45 : bb.y + bb.h / 2;
      const merged = union(res.concat([circle(cx, cy, R)]), C.PolyFillType.pftNonZero).filter(p => C.Clipper.Orientation(p));
      res = fromC(merged);
      holes.push(circle(opt.ring === "top" ? cx : cx - 0.6, opt.ring === "top" ? cy - 0.6 : cy, rd / 2));
    }
    return res.map(p => KG.simplify(p, 0.03)).concat(holes);
  };

  // ------------------------------------------------------------------ cajas ----
  // Caja con uniones de dientes. W, D, H medidas EXTERIORES, T grosor del material. lid: con tapa.
  X.box = function (W, D, H, T, opt) {
    opt = opt || {};
    const fw = opt.finger || Math.max(T * 3, 6);
    const nOdd = L => { let n = Math.max(3, Math.round(L / fw)); if (n % 2 === 0) n++; return n; };
    // tipo de canto: "A" dientes en los extremos, "B" huecos en los extremos, "F" liso
    function panel(w, h, edges) {           // edges = [arriba, derecha, abajo, izquierda]
      const E = [[[0, 0], [1, 0], [0, 1]], [[w, 0], [0, 1], [-1, 0]], [[w, h], [-1, 0], [0, -1]], [[0, h], [0, -1], [1, 0]]]; // inicio, dirección, normal hacia dentro
      const L = [w, h, w, h], depth = (k, i) => { const e = edges[k]; if (e === "F") return 0; return (i % 2 === 0) === (e === "A") ? 0 : T; };
      const segs = k => edges[k] === "F" ? 1 : nOdd(L[k]);
      const pts = [];
      for (let k = 0; k < 4; k++) {
        const [s, u, nrm] = E[k], n = segs(k), len = L[k] / n;
        const prev = (k + 3) % 4, next = (k + 1) % 4;
        const dPrev = depth(prev, segs(prev) - 1), dNext = depth(next, 0);
        for (let i = 0; i < n; i++) {
          const d = depth(k, i);
          let a = i * len, b = (i + 1) * len;
          if (i === 0) a += dPrev; if (i === n - 1) b -= dNext;
          pts.push([s[0] + u[0] * a + nrm[0] * d, s[1] + u[1] * a + nrm[1] * d]);
          pts.push([s[0] + u[0] * b + nrm[0] * d, s[1] + u[1] * b + nrm[1] * d]);
        }
      }
      const clean = []; for (const p of pts) { const q = clean[clean.length - 1]; if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-6) clean.push(p); }
      clean.push(clean[0].slice()); return clean;
    }
    const top = opt.lid ? "A" : "F";
    const parts = [
      ["Frente", panel(W, H, [top, "A", "A", "A"])], ["Trasera", panel(W, H, [top, "A", "A", "A"])],
      ["Lado", panel(D, H, [opt.lid ? "A" : "F", "B", "A", "B"])], ["Lado", panel(D, H, [opt.lid ? "A" : "F", "B", "A", "B"])],
      ["Fondo", panel(W, D, ["B", "B", "B", "B"])],
    ];
    if (opt.lid) parts.push(["Tapa", panel(W, D, ["B", "B", "B", "B"])]);
    // colocación: en filas, que quepa en el ancho de la mesa
    const gap = 3, maxW = opt.bedW || 300; let x = 0, y = 0, rowH = 0; const out = [];
    for (const [name, p] of parts) {
      const bb = KG.bbox([p]);
      if (x > 0 && x + bb.w > maxW) { x = 0; y += rowH + gap; rowH = 0; }
      out.push({ name, path: p.map(q => [q[0] + x, q[1] + y]) });
      x += bb.w + gap; rowH = Math.max(rowH, bb.h);
    }
    return out;
  };

  // ------------------------------------------------------------------ QR ----
  // Devuelve cuadrados (unidos por filas) de un código QR de lado `size` mm, con margen de 1 módulo.
  X.qr = function (text, size, ecl) {
    if (!window.qrcode) throw new Error("Falta la librería de QR.");
    qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
    const q = qrcode(0, ecl || "M"); q.addData(text); q.make();
    const n = q.getModuleCount(), m = size / (n + 2), paths = [];
    for (let r = 0; r < n; r++) {
      let c = 0;
      while (c < n) {
        if (!q.isDark(r, c)) { c++; continue; }
        let e = c; while (e < n && q.isDark(r, e)) e++;
        const x0 = (c + 1) * m, x1 = (e + 1) * m, y0 = (r + 1) * m, y1 = (r + 2) * m;
        paths.push([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]); c = e;
      }
    }
    // une los rectángulos de filas contiguas en formas limpias
    const C = ClipperLib, u = union(paths, C.PolyFillType.pftNonZero);
    return { paths: fromC(u), modules: n, moduleMm: m };
  };

  // ------------------------------------------------------------------ imagen a líneas ----
  // Contornos de las zonas oscuras de una imagen (marching squares). canvas: imagen; w0,h0: tamaño del objeto (unidades locales).
  X.trace = function (canvas, w0, h0, opt) {
    opt = opt || {};
    const maxPx = 700, k = Math.min(1, maxPx / Math.max(canvas.width, canvas.height));
    const W = Math.max(2, Math.round(canvas.width * k)), H = Math.max(2, Math.round(canvas.height * k));
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.drawImage(canvas, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, th = opt.threshold == null ? 128 : opt.threshold;
    // malla con borde blanco de 1 px para que todas las formas queden cerradas
    const GW = W + 2, GH = H + 2, on = new Uint8Array(GW * GH);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      on[(y + 1) * GW + x + 1] = (opt.invert ? v >= th : v < th) ? 1 : 0;
    }
    // segmentos por celda, unidos después por sus extremos
    const segs = new Map(), key = (x, y) => x * 2 + "," + y * 2;
    const add = (a, b) => { const ka = key(a[0], a[1]); if (!segs.has(ka)) segs.set(ka, []); segs.get(ka).push(b); };
    for (let y = 0; y < GH - 1; y++) for (let x = 0; x < GW - 1; x++) {
      const tl = on[y * GW + x], tr = on[y * GW + x + 1], br = on[(y + 1) * GW + x + 1], bl = on[(y + 1) * GW + x];
      const idx = tl * 8 + tr * 4 + br * 2 + bl;
      if (idx === 0 || idx === 15) continue;
      const T_ = [x + 0.5, y], R_ = [x + 1, y + 0.5], B_ = [x + 0.5, y + 1], L_ = [x, y + 0.5];
      // orientación: la zona oscura queda a la derecha del segmento
      const table = { 1: [[B_, L_]], 2: [[R_, B_]], 3: [[R_, L_]], 4: [[T_, R_]], 5: [[T_, L_], [B_, R_]], 6: [[T_, B_]], 7: [[T_, L_]], 8: [[L_, T_]], 9: [[B_, T_]], 10: [[L_, B_], [R_, T_]], 11: [[R_, T_]], 12: [[L_, R_]], 13: [[B_, R_]], 14: [[L_, B_]] };
      for (const [a, b] of table[idx]) add(a, b);
    }
    const loops = [], sx = w0 / W, sy = h0 / H, minLen = opt.minMm || 1.5;
    for (const [k0, list] of segs) {
      while (list.length) {
        const start = k0.split(",").map(v => +v / 2); let cur = list.pop(); const pts = [start, cur];
        let guard = 0;
        while (guard++ < 1e6) {
          const kk = key(cur[0], cur[1]), nx = segs.get(kk); if (!nx || !nx.length) break;
          cur = nx.pop(); pts.push(cur); if (cur[0] === start[0] && cur[1] === start[1]) break;
        }
        const mm = pts.map(p => [(p[0] - 1) * sx, (p[1] - 1) * sy]);
        if (KG.length(mm) >= minLen) loops.push(mm);
      }
    }
    // suaviza un poco y simplifica
    const smooth = p => { if (p.length < 5) return p; const r = []; for (let i = 0; i < p.length - 1; i++) { const a = p[(i - 1 + p.length - 1) % (p.length - 1)], b = p[i], c2 = p[i + 1]; r.push([(a[0] + 2 * b[0] + c2[0]) / 4, (a[1] + 2 * b[1] + c2[1]) / 4]); } r.push(r[0].slice()); return r; };
    let out = loops.map(p => KG.simplify(smooth(p), opt.tol || Math.max(sx, sy) * 0.35));
    if (opt.outerOnly) {
      const C = ClipperLib, u = union(out, C.PolyFillType.pftEvenOdd), outers = u.filter(p => C.Clipper.Orientation(p));
      out = fromC(union(fromC(outers), C.PolyFillType.pftNonZero).filter(p => C.Clipper.Orientation(p)));
    }
    return out.filter(p => p.length > 3);
  };

  window.KX = X;
})();

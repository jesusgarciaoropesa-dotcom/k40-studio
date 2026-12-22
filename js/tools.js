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
  // Plantillas editables: cada una son solo valores de partida. Todo se puede cambiar en el panel.
  // t = {kind, w, h, shape, r, holes, holeD, margin, text, font, size, align, frame, frameInset, icon, iconPos, contourD, join, custom}
  X.SHAPES = [["round", "Rectángulo redondeado"], ["rect", "Rectángulo"], ["ellipse", "Círculo u óvalo"], ["tag", "Etiqueta"], ["heart", "Corazón"], ["star", "Estrella"], ["hex", "Hexágono"], ["octagon", "Octógono"], ["diamond", "Rombo"],
    ["shield", "Escudo"], ["drop", "Gota"], ["cloud", "Nube"], ["bubble", "Bocadillo (cómic)"], ["flower", "Flor"], ["text", "Con la forma del texto"], ["custom", "Forma libre (editada a mano)"]];
  X.CONTOURS = [["round", "Sigue la forma (redondeado)"], ["sharp", "Sigue la forma (con picos)"], ["roundrect", "Rectángulo redondeado"], ["rect", "Rectángulo"], ["capsule", "Cápsula"], ["ellipse", "Círculo u óvalo"]];
  X.HOLES = [["none", "Sin agujeros"], ["left", "Uno a la izquierda"], ["right", "Uno a la derecha"], ["top", "Uno arriba"], ["top2", "Dos arriba"], ["corners", "Cuatro en las esquinas"]];
  X.ICONS = [["none", "Sin icono"], ["heart", "Corazón"], ["star", "Estrella"], ["paw", "Huella"], ["house", "Casa"], ["leaf", "Hoja"]];
  const base = { r: 4, holes: "none", holeD: 5, margin: 2.5, font: "sans", size: 0, align: "center", frame: false, frameInset: 3, icon: "none", iconPos: "left", contourD: 3, join: true };
  X.TEMPLATES = {
    llavero: { name: "Llavero", w: 50, h: 20, text: "Nombre", shape: "round", r: 4, holes: "left" },
    llaveroNombre: { name: "Llavero con la forma del nombre", w: 60, h: 20, text: "Lucía", shape: "text", holes: "left", size: 12, font: "script", contourD: 2.5 },
    etiqueta: { name: "Etiqueta colgante", w: 60, h: 30, text: "Regalo", shape: "tag", holes: "left" },
    corazon: { name: "Llavero corazón", w: 45, h: 42, text: "Ana", shape: "heart", holes: "top", holeD: 4 },
    posavasos: { name: "Posavasos redondo", w: 90, h: 90, text: "Casa", shape: "ellipse", frame: true, frameInset: 4 },
    posavasosCuadrado: { name: "Posavasos cuadrado", w: 90, h: 90, text: "Casa", shape: "round", r: 8, frame: true, frameInset: 4 },
    placa: { name: "Placa con 4 agujeros", w: 150, h: 50, text: "Taller", shape: "round", r: 5, holes: "corners", holeD: 4, margin: 3 },
    cartel: { name: "Cartel de puerta", w: 200, h: 80, text: "Bienvenidos", shape: "round", r: 10, holes: "top2", holeD: 4, frame: true, frameInset: 5 },
    medalla: { name: "Escudo / medalla", w: 50, h: 60, text: "Nº 1", shape: "shield", holes: "top", holeD: 4, frame: true, frameInset: 3 },
    hexagono: { name: "Hexágono", w: 60, h: 52, text: "Hola", shape: "hex", frame: true, frameInset: 3 },
    estrella: { name: "Estrella", w: 60, h: 57, text: "Campeón", shape: "star", holes: "top", holeD: 4 },
    nube: { name: "Nube", w: 80, h: 50, text: "Dulces sueños", shape: "cloud" },
    bocadillo: { name: "Bocadillo de cómic", w: 80, h: 50, text: "¡Hola!", shape: "bubble", font: "bangers" },
    flor: { name: "Flor", w: 60, h: 60, text: "Mamá", shape: "flower", holes: "top", holeD: 4, font: "script" },
    gota: { name: "Gota", w: 40, h: 56, text: "Eva", shape: "drop", holes: "top", holeD: 4 },
    mascota: { name: "Chapa de mascota", w: 32, h: 32, text: "Toby", shape: "ellipse", holes: "top", holeD: 3, icon: "paw", iconPos: "top" },
  };
  X.newTemplate = kind => Object.assign({ kind }, base, JSON.parse(JSON.stringify(X.TEMPLATES[kind])));
  function roundRect(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2)); if (!r) return [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
    const p = [], arc = (cx, cy, a0) => { const n = Math.max(6, Math.round(r * 3)); for (let i = 0; i <= n; i++) { const a = a0 + i * Math.PI / 2 / n; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    arc(x + w - r, y + r, -Math.PI / 2); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, Math.PI / 2); arc(x + r, y + r, Math.PI); p.push(p[0].slice()); return p;
  }
  function ellipse(cx, cy, rx, ry) { const n = Math.max(48, Math.round((rx + ry) * 3)), p = []; for (let i = 0; i <= n; i++) { const a = i * 2 * Math.PI / n; p.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return p; }
  X.roundRect = roundRect;
  function outline(t) {
    const w = t.w, h = t.h;
    switch (t.shape) {
      case "rect": return [[0, 0], [w, 0], [w, h], [0, h], [0, 0]];
      case "ellipse": return ellipse(w / 2, h / 2, w / 2, h / 2);
      case "tag": { const c = Math.min(h / 2.5, w / 4, 12); return [[c, 0], [w - 3, 0], [w, 3], [w, h - 3], [w - 3, h], [c, h], [0, h / 2 + c * 0.25], [0, h / 2 - c * 0.25], [c, 0]]; }
      case "heart": return KG.shape("heart", w, h)[0];
      case "hex": return [[w * 0.25, 0], [w * 0.75, 0], [w, h / 2], [w * 0.75, h], [w * 0.25, h], [0, h / 2], [w * 0.25, 0]];
      case "shield": { const p = [[0, 0], [w, 0], [w, h * 0.45]]; const n = 24; for (let i = 1; i <= n; i++) { const a = i / n; p.push([w - (w / 2) * a, h * 0.45 + (h * 0.55) * Math.sin(a * Math.PI / 2)]); } for (let i = 1; i <= n; i++) { const a = i / n; p.push([w / 2 - (w / 2) * a, h - (h * 0.55) * (1 - Math.cos(a * Math.PI / 2))]); } p.push([0, 0]); return p; }
      case "star": return KG.shape("star", w, h, { n: 5, inner: 0.5 })[0];
      case "octagon": { const c = Math.min(w, h) * 0.29; return [[c, 0], [w - c, 0], [w, c], [w, h - c], [w - c, h], [c, h], [0, h - c], [0, c], [c, 0]]; }
      case "diamond": return [[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2], [w / 2, 0]];
      case "drop": { const r = Math.min(w / 2, h * 0.38), pts = [[w / 2, 0]]; for (let i = 0; i < 72; i++) { const a = i / 72 * 2 * Math.PI; pts.push([w / 2 + r * Math.cos(a), h - r + r * Math.sin(a)]); } const hl = KG.hull(pts); hl.push(hl[0].slice()); return hl; }
      case "bubble": { const bh = h * 0.8, u = union([roundRect(0, 0, w, bh, Math.min(bh / 3, 10)), [[w * 0.18, bh - 1], [w * 0.38, bh - 1], [w * 0.12, h], [w * 0.18, bh - 1]]], ClipperLib.PolyFillType.pftNonZero); return fromC(u.filter(p => ClipperLib.Clipper.Orientation(p)))[0]; }
      case "cloud": { const cs = [[0.24, 0.62, 0.22, 0.3], [0.45, 0.42, 0.24, 0.38], [0.68, 0.5, 0.2, 0.32], [0.82, 0.68, 0.16, 0.24], [0.5, 0.75, 0.38, 0.22]].map(([x, y, rx, ry]) => ellipse(x * w, y * h, rx * w, ry * h)); const u = union(cs, ClipperLib.PolyFillType.pftNonZero); const r = fromC(u.filter(p => ClipperLib.Clipper.Orientation(p)))[0]; const b = KG.bbox([r]); return r.map(q => [(q[0] - b.x) / b.w * w, (q[1] - b.y) / b.h * h]); }
      case "flower": { const n = 6, cs = [ellipse(w / 2, h / 2, w * 0.28, h * 0.28)]; for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI - Math.PI / 2; cs.push(ellipse(w / 2 + Math.cos(a) * w * 0.3, h / 2 + Math.sin(a) * h * 0.3, w * 0.2, h * 0.2)); } const u = union(cs, ClipperLib.PolyFillType.pftNonZero); const r = fromC(u.filter(p => ClipperLib.Clipper.Orientation(p)))[0]; const b = KG.bbox([r]); return r.map(q => [(q[0] - b.x) / b.w * w, (q[1] - b.y) / b.h * h]); }
      case "custom": if (t.custom && t.custom.length > 2) return t.custom.map(q => [q[0] * w, q[1] * h]); return roundRect(0, 0, w, h, t.r);
      default: return roundRect(0, 0, w, h, t.r);
    }
  }
  // zona libre para texto e icono según la forma
  function innerBox(t) {
    const w = t.w, h = t.h, m = t.margin;
    switch (t.shape) {
      case "ellipse": return [w * 0.16 + m, h * 0.16 + m, w * 0.84 - m, h * 0.84 - m];
      case "heart": return [w * 0.2, h * 0.2, w * 0.8, h * 0.6];
      case "hex": return [w * 0.22 + m, h * 0.15 + m, w * 0.78 - m, h * 0.85 - m];
      case "shield": return [w * 0.12 + m, h * 0.1 + m, w * 0.88 - m, h * 0.62];
      case "tag": { const c = Math.min(h / 2.5, w / 4, 12); return [c * 0.6 + m, m, w - m - 1, h - m]; }
      case "star": return [w * 0.3, h * 0.4, w * 0.7, h * 0.7];
      case "octagon": return [w * 0.1 + m, h * 0.12 + m, w * 0.9 - m, h * 0.88 - m];
      case "diamond": return [w * 0.26, h * 0.3, w * 0.74, h * 0.7];
      case "drop": return [w * 0.18, h * 0.48, w * 0.82, h * 0.88];
      case "bubble": return [m + 2, m, w - m - 2, h * 0.8 - m];
      case "cloud": return [w * 0.18, h * 0.38, w * 0.82, h * 0.86];
      case "flower": return [w * 0.3, h * 0.33, w * 0.7, h * 0.67];
      default: return [m, m, w - m, h - m];
    }
  }
  function holeCenters(t) {
    const w = t.w, h = t.h, r = t.holeD / 2, e = t.margin + r + 0.5, B = innerBox(t);
    const midY = t.shape === "heart" ? h * 0.42 : h / 2;
    switch (t.holes) {
      case "left": return [[t.shape === "tag" ? Math.min(h / 2.5, w / 4, 12) * 0.75 : t.shape === "ellipse" || t.shape === "hex" ? Math.max(e, w * 0.08 + r + 1.5) : e, midY]];
      case "right": return [[w - (t.shape === "ellipse" || t.shape === "hex" ? Math.max(e, w * 0.08 + r + 1.5) : e), midY]];
      case "top": return [[w / 2, ({ heart: h * 0.3, drop: h * 0.3, star: h * 0.22, flower: h * 0.17, diamond: h * 0.18, cloud: h * 0.22 })[t.shape] || (t.shape === "ellipse" ? Math.max(e, h * 0.06 + r + 1.5) : e)]];
      case "top2": return [[w * 0.15, e], [w * 0.85, e]];
      case "corners": return [[e, e], [w - e, e], [w - e, h - e], [e, h - e]];
      default: return [];
    }
  }
  const ICON = {
    heart: (w, h) => KG.shape("heart", w, h),
    star: (w, h) => KG.shape("star", w, h, { n: 5, inner: 0.45 }),
    paw: (w, h) => [ellipse(w * 0.5, h * 0.68, w * 0.26, h * 0.22), ellipse(w * 0.18, h * 0.38, w * 0.1, h * 0.13), ellipse(w * 0.38, h * 0.2, w * 0.1, h * 0.14), ellipse(w * 0.62, h * 0.2, w * 0.1, h * 0.14), ellipse(w * 0.82, h * 0.38, w * 0.1, h * 0.13)],
    house: (w, h) => [[[w * 0.5, 0], [w, h * 0.45], [w * 0.85, h * 0.45], [w * 0.85, h], [w * 0.15, h], [w * 0.15, h * 0.45], [0, h * 0.45], [w * 0.5, 0]]],
    leaf: (w, h) => { const p = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI; p.push([w / 2 + Math.sin(a) * w * 0.42, a / Math.PI * h]); } for (let i = 40; i >= 0; i--) { const a = i / 40 * Math.PI; p.push([w / 2 - Math.sin(a) * w * 0.42, a / Math.PI * h]); } return [p]; },
  };
  // Dibujo pequeño de una plantilla para el selector (sin texto)
  X.previewSVG = function (kind) {
    const t = X.newTemplate(kind), k = Math.min(52 / t.w, 32 / t.h), ox = (56 - t.w * k) / 2, oy = (36 - t.h * k) / 2;
    const d = p => "M" + p.map(q => (q[0] * k + ox).toFixed(1) + " " + (q[1] * k + oy).toFixed(1)).join("L") + "Z";
    let paths = [];
    if (t.shape === "text") { const w = t.w, h = t.h; paths = [roundRect(0, h * 0.15, w, h * 0.7, h * 0.35), circle(h * 0.32, h / 2, h * 0.12)]; return `<path d="${paths.map(d).join("")}"/>` + `<path d="M${(ox + t.w * k * 0.32).toFixed(1)} 18c4-6 8 6 12 0s8 6 12 0 6 4 8 1"/>`; }
    paths.push(outline(t)); for (const [x, y] of holeCenters(t)) paths.push(circle(x, y, t.holeD / 2, 16));
    let extra = "";
    if (t.frame) { try { paths = paths.concat(X.offsetPaths([outline(t)], -Math.abs(t.frameInset)).map(p => p.slice(0, -1))); } catch (e) {} }
    const B = innerBox(t), cy = ((B[1] + B[3]) / 2) * k + oy;
    extra = `<path d="M${((B[0] + (t.holes === "left" ? t.holeD + 3 : 2)) * k + ox).toFixed(1)} ${cy.toFixed(1)}H${((B[2] - 2) * k + ox).toFixed(1)}"/>`;
    return `<path d="${paths.map(d).join("")}"/>` + extra;
  };
  X.offsetPaths = function (paths, d) { return fromC(offsetC(union(paths, ClipperLib.PolyFillType.pftNonZero), d)); };

  // Monta la plantilla: {cut: [contorno, agujeros...], text: [...], icon: [...], frame: [...], w, h}
  X.buildTemplate = async function (t) {
    const out = { cut: [], text: [], icon: [], frame: [], w: t.w, h: t.h };
    if (t.shape === "text") {   // contorno que sigue la forma del texto
      const r = await KT.build({ text: (t.text || " ").trim() || " ", font: t.font || "sans", size: t.size || 10, align: t.align || "center", lineHeight: 1.15 });
      const ring = t.holes === "left" || t.holes === "right" || t.holes === "top" ? (t.holes === "top" ? "top" : "left") : null;
      let txt = r.paths;
      if (t.holes === "right") { const W = r.w0; txt = txt.map(p => p.map(q => [W - q[0], q[1]])); }  // anilla a la derecha: se calcula reflejado
      let cps = X.contour(txt, t.contourD || 3, { join: t.join !== false, ring, ringD: t.holeD, style: t.cstyle || "round" });
      if (t.holes === "right") { const W = r.w0; cps = cps.map(p => p.map(q => [W - q[0], q[1]])); txt = r.paths; }
      const bb = KG.bbox(cps), sh = p => p.map(q => [q[0] - bb.x, q[1] - bb.y]);
      out.cut = cps.map(sh); out.text = txt.map(sh); out.w = bb.w; out.h = bb.h;
      return out;
    }
    const ol = outline(t); out.cut.push(ol);
    const hc = holeCenters(t); for (const [x, y] of hc) out.cut.push(circle(x, y, t.holeD / 2));
    if (t.frame) { try { out.frame = X.offsetPaths([ol], -Math.abs(t.frameInset || 3)).filter(p => p.length > 3); } catch (e) {} }
    // caja libre: quita la franja de los agujeros
    let [x0, y0, x1, y1] = innerBox(t); const r = t.holeD / 2, gap = 2;
    if (t.frame) { const fi = Math.abs(t.frameInset || 3) + 1.5; x0 = Math.max(x0, fi); y0 = Math.max(y0, fi); x1 = Math.min(x1, t.w - fi); y1 = Math.min(y1, t.h - fi); }
    if (t.holes === "left") x0 = Math.max(x0, hc[0][0] + r + gap);
    if (t.holes === "right") x1 = Math.min(x1, hc[0][0] - r - gap);
    if (t.holes === "top" || t.holes === "top2") y0 = Math.max(y0, hc[0][1] + r + gap * 0.7);
    if (t.holes === "corners") { x0 = Math.max(x0, hc[0][0] + r + gap); x1 = Math.min(x1, hc[1][0] - r - gap); }
    if (x1 - x0 < 2 || y1 - y0 < 2) return out;
    // icono
    if (t.icon && t.icon !== "none" && ICON[t.icon]) {
      const bw = x1 - x0, bh = y1 - y0, hasText = (t.text || "").trim().length > 0;
      let ix, iy, is;
      if (t.iconPos === "top") { is = Math.min(bh * (hasText ? 0.42 : 0.9), bw * (hasText ? 0.6 : 0.9)); ix = x0 + (bw - is) / 2; iy = y0; if (hasText) y0 += is + gap * 0.6; }
      else { is = Math.min(bh * 0.8, bw * (hasText ? 0.3 : 0.9)); iy = y0 + (bh - is) / 2; if (t.iconPos === "right") { ix = x1 - is; if (hasText) x1 -= is + gap; } else { ix = x0; if (hasText) x0 += is + gap; } }
      if (!hasText) { ix = x0 + (bw - is) / 2; iy = y0 + (bh - is) / 2; }
      out.icon = ICON[t.icon](is, is).map(p => p.map(q => [q[0] + ix, q[1] + iy]));
    }
    if ((t.text || "").trim() && x1 - x0 > 2 && y1 - y0 > 2) {
      const bw = x1 - x0, bh = y1 - y0;
      const rt = await KT.build({ text: t.text, font: t.font || "sans", size: 10, align: t.align || "center", lineHeight: 1.2 });
      const capMax = t.size || bh;
      let k = Math.min(capMax / 10, bw / rt.w0, bh / rt.h0);
      const tw = rt.w0 * k, th = rt.h0 * k, dx = t.align === "left" ? x0 : t.align === "right" ? x1 - tw : x0 + (bw - tw) / 2, dy = y0 + (bh - th) / 2;
      out.text = rt.paths.map(p => p.map(q => [q[0] * k + dx, q[1] * k + dy]));
    }
    return out;
  };

  // ------------------------------------------------------------------ contorno ----
  // Borde de corte alrededor de unos trazados (texto, logo...). d = distancia, join = unir las islas en una pieza,
  // ring = "left" | "top" | null para añadir una anilla con agujero de ringD mm.
  X.contour = function (paths, d, opt) {
    opt = opt || {}; const C = ClipperLib;
    const closed = paths.filter(p => p.length > 2).map(p => KG.isClosed(p) ? p : p.concat([p[0]]));
    if (!closed.length) throw new Error("Este diseño no tiene formas cerradas para hacerle contorno.");
    let u = union(closed, C.PolyFillType.pftNonZero);
    let o, style = opt.style || "round";
    if (["rect", "roundrect", "ellipse", "capsule"].includes(style)) {   // formas alrededor de todo el diseño
      const bb = KG.bbox(closed), x0 = bb.x - d, y0 = bb.y - d, w = bb.w + 2 * d, h = bb.h + 2 * d;
      let shp;
      if (style === "rect") shp = roundRect(x0, y0, w, h, 0);
      else if (style === "roundrect") shp = roundRect(x0, y0, w, h, Math.min(h / 3, w / 3, 3 + d));
      else if (style === "capsule") shp = roundRect(x0, y0, w, h, h / 2);
      else { const k = Math.SQRT2; shp = ellipse(bb.x + bb.w / 2, bb.y + bb.h / 2, bb.w / 2 * k + d, bb.h / 2 * k + d); }
      o = toC([shp]);
    } else if (style === "sharp") {   // sigue la forma con esquinas en pico
      const Cc = ClipperLib, off = (paths, dd) => { const co = new Cc.ClipperOffset(3, 0.02 * S), out = new Cc.Paths(); co.AddPaths(paths, Cc.JoinType.jtMiter, Cc.EndType.etClosedPolygon); co.Execute(out, dd * S); return out; };
      if (opt.join !== false) { const R = Math.max(3, d * 1.5); o = off(offsetC(u, d + R), -R); o = off(o, 0); } else o = off(u, d);
    } else {
      if (opt.join !== false) { const R = Math.max(3, d * 1.5); o = offsetC(offsetC(u, d + R), -R); } // cierra los huecos entre letras
      else o = offsetC(u, d);
    }
    let outer = o.filter(p => C.Clipper.Orientation(p));               // solo el borde exterior, sin agujeros
    if (!outer.length) outer = o;
    let res = fromC(outer), holes = [];
    if (opt.ring) {
      // la anilla se engancha en el punto real del borde más arriba (o más a la izquierda),
      // el más cercano al centro, para que siempre quede unida al contorno
      const bb = KG.bbox(res), rd = opt.ringD || 5, R = rd / 2 + 3, top = opt.ring === "top";
      const all = []; for (const p of res) for (const q of p) all.push(q);
      const ext = top ? Math.min(...all.map(q => q[1])) : Math.min(...all.map(q => q[0]));
      const cand = all.filter(q => (top ? q[1] : q[0]) <= ext + Math.max(1, R * 0.4));
      const mid = top ? bb.x + bb.w / 2 : bb.y + bb.h / 2;
      const pt = cand.reduce((a, q) => Math.abs((top ? q[0] : q[1]) - mid) < Math.abs((top ? a[0] : a[1]) - mid) ? q : a, cand[0]);
      let ok = false;
      for (const f of [0.45, 0.3, 0.15, 0]) {
        const cx = top ? pt[0] : pt[0] - R * f, cy = top ? pt[1] - R * f : pt[1];
        const merged = union(res.concat([circle(cx, cy, R)]), C.PolyFillType.pftNonZero).filter(p => C.Clipper.Orientation(p));
        if (merged.length <= outer.length) {   // ha quedado unida: no hay una pieza más
          res = fromC(merged); holes.push(circle(top ? cx : cx - 0.6, top ? cy - 0.6 : cy, rd / 2)); ok = true; break;
        }
      }
      if (!ok) throw new Error("No he podido unir la anilla al contorno: prueba con más distancia o con la anilla en otro lado.");
    }
    const cut = res.map(p => KG.simplify(p, 0.03)).concat(holes);
    if (opt.double) {   // segunda línea grabada por dentro del borde
      const gap = Math.max(0.6, opt.doubleGap || 1.5);
      try { cut.lines = fromC(offsetC(toC(res), -gap)).filter(p => p.length > 3).map(p => KG.simplify(p, 0.03)); } catch (e) { cut.lines = []; }
    }
    return cut;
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
    // tapa: "none", "fixed" (con dientes, pegada) o "loose" (sobrepuesta, con un tope por dentro que la sujeta)
    const lid = opt.lidType || (opt.lid ? "fixed" : "none"), top = lid === "fixed" ? "A" : "F";
    const rect = (w, h) => [[0, 0], [w, 0], [w, h], [0, h], [0, 0]];
    const slotHole = (cx, cy, w, h) => [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2], [cx - w / 2, cy - h / 2]];
    const coin = opt.coin ? [slotHole(W / 2, D / 2, Math.min(40, W * .5), 4)] : [];
    const finger = opt.fingerHole ? [circle(W / 2, D / 2, Math.min(10, D * .15), 48)] : [];
    const parts = [
      ["Frente", panel(W, H, [top, "A", "A", "A"]), []], ["Trasera", panel(W, H, [top, "A", "A", "A"]), []],
      ["Lado", panel(D, H, [top, "B", "A", "B"]), []], ["Lado", panel(D, H, [top, "B", "A", "B"]), []],
      ["Fondo", panel(W, D, ["B", "B", "B", "B"]), []],
    ];
    if (lid === "fixed") parts.push(["Tapa", panel(W, D, ["B", "B", "B", "B"]), coin]);
    if (lid === "loose") {
      parts.push(["Tapa", rect(W, D), coin.length ? coin : finger]);
      const c = 0.4, iw = W - 2 * T - c, id = D - 2 * T - c;   // tope que entra en la caja
      parts.push(["Tope de la tapa", rect(iw, id).map(q => q), coin.length ? coin.map(p => p.map(q => [q[0] - T - c / 2, q[1] - T - c / 2])) : []]);
    }
    // separadores sueltos que se cruzan entre sí (no hace falta pegarlos)
    const nX = opt.divX | 0, nY = opt.divY | 0, iW = W - 2 * T, iD = D - 2 * T, hD = H - T - 1, sw = T + 0.15;
    if (nX || nY) {
      const xs = Array.from({ length: nY }, (_, i) => iW * (i + 1) / (nY + 1)), ys = Array.from({ length: nX }, (_, i) => iD * (i + 1) / (nX + 1));
      const divPanel = (len, cuts, fromTop) => {
        // tabla de len x hD con ranuras (desde arriba o desde abajo) en las posiciones cuts
        const pts = fromTop ? [[0, 0]] : [[0, 0], [len, 0], [len, hD]];
        if (fromTop) { for (const c of cuts) pts.push([c - sw / 2, 0], [c - sw / 2, hD / 2], [c + sw / 2, hD / 2], [c + sw / 2, 0]); pts.push([len, 0], [len, hD], [0, hD], [0, 0]); }
        else { for (const c of cuts.slice().reverse()) pts.push([c + sw / 2, hD], [c + sw / 2, hD / 2], [c - sw / 2, hD / 2], [c - sw / 2, hD]); pts.push([0, hD], [0, 0]); }
        return pts;
      };
      for (let i = 0; i < nX; i++) parts.push(["Separador largo", divPanel(iW - 0.4, xs.map(x => x - 0.2), true), []]);
      for (let i = 0; i < nY; i++) parts.push(["Separador corto", divPanel(iD - 0.4, ys.map(y => y - 0.2), false), []]);
    }
    // colocación: en filas, que quepa en el ancho de la mesa
    const gap = 3, maxW = opt.bedW || 300; let x = 0, y = 0, rowH = 0; const out = [];
    for (const [name, p, holes] of parts) {
      const bb = KG.bbox([p]);
      if (x > 0 && x + bb.w > maxW) { x = 0; y += rowH + gap; rowH = 0; }
      out.push({ name, path: p.map(q => [q[0] + x, q[1] + y]) });
      for (const h of holes) out.push({ name: name + " · hueco", path: h.map(q => [q[0] + x, q[1] + y]) });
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
    // logos pequeños se amplían (bordes más suaves); los grandes se reducen para ir rápido
    const big = Math.max(canvas.width, canvas.height), k = big < 600 ? Math.min(3, 900 / big) : Math.min(1, 1100 / big);
    const W = Math.max(2, Math.round(canvas.width * k)), H = Math.max(2, Math.round(canvas.height * k));
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.drawImage(canvas, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, th = opt.threshold == null ? 128 : opt.threshold;
    // malla con borde blanco de 1 px para que todas las formas queden cerradas
    const GW = W + 2, GH = H + 2, on = new Uint8Array(GW * GH);
    const col = opt.color, tol2 = Math.pow((opt.tol == null ? 60 : opt.tol) * 2.2, 2);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      let hit;
      if (col) { const dr = d[i] - col[0], dg = d[i + 1] - col[1], db = d[i + 2] - col[2]; hit = dr * dr + dg * dg + db * db <= tol2; if (opt.invert) hit = !hit; }   // por color
      else { const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; hit = opt.invert ? v >= th : v < th; }
      on[(y + 1) * GW + x + 1] = hit ? 1 : 0;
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
    const nS = opt.smooth == null ? 1 : opt.smooth;
    let out = loops.map(p => { let q = p; for (let i = 0; i < nS; i++) q = smooth(q); return KG.simplify(q, Math.max(sx, sy) * (0.25 + 0.15 * nS)); });
    if (opt.minArea) out = out.filter(p => Math.abs(KG.area(p)) >= opt.minArea);
    if (opt.outerOnly) {
      const C = ClipperLib, u = union(out, C.PolyFillType.pftEvenOdd), outers = u.filter(p => C.Clipper.Orientation(p));
      out = fromC(union(fromC(outers), C.PolyFillType.pftNonZero).filter(p => C.Clipper.Orientation(p)));
    }
    return out.filter(p => p.length > 3);
  };

  // ------------------------------------------------------------------ foto de la mesa ----
  // Homografía que lleva 4 puntos a otros 4 (para enderezar una foto hecha en ángulo).
  X.homography = function (src, dst) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [u, v] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    const n = 8; // eliminación gaussiana
    for (let c = 0; c < n; c++) {
      let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
      [A[c], A[piv]] = [A[piv], A[c]]; [b[c], b[piv]] = [b[piv], b[c]];
      if (Math.abs(A[c][c]) < 1e-12) throw new Error("Los 4 puntos no pueden estar en línea.");
      for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
    }
    const h = b.map((v, i) => v / A[i][i]); return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
  };
  // Endereza la foto: devuelve un lienzo de la mesa (bw × bh mm a pxmm píxeles por mm).
  // imgPts: 4 puntos en la foto (px); bedPts: los mismos 4 puntos en la mesa (mm).
  X.warpPhoto = function (img, imgPts, bedPts, bw, bh, pxmm) {
    const H = X.homography(bedPts, imgPts);        // de mesa (mm) a foto (px)
    const W = Math.round(bw * pxmm), Hh = Math.round(bh * pxmm);
    const sc = document.createElement("canvas"); sc.width = img.naturalWidth || img.width; sc.height = img.naturalHeight || img.height;
    const sg = sc.getContext("2d"); sg.drawImage(img, 0, 0); const sd = sg.getImageData(0, 0, sc.width, sc.height).data, SW = sc.width, SH = sc.height;
    const out = document.createElement("canvas"); out.width = W; out.height = Hh; const og = out.getContext("2d"), od = og.createImageData(W, Hh), o = od.data;
    for (let y = 0; y < Hh; y++) {
      const my = (y + 0.5) / pxmm;
      for (let x = 0; x < W; x++) {
        const mx = (x + 0.5) / pxmm, w = H[6] * mx + H[7] * my + 1;
        const u = (H[0] * mx + H[1] * my + H[2]) / w, v = (H[3] * mx + H[4] * my + H[5]) / w;
        const i = (y * W + x) * 4;
        if (u < 0 || v < 0 || u >= SW - 1 || v >= SH - 1) { o[i + 3] = 0; continue; }
        const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0, j = (y0 * SW + x0) * 4, j2 = j + SW * 4;
        for (let c = 0; c < 3; c++) o[i + c] = (sd[j + c] * (1 - fx) + sd[j + 4 + c] * fx) * (1 - fy) + (sd[j2 + c] * (1 - fx) + sd[j2 + 4 + c] * fx) * fy;
        o[i + 3] = 255;
      }
    }
    og.putImageData(od, 0, 0); return out;
  };
  // Textura de madera para la vista realista (se genera una vez).
  let wood = null;
  X.wood = function () {
    if (wood) return wood;
    const W = 512, H = 512, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"), d = g.createImageData(W, H), a = d.data;
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const ph = Array.from({ length: 6 }, () => rnd() * 6.28);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = y / H * 6.28, wav = Math.sin(t * 3 + ph[0]) * 6 + Math.sin(t * 7 + ph[1]) * 2.5 + Math.sin(x / W * 6.28 * 2 + ph[2]) * 3;
      const ring = Math.sin((y + wav + Math.sin(x / 37 + ph[3]) * 2) / 3.1) * 0.5 + 0.5, fine = rnd() * 0.08;
      const k = 0.86 + ring * 0.1 - fine;
      const i = (y * W + x) * 4; a[i] = 214 * k; a[i + 1] = 176 * k; a[i + 2] = 128 * k; a[i + 3] = 255;
    }
    g.putImageData(d, 0, 0); wood = c; return c;
  };

  window.KX = X;
})();

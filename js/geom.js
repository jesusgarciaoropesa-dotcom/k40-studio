/* geom.js — geometría de la app K40 v2.
   Trazados = arrays de polilíneas [[x,y],...] en mm.
   Importar SVG y DXF, transformar objetos, ordenar cortes (dentro primero), kerf, puentes y medidas. */
(function () {
  "use strict";
  const G = {};
  const EPS = 1e-9;

  // ---------------------------------------------------------- básicos ----
  G.bbox = function (paths) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of paths) for (const [x, y] of p) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  G.unionBox = function (a, b) {
    if (!a) return b; if (!b) return a;
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  };
  G.isClosed = p => p.length > 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.02;
  G.length = p => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; };
  G.area = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]); return a / 2; };
  G.inside = function (pt, poly) {
    let c = false; const [x, y] = pt;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi + EPS) + xi) c = !c;
    }
    return c;
  };
  G.simplify = function (pts, tol) {
    if (pts.length < 3) return pts;
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(); let dmax = 0, idx = -1; const [x1, y1] = pts[a], [x2, y2] = pts[b]; const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
      for (let i = a + 1; i < b; i++) { const [x, y] = pts[i]; const d = L < EPS ? Math.hypot(x - x1, y - y1) : Math.abs(dy * (x - x1) - dx * (y - y1)) / L; if (d > dmax) { dmax = d; idx = i; } }
      if (dmax > tol && idx > 0) { keep[idx] = 1; st.push([a, idx], [idx, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  };

  // Transformación de un objeto: geometría natural (w0 x h0 mm, origen arriba-izquierda) -> mesa.
  // o = {x, y, w, h, rot (grados), flipX, flipY, w0, h0}. (x, y) = esquina del rectángulo SIN girar; gira sobre su centro.
  G.matrix = function (o) {
    const sx = (o.w / o.w0) * (o.flipX ? -1 : 1), sy = (o.h / o.h0) * (o.flipY ? -1 : 1);
    const r = (o.rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2, ax = o.w0 / 2, ay = o.h0 / 2;
    // p' = C + R * S * (p - A)
    return { a: c * sx, b: s * sx, c: -s * sy, d: c * sy, e: cx - (c * sx * ax - s * sy * ay), f: cy - (s * sx * ax + c * sy * ay) };
  };
  G.apply = (M, p) => [M.a * p[0] + M.c * p[1] + M.e, M.b * p[0] + M.d * p[1] + M.f];
  G.applyPaths = (M, paths) => paths.map(p => p.map(q => G.apply(M, q)));
  G.invert = function (M) {
    const det = M.a * M.d - M.b * M.c;
    return { a: M.d / det, b: -M.b / det, c: -M.c / det, d: M.a / det, e: (M.c * M.f - M.d * M.e) / det, f: (M.b * M.e - M.a * M.f) / det };
  };
  // Esquinas del objeto en la mesa (para selección y cajas giradas)
  G.corners = function (o) {
    const M = G.matrix(o);
    return [[0, 0], [o.w0, 0], [o.w0, o.h0], [0, o.h0]].map(p => G.apply(M, p));
  };
  G.objBox = o => G.bbox([G.corners(o)]);
  // Envolvente convexa (cadena monótona). Devuelve los vértices en orden.
  G.hull = function (pts) {
    const P = pts.map(p => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (P.length < 3) return P;
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    up.pop(); lo.pop(); return lo.concat(up);
  };

  // ---------------------------------------------------------- curvas ----
  function cubic(out, p0, p1, p2, p3, tol) {
    const d = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) + Math.hypot(p3[0] - p2[0], p3[1] - p2[1]);
    const n = Math.max(2, Math.min(200, Math.ceil(d / tol)));
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
                u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
    }
  }
  function quad(out, p0, p1, p2, tol) {
    cubic(out, p0, [p0[0] + 2 / 3 * (p1[0] - p0[0]), p0[1] + 2 / 3 * (p1[1] - p0[1])], [p2[0] + 2 / 3 * (p1[0] - p2[0]), p2[1] + 2 / 3 * (p1[1] - p2[1])], p2, tol);
  }
  G.cubic = cubic; G.quad = quad;
  // opentype.js Path.commands -> polilíneas
  G.fromCommands = function (cmds, tol) {
    const out = []; let cur = null, start = null;
    for (const c of cmds) {
      if (c.type === "M") { if (cur && cur.length > 1) out.push(cur); cur = [[c.x, c.y]]; start = [c.x, c.y]; }
      else if (c.type === "L") cur.push([c.x, c.y]);
      else if (c.type === "C") cubic(cur, cur[cur.length - 1], [c.x1, c.y1], [c.x2, c.y2], [c.x, c.y], tol);
      else if (c.type === "Q") quad(cur, cur[cur.length - 1], [c.x1, c.y1], [c.x, c.y], tol);
      else if (c.type === "Z") { if (cur && start) cur.push([start[0], start[1]]); if (cur && cur.length > 1) out.push(cur); cur = null; }
    }
    if (cur && cur.length > 1) out.push(cur);
    return out;
  };
  G.arc = function (cx, cy, r, a0, a1, tol) {   // ángulos en radianes, de a0 a a1
    const da = a1 - a0, n = Math.max(4, Math.ceil(Math.abs(da) * r / Math.max(tol, 0.01)));
    const out = []; for (let i = 0; i <= n; i++) { const a = a0 + da * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    return out;
  };

  // ---------------------------------------------------------- formas ----
  G.shape = function (kind, w, h, opt) {
    opt = opt || {};
    if (kind === "rect") return [[[0, 0], [w, 0], [w, h], [0, h], [0, 0]]];
    if (kind === "round") {
      const r = Math.min(opt.r || Math.min(w, h) * 0.15, w / 2, h / 2), p = [];
      const add = (cx, cy, a0) => { for (const q of G.arc(cx, cy, r, a0, a0 + Math.PI / 2, 0.1)) p.push(q); };
      add(w - r, r, -Math.PI / 2); add(w - r, h - r, 0); add(r, h - r, Math.PI / 2); add(r, r, Math.PI);
      p.push([p[0][0], p[0][1]]); return [p];
    }
    if (kind === "ellipse") {
      const n = 160, p = []; for (let i = 0; i <= n; i++) { const a = i / n * 2 * Math.PI; p.push([w / 2 + w / 2 * Math.cos(a), h / 2 + h / 2 * Math.sin(a)]); }
      return [p];
    }
    if (kind === "polygon" || kind === "star") {
      const n = Math.max(3, Math.min(24, opt.n || (kind === "star" ? 5 : 6))), p = [], k = kind === "star" ? 2 : 1;
      for (let i = 0; i <= n * k; i++) {
        const a = -Math.PI / 2 + i * 2 * Math.PI / (n * k), rr = kind === "star" && i % 2 ? (opt.inner || 0.45) : 1;
        p.push([w / 2 + w / 2 * rr * Math.cos(a), h / 2 + h / 2 * rr * Math.sin(a)]);
      }
      return [p];
    }
    if (kind === "heart") {
      const p = [], n = 200;
      for (let i = 0; i <= n; i++) {
        const t = i / n * 2 * Math.PI;
        const x = 16 * Math.pow(Math.sin(t), 3), y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        p.push([(x + 16) / 32 * w, (y + 17) / 30 * h]);
      }
      return [p];
    }
    return [];
  };

  // ---------------------------------------------------------- SVG ----
  const UNITS_MM = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6, px: 25.4 / 96, "": 25.4 / 96 };
  function parseLen(s) { const m = /^\s*([0-9.+-eE]+)\s*([a-z%]*)\s*$/.exec(s || ""); if (!m || m[2] === "%") return null; const u = UNITS_MM[m[2]]; return u == null ? null : parseFloat(m[1]) * u; }
  function colorOf(el, prop) {
    const v = getComputedStyle(el)[prop] || ""; const m = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)(?:[ ,/]+([\d.]+))?/.exec(v);
    if (!m) return null; if (m[4] !== undefined && +m[4] === 0) return null; return [+m[1], +m[2], +m[3]];
  }
  G.colorClass = function (c) {
    if (!c) return null; const [r, g, b] = c;
    if (r >= 200 && g <= 60 && b <= 60) return "cut";
    if (b >= 200 && r <= 60 && g <= 60) return "line";
    return null;
  };
  function matrixToRoot(el, root) {
    const chain = [];
    for (let n = el; n && n !== root; n = n.parentNode) {
      if (n.transform && n.transform.baseVal && n.transform.baseVal.numberOfItems) { const m = n.transform.baseVal.consolidate().matrix; chain.push(new DOMMatrix([m.a, m.b, m.c, m.d, m.e, m.f])); }
    }
    let M = new DOMMatrix(); for (let i = chain.length - 1; i >= 0; i--) M = M.multiply(chain[i]); return M;
  }
  function samplePath(el, M, mmPerUnit) {
    let len; try { len = el.getTotalLength(); } catch (e) { return []; }
    if (!len || !isFinite(len)) return [];
    const k = Math.sqrt(Math.abs(M.a * M.d - M.b * M.c)) || 1;
    const n = Math.max(2, Math.min(8000, Math.ceil(len * k * mmPerUnit / 0.2) + 1));
    const step = len * k / (n - 1), subs = []; let cur = [], prev = null;
    for (let i = 0; i < n; i++) {
      const p = el.getPointAtLength(len * i / (n - 1)), x = M.a * p.x + M.c * p.y + M.e, y = M.b * p.x + M.d * p.y + M.f;
      if (prev && Math.hypot(x - prev[0], y - prev[1]) > step * 3 + 1e-6) { if (cur.length > 1) subs.push(cur); cur = []; }
      cur.push([x, y]); prev = [x, y];
    }
    if (cur.length > 1) subs.push(cur);
    return subs;
  }
  function svgToCanvas(svgEl, cw, ch, vbStr, hideVectors) {
    const s = svgEl.cloneNode(true);
    s.setAttribute("width", cw); s.setAttribute("height", ch); s.setAttribute("preserveAspectRatio", "none"); s.setAttribute("viewBox", vbStr);
    if (!s.getAttribute("xmlns")) s.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    if (hideVectors) s.querySelectorAll("[data-k40]").forEach(e => e.style.display = "none");
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(s)], { type: "image/svg+xml" }));
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => { const c = document.createElement("canvas"); c.width = cw; c.height = ch; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cw, ch); g.drawImage(im, 0, 0, cw, ch); URL.revokeObjectURL(url); res(c); };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error("No se pudo dibujar el SVG")); }; im.src = url;
    });
  }
  // Devuelve {w0, h0, cut:[paths], line:[paths], raster: canvas|null} en mm (origen arriba-izquierda del dibujo)
  G.importSVG = async function (text) {
    const host = document.createElement("div"); host.style.cssText = "position:absolute;left:-99999px;top:0;visibility:hidden";
    host.innerHTML = text; document.body.appendChild(host);
    try {
      const svg = host.querySelector("svg"); if (!svg) throw new Error("El archivo SVG no es válido.");
      let vb = svg.viewBox.baseVal;
      if (!vb || !vb.width) {
        const wa = parseFloat(svg.getAttribute("width")), ha = parseFloat(svg.getAttribute("height"));
        if (wa > 0 && ha > 0) vb = { x: 0, y: 0, width: wa, height: ha }; else { const bb = svg.getBBox(); vb = { x: bb.x, y: bb.y, width: bb.width, height: bb.height }; }
      }
      if (!(vb.width > 0 && vb.height > 0)) throw new Error("No se pudo leer el tamaño del SVG.");
      const vbStr = `${vb.x} ${vb.y} ${vb.width} ${vb.height}`;
      const wMm = parseLen(svg.getAttribute("width")) || vb.width * 25.4 / 96, mmPerUnit = wMm / vb.width;
      const hMm = vb.height * mmPerUnit;
      const out = { w0: wMm, h0: hMm, cut: [], line: [], raster: null, nCut: 0, nLine: 0 };
      for (const el of svg.querySelectorAll("path,line,polyline,polygon,rect,circle,ellipse")) {
        if (el.closest("defs,clipPath,mask,symbol,marker,pattern")) continue;
        const cls = G.colorClass(colorOf(el, "stroke")); if (!cls) continue;
        el.setAttribute("data-k40", "1");
        const M = matrixToRoot(el, svg);
        for (const sub of samplePath(el, M, mmPerUnit)) {
          const pts = G.simplify(sub.map(p => [(p[0] - vb.x) * mmPerUnit, (p[1] - vb.y) * mmPerUnit]), 0.02);
          if (pts.length > 1) out[cls].push(pts);
        }
        if (cls === "cut") out.nCut++; else out.nLine++;
      }
      const long = 2400, ar = vb.height / vb.width, cw = ar <= 1 ? long : Math.round(long / ar), ch = ar <= 1 ? Math.round(long * ar) : long;
      const rast = await svgToCanvas(svg, cw, ch, vbStr, true);
      const d = rast.getContext("2d").getImageData(0, 0, cw, ch).data; let dark = 0;
      for (let i = 0; i < d.length; i += 16) { if (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] < 235) dark++; }
      if (dark > 20) out.raster = rast;
      return out;
    } finally { host.remove(); }
  };

  // ---------------------------------------------------------- DXF ----
  // Lector sencillo: LINE, LWPOLYLINE (con curvas), POLYLINE, CIRCLE, ARC, ELLIPSE, SPLINE. Color 1 (rojo) = corte, 5 (azul) = línea.
  G.importDXF = function (text) {
    const L = text.split(/\r?\n/); const pairs = [];
    for (let i = 0; i + 1 < L.length; i += 2) pairs.push([parseInt(L[i].trim(), 10), L[i + 1].trim()]);
    let units = 4; // mm por defecto
    for (let i = 0; i < pairs.length; i++) if (pairs[i][0] === 9 && pairs[i][1] === "$INSUNITS" && pairs[i + 1]) { units = parseInt(pairs[i + 1][1], 10); break; }
    const k = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 }[units] || 1;
    let i = pairs.findIndex(p => p[0] === 2 && p[1] === "ENTITIES"); if (i < 0) throw new Error("El DXF no tiene entidades.");
    const ents = []; let cur = null;
    for (i++; i < pairs.length; i++) {
      const [c, v] = pairs[i];
      if (c === 0) { if (cur) ents.push(cur); if (v === "ENDSEC") { cur = null; break; } cur = { type: v, g: [] }; }
      else if (cur) cur.g.push([c, v]);
    }
    const all = { cut: [], line: [] }; const tol = 0.1; let poly = null, polyColor = 0;
    const num = (e, c, d) => { const f = e.g.find(p => p[0] === c); return f ? parseFloat(f[1]) : d; };
    const nums = (e, c) => e.g.filter(p => p[0] === c).map(p => parseFloat(p[1]));
    const push = (p, color) => { if (p.length > 1) (color === 5 ? all.line : all.cut).push(p.map(q => [q[0] * k, -q[1] * k])); };
    function bulgeArc(out, p0, p1, b) {
      if (Math.abs(b) < 1e-9) { out.push(p1); return; }
      const th = 4 * Math.atan(b), dx = p1[0] - p0[0], dy = p1[1] - p0[1], d = Math.hypot(dx, dy), r = d / (2 * Math.sin(th / 2));
      const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2, h = r * Math.cos(th / 2);
      const cx = mx - h * dy / d, cy = my + h * dx / d;
      const a0 = Math.atan2(p0[1] - cy, p0[0] - cx); const pts = G.arc(cx, cy, Math.abs(r), a0, a0 + th, tol);
      for (let j = 1; j < pts.length; j++) out.push(pts[j]);
    }
    for (const e of ents) {
      const color = num(e, 62, 0);
      if (e.type === "LINE") push([[num(e, 10, 0), num(e, 20, 0)], [num(e, 11, 0), num(e, 21, 0)]], color);
      else if (e.type === "LWPOLYLINE") {
        const xs = [], ys = [], bs = []; let last = -1;
        for (const [c, v] of e.g) { if (c === 10) { xs.push(+v); bs.push(0); last = xs.length - 1; } else if (c === 20) ys.push(+v); else if (c === 42 && last >= 0) bs[last] = +v; }
        const closed = (num(e, 70, 0) & 1) === 1; const out = [[xs[0], ys[0]]];
        const n = xs.length; for (let j = 0; j < (closed ? n : n - 1); j++) bulgeArc(out, [xs[j], ys[j]], [xs[(j + 1) % n], ys[(j + 1) % n]], bs[j] || 0);
        push(out, color);
      } else if (e.type === "POLYLINE") { poly = []; polyColor = color; poly.closed = (num(e, 70, 0) & 1) === 1; }
      else if (e.type === "VERTEX" && poly) poly.push([num(e, 10, 0), num(e, 20, 0), num(e, 42, 0)]);
      else if (e.type === "SEQEND" && poly) {
        if (poly.length) { const out = [[poly[0][0], poly[0][1]]]; const n = poly.length;
          for (let j = 0; j < (poly.closed ? n : n - 1); j++) bulgeArc(out, poly[j], poly[(j + 1) % n], poly[j][2]);
          push(out, polyColor); }
        poly = null;
      } else if (e.type === "CIRCLE") push(G.arc(num(e, 10, 0), num(e, 20, 0), num(e, 40, 1), 0, 2 * Math.PI, tol), color);
      else if (e.type === "ARC") {
        let a0 = num(e, 50, 0) * Math.PI / 180, a1 = num(e, 51, 360) * Math.PI / 180; if (a1 <= a0) a1 += 2 * Math.PI;
        push(G.arc(num(e, 10, 0), num(e, 20, 0), num(e, 40, 1), a0, a1, tol), color);
      } else if (e.type === "ELLIPSE") {
        const cx = num(e, 10, 0), cy = num(e, 20, 0), mx = num(e, 11, 1), my = num(e, 21, 0), ratio = num(e, 40, 1);
        let t0 = num(e, 41, 0), t1 = num(e, 42, 2 * Math.PI); if (t1 <= t0) t1 += 2 * Math.PI;
        const a = Math.hypot(mx, my), rot = Math.atan2(my, mx), b = a * ratio, n = Math.max(24, Math.ceil((t1 - t0) * a / tol)), out = [];
        for (let j = 0; j <= n; j++) { const t = t0 + (t1 - t0) * j / n, x = a * Math.cos(t), y = b * Math.sin(t); out.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]); }
        push(out, color);
      } else if (e.type === "SPLINE") {
        const deg = num(e, 71, 3), knots = nums(e, 40), cxs = nums(e, 10), cys = nums(e, 20);
        const ctrl = cxs.map((x, j) => [x, cys[j]]);
        if (ctrl.length > deg && knots.length === ctrl.length + deg + 1) {
          const out = [], lo = knots[deg], hi = knots[knots.length - deg - 1], n = Math.max(20, ctrl.length * 12);
          for (let j = 0; j <= n; j++) out.push(deBoor(deg, lo + (hi - lo) * j / n, knots, ctrl));
          push(out, color);
        } else if (cxs.length > 1) { const fx = nums(e, 11), fy = nums(e, 21); push((fx.length ? fx.map((x, j) => [x, fy[j]]) : ctrl), color); }
      }
    }
    const bb = G.bbox(all.cut.concat(all.line)); if (!bb) throw new Error("El DXF no tiene líneas que se puedan usar.");
    const sh = p => p.map(q => [q[0] - bb.x, q[1] - bb.y]);
    return { w0: Math.max(bb.w, 0.1), h0: Math.max(bb.h, 0.1), cut: all.cut.map(sh), line: all.line.map(sh), raster: null, nCut: all.cut.length, nLine: all.line.length };
  };
  function deBoor(p, t, U, P) {
    let k = p; while (k < U.length - p - 2 && t >= U[k + 1]) k++;
    const d = []; for (let j = 0; j <= p; j++) d.push(P[j + k - p].slice());
    for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) {
      const den = U[j + 1 + k - r] - U[j + k - p]; const a = den === 0 ? 0 : (t - U[j + k - p]) / den;
      d[j] = [(1 - a) * d[j - 1][0] + a * d[j][0], (1 - a) * d[j - 1][1] + a * d[j][1]];
    }
    return d[p];
  }

  // ---------------------------------------------------------- kerf ----
  // Compensa el ancho del corte: las piezas crecen kerf/2 por fuera y los agujeros se encogen. Solo trazados cerrados.
  G.kerf = function (paths, kerfMm) {
    if (!kerfMm || !window.ClipperLib) return paths;
    const C = window.ClipperLib, S = 1000;
    const closed = paths.filter(G.isClosed), open = paths.filter(p => !G.isClosed(p));
    if (!closed.length) return paths;
    const subj = closed.map(p => p.map(q => ({ X: Math.round(q[0] * S), Y: Math.round(q[1] * S) })));
    const cl = new C.Clipper(), u = new C.Paths();
    cl.AddPaths(subj, C.PolyType.ptSubject, true);
    cl.Execute(C.ClipType.ctUnion, u, C.PolyFillType.pftEvenOdd, C.PolyFillType.pftEvenOdd);
    const co = new C.ClipperOffset(2, 0.05 * S), res = new C.Paths();
    co.AddPaths(u, C.JoinType.jtRound, C.EndType.etClosedPolygon);
    co.Execute(res, kerfMm / 2 * S);
    const out = res.map(p => { const q = p.map(v => [v.X / S, v.Y / S]); q.push(q[0].slice()); return q; });
    return out.concat(open);
  };

  // ---------------------------------------------------------- orden ----
  // Corte: primero lo de dentro (agujeros y piezas pequeñas), luego lo de fuera; entre medias, el más cercano.
  // Devuelve trazados reordenados y con el inicio de los cerrados en el punto más cercano.
  G.orderPaths = function (paths, start, insideFirst) {
    const items = paths.filter(p => p.length > 1).map(p => ({ p, closed: G.isClosed(p), depth: 0, area: 0 }));
    if (insideFirst) {
      const polys = items.filter(it => it.closed);
      for (const it of polys) it.area = Math.abs(G.area(it.p));
      for (const it of items) {
        const pt = it.p[0];
        for (const o of polys) if (o !== it && o.area > (it.area || 0) && G.inside(pt, o.p)) it.depth++;
      }
    }
    const maxD = items.reduce((m, it) => Math.max(m, it.depth), 0), out = []; let cur = start ? start.slice() : [0, 0];
    for (let d = maxD; d >= 0; d--) {
      let pool = items.filter(it => it.depth === d);
      while (pool.length) {
        let best = -1, bestD = Infinity, bestIdx = 0, rev = false;
        for (let i = 0; i < pool.length; i++) {
          const p = pool[i].p;
          if (pool[i].closed) {
            const stepN = Math.max(1, Math.floor(p.length / 200));
            for (let j = 0; j < p.length - 1; j += stepN) { const dd = (p[j][0] - cur[0]) ** 2 + (p[j][1] - cur[1]) ** 2; if (dd < bestD) { bestD = dd; best = i; bestIdx = j; rev = false; } }
          } else {
            const a = (p[0][0] - cur[0]) ** 2 + (p[0][1] - cur[1]) ** 2, b = (p[p.length - 1][0] - cur[0]) ** 2 + (p[p.length - 1][1] - cur[1]) ** 2;
            if (a < bestD) { bestD = a; best = i; rev = false; bestIdx = 0; }
            if (b < bestD) { bestD = b; best = i; rev = true; bestIdx = 0; }
          }
        }
        const it = pool.splice(best, 1)[0]; let p = it.p;
        if (it.closed && bestIdx > 0) { const body = p.slice(0, -1); p = body.slice(bestIdx).concat(body.slice(0, bestIdx)); p.push(p[0].slice()); }
        else if (rev) p = p.slice().reverse();
        out.push(p); cur = p[p.length - 1];
      }
    }
    return out;
  };
  G.travel = function (paths, start) { let t = 0, cur = start || [0, 0]; for (const p of paths) { t += Math.hypot(p[0][0] - cur[0], p[0][1] - cur[1]); cur = p[p.length - 1]; } return t; };

  // ---------------------------------------------------------- puentes ----
  // Deja n huecos de ancho w (mm) repartidos en cada trazado cerrado (solo en las piezas exteriores si onlyOuter).
  G.tabs = function (paths, n, w, onlyOuter) {
    if (!n || !w) return paths;
    const closedAll = paths.filter(G.isClosed).map(p => ({ p, area: Math.abs(G.area(p)) }));
    const out = [];
    for (const p of paths) {
      if (!G.isClosed(p)) { out.push(p); continue; }
      if (onlyOuter) {
        const a = Math.abs(G.area(p)); let inner = false;
        for (const o of closedAll) if (o.p !== p && o.area > a && G.inside(p[0], o.p)) { inner = true; break; }
        if (inner) { out.push(p); continue; }
      }
      const L = G.length(p); if (L < n * w * 3) { out.push(p); continue; }
      const gaps = []; for (let i = 0; i < n; i++) { const c = L * (i + 0.5) / n; gaps.push([c - w / 2, c + w / 2]); }
      let pos = 0, seg = [p[0].slice()];
      const inGap = s => gaps.some(g => s > g[0] && s < g[1]);
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const cuts = [];
        for (const g of gaps) for (const e of g) if (e > pos && e < pos + l) cuts.push(e);
        cuts.sort((x, y) => x - y);
        for (const e of cuts) {
          const t = (e - pos) / l, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          if (inGap(e - 1e-6)) { seg = [q]; } else { seg.push(q); if (seg.length > 1) out.push(seg); seg = []; }
        }
        pos += l;
        if (!inGap(pos - 1e-6)) { if (!seg.length) seg = [a.slice()]; seg.push(b.slice()); }
      }
      if (seg.length > 1) out.push(seg);
    }
    return out;
  };

  // Rayado (para rellenar celdas de prueba con líneas): devuelve líneas horizontales cada 'step' mm dentro de un rectángulo
  G.hatchRect = function (x, y, w, h, step) {
    const out = []; let k = 0;
    for (let yy = y; yy <= y + h + 1e-6; yy += step, k++) out.push(k % 2 ? [[x + w, yy], [x, yy]] : [[x, yy], [x + w, yy]]);
    return out;
  };

  window.KG = G;
})();

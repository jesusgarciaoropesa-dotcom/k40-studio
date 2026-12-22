/* jobs.js — convierte el proyecto (objetos + capas) en una cola de trabajos para el láser y la ejecuta.
   Cada trabajo es una llamada /job/combo con UNA sola cosa (imagen, línea o corte), así cada capa lleva su velocidad
   y sus pasadas. Funciona igual con el servidor del PC y con el USB directo de la tablet. */
(function () {
  "use strict";
  const J = {};
  const PX_MM = 0.1;          // 254 ppp en horizontal (lo que usa el motor)
  const MILS_MM = 0.0254;

  function partsOn(P, layer, onlySel) {
    const out = [];
    for (const o of P.objects) {
      if (o.hidden || o.type === "test") continue;
      if (onlySel && !onlySel.includes(o.id)) continue;
      for (const part of o.parts) if (part.layer === layer.id) out.push({ o, part });
    }
    return out;
  }
  // Trazados finales (mm de la mesa) de una capa vectorial, ya con kerf, orden y puentes
  J.vectorPaths = function (P, layer, onlySel, start) {
    let paths = [];
    for (const { o, part } of partsOn(P, layer, onlySel)) {
      if (part.kind !== "paths") continue;
      paths = paths.concat(KG.applyPaths(KG.matrix(o), part.paths));
    }
    if (!paths.length) return [];
    if (layer.mode === "cut") {
      if (layer.kerf) paths = KG.kerf(paths, layer.kerf);
      paths = KG.orderPaths(paths, start, layer.inside !== false);
      if (layer.tabsN && layer.tabsW) paths = KG.tabs(paths, layer.tabsN, layer.tabsW, layer.tabsOuter !== false);
      if (layer.perfCut > 0 && layer.perfGap > 0) paths = J.dashes(paths, layer.perfCut, layer.perfGap);
    } else paths = KG.orderPaths(paths, start, false);
    return paths;
  };
  // Caja (mm de la mesa) de lo que va en una capa de imagen/relleno
  function rasterBox(items) {
    let box = null;
    for (const { o, part } of items) box = KG.unionBox(box, part.kind === "img" ? KG.objBox(o) : KG.bbox(KG.applyPaths(KG.matrix(o), part.paths)));
    return box;
  }
  // Imagen de 1 bit (0 = grabar) de una capa de imagen/relleno
  J.rasterBits = function (P, layer, onlySel, srcs) {
    const items = partsOn(P, layer, onlySel); if (!items.length) return null;
    let box = rasterBox(items); if (!box || box.w < 0.5 || box.h < 0.2) return null;
    const step = (layer.step || 4) * MILS_MM;
    // ajustar a la rejilla
    box = { x: box.x, y: box.y, w: box.w, h: box.h }; // si se sale de la mesa, J.build lo avisa y no empieza
    const pw = Math.max(2, Math.round(box.w / PX_MM)), ph = Math.max(1, Math.round(box.h / step));
    box.w = pw * PX_MM; box.h = ph * step;
    const bits = new Uint8Array(pw * ph).fill(255);
    // grises por pasadas: nivel de cada punto (cuántas pasadas lo queman)
    const N = Math.max(0, ...items.filter(it => it.part.kind === "img" && it.part.img && it.part.img.multi > 1).map(it => it.part.img.multi | 0));
    const lev = N ? new Uint8Array(pw * ph) : null;
    for (const { o, part } of items) {
      const M = KG.matrix(o);
      if (part.kind === "img") {
        const s = srcs[part.src]; if (!s || !s.canvas) continue;
        const { gray, mask } = KR.sample(s.canvas, M, box, pw, ph, o.w0, o.h0);
        KR.adjust(gray, pw, ph, part.img);
        if (N && part.img.multi > 1) {
          const L = KR.levels(gray, pw, ph, part.img, mask, step / PX_MM, PX_MM), Ni = part.img.multi | 0;
          for (let i = 0; i < L.length; i++) if (L[i]) { const q = Math.max(1, Math.round(L[i] * N / Ni)); if (q > lev[i]) lev[i] = q; bits[i] = 0; }
        } else {
          const b = KR.dither(gray, pw, ph, part.img, mask, step / PX_MM, PX_MM);
          for (let i = 0; i < b.length; i++) if (b[i] === 0) { bits[i] = 0; if (lev && !lev[i]) lev[i] = 1; }
        }
      } else {
        if (lev) { const tmp = KR.fillPaths(KG.applyPaths(M, part.paths), box, pw, ph, new Uint8Array(pw * ph).fill(255)); for (let i = 0; i < tmp.length; i++) if (tmp[i] === 0) { bits[i] = 0; if (!lev[i]) lev[i] = 1; } }
        else KR.fillPaths(KG.applyPaths(M, part.paths), box, pw, ph, bits);
      }
    }
    let any = false; for (let i = 0; i < bits.length; i++) if (bits[i] === 0) { any = true; break; }
    return any ? { bits, pw, ph, box, step, N, lev } : null;
  };
  function b64(bytes) { let s = ""; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192)); return btoa(s); }
  // Para el servidor del PC: además del mapa de bits, una imagen de píxeles cuadrados (el servidor la reescala igual)
  function pngSquare(r) {
    const k = r.step / PX_MM, ph2 = Math.max(1, Math.round(r.ph * k));
    const c = document.createElement("canvas"); c.width = r.pw; c.height = ph2;
    const g = c.getContext("2d"), d = g.createImageData(r.pw, ph2);
    for (let y = 0; y < ph2; y++) { const sy = Math.min(r.ph - 1, Math.floor(y / k)); for (let x = 0; x < r.pw; x++) { const v = r.bits[sy * r.pw + x], i = (y * r.pw + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } }
    g.putImageData(d, 0, 0); return c.toDataURL("image/png");
  }
  function rasterBody(r, feed, passes, stepMils, serverMode) {
    const raster = { x_mm: r.box.x, y_mm: r.box.y, width_mm: r.box.w, feed_mm_s: feed, line_step_mils: stepMils, passes, mode: "binary", invert: false, mirror: false,
      bitmap: { w: r.pw, h: r.ph, data_b64: b64(r.bits) }, height_mm: r.box.h };
    if (serverMode) raster.image_b64 = pngSquare(r);
    return { x_mm: r.box.x, y_mm: r.box.y, raster };
  }
  function vectorBody(paths, key, feed, passes) {
    const bb = KG.bbox(paths), x0 = Math.max(0, bb.x), y0 = Math.max(0, bb.y);
    const rel = paths.map(p => p.map(q => [Math.round((q[0] - x0) * 1000) / 1000, Math.round((q[1] - y0) * 1000) / 1000]));
    return { x_mm: x0, y_mm: y0, [key]: { paths: rel, feed_mm_s: feed, passes } };
  }
  const vecSecs = (paths, feed, passes) => { let L = 0; for (const p of paths) L += KG.length(p); return { L, s: L * passes / feed + 0.3 * paths.length * passes }; };
  const MODE_LABEL = { raster: "Imagen y relleno", line: "Grabado de línea", cut: "Corte" };
  // Reanudar un trabajo vectorial parado: con la fracción hecha (0-1) devuelve los trabajos que faltan.
  // Empieza un poco antes (un trazado entero atrás) para no dejar ningún tramo sin cortar.
  J.resumeVector = function (job, frac, feed, passes) {
    const paths = job.paths, key = job.kind === "cut" ? "cut" : "engrave";
    const f = Math.max(0, Math.min(1, frac)) * passes, done = Math.floor(f), inner = f - done, out = [];
    if (done >= passes) return out;
    let L = 0; const lens = paths.map(p => { const l = KG.length(p); L += l; return L; });
    let k = lens.findIndex(c => c > inner * L + 1e-6); if (k < 0) k = paths.length;   // el trazado que se estaba haciendo se repite entero
    const rest = paths.slice(k);
    if (rest.length && inner > 0.001) out.push({ label: `${job.label} · desde donde se paró`, layer: job.layer, kind: job.kind, body: vectorBody(rest, key, feed, 1), est: vecSecs(rest, feed, 1).s + 3, box: KG.bbox(rest), paths: rest });
    const full = passes - done - (inner > 0.001 ? 1 : 0);
    if (full > 0) out.push({ label: `${job.label} · ${full} pasada${full > 1 ? "s" : ""}`, layer: job.layer, kind: job.kind, body: vectorBody(paths, key, feed, full), est: vecSecs(paths, feed, full).s + 3, box: job.box, paths });
    return out;
  };

  // ----------------------------------------------------- prueba de material ----
  // Devuelve trabajos de una cuadrícula de prueba (cada celda con su velocidad y pasadas) + rótulos
  J.testJobs = function (o, serverMode) {
    const t = o.test, M = KG.matrix(o), jobs = [];
    for (const cell of t.cells) {
      const rect = KG.applyPaths(M, [cell.rect])[0];
      let body, est;
      if (t.kind === "raster") {
        const box = KG.bbox([rect]), step = (t.step || 4) * MILS_MM;
        const pw = Math.max(2, Math.round(box.w / PX_MM)), ph = Math.max(1, Math.round(box.h / step));
        const b = { x: box.x, y: box.y, w: pw * PX_MM, h: ph * step };
        const bits = KR.fillPaths([rect], b, pw, ph, new Uint8Array(pw * ph).fill(255));
        body = rasterBody({ bits, pw, ph, box: b, step }, cell.speed, cell.passes, t.step || 4, serverMode);
        est = cell.passes * ph * (b.w / cell.speed + 0.04);
      } else if (t.kind === "line") {
        const inner = KG.applyPaths(M, KG.hatchRect(cell.rect[0][0] + 1, cell.rect[0][1] + 1, cell.w - 2, cell.h - 2, Math.max(0.5, (cell.h - 2) / 6)));
        const paths = KG.orderPaths([rect].concat(inner), null, false);
        body = vectorBody(paths, "engrave", cell.speed, cell.passes); est = vecSecs(paths, cell.speed, cell.passes).s;
      } else {
        body = vectorBody([rect], "cut", cell.speed, cell.passes); est = vecSecs([rect], cell.speed, cell.passes).s;
      }
      jobs.push({ label: `Prueba ${cell.speed} mm/s × ${cell.passes}`, kind: t.kind, body, est: est + 3, box: KG.bbox([rect]) });
    }
    if (t.labels && t.labelPaths && t.labelPaths.length) {
      const lp = KG.orderPaths(KG.applyPaths(M, t.labelPaths), null, false);
      jobs.unshift({ label: "Rótulos de la prueba", kind: "line", body: vectorBody(lp, "engrave", t.labelSpeed || 40, 1), est: vecSecs(lp, t.labelSpeed || 40, 1).s + 3, box: KG.bbox(lp) });
    }
    return jobs;
  };

  // ------------------------------------------------------------- cola ----
  // Devuelve {jobs:[{label, layer, kind, body, est, box}], warnings:[]}
  J.build = function (P, srcs, opt) {
    opt = opt || {}; const jobs = [], warnings = [], onlySel = opt.onlySel || null;
    let pos = [0, 0];
    for (const layer of P.layers) {
      if (opt.onlyLayer ? layer.id !== opt.onlyLayer : !layer.on) continue;
      if (layer.mode === "raster") {
        const r = J.rasterBits(P, layer, onlySel, srcs); if (!r) continue;
        const est = layer.passes * r.ph * (r.box.w / layer.speed + 0.04);
        if (r.N > 1) {   // una pasada por nivel: la 1 quema todo lo que no es blanco, la última solo lo más oscuro
          for (let k = 1; k <= r.N; k++) {
            const bk = new Uint8Array(r.pw * r.ph).fill(255); let n = 0;
            for (let i = 0; i < bk.length; i++) if (r.lev[i] >= k) { bk[i] = 0; n++; }
            if (!n) continue;
            const rk = Object.assign({}, r, { bits: bk });
            jobs.push({ label: `${layer.name} · pasada ${k} de ${r.N}`, layer: layer.id, kind: "raster", body: rasterBody(rk, layer.speed, layer.passes, layer.step || 4, opt.serverMode), est: est + 3, box: r.box });
          }
        } else jobs.push({ label: layer.name, layer: layer.id, kind: "raster", body: rasterBody(r, layer.speed, layer.passes, layer.step || 4, opt.serverMode), est: est + 3, box: r.box });
      } else {
        const paths = J.vectorPaths(P, layer, onlySel, pos); if (!paths.length) continue;
        const v = vecSecs(paths, layer.speed, layer.passes);
        jobs.push({ label: layer.name, layer: layer.id, kind: layer.mode, body: vectorBody(paths, layer.mode === "cut" ? "cut" : "engrave", layer.speed, layer.passes), est: v.s + 3, box: KG.bbox(paths), paths });
        pos = paths[paths.length - 1][paths[paths.length - 1].length - 1];
      }
    }
    if (!opt.onlyLayer) for (const o of P.objects) if (o.type === "test" && !o.hidden && (!onlySel || onlySel.includes(o.id))) for (const j of J.testJobs(o, opt.serverMode)) jobs.push(j);
    // comprobar que todo cabe en la mesa
    const [W, H] = opt.bed || [300, 200];
    for (const j of jobs) {
      const b = j.box; if (!b) continue;
      if (b.x < -0.01 || b.y < -0.01 || b.x + b.w > W + 0.01 || b.y + b.h > H + 0.01)
        warnings.push(`«${j.label}» se sale de la mesa (${W} × ${H} mm). Muévelo o hazlo más pequeño.`);
    }
    return { jobs, warnings };
  };
  // corte discontinuo (troquelado / línea de doblez): trozos de «cut» mm separados por puentes de «gap» mm
  J.dashes = function (paths, cut, gap) {
    const out = [];
    for (const p of paths) {
      let on = true, left = cut, cur = [p[0].slice()];
      for (let i = 1; i < p.length; i++) {
        let a = p[i - 1], b = p[i], seg = Math.hypot(b[0] - a[0], b[1] - a[1]), t0 = 0;
        while (seg - t0 > 1e-9) {
          const step = Math.min(left, seg - t0), t1 = t0 + step, q = [a[0] + (b[0] - a[0]) * t1 / seg, a[1] + (b[1] - a[1]) * t1 / seg];
          if (on) cur.push(q);
          left -= step; t0 = t1;
          if (left <= 1e-9) { if (on && cur.length > 1) out.push(cur); on = !on; left = on ? cut : gap; cur = [q.slice()]; }
        }
      }
      if (on && cur.length > 1) out.push(cur);
    }
    return out;
  };
  J.totalBox = jobs => jobs.reduce((b, j) => KG.unionBox(b, j.box), null);
  J.fmt = function (s) { s = Math.max(0, Math.round(s)); return s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : s + " s"; };
  J.MODE_LABEL = MODE_LABEL;

  // ------------------------------------------------------------- ejecución ----
  // api(path, body) y status() los da la app. onProgress({i, n, job, frac, remaining}).
  J.run = async function (jobs, api, onProgress, isCancelled) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const total = jobs.reduce((s, j) => s + j.est, 0);
    for (let i = 0; i < jobs.length; i++) {
      if (isCancelled()) return { stopped: true };
      const job = jobs[i], done = jobs.slice(0, i).reduce((s, j) => s + j.est, 0);
      onProgress({ i, n: jobs.length, job, frac: 0, remaining: total - done, phase: "Preparando" });
      await api("/job/combo", job.body);
      const t0 = Date.now(); let seenRun = false;
      while (true) {
        await sleep(400);
        const S = await api("/status");
        if (S.state === "running" || S.state === "paused") seenRun = true;
        const m = /(\d+(?:\.\d+)?)\s*%/.exec(S.progress || ""), fr = m ? Math.min(1, +m[1] / 100) : Math.min(0.95, (Date.now() - t0) / 1000 / job.est);
        onProgress({ i, n: jobs.length, job, frac: fr, remaining: total - done - job.est * fr, phase: S.state === "paused" ? "En pausa" : "Trabajando", state: S.state });
        if (S.state === "error" || S.state === "disconnected") throw new Error(S.message || "El láser se ha desconectado.");
        if (S.state === "idle" && (seenRun || Date.now() - t0 > 1500)) {
          if (/detenido|parado/i.test(S.message || "")) return { stopped: true };
          break;
        }
        if (isCancelled() && S.state === "idle") return { stopped: true };
      }
    }
    return { stopped: false };
  };

  window.KJ = J;
})();

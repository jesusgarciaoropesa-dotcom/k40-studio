/* app.js — K40 Studio v2: pantalla, mesa táctil, capas, proyectos y control del láser.
   Funciona en dos modos (se elige solo): "servidor" (el PC con el puente Python) y "USB directo" (Chrome en la tablet). */
(function () {
  "use strict";
  const VERSION = "2.37.0";
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const uid = () => Math.random().toString(36).slice(2, 9);
  const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const LS = { get(k, d) { try { const v = localStorage.getItem("k40s_" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem("k40s_" + k, JSON.stringify(v)); } catch (e) {} } };

  // ======================================================== avisos y diálogos ====
  let toastT = null;
  function toast(t, err) { const e = $("toast"); e.textContent = t; e.className = "show" + (err ? " err" : ""); clearTimeout(toastT); toastT = setTimeout(() => e.className = "", err ? 5200 : 2600); }
  function dialog(title, body, buttons, onOpen) {
    return new Promise(res => {
      const d = $("dlg"); $("dlgT").textContent = title; $("dlgB").innerHTML = body; const f = $("dlgF"); f.innerHTML = "";
      let done = false; const finish = v => { if (done) return; done = true; d.close(); res(v); };
      (buttons || [{ label: "Cerrar", value: null }]).forEach(b => {
        const el = document.createElement("button"); el.textContent = b.label; if (b.cls) el.className = b.cls;
        el.onclick = () => { if (b.check && b.check() === false) return; finish(b.value !== undefined ? (typeof b.value === "function" ? b.value() : b.value) : null); };
        f.appendChild(el);
      });
      f.style.display = buttons && buttons.length === 0 ? "none" : "";
      $("dlgX").onclick = () => finish(null); d.oncancel = e => { e.preventDefault(); finish(null); };
      d.showModal(); if (onOpen) onOpen($("dlgB"), finish);
    });
  }
  async function ask(title, label, value) {
    return dialog(title, `<label class="f"><span>${esc(label)}</span><input id="askIn" value="${esc(value || "")}"></label>`,
      [{ label: "Cancelar", value: null }, { label: "Aceptar", cls: "primary", value: () => $("askIn").value.trim() }],
      b => { const i = b.querySelector("#askIn"); i.focus(); i.select(); i.onkeydown = e => { if (e.key === "Enter") $("dlgF").lastChild.click(); }; });
  }
  function menu(anchor, items) {
    document.querySelectorAll(".menu").forEach(m => m.remove());
    const m = document.createElement("div"); m.className = "menu";
    for (const it of items) {
      if (it === "-") { m.appendChild(document.createElement("hr")); continue; }
      const b = document.createElement("button"); b.innerHTML = it.label; if (it.disabled) b.disabled = true;
      b.onclick = () => { m.remove(); it.act(); }; m.appendChild(b);
    }
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
    m.style.left = clamp(r.left, 8, innerWidth - mw - 8) + "px";
    m.style.top = (r.bottom + mh + 8 < innerHeight ? r.bottom + 6 : Math.max(8, r.top - mh - 6)) + "px";
    setTimeout(() => document.addEventListener("pointerdown", function h(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener("pointerdown", h, true); } }, true), 0);
  }

  // ======================================================== conexión con el láser ====
  let MODE = null, S = { state: "disconnected", bed_mm: [300, 200], x_mm: 0, y_mm: 0 };
  async function api(path, body) {
    if (MODE === "usb") return K40Direct.api(path, body === undefined ? {} : body);
    const r = await fetch(path, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error((j && j.detail) ? (typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail)) : ("Error " + r.status));
    return j;
  }
  async function detectMode() {
    if (new URLSearchParams(location.search).get("modo") === "usb") return "usb";
    try { const c = new AbortController(), t = setTimeout(() => c.abort(), 1500); const r = await fetch("/status", { signal: c.signal }); clearTimeout(t); const j = await r.json(); if (r.ok && j && j.state) return "server"; } catch (e) {}
    return "usb";
  }
  const LABEL = { disconnected: "Desconectado", idle: "Listo", running: "Trabajando", paused: "En pausa", error: "Error" };
  let lastBed = "";
  async function poll() {
    try {
      S = await api("/status"); showStatus();
    } catch (e) { $("dot").className = "dot error"; $("stTxt").textContent = "Sin conexión"; }
  }
  function showStatus() {
    {
      $("dot").className = "dot " + S.state;
      $("stTxt").textContent = LABEL[S.state] + (S.simulation ? " (simulación)" : "");
      $("pos").textContent = S.state === "disconnected" ? "" : S.lost ? "Posición sin fijar" : `X ${S.x_mm.toFixed(1)}  Y ${S.y_mm.toFixed(1)}`;
      const off = S.state === "disconnected" || S.state === "error";
      $("btnConn").querySelector("span").textContent = off ? "Conectar" : "Desconectar";
      $("btnConn").classList.toggle("primary", off);
      const busy = S.state === "running" || S.state === "paused";
      $("btnPause").disabled = !busy; $("btnPause").lastChild.textContent = S.state === "paused" ? "Seguir" : "Pausa";
      if (S.state !== "idle") disarm();
      const bed = S.bed_mm.join("x"); if (bed !== lastBed) { lastBed = bed; dirtyEst(); sizeStage(); if (!userView) fit(); }
      if (tab === "machine") updateMachineLive();
      $("btnGo").disabled = !!running;
      draw();
    }
  }
  const bedW = () => S.bed_mm[0], bedH = () => S.bed_mm[1];

  // ======================================================== proyecto ====
  const LAYER_COLORS = ["#ff3b30", "#3d7bff", "#e8e2d6", "#2ecc71", "#ffb020", "#c56cf0", "#18c8d8", "#ff6fa8"];
  const MODES = { cut: "Corte", line: "Línea", raster: "Relleno e imagen" };
  function defaultLayers() {
    return [
      { id: uid(), name: "Imagen y relleno", color: "#e8e2d6", mode: "raster", speed: 100, passes: 1, on: true, step: 4 },
      { id: uid(), name: "Grabado de línea", color: "#3d7bff", mode: "line", speed: 40, passes: 1, on: true },
      { id: uid(), name: "Corte", color: "#ff3b30", mode: "cut", speed: 10, passes: 1, on: true, kerf: fitKerf(), tabsN: 0, tabsW: 0.6, tabsOuter: true, inside: true },
    ];
  }
  let P = newProject(), SRC = {}, sel = null, tab = "obj", showPath = false, realView = false, BG = null;
  let anchor = LS.get("anchor", 0), hintClosed = false;
  const ANCHORS = ["Arriba a la izquierda", "Arriba al centro", "Arriba a la derecha", "Centro a la izquierda", "Centro", "Centro a la derecha", "Abajo a la izquierda", "Abajo al centro", "Abajo a la derecha"];
  function newProject() { return { id: uid(), name: "Sin título", layers: defaultLayers(), objects: [], created: Date.now() }; }
  const layerById = id => P.layers.find(l => l.id === id);
  const layerFor = mode => P.layers.find(l => l.mode === mode) || addLayer(mode);
  // --- ajuste de corte y encaje: se guarda en este aparato, por material; solo afecta a lo que se cree a partir de ahora ---
  function fitAll() { return LS.get("fits", []); }
  function fitActive() { const a = fitAll(); return a.find(f => f.id === LS.get("fitOn", null)) || null; }
  function fitKerf() { const f = fitActive(); return f ? f.kerf : 0; }
  const FIT_K = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3];        // kerf probado en cada pareja agujero/pieza
  const FIT_H = [-0.1, 0, 0.05, 0.1, 0.15, 0.2, 0.3];         // holgura probada en cada ranura del peine
  // trazados de la prueba (mm, en su sitio): ya llevan su compensación, por eso van en una capa de corte con kerf 0
  function fitTestPaths(t, kerf) {
    const sq = (x, y, w) => [[x, y], [x + w, y], [x + w, y + w], [x, y + w], [x, y]], cut = [], line = [], S = 12, n = FIT_K.length;
    const digit = (txt, x, y, h) => { // números de un trazo, como en los diseños
      const D = { "0": [[[0, 0], [.6, 0], [.6, 1], [0, 1], [0, 0]]], "1": [[[.15, .2], [.35, 0], [.35, 1]]], "2": [[[0, .15], [.15, 0], [.5, 0], [.6, .15], [.6, .4], [0, 1], [.6, 1]]], "3": [[[0, 0], [.6, 0], [.25, .45], [.6, .6], [.6, .9], [.5, 1], [0, 1]]], "4": [[[.45, 1], [.45, 0], [0, .7], [.6, .7]]], "5": [[[.6, 0], [0, 0], [0, .45], [.5, .45], [.6, .6], [.6, .9], [.5, 1], [0, 1]]], "6": [[[.55, 0], [.1, 0], [0, .15], [0, 1], [.6, 1], [.6, .5], [0, .5]]], "7": [[[0, 0], [.6, 0], [.2, 1]]] };
      [...txt].forEach((c, k) => (D[c] || []).forEach(pl => line.push(pl.map(q => [x + k * h * .85 + q[0] * h - h * .3, y + q[1] * h]))));
    };
    // placa con los agujeros (cada uno encogido kerf/2 por lado) y las piezas (cada una crecida kerf/2 por lado)
    const W = 10 + n * 20;
    cut.push(...KG.kerf([[[0, 0], [W, 0], [W, 30], [0, 30], [0, 0]]], kerf));
    for (let i = 0; i < n; i++) {
      const x = 10 + i * 20, k = FIT_K[i], c = k / 2;
      cut.push(sq(x + c, 4 + c, S - k));
      digit(String(i + 1), x + S / 2, 19, 6);
      const px = x, py = 36;
      cut.push(sq(px - c, py - c, S + k));
      digit(String(i + 1), px + S / 2, py + 3, 6);
    }
    // peine de ranuras para el grosor t (las ranuras ya llevan el kerf guardado)
    const y0 = 56, Wc = 10 + FIT_H.length * 18, comb = [[0, y0], [Wc, y0]];
    let pts = [[0, y0]];
    FIT_H.forEach((h, i) => { const x = 10 + i * 18, w = Math.max(0.3, t + h - kerf); pts.push([x - w / 2, y0], [x - w / 2, y0 + 14], [x + w / 2, y0 + 14], [x + w / 2, y0]); digit(String(i + 1), x, y0 + 18, 6); });
    pts.push([Wc, y0], [Wc, y0 + 30], [0, y0 + 30], [0, y0]);
    cut.push(pts);
    return { cut, line };
  }
  // objeto de trazados sueltos (mm, en su sitio) en las capas de corte y de línea
  function addPathsObj(name, cut, line, fixed) {
    const all = cut.concat(line), bb = KG.bbox(all), sh = p => p.map(q => [q[0] - bb.x, q[1] - bb.y]);
    const o = baseObj("path", name, Math.max(bb.w, 0.1), Math.max(bb.h, 0.1));
    if (line.length) o.parts.push({ layer: layerFor("line").id, kind: "paths", paths: line.map(sh), cls: "line" });
    if (cut.length) o.parts.push({ layer: layerFor("cut").id, kind: "paths", paths: cut.map(sh), cls: "cut" });
    o.fixed = !!fixed; placeNew(o); return o;
  }
  // --- generador de marcos de fotos: tamaño de foto, forma, ancho del borde y decoración a elegir; se puede volver a editar ---
  const FR_SIZES = [["10x15", 100, 150], ["9x13", 89, 127], ["13x18", 127, 178], ["15x20", 150, 200], ["10x10", 100, 100], ["6x9", 60, 90], ["custom", 0, 0]];
  const FR_DECO = [["none", "Sin decoración"], ["line", "Filete grabado"], ["double", "Doble filete"], ["hearts", "Corazones"], ["stars", "Estrellas"], ["dots", "Puntos alrededor"], ["leaves", "Hojas en las esquinas"], ["text", "Texto abajo"]];
  const frHeart = (cx, cy, s) => { const p = []; for (let i = 0; i <= 64; i++) { const t = i / 64 * 2 * Math.PI, x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); p.push([cx + x * s / 16, cy - y * s / 16 - s * .1]); } return p; };
  const frStar = (cx, cy, ro, ri, n) => { const p = []; for (let i = 0; i <= 2 * n; i++) { const r = i % 2 ? ri : ro, a = -Math.PI / 2 + i * Math.PI / n; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return p; };
  const frEll = (cx, cy, rx, ry) => { const p = [], n = Math.max(64, Math.round((rx + ry) * 2)); for (let i = 0; i <= n; i++) { const a = i / n * 2 * Math.PI; p.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return p; };
  const frRect = (x0, y0, x1, y1, r) => KX.roundRect(x0, y0, x1 - x0, y1 - y0, r);
  async function frameBuild(c) {
    let pw = c.pw, ph = c.ph; if (c.landscape) [pw, ph] = [ph, pw];
    const b = c.border, ov = c.overlap, round0 = c.shape === "oval", bottom = !round0 && (c.deco === "text" || c.polaroid) ? Math.max(b, 26) : b;
    const OW = pw - 2 * ov + 2 * b, OH = ph - 2 * ov + b + bottom, vx = b, vy = b, vw = pw - 2 * ov, vh = ph - 2 * ov;
    const round = c.shape === "oval";
    const outer = round ? frEll(OW / 2, OH / 2, OW / 2, OH / 2) : frRect(0, 0, OW, OH, c.shape === "round" ? Math.min(14, b) : 1.5);
    const win = round ? frEll(vx + vw / 2, vy + vh / 2, vw / 2, vh / 2) : frRect(vx, vy, vx + vw, vy + vh, c.shape === "round" ? 3 : 0);
    const cut = [outer, win], line = [], fill = [];
    if (c.hang) cut.push(frEll(OW / 2, Math.min(6, b / 2), 2.25, 2.25));
    const m = Math.min(b, bottom) / 2;          // centro del borde
    const sz = Math.max(2, Math.min(b * .55, 10));
    const ringAt = d => round ? frEll(OW / 2, OH / 2, OW / 2 - d, OH / 2 - d) : frRect(d, d, OW - d, OH - d, c.shape === "round" ? Math.max(1, Math.min(14, b) - d) : 0);
    if (c.deco === "line" || c.deco === "double") line.push(ringAt(Math.min(4, b / 3)));
    if (c.deco === "double") line.push(round ? frEll(vx + vw / 2, vy + vh / 2, vw / 2 + 3, vh / 2 + 3) : frRect(vx - 3, vy - 3, vx + vw + 3, vy + vh + 3, 0));
    // puntos repartidos por el centro del borde
    const around = (step, fn0) => {
      const fn = (x, y) => { if (c.hang && Math.hypot(x - OW / 2, y - Math.min(6, b / 2)) < sz * 1.4 + 3) return; if (c.deco === "text" && round && y > OH / 2 && Math.abs(x - OW / 2) < OW * .42) return; fn0(x, y); };
      if (round) { const n = Math.max(8, Math.round(Math.PI * (OW + OH) / 2 / step)); for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; fn(OW / 2 + (OW / 2 - b / 2) * Math.cos(a), OH / 2 + (OH / 2 - b / 2) * Math.sin(a)); } return; }
      const x0 = b / 2, x1 = OW - b / 2, y0 = b / 2, y1 = OH - (c.deco === "text" || c.polaroid ? b / 2 : bottom / 2);
      const nx = Math.max(2, Math.round((x1 - x0) / step)), ny = Math.max(2, Math.round((y1 - y0) / step));
      for (let i = 0; i <= nx; i++) { fn(x0 + (x1 - x0) * i / nx, y0); if (c.deco !== "text") fn(x0 + (x1 - x0) * i / nx, y1); }
      for (let j = 1; j < ny; j++) { fn(x0, y0 + (y1 - y0) * j / ny); fn(x1, y0 + (y1 - y0) * j / ny); }
    };
    const hs = Math.max(2, Math.min(b * .3, 7));
    if (c.deco === "hearts") around(hs * 3.4, (x, y) => fill.push(frHeart(x, y, hs)));
    if (c.deco === "stars") around(hs * 3.2, (x, y) => fill.push(frStar(x, y, hs * 1.05, hs * .45, 5)));
    if (c.deco === "dots") around(Math.max(5, sz * 1.6), (x, y) => fill.push(frEll(x, y, Math.max(0.8, sz * .16), Math.max(0.8, sz * .16))));
    if (c.deco === "leaves" && !round) {
      const leaf = (x, y, ang, L) => { const pts = [[0, 0], [L * .3, -L * .22], [L * .7, -L * .2], [L, 0], [L * .7, L * .2], [L * .3, L * .22], [0, 0]]; const ca = Math.cos(ang), sa = Math.sin(ang); return pts.map(([u, v]) => [x + u * ca - v * sa, y + u * sa + v * ca]); };
      const L = Math.min(b * 1.4, 16);
      const q = c.shape === "round" ? Math.min(14, b) * .32 + 2 : 2;
      for (const [cx, cy, a0] of [[q, q, 0], [OW - q, q, 90], [OW - q, OH - q, 180], [q, OH - q, 270]]) for (const a of [12, 45, 78]) fill.push(leaf(cx, cy, (a0 + a) * Math.PI / 180, L * (1 - Math.abs(a - 45) / 140)));
    }
    if (round && c.deco === "text" && c.text) {
      // en los redondos el texto va en arco por abajo, dentro del borde
      const rm = (OH / 2 + vh / 2) / 2, cap = Math.min(b * .55, 12);
      const flat = await KT.build({ text: c.text, font: c.font || "dancing", size: cap });
      const cv = clamp(flat.w0 / (2 * Math.PI * rm) * 100, 1, 95);
      const r = await KT.build({ text: c.text, font: c.font || "dancing", size: cap, curve: -cv });
      const ox = OW / 2 - r.w0 / 2, oy = OH / 2 + rm + cap / 2 - r.h0;
      for (const p of r.paths) fill.push(p.map(q => [ox + q[0], oy + q[1]]));
    } else if ((c.deco === "text" || c.polaroid) && c.text) {
      const r = await KT.build({ text: c.text, font: c.font || "dancing", size: 10, align: "center" });
      const k = Math.min((bottom - 8) / r.h0, (OW - 2 * b) / r.w0);
      const ox = OW / 2 - r.w0 * k / 2, oy = vy + vh + (bottom - r.h0 * k) / 2;
      for (const p of r.paths) fill.push(p.map(q => [ox + q[0] * k, oy + q[1] * k]));
    } else if (c.polaroid) line.push([[OW * .2, vy + vh + bottom * .6], [OW * .8, vy + vh + bottom * .6]]);
    return { cut, line, fill, OW, OH, vx, vy, vw, vh };
  }
  async function frameDialog(prev) {
    const c = Object.assign({ size: "10x15", pw: 100, ph: 150, landscape: false, border: 15, overlap: 3, shape: "round", deco: "line", text: "Familia", font: "dancing", hang: true, polaroid: false, layers: false, stand: false }, LS.get("frame", {}), prev && prev.frameCfg || {});
    const selH = (id, opts, cur) => `<select id="${id}">${opts.map(o => `<option value="${o[0]}" ${o[0] === cur ? "selected" : ""}>${esc(o[1])}</option>`).join("")}</select>`;
    const v = await dialog(prev ? "Cambiar el marco" : "Marco de fotos", `
      <div class="g2"><label class="f"><span>Tamaño de la foto</span>${selH("frS", FR_SIZES.map(s => [s[0], s[0] === "custom" ? "Otra medida…" : s[0] + " cm"]), c.size)}</label>
        <label class="f"><span>Orientación</span>${selH("frO", [["v", "Vertical"], ["h", "Horizontal"]], c.landscape ? "h" : "v")}</label></div>
      <div class="g2" id="frCustom" style="${c.size === "custom" ? "" : "display:none"}">${num("frW", "Ancho de la foto (mm)", c.pw, 'min="20" max="280"')}${num("frH", "Alto de la foto (mm)", c.ph, 'min="20" max="280"')}</div>
      <div class="g3">${num("frB", "Ancho del borde (mm)", c.border, 'min="5" max="60"')}${num("frV", "La foto entra bajo el borde (mm)", c.overlap, 'step="0.5" min="0" max="10"')}<label class="f"><span>Forma</span>${selH("frF", [["round", "Esquinas redondas"], ["rect", "Esquinas rectas"], ["oval", "Redondo / ovalado"]], c.shape)}</label></div>
      <label class="f"><span>Diseño</span>${selH("frD", FR_DECO, c.deco)}</label>
      <div class="g2" id="frTxt" style="${c.deco === "text" || c.polaroid ? "" : "display:none"}"><label class="f"><span>Texto</span><input id="frT" value="${esc(c.text)}"></label><label class="f"><span>Letra</span><select id="frL">${KT.options(c.font)}</select></label></div>
      <label class="chk"><input type="checkbox" id="frP" ${c.polaroid ? "checked" : ""}> Estilo polaroid (más borde abajo para escribir; no en los redondos)</label>
      <label class="chk"><input type="checkbox" id="frHg" ${c.hang ? "checked" : ""}> Agujero para colgar</label>
      <label class="chk"><input type="checkbox" id="frLy" ${c.layers ? "checked" : ""}> Hacerlo de tres capas (la foto entra deslizando por arriba)</label>
      <label class="chk"><input type="checkbox" id="frSt" ${c.stand ? "checked" : ""}> Con pie para tenerlo de pie</label>
      <p class="muted" id="frInfo" style="margin:6px 0 0;font-size:13px"></p>`,
      [{ label: "Cancelar", value: null }, { label: prev ? "Cambiar" : "Poner en la mesa", cls: "primary", value: () => frRead() }],
      b => {
        const upd = () => {
          const r = frRead(); b.querySelector("#frCustom").style.display = r.size === "custom" ? "" : "none";
          b.querySelector("#frTxt").style.display = r.deco === "text" || r.polaroid ? "" : "none";
          let pw = r.pw, ph = r.ph; if (r.landscape) [pw, ph] = [ph, pw];
          const bottom = r.shape !== "oval" && (r.deco === "text" || r.polaroid) ? Math.max(r.border, 26) : r.border, OW = pw - 2 * r.overlap + 2 * r.border, OH = ph - 2 * r.overlap + r.border + bottom;
          const fits = (OW <= bedW() && OH <= bedH()) || (OH <= bedW() && OW <= bedH());
          b.querySelector("#frInfo").innerHTML = `Marco de <b>${r1(OW)} × ${r1(OH)} mm</b>. ${fits ? "" : `<span style="color:var(--warn)">No cabe en la mesa (${bedW()} × ${bedH()} mm): baja el borde o elige otra foto.</span>`}`;
        };
        b.querySelectorAll("input,select").forEach(x => { x.oninput = upd; x.onchange = upd; }); upd();
      });
    function frRead() {
      const size = $("frS").value, ps = FR_SIZES.find(s => s[0] === size);
      return { size, pw: size === "custom" ? clamp(+$("frW").value || 100, 20, 280) : ps[1], ph: size === "custom" ? clamp(+$("frH").value || 150, 20, 280) : ps[2], landscape: $("frO").value === "h",
        border: clamp(+$("frB").value || 15, 5, 60), overlap: clamp(+$("frV").value || 0, 0, 10), shape: $("frF").value, deco: $("frD").value, text: $("frT").value, font: $("frL").value,
        polaroid: $("frP").checked, hang: $("frHg").checked, layers: $("frLy").checked, stand: $("frSt").checked };
    }
    if (!v) return;
    LS.set("frame", v);
    const r = await frameBuild(v);
    const name = `Marco ${v.size === "custom" ? r1(v.pw) + "×" + r1(v.ph) + " mm" : v.size}`;
    const mk = (nm, cut, line, fill, cfg) => {
      const all = cut.concat(line, fill), bb = KG.bbox(all), sh = p => p.map(q => [q[0] - bb.x, q[1] - bb.y]);
      const o = baseObj("path", nm, bb.w, bb.h);
      if (fill.length) o.parts.push({ layer: layerFor("raster").id, kind: "paths", paths: fill.map(sh) });
      if (line.length) o.parts.push({ layer: layerFor("line").id, kind: "paths", paths: line.map(sh), cls: "line" });
      o.parts.push({ layer: layerFor("cut").id, kind: "paths", paths: cut.map(sh), cls: "cut" });
      o.fixed = true; if (cfg) o.frameCfg = cfg; return o;
    };
    // cambiar un marco ya puesto: se sustituye en el mismo sitio
    if (prev) { const o = mk(name, r.cut, r.line, r.fill, v); o.x = prev.x; o.y = prev.y; o.rot = prev.rot; P.objects[P.objects.indexOf(prev)] = o; sel = o.id; commit(); renderPanel(); draw(); toast("Marco cambiado"); return; }
    const front = mk(name, r.cut, r.line, r.fill, v); placeNew(front);
    if (v.layers) {
      // capa del medio: abierta por arriba, un poco más grande que la foto; capa de detrás: lisa
      const ox = r.vx - v.overlap - 0.5, oy = r.vy - v.overlap - 0.5;
      let pw = v.pw, ph = v.ph; if (v.landscape) [pw, ph] = [ph, pw];
      const outer = KG.bbox([r.cut[0]]);
      const mid = [[ [0, 0], [ox, 0], [ox, oy + ph + 1], [ox + pw + 1, oy + ph + 1], [ox + pw + 1, 0], [r.OW, 0], [r.OW, r.OH], [0, r.OH], [0, 0] ]];
      placeNew(mk(name + " · capa del medio", v.shape === "oval" ? [r.cut[0], frEll(r.OW / 2, r.OH / 2, pw / 2 + .5, ph / 2 + .5)] : mid, [], []));
      const backCut = [r.cut[0]].concat(v.hang ? [frEll(r.OW / 2, Math.min(6, v.border / 2), 2.25, 2.25)] : []);
      placeNew(mk(name + " · capa de detrás", backCut, [], []));
      toast("Tres capas: pégalas por los bordes; la foto entra por arriba");
    }
    if (v.stand) {
      const t = (fitActive() || {}).t || LS.get("figT", 3), g = (fitActive() || {}).holgura ?? 0.1, w = t + g, H = 18, Wp = Math.min(70, r.OW * .6);
      placeNew(mk(name + " · pie", [[[0, 0], [Wp / 2 - w / 2, 0], [Wp / 2 - w / 2, H / 2], [Wp / 2 + w / 2, H / 2], [Wp / 2 + w / 2, 0], [Wp, 0], [Wp, H], [0, H], [0, 0]]], [], []));
      // ranura en la pieza de detrás (o en la única) desde abajo, en el centro
      const target = v.layers ? P.objects[P.objects.length - 2] : front, cp = target.parts.find(pt => pt.cls === "cut");
      const C = ClipperLib, S = 1000, toC = ps => ps.map(p => p.map(q => ({ X: Math.round(q[0] * S), Y: Math.round(q[1] * S) })));
      const sx = target.w0 / 2, sy = target.h0, rect = [[sx - w / 2, sy - H / 2], [sx + w / 2, sy - H / 2], [sx + w / 2, sy + 2], [sx - w / 2, sy + 2]];
      const cl = new C.Clipper(), out = new C.Paths(); cl.AddPaths(toC([cp.paths[0]]), C.PolyType.ptSubject, true); cl.AddPaths(toC([rect]), C.PolyType.ptClip, true);
      cl.Execute(C.ClipType.ctDifference, out, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
      cp.paths = out.map(p => { const q = p.map(z => [z.X / S, z.Y / S]); q.push(q[0].slice()); return q; }).concat(cp.paths.slice(1));
      commit(); draw();
    }
  }
  // --- llaveros y chapas en serie: una lista de nombres, una hoja llena; lo que no cabe queda para la siguiente tanda ---
  // --- nombres recortados en serie: marcasitios, nombres para pegar en perchas o cajas, toppers, llaveros ---
  // Lo que más venden las tiendas: el nombre entero en una sola pieza, con las letras soldadas por una barra bajo la línea base.
  function weldName(paths, k, opt) {
    const C = ClipperLib, S = 1000, toC = ps => ps.map(p => p.map(q => ({ X: Math.round(q[0] * S), Y: Math.round(q[1] * S) })));
    const big = paths.filter(p => p.length > 2);
    const bots = big.filter(p => Math.abs(KG.area(p)) > 0.5).map(p => Math.max(...p.map(q => q[1]))).sort((a, b) => a - b);
    const bb = KG.bbox(big), base = bots.length ? bots[Math.floor(bots.length / 2)] : bb.y + bb.h;
    const co = new C.ClipperOffset(2, 0.25 * S), grown = new C.Paths(); co.AddPaths(toC(big), C.JoinType.jtRound, C.EndType.etClosedPolygon); co.Execute(grown, opt.thick * S);
    const bh = opt.bar, rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const extra = [rect(bb.x + 1, base - bh * .45, bb.x + bb.w - 1, base + bh * .55)];
    const union = (a, b) => { const cl = new C.Clipper(), out = new C.Paths(); cl.AddPaths(a, C.PolyType.ptSubject, true); cl.AddPaths(b, C.PolyType.ptClip, true); cl.Execute(C.ClipType.ctUnion, out, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero); return out; };
    let out = union(grown, toC(extra));
    // trozos sueltos (puntos de la i, tildes, mayúsculas que no tocan la barra): un puntal hasta la barra
    for (let it = 0; it < 3; it++) {
      const rings = out.map(p => p.map(q => [q.X / S, q.Y / S]));
      const outers = rings.filter(r => KG.area(r) * KG.area(rings.reduce((a, b) => Math.abs(KG.area(b)) > Math.abs(KG.area(a)) ? b : a)) > 0);
      if (outers.length < 2) break;
      const main = outers.reduce((a, b) => Math.abs(KG.area(b)) > Math.abs(KG.area(a)) ? b : a), add = [];
      for (const r of outers) { if (r === main || Math.abs(KG.area(r)) < 0.3) continue;
        const b = KG.bbox([r]), cx = b.x + b.w / 2, w = Math.max(1.2, opt.bar * .45);
        add.push(b.y + b.h < base ? rect(cx - w / 2, b.y + b.h - 1, cx + w / 2, base) : rect(cx - w / 2, base, cx + w / 2, b.y + 1)); }
      out = union(out, toC(add));
    }
    if (opt.style === "topper") { const xs = opt.sticks === 1 ? [bb.x + bb.w / 2] : [bb.x + bb.w * .25, bb.x + bb.w * .75];
      out = union(out, toC(xs.map(x => [[x - 2.5, base], [x + 2.5, base], [x + 2.5, base + 60], [x, base + 67], [x - 2.5, base + 60]]))); }
    if (opt.style === "llavero") { const R = Math.max(5, opt.h * .3), cx = bb.x - R * .6, cy = base - R * .55, ring = [];
      for (let i = 0; i < 32; i++) ring.push([cx + R * Math.cos(i / 16 * Math.PI), cy + R * Math.sin(i / 16 * Math.PI)]);
      out = union(out, toC([ring, rect(cx, base - bh * .45, bb.x + 2, base + bh * .55)]));
      const hole = []; for (let i = 0; i < 24; i++) hole.push([cx - R * .15 + R * .42 * Math.cos(-i / 12 * Math.PI), cy - R * .1 + R * .42 * Math.sin(-i / 12 * Math.PI)]);
      const cl = new C.Clipper(), o2 = new C.Paths(); cl.AddPaths(out, C.PolyType.ptSubject, true); cl.AddPaths(toC([hole]), C.PolyType.ptClip, true); cl.Execute(C.ClipType.ctDifference, o2, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero); out = o2; }
    const rings = out.map(p => { const r = p.map(q => [q.X / S, q.Y / S]); r.push(r[0].slice()); return r; });
    const outer = rings.reduce((a, b) => Math.abs(KG.area(b)) > Math.abs(KG.area(a)) ? b : a);
    return rings.filter(r => r === outer || KG.area(r) * KG.area(outer) < 0);
  }
  async function cutNamesDialog() {
    const c = LS.get("names", { names: "", font: "greatvibes", h: 25, style: "solo", sticks: 2, gap: 3 });
    const fonts = KT.FONTS.filter(f => f[2] === "Manuscritas" || f[2] === "A mano" || ["playfair", "baloo", "fredoka", "abril", "cormorant"].includes(f[0]));
    const v = await dialog("Nombres recortados", `<p class="muted" style="margin:0 0 8px;font-size:13px">El nombre entero sale de una pieza: las letras se sueldan con una barra por debajo y los puntos y tildes llevan un puntal. Es lo que se usa para marcasitios, nombres en relieve para perchas o cajas, toppers y llaveros.</p>
      <label class="f"><span>Nombres (uno por línea)</span><textarea id="nmN" rows="7" placeholder="Lucía&#10;Mario&#10;Carmen">${esc(c.names)}</textarea></label>
      <label class="f"><span>Letra</span><select id="nmF">${fonts.map(f => `<option value="${f[0]}" ${f[0] === c.font ? "selected" : ""}>${f[1]}</option>`).join("")}</select></label>
      <div class="seg" id="nmS" style="margin:8px 0">${[["solo", "Solo el nombre"], ["topper", "Topper con palito"], ["llavero", "Llavero"]].map(([k, l]) => `<button data-v="${k}" class="${k === c.style ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="g3">${num("nmH", "Alto de las mayúsculas (mm)", c.h, 'step="1" min="8" max="120"')}${num("nmG", "Separación (mm)", c.gap, 'step="0.5" min="1" max="20"')}<label class="f" id="nmPW"><span>Palitos</span><select id="nmP"><option value="1" ${c.sticks === 1 ? "selected" : ""}>1</option><option value="2" ${c.sticks !== 1 ? "selected" : ""}>2</option></select></label></div>
      <p class="muted" style="margin:4px 0 0;font-size:13px">Para marcasitios: 20–25 mm y letra caligráfica. En DM de 3 mm no bajes de 15 mm o las letras finas se rompen.</p>`,
      [{ label: "Cancelar", value: null }, { label: "Crear", cls: "primary", value: () => ({ names: $("nmN").value, font: $("nmF").value, h: clamp(+$("nmH").value || 25, 8, 120), gap: clamp(+$("nmG").value || 3, 1, 20), style: document.querySelector("#nmS .on").dataset.v, sticks: +$("nmP").value }) }],
      b => { const bs = b.querySelectorAll("#nmS button"), pw = b.querySelector("#nmPW"); const upd = () => pw.style.visibility = b.querySelector("#nmS .on").dataset.v === "topper" ? "visible" : "hidden"; upd();
        bs.forEach(x => x.onclick = e => { e.preventDefault(); bs.forEach(y => y.classList.toggle("on", y === x)); upd(); }); });
    if (!v) return; LS.set("names", v);
    const list = v.names.split(/\r?\n|;|\t/).map(x => x.trim()).filter(Boolean);
    if (!list.length) { toast("Escribe al menos un nombre", true); return; }
    const L = layerFor("cut").id, made = []; let x = 0, y = 0, rowH = 0, left = 0;
    for (const name of list) {
      const r = await KT.build({ text: name, font: v.font, size: v.h, align: "left" });
      if (!r.paths.length) continue;
      const rings = weldName(r.paths, 1, { thick: Math.max(0.35, v.h * .018), bar: Math.max(2, v.h * .1), style: v.style, sticks: v.sticks, h: v.h });
      const bb = KG.bbox(rings); if (!bb) continue;
      if (x > 0 && x + bb.w > bedW()) { x = 0; y += rowH + v.gap; rowH = 0; }
      if (y + bb.h > bedH()) { left++; continue; }
      const o = baseObj("path", name, bb.w, bb.h); o.parts.push({ layer: L, kind: "paths", cls: "cut", paths: rings.map(p => p.map(q => [q[0] - bb.x, q[1] - bb.y])) });
      o.w = bb.w; o.h = bb.h; o.x = x; o.y = y; o.lock = true; made.push(o);
      x += bb.w + v.gap; rowH = Math.max(rowH, bb.h);
    }
    if (!made.length) { toast("No cabe ningún nombre con ese tamaño", true); return; }
    P.objects.push(...made); sel = made[0].id; commit(); renderPanel(); draw();
    toast(`${made.length} nombre(s) en la mesa` + (left ? `; ${left} no caben: bórralos de la lista y vuelve a crear para la siguiente tanda` : ""), !!left);
  }
  async function seriesDialog() {
    const c = LS.get("series", { kind: "llaveroNombre", font: "script", names: "", gap: 3, rot: true });
    const kinds = ["llaveroNombre", "llavero", "corazon", "mascota", "etiqueta", "medalla", "estrella", "posavasos"].filter(k => KX.TEMPLATES[k]);
    const v = await dialog("Llaveros y chapas en serie", `<label class="f"><span>Modelo</span><select id="srK">${kinds.map(k => `<option value="${k}" ${k === c.kind ? "selected" : ""}>${esc(KX.TEMPLATES[k].name)}</option>`).join("")}</select></label>
      <label class="f"><span>Letra</span><select id="srF">${KT.options(c.font)}</select></label>
      <label class="f"><span>Nombres (uno por línea; puedes pegarlos de WhatsApp o de una hoja de cálculo)</span><textarea id="srN" rows="8" placeholder="Lucía&#10;Mario&#10;Carmen">${esc(c.names)}</textarea></label>
      <div class="g2">${num("srG", "Separación (mm)", c.gap, 'step="0.5" min="0" max="20"')}<label class="chk" style="align-self:end"><input type="checkbox" id="srR" ${c.rot ? "checked" : ""}> Girar 90° si caben más</label></div>
      <p class="muted" style="margin:0;font-size:13px">Se hace una pieza por nombre y se llena la plancha. Si no caben todos, se guardan los que faltan para la siguiente tanda.</p>`,
      [{ label: "Cancelar", value: null }, { label: "Crear", cls: "primary", value: () => ({ kind: $("srK").value, font: $("srF").value, names: $("srN").value, gap: Math.max(0, +$("srG").value || 0), rot: $("srR").checked }) }]);
    if (!v) return; LS.set("series", v);
    const list = v.names.split(/\r?\n|;|\t/).map(x => x.trim()).filter(Boolean);
    if (!list.length) { toast("Escribe al menos un nombre", true); return; }
    await seriesPlace(v, list);
  }
  async function seriesPlace(v, list) {
    const t0 = KX.newTemplate(v.kind); t0.font = v.font;
    const made = [], placed = [], left = [];
    // primer hueco (de arriba abajo, de izquierda a derecha), saltando por encima de lo que estorba
    const findSpot = (w, h) => {
      for (let y = 0; y + h <= bedH() + 1e-6; y += 1) {
        const row = placed.filter(b => y < b.y + b.h + v.gap && y + h + v.gap > b.y);
        let x = 0;
        while (x + w <= bedW() + 1e-6) {
          const hit = row.find(b => x < b.x + b.w + v.gap && x + w + v.gap > b.x);
          if (!hit) return [x, y];
          x = hit.x + hit.w + v.gap;
        }
      }
      return null;
    };
    for (const q of P.objects.filter(o => !o.hidden)) placed.push(KG.objBox(q));
    for (const nm of list) {
      const t = JSON.parse(JSON.stringify(t0)); t.text = nm; const o = baseObj("tpl", (KX.TEMPLATES[v.kind] || {}).name + " · " + nm, t.w, t.h); delete t.name; o.lock = t.shape === "text"; o.tpl = t;
      try { await rebuildTpl(o); } catch (e) { toast(e.message, true); return; }
      let best = null;
      for (const dr of v.rot ? [0, 90] : [0]) {
        o.rot = dr; const bb = KG.objBox(o), sp = findSpot(bb.w, bb.h);
        if (sp && (!best || sp[1] + bb.h < best.y + best.bb.h - 0.5)) best = { dr, x: sp[0], y: sp[1], bb };
      }
      if (made.length % 6 === 5) await sleep(0);
      if (!best) { left.push(nm); continue; }
      o.rot = best.dr; const bb = KG.objBox(o); o.x += best.x - bb.x; o.y += best.y - bb.y; o.series = true;
      placed.push({ x: best.x, y: best.y, w: bb.w, h: bb.h }); P.objects.push(o); made.push(o);
    }
    LS.set("seriesLeft", left.length ? { v, list: left } : null);
    commit(); renderPanel(); draw();
    toast(left.length ? `${made.length} en la plancha · quedan ${left.length} para la siguiente tanda (en «En la mesa»)` : `${made.length} piezas en la plancha`);
  }
  async function seriesNext() {
    const L = LS.get("seriesLeft", null); if (!L) return;
    const go = await dialog("Siguiente tanda", `<p style="margin:0">Se quitan de la mesa las piezas de la tanda anterior (las que ya has cortado) y se ponen las ${L.list.length} siguientes.</p>`, [{ label: "Cancelar", value: null }, { label: "Siguiente tanda", cls: "primary", value: true }]);
    if (!go) return;
    P.objects = P.objects.filter(o => !o.series); sel = null;
    await seriesPlace(L.v, L.list);
  }
  // --- mandalas y patrones: mandala, celosía hexagonal, estrellas y celosía orgánica, caladas o grabadas, dentro de una forma ---
  function patBuild(c) {
    const C = ClipperLib, S = 1000, toC = ps => ps.map(p => p.map(q => ({ X: Math.round(q[0] * S), Y: Math.round(q[1] * S) }))), fromC = ps => ps.map(p => { const r = p.map(q => [q.X / S, q.Y / S]); r.push(r[0].slice()); return r; });
    const op = (a, b, type) => { const cl = new C.Clipper(), out = new C.Paths(); cl.AddPaths(toC(a), C.PolyType.ptSubject, true); if (b) cl.AddPaths(toC(b), C.PolyType.ptClip, true); cl.Execute(type, out, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero); return fromC(out); };
    const off = (a, d) => { const co = new C.ClipperOffset(2, 0.25 * S), out = new C.Paths(); co.AddPaths(toC(a), C.JoinType.jtRound, C.EndType.etClosedPolygon); co.Execute(out, d * S); return fromC(out); };
    let seed = c.seed || 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const W = c.size, R = W / 2, cx = R, cy = R;
    const poly = (n, r, rot, x = cx, y = cy) => { const p = []; for (let i = 0; i <= n; i++) { const a = rot + i * 2 * Math.PI / n; p.push([x + r * Math.cos(a), y + r * Math.sin(a)]); } return p; };
    const shape = c.shape === "square" ? [[0, 0], [W, 0], [W, W], [0, W], [0, 0]] : c.shape === "hex" ? poly(6, R, Math.PI / 6) : c.shape === "heart" ? frHeart(cx, cy + W * .06, R * 1.0) : poly(160, R, 0);
    const inner = off([shape], -c.border);                 // zona donde va el dibujo
    const bar = Math.max(0.8, c.bar);
    let holes = [];
    const rot = (pts, a, x0 = cx, y0 = cy) => pts.map(([x, y]) => [x0 + (x - x0) * Math.cos(a) - (y - y0) * Math.sin(a), y0 + (x - x0) * Math.sin(a) + (y - y0) * Math.cos(a)]);
    if (c.type === "mandala") {
      const n = c.sym || 12, rings = Math.max(4, Math.round(R / 9)); let r0 = Math.max(4, R * .1);
      holes.push(poly(48, r0 * .6, 0));
      const rOut = R - c.border - bar;
      for (let k = 0; k < rings; k++) {
        const r1 = k === rings - 1 ? rOut : r0 + (rOut - r0) / (rings - k) * (0.85 + rnd() * .3), kind = Math.floor(rnd() * 4), nn = n * (1 + (k > 1 && rnd() < .45 ? 1 : 0));
        if (c.mode !== "cut" && k > 0 && rnd() < .7) { const ann = poly(120, r0 + bar * .9, 0).concat(poly(120, r0 - bar * .9, 0).reverse()); holes.push(ann); }
        for (let i = 0; i < nn; i++) {
          const a = i * 2 * Math.PI / nn + (k % 2 ? Math.PI / nn : 0), mid = (r0 + r1) / 2, h = r1 - r0, w = 2 * Math.PI * mid / nn;
          let p;
          if (kind === 0) { p = []; for (let j = 0; j <= 20; j++) { const t = j / 20 * Math.PI; p.push([cx + r0 + h * (1 - Math.cos(t)) / 2, cy + Math.sin(t) * w * .42 * (j < 10 ? j / 10 : (20 - j) / 10) * 1.6]); } for (let j = 20; j >= 0; j--) { const q = p[j]; p.push([q[0], 2 * cy - q[1]]); } }
          else if (kind === 1) p = poly(24, Math.min(h, w) * .42, 0, cx + mid, cy);
          else if (kind === 2) p = [[cx + r0, cy - w * .45], [cx + r1, cy], [cx + r0, cy + w * .45], [cx + r0, cy - w * .45]];
          else p = [[cx + r0, cy], [cx + mid, cy - w * .46], [cx + r1, cy], [cx + mid, cy + w * .46], [cx + r0, cy]];
          holes.push(rot(p, a));
        }
        r0 = r1;
      }
      holes = off(holes, -bar / 2);
    } else if (c.type === "hex") {
      const a = c.cell / 2, dy = Math.sqrt(3) * a, r = a - bar / Math.sqrt(3);
      for (let i = -1; i * 1.5 * a < W + a; i++) for (let y = -dy; y < W + dy; y += dy) holes.push(poly(6, r, 0, i * 1.5 * a, y + (i % 2 ? dy / 2 : 0)));
    } else if (c.type === "stars") {
      const cell = c.cell;
      for (let y = cell / 2; y < W; y += cell) for (let x = cell / 2; x < W; x += cell) {
        const st = []; for (let i = 0; i <= 16; i++) { const r = i % 2 ? cell * .2 : cell * .5 - bar / 2, a = i * Math.PI / 8 + Math.PI / 8; st.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
        holes.push(st);
      }
    } else if (c.type === "voronoi") {
      // celosía orgánica: celdas de Voronoi (cada una recortada por las mediatrices con sus vecinas) un poco encogidas
      // puntos en rejilla con desorden: celdas parecidas de tamaño, sin grumos
      const pts = [], g = c.cell;
      for (let y = g / 2; y < W + g; y += g * .9) for (let x = g / 2 + ((y / (g * .9)) | 0) % 2 * g / 2; x < W + g; x += g) pts.push([x + (rnd() - .5) * g * .7, y + (rnd() - .5) * g * .6]);
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        let cellP = [[-W, -W], [2 * W, -W], [2 * W, 2 * W], [-W, 2 * W]];
        const [px, py] = pts[i];
        for (let j = 0; j < n; j++) {
          if (i === j) continue; const [qx, qy] = pts[j]; if (Math.hypot(qx - px, qy - py) > c.cell * 3.5) continue;
          const mx = (px + qx) / 2, my = (py + qy) / 2, nx = qx - px, ny = qy - py, out = [];
          for (let k = 0; k < cellP.length; k++) {
            const A = cellP[k], B = cellP[(k + 1) % cellP.length], da = (A[0] - mx) * nx + (A[1] - my) * ny, db = (B[0] - mx) * nx + (B[1] - my) * ny;
            if (da <= 0) out.push(A);
            if ((da <= 0) !== (db <= 0)) { const t = da / (da - db); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); }
          }
          cellP = out; if (cellP.length < 3) break;
        }
        if (cellP.length >= 3) { cellP.push(cellP[0].slice()); holes.push(cellP); }
      }
      holes = off(off(holes, -bar / 2), 0);
      holes = off(off(holes, -c.cell * .12), c.cell * .12);   // esquinas redondeadas
    }
    // solo lo que cae dentro de la zona interior
    holes = op(holes.filter(h => h.length > 3), inner, C.ClipType.ctIntersection).filter(h => Math.abs(KG.area(h)) > bar * bar * 0.6);
    const cut = [shape];
    if (c.hang) { const hy = c.shape === "heart" ? KG.bbox([shape]).y + c.border * .5 + 4 : Math.max(4, c.border / 2); cut.push(poly(32, 2.2, 0, cx, hy)); holes = op(holes, [poly(32, 2.2 + bar + 1, 0, cx, hy)], C.ClipType.ctDifference); }
    return c.mode === "cut" ? { cut: cut.concat(holes), fill: [] } : { cut, fill: holes };
  }
  async function patternDialog(prev) {
    const c = Object.assign({ type: "mandala", shape: "circle", size: 90, border: 5, bar: 1.6, cell: 12, sym: 12, mode: "fill", seed: 7, hang: false }, LS.get("pattern", {}), prev && prev.patCfg || {});
    const selH = (id, opts, cur) => `<select id="${id}">${opts.map(o => `<option value="${o[0]}" ${o[0] === cur ? "selected" : ""}>${esc(o[1])}</option>`).join("")}</select>`;
    let cur = Object.assign({}, c);
    const read = () => ({ type: $("ptT").value, shape: $("ptS").value, size: clamp(+$("ptZ").value || 90, 20, 280), border: clamp(+$("ptB").value || 0, 0, 40), bar: clamp(+$("ptW").value || 1.6, 0.8, 10),
      cell: clamp(+$("ptC").value || 12, 4, 60), sym: clamp(Math.round(+$("ptY").value || 12), 4, 32), mode: $("ptM").value, seed: cur.seed, hang: $("ptH").checked });
    const v = await dialog(prev ? "Cambiar el patrón" : "Mandalas y patrones", `
      <div class="patprev"><svg id="ptPrev" viewBox="0 0 100 100"></svg></div>
      <div class="g3"><label class="f"><span>Dibujo</span>${selH("ptT", [["mandala", "Mandala"], ["hex", "Celosía de hexágonos"], ["stars", "Estrellas"], ["voronoi", "Celosía orgánica"]], c.type)}</label>
        <label class="f"><span>Forma</span>${selH("ptS", [["circle", "Círculo"], ["square", "Cuadrado"], ["hex", "Hexágono"], ["heart", "Corazón"]], c.shape)}</label>
        <label class="f"><span>Cómo</span>${selH("ptM", [["fill", "Grabado"], ["cut", "Calado (cortado)"]], c.mode)}</label></div>
      <div class="g3">${num("ptZ", "Tamaño (mm)", c.size, 'min="20" max="280"')}${num("ptB", "Borde liso (mm)", c.border, 'step="0.5" min="0" max="40"')}${num("ptW", "Grosor de las barras (mm)", c.bar, 'step="0.1" min="0.8" max="10"')}</div>
      <div class="g2">${num("ptY", "Simetría del mandala (pétalos)", c.sym, 'min="4" max="32"')}${num("ptC", "Tamaño de celda (mm)", c.cell, 'step="0.5" min="4" max="60"')}</div>
      <div class="row"><button id="ptR" type="button">Otro diferente</button><label class="chk"><input type="checkbox" id="ptH" ${c.hang ? "checked" : ""}> Agujero para colgar</label></div>
      <p class="muted" style="margin:4px 0 0;font-size:13px">Calado: barras de 1,5 mm o más en DM de 3 mm para que no se rompa. Grabado: queda dibujado sobre la madera.</p>`,
      [{ label: "Cancelar", value: null }, { label: prev ? "Cambiar" : "Poner en la mesa", cls: "primary", value: () => read() }],
      b => {
        const draw2 = () => {
          cur = read(); let r; try { r = patBuild(cur); } catch (e) { return; }
          const k = 100 / cur.size, d = ps => ps.map(p => "M" + p.map(q => (q[0] * k).toFixed(2) + " " + (q[1] * k).toFixed(2)).join("L") + "Z").join("");
          b.querySelector("#ptPrev").innerHTML = `<path d="${d(r.fill)}" fill="#3a2a1a" fill-rule="nonzero"/><path d="${d(r.cut)}" fill="none" stroke="#e0201a" stroke-width=".35"/>`;
        };
        let tm = null; b.querySelectorAll("input,select").forEach(x => { x.oninput = () => { clearTimeout(tm); tm = setTimeout(draw2, 150); }; x.onchange = draw2; });
        b.querySelector("#ptR").onclick = () => { cur.seed = 1 + Math.floor(Math.random() * 99999); c.seed = cur.seed; draw2(); };
        draw2();
      });
    if (!v) return; LS.set("pattern", v);
    const r = patBuild(v), all = r.cut.concat(r.fill), bb = KG.bbox(all), sh = p => p.map(q => [q[0] - bb.x, q[1] - bb.y]);
    const names = { mandala: "Mandala", hex: "Celosía de hexágonos", stars: "Estrellas", voronoi: "Celosía orgánica" };
    const o = baseObj("path", `${names[v.type]} ${Math.round(v.size)} mm`, bb.w, bb.h);
    if (r.fill.length) o.parts.push({ layer: layerFor("raster").id, kind: "paths", paths: r.fill.map(sh) });
    o.parts.push({ layer: layerFor("cut").id, kind: "paths", paths: r.cut.map(sh), cls: "cut" });
    o.fixed = true; o.patCfg = v;
    if (prev) { o.x = prev.x; o.y = prev.y; o.rot = prev.rot; P.objects[P.objects.indexOf(prev)] = o; sel = o.id; commit(); renderPanel(); draw(); return; }
    placeNew(o);
  }
  // --- mapa de calles: busca un sitio (OpenStreetMap) y graba sus calles dentro de un círculo, cuadrado o corazón ---
  async function mapDialog() {
    const c = LS.get("map", { q: "", size: 100, radius: 700, shape: "circle", paths: false, water: true, label: true, credit: true, border: 3 });
    let found = [], chosen = null;
    const v = await dialog("Mapa de calles", `<p class="muted" style="margin:0 0 8px;font-size:13px">Busca un pueblo, una calle o un sitio especial. Necesita internet para descargar las calles (de OpenStreetMap).</p>
      <div class="row"><input id="mpQ" class="grow" value="${esc(c.q)}" placeholder="Pueblo, calle o lugar"><button id="mpGo" type="button" class="primary">Buscar</button></div>
      <div id="mpRes" class="mpres"></div>
      <div class="g3">${num("mpZ", "Tamaño (mm)", c.size, 'min="30" max="280"')}${num("mpR", "Radio en metros", c.radius, 'min="150" max="5000" step="50"')}<label class="f"><span>Forma</span><select id="mpS"><option value="circle">Círculo</option><option value="square">Cuadrado</option><option value="heart">Corazón</option></select></label></div>
      <label class="chk"><input type="checkbox" id="mpP" ${c.paths ? "checked" : ""}> Incluir caminos y sendas (más detalle)</label>
      <label class="chk"><input type="checkbox" id="mpW" ${c.water ? "checked" : ""}> Ríos y embalses</label>
      <label class="chk"><input type="checkbox" id="mpL" ${c.label ? "checked" : ""}> Nombre y coordenadas debajo</label>
      <label class="chk"><input type="checkbox" id="mpC" ${c.credit ? "checked" : ""}> Grabar «© OpenStreetMap» pequeño (los datos de OpenStreetMap piden citar la fuente)</label>`,
      [{ label: "Cancelar", value: null }, { label: "Hacer el mapa", cls: "primary", check: () => { if (!chosen) { toast("Busca y elige un sitio primero", true); return false; } }, value: () => ({ q: $("mpQ").value.trim(), size: clamp(+$("mpZ").value || 100, 30, 280), radius: clamp(+$("mpR").value || 700, 150, 5000), shape: $("mpS").value, paths: $("mpP").checked, water: $("mpW").checked, label: $("mpL").checked, credit: $("mpC").checked, border: 3 }) }],
      b => {
        b.querySelector("#mpS").value = c.shape;
        const go = async () => {
          const q = b.querySelector("#mpQ").value.trim(); if (!q) return;
          const box = b.querySelector("#mpRes"); box.innerHTML = '<p class="muted">Buscando…</p>';
          try {
            const r = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=es&q=" + encodeURIComponent(q));
            found = await r.json();
            box.innerHTML = found.length ? found.map((f, i) => `<button type="button" data-mp="${i}">${esc(f.display_name)}</button>`).join("") : '<p class="muted">No lo encuentro. Prueba con «pueblo, provincia».</p>';
            box.querySelectorAll("[data-mp]").forEach(x => x.onclick = () => { chosen = found[+x.dataset.mp]; box.querySelectorAll("[data-mp]").forEach(y => y.classList.toggle("on", y === x)); });
            if (found.length === 1) box.querySelector("[data-mp]").click();
          } catch (e) { box.innerHTML = '<p class="muted">No hay conexión para buscar. Conéctate a internet y vuelve a probar.</p>'; }
        };
        b.querySelector("#mpGo").onclick = go; b.querySelector("#mpQ").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); go(); } };
      });
    if (!v) return; LS.set("map", v);
    const lat0 = +chosen.lat, lon0 = +chosen.lon, mLat = 110574, mLon = 111320 * Math.cos(lat0 * Math.PI / 180);
    const dLat = v.radius / mLat, dLon = v.radius / mLon, bbox = [lat0 - dLat, lon0 - dLon, lat0 + dLat, lon0 + dLon].map(x => x.toFixed(6)).join(",");
    toast("Descargando las calles…");
    const hw = v.paths ? 'way["highway"]' : 'way["highway"]["highway"!~"footway|path|steps|cycleway|bridleway|track|corridor|pedestrian"]';
    const q = `[out:json][timeout:40];(${hw}(${bbox});${v.water ? `way["waterway"~"river|stream|canal"](${bbox});way["natural"="water"](${bbox});` : ""});out geom;`;
    let data;
    try { const r = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "Content-Type": "application/x-www-form-urlencoded" } }); if (!r.ok) throw new Error("el servidor de mapas no responde (" + r.status + ")"); data = await r.json(); }
    catch (e) { toast("No se pudieron descargar las calles: " + e.message, true); return; }
    const k = v.size / (2 * v.radius), R = v.size / 2, P0 = ([lat, lon]) => [R + (lon - lon0) * mLon * k, R - (lat - lat0) * mLat * k];
    const WID = { motorway: 1.8, trunk: 1.6, primary: 1.4, secondary: 1.1, tertiary: 0.95, residential: 0.7, unclassified: 0.7, living_street: 0.6, service: 0.45, pedestrian: 0.5, footway: 0.3, path: 0.3, track: 0.35, cycleway: 0.3, steps: 0.3 };
    const C = ClipperLib, S = 1000, toC = ps => ps.map(p => p.map(q => ({ X: Math.round(q[0] * S), Y: Math.round(q[1] * S) }))), fromC = ps => ps.map(p => { const r = p.map(q => [q.X / S, q.Y / S]); r.push(r[0].slice()); return r; });
    const scale = clamp(v.size / 100, 0.6, 1.6), groups = {};
    const waterPolys = [];
    for (const el of data.elements || []) {
      if (!el.geometry || el.geometry.length < 2) continue;
      const pts = el.geometry.map(g => P0([g.lat, g.lon])), t = el.tags || {};
      if (t.natural === "water") { if (pts.length > 3) waterPolys.push(pts); continue; }
      const w = t.waterway ? (t.waterway === "river" ? 1.4 : 0.6) : (WID[t.highway] || 0.5);
      (groups[w] = groups[w] || []).push(pts);
    }
    let lines = new C.Paths();
    for (const [w, ps] of Object.entries(groups)) { const co = new C.ClipperOffset(2, 0.2 * S), out = new C.Paths(); co.AddPaths(toC(ps), C.JoinType.jtRound, C.EndType.etOpenRound); co.Execute(out, (+w * scale) / 2 * S); lines = lines.concat(out); }
    const poly = (n, r, x, y) => { const p = []; for (let i = 0; i <= n; i++) { const a = i * 2 * Math.PI / n; p.push([x + r * Math.cos(a), y + r * Math.sin(a)]); } return p; };
    const shape = v.shape === "square" ? [[0, 0], [v.size, 0], [v.size, v.size], [0, v.size], [0, 0]] : v.shape === "heart" ? frHeart(R, R + v.size * .06, R) : poly(160, R, R, R);
    const co2 = new C.ClipperOffset(2, 0.25 * S), inner = new C.Paths(); co2.AddPaths(toC([shape]), C.JoinType.jtRound, C.EndType.etClosedPolygon); co2.Execute(inner, -v.border * S);
    const cl = new C.Clipper(), fillC = new C.Paths();
    cl.AddPaths(lines, C.PolyType.ptSubject, true); if (waterPolys.length) cl.AddPaths(toC(waterPolys), C.PolyType.ptSubject, true);
    cl.AddPaths(inner, C.PolyType.ptClip, true); cl.Execute(C.ClipType.ctIntersection, fillC, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
    let fill = fromC(fillC); const cut = [shape];
    const ring = fromC(inner);   // filete interior
    const lineP = ring;
    let extraH = 0;
    if (v.label) {
      const name = (chosen.name || chosen.display_name.split(",")[0]).trim(), coord = `${Math.abs(lat0).toFixed(3)}° ${lat0 >= 0 ? "N" : "S"}  ${Math.abs(lon0).toFixed(3)}° ${lon0 >= 0 ? "E" : "O"}`;
      const t1 = await KT.build({ text: name, font: "playfair", size: Math.max(4, v.size * .07), align: "center" }), t2 = await KT.build({ text: coord, font: "sans", size: Math.max(2.5, v.size * .03), align: "center" });
      const y1 = v.size + 4; fill = fill.concat(t1.paths.map(p => p.map(q => [R - t1.w0 / 2 + q[0], y1 + q[1]])), t2.paths.map(p => p.map(q => [R - t2.w0 / 2 + q[0], y1 + t1.h0 + 2 + q[1]])));
      extraH = t1.h0 + t2.h0 + 8;
    }
    if (v.credit) { const t3 = await KT.build({ text: "© OpenStreetMap", font: "sans", size: 1.6, align: "center" }); const yy = v.size + extraH + (v.label ? 1 : 3); fill = fill.concat(t3.paths.map(p => p.map(q => [R - t3.w0 / 2 + q[0], yy + q[1]]))); extraH += 5; }
    if (extraH) {
      // placa debajo de la forma para que el nombre quede dentro de la pieza
      const pw = v.size * (v.shape === "square" ? 1 : .78), x0 = R - pw / 2, y0 = v.size - (v.shape === "square" ? 0.01 : v.size * .12), y1 = v.size + extraH + 2;
      const r6 = Math.min(6, (y1 - y0) / 2), plate = KX.roundRect(x0, y0, pw, y1 - y0, r6);
      const cl2 = new C.Clipper(), u = new C.Paths(); cl2.AddPaths(toC([shape, plate]), C.PolyType.ptSubject, true); cl2.Execute(C.ClipType.ctUnion, u, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
      cut[0] = fromC(u)[0];
    }
    const all = cut.concat(fill, lineP), bb = KG.bbox(all), sh = p => p.map(q => [q[0] - bb.x, q[1] - bb.y]);
    const o = baseObj("path", "Mapa · " + (chosen.name || v.q), bb.w, bb.h);
    o.parts.push({ layer: layerFor("raster").id, kind: "paths", paths: fill.map(sh) });
    o.parts.push({ layer: layerFor("line").id, kind: "paths", paths: lineP.map(sh), cls: "line" });
    o.parts.push({ layer: layerFor("cut").id, kind: "paths", paths: cut.map(sh), cls: "cut" });
    o.fixed = true; placeNew(o);
    toast("Mapa en la mesa");
  }
  // --- plantilla para piezas compradas: huecos para encajar piezas en blanco y grabarlas todas alineadas ---
  async function jigDialog() {
    const so = selObj(), c = LS.get("jig", { shape: "circle", d: 50, w: 60, h: 30, r: 4, gap: 6, cols: 0, rows: 0, clear: 0.4, margin: 8, copies: true });
    const v = await dialog("Plantilla para piezas compradas", `<p class="muted" style="margin:0 0 8px;font-size:13px">Cortas una plancha con huecos del tamaño de tus piezas en blanco. Sin moverla, encajas las piezas y grabas todas a la vez.</p>
      <label class="f"><span>Forma de la pieza en blanco</span><select id="jgS"><option value="circle">Redonda</option><option value="rect">Rectangular</option>${so ? `<option value="sel">Como «${esc(so.name)}» (su contorno)</option>` : ""}</select></label>
      <div class="g3">${num("jgD", "Diámetro (mm)", c.d, 'min="5" max="190"')}${num("jgW", "Ancho (mm)", c.w, 'min="5" max="290"')}${num("jgH", "Alto (mm)", c.h, 'min="5" max="190"')}</div>
      <div class="g3">${num("jgR", "Radio de las esquinas (mm)", c.r, 'min="0" max="40"')}${num("jgC", "Holgura del hueco (mm)", c.clear, 'step="0.1" min="0" max="3"')}${num("jgG", "Separación (mm)", c.gap, 'min="2" max="40"')}</div>
      <div class="g3">${num("jgX", "Columnas (0 = las que quepan)", c.cols, 'min="0" max="30"')}${num("jgY", "Filas (0 = las que quepan)", c.rows, 'min="0" max="30"')}${num("jgM", "Margen de la plancha (mm)", c.margin, 'min="3" max="30"')}</div>
      ${so ? `<label class="chk"><input type="checkbox" id="jgK" ${c.copies ? "checked" : ""}> Poner una copia de «${esc(so.name)}» centrada en cada hueco</label>` : ""}`,
      [{ label: "Cancelar", value: null }, { label: "Crear", cls: "primary", value: () => ({ shape: $("jgS").value, d: +$("jgD").value || 50, w: +$("jgW").value || 60, h: +$("jgH").value || 30, r: Math.max(0, +$("jgR").value || 0), clear: Math.max(0, +$("jgC").value || 0), gap: Math.max(2, +$("jgG").value || 6), cols: Math.max(0, Math.round(+$("jgX").value || 0)), rows: Math.max(0, Math.round(+$("jgY").value || 0)), margin: Math.max(3, +$("jgM").value || 8), copies: !!($("jgK") && $("jgK").checked) }) }],
      b => { b.querySelector("#jgS").value = c.shape === "sel" && !so ? "circle" : c.shape; });
    if (!v) return; LS.set("jig", v);
    // contorno de un hueco (centrado en 0,0)
    let hole;
    const C = ClipperLib, S = 1000, toC = ps => ps.map(p => p.map(q => ({ X: Math.round(q[0] * S), Y: Math.round(q[1] * S) }))), fromC = ps => ps.map(p => { const r = p.map(q => [q.X / S, q.Y / S]); r.push(r[0].slice()); return r; });
    if (v.shape === "circle") hole = frEll(0, 0, v.d / 2 + v.clear, v.d / 2 + v.clear);
    else if (v.shape === "rect") hole = frRect(-v.w / 2 - v.clear, -v.h / 2 - v.clear, v.w / 2 + v.clear, v.h / 2 + v.clear, v.r ? v.r + v.clear : 0);
    else {
      const cp = so.parts.find(pt => pt.cls === "cut" && pt.paths.length) || so.parts.find(pt => pt.paths && pt.paths.length);
      if (!cp) { toast("Ese diseño no tiene contorno; elige redonda o rectangular", true); return; }
      const g = KG.applyPaths(KG.matrix(so), cp.paths), outer = g.reduce((a, b2) => Math.abs(KG.area(b2)) > Math.abs(KG.area(a)) ? b2 : a), bb = KG.bbox([outer]);
      const co = new C.ClipperOffset(2, 0.25 * S), out = new C.Paths(); co.AddPaths(toC([outer.map(q => [q[0] - bb.x - bb.w / 2, q[1] - bb.y - bb.h / 2])]), C.JoinType.jtRound, C.EndType.etClosedPolygon); co.Execute(out, v.clear * S);
      hole = fromC(out)[0];
    }
    const hb = KG.bbox([hole]), cw = hb.w + v.gap, chh = hb.h + v.gap;
    const maxC = Math.floor((bedW() - 2 * v.margin + v.gap) / cw), maxR = Math.floor((bedH() - 2 * v.margin + v.gap) / chh);
    const cols = Math.min(v.cols || maxC, maxC), rows = Math.min(v.rows || maxR, maxR);
    if (cols < 1 || rows < 1) { toast("No cabe ningún hueco en la mesa", true); return; }
    const PW = cols * cw - v.gap + 2 * v.margin, PH = rows * chh - v.gap + 2 * v.margin, cut = [[[0, 0], [PW, 0], [PW, PH], [0, PH], [0, 0]]], centers = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const x = v.margin + i * cw + hb.w / 2, y = v.margin + j * chh + hb.h / 2; centers.push([x, y]); cut.push(hole.map(q => [q[0] + x, q[1] + y])); }
    let L = P.layers.find(l => l.mode === "cut" && l.jig); if (!L) { L = addLayer("cut"); L.name = "Corte de la plantilla"; L.jig = true; }
    const o = baseObj("path", `Plantilla ${cols}×${rows}`, PW, PH); o.parts.push({ layer: L.id, kind: "paths", paths: cut, cls: "cut" }); o.fixed = true; o.x = 0; o.y = 0; o.jigCenters = centers;
    P.objects.push(o);
    if (so && v.copies) {
      const sb = KG.objBox(so), base = JSON.stringify(so, replacer), x0 = so.x, y0 = so.y;
      centers.forEach(([x, y], k) => { const cpo = k === 0 ? so : Object.assign(JSON.parse(base), { id: uid() }); cpo.x = x0 + x - (sb.x + sb.w / 2); cpo.y = y0 + y - (sb.y + sb.h / 2); if (k) P.objects.push(cpo); });
    }
    sel = o.id; commit(); renderPanel(); draw();
    await dialog("Cómo usar la plantilla", `<ol style="margin:0;padding-left:20px;font-size:14px"><li>Pon una plancha de DM o cartón en la esquina de la mesa.</li><li>En Capas, corta <b>solo</b> la capa «Corte de la plantilla» (▶ Solo esta capa).</li><li><b>No muevas la plancha.</b> Saca los recortes, encaja tus piezas en blanco en los huecos.</li><li>Apaga la capa «Corte de la plantilla» y pulsa Iniciar para grabar todas.</li></ol>`, [{ label: "Entendido", cls: "primary", value: null }]);
  }
  // --- alinear y repartir varios diseños ---
  async function alignDialog() {
    const objs = P.objects.filter(o => !o.hidden);
    if (objs.length < 2) { toast("Necesitas al menos dos diseños en la mesa", true); return; }
    const v = await dialog("Alinear y repartir", `<p class="muted" style="margin:0 0 6px;font-size:13px">Marca los diseños que quieres mover.</p>
      <div class="catlist">${objs.map((o, i) => `<label class="catrow"><input type="checkbox" data-al="${i}" ${o.id === sel || !sel ? "checked" : "checked"}><span class="grow">${esc(o.name)}</span><small class="muted">${r1(o.w)}×${r1(o.h)}</small></label>`).join("")}</div>
      <div class="seg" style="margin-top:8px" id="alH"><button data-v="">—</button><button data-v="l">⇤ Izquierda</button><button data-v="c">↔ Centro</button><button data-v="r">Derecha ⇥</button></div>
      <div class="seg" style="margin-top:6px" id="alV"><button data-v="">—</button><button data-v="t">⤒ Arriba</button><button data-v="m">↕ Medio</button><button data-v="b">Abajo ⤓</button></div>
      <div class="seg" style="margin-top:6px" id="alD"><button data-v="">Sin repartir</button><button data-v="h">Repartir a lo ancho</button><button data-v="v">Repartir a lo alto</button></div>
      <div class="g2" style="margin-top:6px">${num("alG", "Separación al repartir (mm, vacío = igual entre extremos)", "", 'step="0.5" min="0"')}<label class="f"><span>Respecto a</span><select id="alR"><option value="sel">Los diseños marcados</option><option value="bed">La mesa</option></select></label></div>`,
      [{ label: "Cancelar", value: null }, { label: "Aplicar", cls: "primary", value: () => ({ pick: [...document.querySelectorAll("[data-al]")].map(x => x.checked), h: (document.querySelector("#alH .on") || {}).dataset?.v || "", vv: (document.querySelector("#alV .on") || {}).dataset?.v || "", d: (document.querySelector("#alD .on") || {}).dataset?.v || "", gap: $("alG").value === "" ? null : Math.max(0, +$("alG").value), rel: $("alR").value }) }],
      b => b.querySelectorAll(".seg").forEach(g => { const bs = g.querySelectorAll("button"); bs[0].classList.add("on"); bs.forEach(x => x.onclick = e => { e.preventDefault(); bs.forEach(y => y.classList.toggle("on", y === x)); }); }));
    if (!v) return;
    const sel2 = objs.filter((o, i) => v.pick[i]); if (sel2.length < 1) return;
    let ref = null; for (const o of sel2) ref = KG.unionBox(ref, KG.objBox(o));
    if (v.rel === "bed") ref = { x: 0, y: 0, w: bedW(), h: bedH() };
    const mv = (o, dx, dy) => { o.x += dx; o.y += dy; };
    for (const o of sel2) {
      const b = KG.objBox(o);
      if (v.h === "l") mv(o, ref.x - b.x, 0); if (v.h === "c") mv(o, ref.x + ref.w / 2 - (b.x + b.w / 2), 0); if (v.h === "r") mv(o, ref.x + ref.w - (b.x + b.w), 0);
      if (v.vv === "t") mv(o, 0, ref.y - b.y); if (v.vv === "m") mv(o, 0, ref.y + ref.h / 2 - (b.y + b.h / 2)); if (v.vv === "b") mv(o, 0, ref.y + ref.h - (b.y + b.h));
    }
    if (v.d && sel2.length > 1) {
      const H = v.d === "h", arr = sel2.map(o => ({ o, b: KG.objBox(o) })).sort((a, b2) => H ? a.b.x - b2.b.x : a.b.y - b2.b.y);
      const total = arr.reduce((s2, it) => s2 + (H ? it.b.w : it.b.h), 0);
      let gap = v.gap, start = H ? arr[0].b.x : arr[0].b.y;
      if (gap === null) { const span = H ? (arr[arr.length - 1].b.x + arr[arr.length - 1].b.w - start) : (arr[arr.length - 1].b.y + arr[arr.length - 1].b.h - start); gap = (span - total) / (arr.length - 1); }
      if (v.rel === "bed" && v.gap === null) { gap = ((H ? bedW() : bedH()) - total) / (arr.length + 1); start = gap; }
      let pos = start;
      for (const it of arr) { if (H) mv(it.o, pos - it.b.x, 0); else mv(it.o, 0, pos - it.b.y); pos += (H ? it.b.w : it.b.h) + gap; }
    }
    commit(); renderPanel(); draw(); toast("Hecho");
  }
  // --- ver el láser trabajando: animación del orden real de grabado y corte, a cámara rápida ---
  async function simulateDialog() {
    const steps = []; let pos = [0, 0], total = 0;
    for (const L of P.layers) {
      if (!L.on) continue;
      if (L.mode === "raster") {
        let b = null; for (const o of P.objects) if (!o.hidden && o.type !== "test") for (const p of o.parts) if (p.layer === L.id) b = KG.unionBox(b, p.kind === "img" ? KG.objBox(o) : KG.bbox(KG.applyPaths(KG.matrix(o), p.paths)));
        if (!b) continue; const t = L.passes * (b.h / ((L.step || 4) * 0.0254)) * (b.w / L.speed + 0.04);
        const shapes = [], imgs = [];
        for (const o of P.objects) if (!o.hidden && o.type !== "test") for (const p of o.parts) if (p.layer === L.id) { if (p.kind === "img") { const sr = SRC[p.src]; if (sr && sr.canvas) imgs.push({ c: sr.canvas, w: sr.w, h: sr.h, cs: KG.corners(o) }); } else shapes.push(...KG.applyPaths(KG.matrix(o), p.paths)); }
        steps.push({ kind: "raster", L, box: b, t, shapes, imgs }); total += t;
      } else {
        const paths = KJ.vectorPaths(P, L, null, pos); if (!paths.length) continue;
        let len = 0; for (const p of paths) len += KG.length(p); const t = len * L.passes / L.speed;
        steps.push({ kind: "vec", L, paths, len, t }); total += t; pos = paths[paths.length - 1][paths[paths.length - 1].length - 1];
      }
    }
    if (!steps.length) { toast("No hay nada que hacer (¿capas apagadas?)", true); return; }
    let raf = 0;
    await dialog("Así lo va a hacer el láser", `<canvas id="smC" class="simcv"></canvas>
      <div class="row" style="align-items:center;margin-top:6px"><button id="smP" type="button" class="primary">Pausa</button><div class="seg" id="smS"><button data-k="20">x20</button><button data-k="60" class="on">x60</button><button data-k="200">x200</button></div><span class="muted grow" id="smT" style="text-align:right;font-size:13px"></span></div>
      <p class="muted" style="margin:6px 0 0;font-size:13px">Tiempo real aproximado: ${KJ.fmt(total)}. Primero lo de dentro y después los contornos, como lo hará el láser.</p>`, [{ label: "Cerrar", value: null }], b => {
      const cv2 = b.querySelector("#smC"), W = Math.min(b.clientWidth - 4 || 600, 900), H = Math.round(W * bedH() / bedW());
      const dpr = Math.min(2, window.devicePixelRatio || 1); cv2.width = W * dpr; cv2.height = H * dpr; cv2.style.aspectRatio = bedW() + " / " + bedH();
      const g = cv2.getContext("2d"), k = W / bedW() * dpr;
      let tSim = 0, speed = 60, playing = true, last = performance.now();
      const drawAll = () => {
        g.fillStyle = "#c9a06a"; g.fillRect(0, 0, cv2.width, cv2.height);
        g.save(); g.scale(k, k); g.lineWidth = 0.35;
        // lo que falta, muy suave
        for (const st of steps) if (st.kind === "vec") { g.strokeStyle = "rgba(60,40,20,.18)"; g.beginPath(); for (const p of st.paths) p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke(); }
        let acc = 0, head = null;
        for (const st of steps) {
          const done = Math.max(0, Math.min(1, (tSim - acc) / st.t)); acc += st.t;
          if (done <= 0) continue;
          if (st.kind === "raster") {
            const y = st.box.y + st.box.h * done;
            g.save(); g.beginPath(); g.rect(st.box.x - 1, st.box.y - 1, st.box.w + 2, y - st.box.y + 1); g.clip();
            g.fillStyle = "rgba(40,25,10,.8)"; g.beginPath(); for (const p of st.shapes) p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.fill("nonzero");
            g.globalCompositeOperation = "multiply";
            for (const im of st.imgs) { const cs = im.cs; g.save(); g.transform((cs[1][0] - cs[0][0]) / im.w, (cs[1][1] - cs[0][1]) / im.w, (cs[3][0] - cs[0][0]) / im.h, (cs[3][1] - cs[0][1]) / im.h, cs[0][0], cs[0][1]); g.drawImage(im.c, 0, 0); g.restore(); }
            g.globalCompositeOperation = "source-over";
            g.restore();
            if (done < 1) { head = [st.box.x + st.box.w * ((tSim * 3) % 1), y]; }
          } else {
            let target = st.len * done, drawn = 0; g.strokeStyle = st.L.mode === "cut" ? "#2a1606" : "#3d2a14"; g.lineWidth = st.L.mode === "cut" ? 0.6 : 0.4; g.beginPath();
            outer: for (const p of st.paths) {
              g.moveTo(p[0][0], p[0][1]);
              for (let i = 1; i < p.length; i++) { const seg = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (drawn + seg >= target) { const f = (target - drawn) / seg, q = [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f]; g.lineTo(q[0], q[1]); head = q; break outer; } g.lineTo(p[i][0], p[i][1]); drawn += seg; }
            }
            g.stroke();
          }
          if (done < 1) break;
        }
        if (head) { g.fillStyle = "#ff3b30"; g.beginPath(); g.arc(head[0], head[1], 1.6, 0, 7); g.fill(); g.fillStyle = "rgba(255,80,40,.35)"; g.beginPath(); g.arc(head[0], head[1], 4, 0, 7); g.fill(); }
        g.restore();
        let acc2 = 0, curSt = steps[steps.length - 1]; for (const st of steps) { if (tSim < acc2 + st.t) { curSt = st; break; } acc2 += st.t; }
        b.querySelector("#smT").textContent = `${tSim >= total ? "Terminado" : esc(curSt.L.name)} · ${KJ.fmt(Math.min(tSim, total))} de ${KJ.fmt(total)}`;
      };
      const tick = now => { const dt = (now - last) / 1000; last = now; if (playing) tSim = Math.min(total, tSim + dt * speed); drawAll(); if (tSim >= total) playing = false; raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
      b.querySelector("#smP").onclick = () => { if (tSim >= total) { tSim = 0; playing = true; } else playing = !playing; b.querySelector("#smP").textContent = playing ? "Pausa" : (tSim >= total ? "Otra vez" : "Seguir"); };
      b.querySelectorAll("#smS button").forEach(x => x.onclick = () => { speed = +x.dataset.k; b.querySelectorAll("#smS button").forEach(y => y.classList.toggle("on", y === x)); });
    });
    cancelAnimationFrame(raf);
  }
  // --- bisagra flexible: líneas de corte al tresbolillo que dejan doblar la madera ---
  async function hingeDialog() {
    const d = LS.get("hinge", { w: 80, h: 60, gap: 1.6, len: 18, bridge: 3, frame: true });
    const v = await dialog("Bisagra flexible", `<p class="muted" style="margin:0 0 8px;font-size:13px">Cortes en filas alternas que hacen que la madera (DM o contrachapado de 3 mm) se doble. Las líneas van a lo alto: se dobla de lado a lado.</p>
      <div class="g2">${num("hgW", "Ancho de la zona (mm)", d.w, 'min="10" max="290"')}${num("hgH", "Alto (mm)", d.h, 'min="10" max="190"')}</div>
      <div class="g3">${num("hgG", "Separación (mm)", d.gap, 'step="0.1" min="0.8" max="5"')}${num("hgL", "Largo de cada corte (mm)", d.len, 'min="5" max="80"')}${num("hgB", "Puente (mm)", d.bridge, 'step="0.5" min="1" max="10"')}</div>
      <label class="chk"><input type="checkbox" id="hgF" ${d.frame ? "checked" : ""}> Cortar también el rectángulo de fuera</label>
      <p class="muted" style="margin:8px 0 0;font-size:13px">Menos separación = dobla más pero es más frágil. Prueba primero un trozo pequeño.</p>`,
      [{ label: "Cancelar", value: null }, { label: "Poner en la mesa", cls: "primary", value: () => ({ w: clamp(+$("hgW").value || 80, 10, 290), h: clamp(+$("hgH").value || 60, 10, 190), gap: clamp(+$("hgG").value || 1.6, .8, 5), len: clamp(+$("hgL").value || 18, 5, 80), bridge: clamp(+$("hgB").value || 3, 1, 10), frame: $("hgF").checked }) }]);
    if (!v) return; LS.set("hinge", v);
    const cut = [], m = 2, period = v.len + v.bridge;
    let col = 0;
    for (let x = m; x <= v.w - m + 1e-6; x += v.gap, col++) {
      const off = col % 2 ? period / 2 : 0;
      for (let y = -off; y < v.h; y += period) {
        const y0 = Math.max(y, col % 2 ? -1 : 0), y1 = Math.min(y + v.len, v.h + (col % 2 ? 1 : 0));
        const a = Math.max(0, y0), b = Math.min(v.h, y1);
        if (b - a > 1) cut.push([[x, a], [x, b]]);
      }
    }
    if (v.frame) cut.push([[0, 0], [v.w, 0], [v.w, v.h], [0, v.h], [0, 0]]);
    addPathsObj(`Bisagra flexible ${v.w}×${v.h}`, cut, [], true);
  }
  // --- prueba de enfoque: una línea larga sobre la tabla inclinada; donde sale más fina, ahí está el foco ---
  // --- todas las pruebas y calibraciones en un solo sitio ---
  async function testsDialog() {
    const o = selObj(), imgPart = o && o.parts ? o.parts.find(q => q.img) : null;
    const fits = fitAll(), on = LS.get("fitOn", null);
    const item = (id, title, desc, svg, extra) => `<div class="tstitem"><button class="tstbtn" data-ts="${id}"${extra === "off" ? " disabled" : ""}><svg viewBox="0 0 56 36" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${svg}</svg><span><b>${title}</b><small>${desc}</small></span></button></div>`;
    const body = `<div class="tstlist">
      ${item("sheet", "Hoja de prueba completa", "Todo en una plancha de 150×95 mm: grabado, textos pequeños, línea, agujeros, ranuras con su pestaña y troquelado.", '<rect x="3" y="3" width="50" height="30" rx="2"/><rect x="7" y="7" width="7" height="7" fill="currentColor"/><circle cx="24" cy="10" r="3"/><path d="M8 26v-6h2v6M14 26v-6h2v6M20 26v-6h2v6"/><circle cx="42" cy="18" r="7" stroke-dasharray="3 2"/>')}
      ${item("mat", "Prueba de material", "Cuadros con distintas velocidades y potencias para saber cuáles van mejor en cada material. El resultado se guarda en Materiales.", '<rect x="4" y="4" width="10" height="8"/><rect x="18" y="4" width="10" height="8" fill="currentColor" opacity=".35"/><rect x="32" y="4" width="10" height="8" fill="currentColor" opacity=".7"/><rect x="4" y="16" width="10" height="8" fill="currentColor" opacity=".2"/><rect x="18" y="16" width="10" height="8" fill="currentColor" opacity=".55"/><rect x="32" y="16" width="10" height="8" fill="currentColor"/>')}
      ${item("fit", "Prueba de ajuste de corte", "Para que lo que tiene que encajar encaje a la primera. Se hace una vez por material.", '<rect x="6" y="6" width="16" height="16"/><rect x="10" y="10" width="8" height="8"/><path d="M30 6v20h4V10h4v16h4V10h4v16h4V6z"/>')}
      ${fits.length ? `<div class="tstfits">${fits.map(f => `<div class="ptrow"><div class="grow"><b>${esc(f.name)}</b> <small class="muted">${r1(f.t)} mm · kerf ${f.kerf} · holgura ${f.holgura}</small></div>${f.id === on ? `<span class="muted" style="font-size:12px">En uso</span>` : `<button data-fit="use" data-id="${f.id}">Usar</button>`}<button data-fit="del" data-id="${f.id}" class="danger" title="Borrar">✕</button></div>`).join("")}${on ? `<button class="ghost" data-fit="off" style="align-self:flex-start;min-height:36px;font-size:13px">No usar ninguno</button>` : ""}</div>` : ""}
      ${item("focus", "Prueba de enfoque", "Una línea sobre una tabla inclinada: donde sale más fina, ahí está el foco.", '<path d="M6 30L50 8"/><path d="M6 30h44"/><path d="M14 26v4M24 21v9M34 16v14M44 11v19"/>')}
      ${item("gray", "Prueba de grises", imgPart ? "Una tira de 11 tonos con los ajustes de la foto seleccionada, para ver cómo saldrá antes de grabarla entera." : "Para fotos: selecciona primero una foto en la mesa.", '<rect x="4" y="8" width="8" height="20" fill="currentColor" opacity=".1"/><rect x="14" y="8" width="8" height="20" fill="currentColor" opacity=".3"/><rect x="24" y="8" width="8" height="20" fill="currentColor" opacity=".5"/><rect x="34" y="8" width="8" height="20" fill="currentColor" opacity=".75"/><rect x="44" y="8" width="8" height="20" fill="currentColor"/>', imgPart ? "" : "off")}
    </div>`;
    await dialog("Pruebas y ajustes", body, [{ label: "Cerrar", value: null }], (b, fin) => {
      b.querySelectorAll("[data-ts]").forEach(x => x.onclick = () => { fin(null); const t = x.dataset.ts;
        if (t === "mat") testDialog(null); else if (t === "sheet") sheetTest(); else if (t === "fit") fitTest(); else if (t === "focus") focusDialog(); else if (t === "gray" && imgPart) addGrayTest(o, imgPart); });
      b.querySelectorAll("[data-fit]").forEach(x => x.onclick = () => { const a = x.dataset.fit, id = x.dataset.id;
        if (a === "use") LS.set("fitOn", id); if (a === "off") LS.set("fitOn", null);
        if (a === "del") { if (!x.classList.contains("armed")) { x.classList.add("armed"); x.textContent = "¿Borrar?"; return; } LS.set("fits", fitAll().filter(f => f.id !== id)); if (LS.get("fitOn", null) === id) LS.set("fitOn", null); }
        fin(null); renderPanel(); testsDialog(); });
    });
  }
  // --- hoja de prueba completa: todo lo que hay que comprobar con el láser real en una sola plancha ---
  async function sheetTest() {
    const v = await dialog("Hoja de prueba completa", `<p style="margin:0 0 8px">Una plancha de 150×95 mm que prueba de una vez: grabado relleno y textos pequeños, línea fina, agujeros pequeños, ranuras de 2,6 a 3,6 mm, una pestaña para probarlas y un corte troquelado.</p>
      <label class="f"><span>Grosor de tu material (mm)</span>${stepper("shT", LS.get("shT", 3), 1, 10, 0.1)}</label>`,
      [{ label: "Cancelar", value: null }, { label: "Poner en la mesa", cls: "primary", value: () => clamp(+$("shT").value || 3, 1, 10) }]);
    if (!v) return; LS.set("shT", v);
    const W = 150, H = 95, cut = [], line = [], perf = [], fill = [];
    const circ = (cx, cy, r, n = 48) => { const p = []; for (let i = 0; i <= n; i++) p.push([cx + r * Math.cos(i / n * 2 * Math.PI), cy + r * Math.sin(i / n * 2 * Math.PI)]); return p; };
    const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
    // 1. grabado: cuadros rellenos y textos de 2 a 8 mm
    fill.push(rect(6, 6, 12, 12), rect(20, 6, 6, 6), rect(28, 6, 3, 3));
    const texts = [];
    for (const [sz, x] of [[2, 40], [3, 54], [4, 70], [6, 90], [8, 116]]) texts.push({ t: sz + "mm", sz, x, y: 14 });
    // 2. línea fina
    line.push(circ(14, 32, 7), circ(14, 32, 4), [[4, 32], [24, 32]], [[14, 22], [14, 42]]);
    // 3. agujeros pequeños: 0,8 · 1 · 1,5 · 2 · 3 · 4 mm
    [[0.8, 34], [1, 42], [1.5, 51], [2, 61], [3, 73], [4, 88]].forEach(([d, x]) => { cut.push(circ(x, 32, d / 2, 32)); texts.push({ t: String(d).replace(".", ","), sz: 2.4, x, y: 41 }); });
    // 4. peine de ranuras de 2,6 a 3,6 mm (sin kerf: se mide lo que sale de verdad)
    const y0 = 52; let pts = [[6, y0]];
    for (let i = 0; i <= 10; i++) { const w = 2.6 + i * 0.1, x = 12 + i * 9.5; pts.push([x - w / 2, y0], [x - w / 2, y0 + 14], [x + w / 2, y0 + 14], [x + w / 2, y0]); texts.push({ t: (w * 10).toFixed(0), sz: 2.4, x, y: y0 + 19 }); }
    pts.push([114, y0], [114, y0 + 26], [6, y0 + 26], [6, y0]); cut.push(pts);
    // pestaña de prueba del grosor indicado (se corta suelta)
    cut.push(rect(120, 52, 24, v));
    texts.push({ t: "pestaña", sz: 2.4, x: 132, y: 52 + v + 4 });
    // 5. troquelado: un círculo que queda sujeto por puentes y sale empujando
    perf.push(circ(132, 32, 10, 64));
    texts.push({ t: "troquel", sz: 2.4, x: 132, y: 46 });
    // 6. borde de la plancha (lo último en cortarse)
    cut.push(rect(0, 0, W, H));
    // textos como relleno grabado
    for (const t of texts) { const r = await KT.build({ text: t.t, font: "sans", size: t.sz, align: "center" }); const bb = KG.bbox(r.paths); if (!bb) continue;
      fill.push(...r.paths.map(p => p.map(q => [q[0] - bb.x - bb.w / 2 + t.x, q[1] - bb.y - bb.h / 2 + t.y]))); }
    const o = baseObj("path", "Hoja de prueba", W, H);
    const Lr = layerFor("raster"), Ll = layerFor("line"), Lc = layerFor("cut");
    let Lp = P.layers.find(l => l.mode === "cut" && l.perfCut > 0 && l.name === "Troquelado de prueba");
    if (!Lp) { Lp = addLayer("cut"); Lp.name = "Troquelado de prueba"; Lp.perfCut = 3; Lp.perfGap = 1; Lp.kerf = 0; const i = P.layers.indexOf(Lp), ic = P.layers.indexOf(Lc); if (ic >= 0 && i > ic) { P.layers.splice(i, 1); P.layers.splice(ic, 0, Lp); } }
    o.parts.push({ layer: Lr.id, kind: "paths", paths: fill }, { layer: Ll.id, kind: "paths", paths: line, cls: "line" }, { layer: Lp.id, kind: "paths", paths: perf, cls: "cut" }, { layer: Lc.id, kind: "paths", paths: cut, cls: "cut" });
    placeNew(o);
    await dialog("Qué mirar al sacarla", `<ul style="margin:0;padding-left:18px;line-height:1.5">
      <li><b>Grabado:</b> los cuadros deben salir parejos; el texto más pequeño que se lea bien es tu mínimo.</li>
      <li><b>Línea:</b> la cruz y los círculos, finos y sin cortar del todo.</li>
      <li><b>Agujeros:</b> el más pequeño que salga limpio es el mínimo para ese material.</li>
      <li><b>Ranuras:</b> mete la pestaña en cada una; el número que entre justo (sin holgura) es el ancho que pide tu material, en décimas (30 = 3,0 mm). Úsalo en la Prueba de ajuste de corte.</li>
      <li><b>Troquel:</b> el círculo tiene que salir empujando con el dedo. Si se cae solo, sube «puente» en la capa; si no sale, bájalo.</li></ul>`, [{ label: "Entendido", cls: "primary", value: null }]);
  }
  async function focusDialog() {
    const d = LS.get("focus", { L: 150, h: 10 });
    const v = await dialog("Prueba de enfoque", `<ol style="margin:0 0 8px;padding-left:20px;font-size:14px">
      <li>Pon una tabla de unos ${d.L} mm inclinada: un extremo apoyado en la mesa y el otro levantado con un listón (por ejemplo de 10 mm).</li>
      <li>Graba la línea con las marcas (va a lo largo de la tabla, el 0 en el lado bajo).</li>
      <li>Mira con una lupa dónde la línea sale más fina y apunta el número más cercano.</li></ol>
      <div class="g2">${num("fcL", "Largo de la prueba (mm)", d.L, 'min="50" max="280"')}${num("fcH", "Altura del lado levantado (mm)", d.h, 'step="0.5" min="2" max="40"')}</div>`,
      [{ label: "Cancelar", value: null }, { label: "Ya la he grabado", value: "res" }, { label: "Poner en la mesa", cls: "primary", value: () => ({ L: clamp(+$("fcL").value || 150, 50, 280), h: clamp(+$("fcH").value || 10, 2, 40) }) }]);
    if (!v) return;
    if (v === "res") return focusResult();
    LS.set("focus", v);
    const line = [[[0, 10], [v.L, 10]]], digit = KX.digits || null;
    for (let x = 0; x <= v.L + 1e-6; x += 10) line.push([[x, 10], [x, x % 50 === 0 ? 18 : 14]]);
    const nums = [];
    for (let x = 0; x <= v.L + 1e-6; x += 10) {
      const D = { "0": [[0, 0], [.6, 0], [.6, 1], [0, 1], [0, 0]], "1": [[.15, .2], [.35, 0], [.35, 1]], "2": [[0, .15], [.15, 0], [.5, 0], [.6, .15], [.6, .4], [0, 1], [.6, 1]], "3": [[0, 0], [.6, 0], [.25, .45], [.6, .6], [.6, .9], [.5, 1], [0, 1]], "4": [[.45, 1], [.45, 0], [0, .7], [.6, .7]], "5": [[.6, 0], [0, 0], [0, .45], [.5, .45], [.6, .6], [.6, .9], [.5, 1], [0, 1]], "6": [[.55, 0], [.1, 0], [0, .15], [0, 1], [.6, 1], [.6, .5], [0, .5]], "7": [[0, 0], [.6, 0], [.2, 1]], "8": [[0, 0], [.6, 0], [.6, 1], [0, 1], [0, 0], [0, .45], [.6, .45]], "9": [[.6, .5], [0, .5], [0, 0], [.6, 0], [.6, 1], [.05, 1]] };
      const txt = String(x / 10), h = 4;
      [...txt].forEach((c, k) => { if (D[c]) nums.push(D[c].map(q => [x - txt.length * h * .42 + k * h * .85 + q[0] * h, 20 + q[1] * h])); });
    }
    addPathsObj("Prueba de enfoque", [], line.concat(nums), true);
    toast("Graba la línea con poca potencia y velocidad alta; luego vuelve a Pruebas → «Prueba de enfoque».");
  }
  async function focusResult() {
    const d = LS.get("focus", { L: 150, h: 10 });
    const v = await dialog("Resultado del enfoque", `<div class="g2">${num("frN", "Número donde la línea es más fina", 7, 'step="0.5" min="0" max="' + d.L / 10 + '"')}${num("frT", "Grosor del tablero que vas a usar (mm)", LS.get("figT", 3), 'step="0.1" min="0" max="30"')}</div>`,
      [{ label: "Cancelar", value: null }, { label: "Calcular", cls: "primary", value: () => ({ n: +$("frN").value || 0, t: +$("frT").value || 0 }) }]);
    if (!v) return;
    const zf = d.h * (v.n * 10) / d.L, diff = zf - v.t;
    LS.set("focusZ", Math.round(zf * 10) / 10);
    await dialog("Tu enfoque", `<p style="margin:0 0 8px;font-size:16px">El foco está a <b>${r1(zf)} mm</b> por encima de la mesa.</p>
      <p style="margin:0;font-size:14px">${Math.abs(diff) < 0.5 ? `Con un tablero de ${r1(v.t)} mm ya está prácticamente en su sitio.` : diff > 0 ? `Con un tablero de ${r1(v.t)} mm, súbelo <b>${r1(diff)} mm</b> (calzos debajo) o sube la mesa eso.` : `Con un tablero de ${r1(v.t)} mm, bájalo <b>${r1(-diff)} mm</b> (o baja la mesa eso).`}</p>
      <p class="muted" style="margin:8px 0 0;font-size:13px">Para cortar gruesos, muchos prefieren el foco un poco por debajo de la superficie, hacia la mitad del tablero.</p>`);
  }
  async function fitTest() {
    const a = fitActive();
    const v = await dialog("Prueba de ajuste de corte", `<p style="margin:0 0 8px">Sirve para que lo que tiene que encajar encaje a la primera. Se hace una vez por material y se guarda en esta tablet.</p>
      <ol style="margin:0 0 8px;padding-left:20px;font-size:14px"><li>Pon el material en la mesa y corta la prueba con la velocidad y potencia de corte que uses para él.</li>
      <li><b>Arriba</b>: mete cada pieza en el agujero con su mismo número. Fíjate en la primera que entra justa, sin bailar y sin tener que forzarla.</li>
      <li><b>Abajo</b>: mete un trozo del mismo tablero en las ranuras del peine y fíjate en la que encaja como quieres.</li>
      <li>Vuelve aquí y pulsa «Ya la he cortado».</li></ol>
      <div class="g2">${num("ftT", "Grosor del tablero (mm)", a ? a.t : LS.get("figT", 3), 'step="0.1" min="0.5" max="12"')}<label class="f"><span>Material</span><input id="ftN" value="${esc(a ? a.name : "DM 3 mm")}"></label></div>`,
      [{ label: "Cancelar", value: null }, { label: "Ya la he cortado", value: "res" }, { label: "Poner la prueba en la mesa", cls: "primary", value: () => ({ t: clamp(+$("ftT").value || 3, 0.5, 12), name: $("ftN").value.trim() || "Material" }) }]);
    if (!v) return;
    if (v === "res") return fitResult();
    LS.set("fitDraft", v);
    const r = fitTestPaths(v.t, 0), bb = KG.bbox(r.cut), sh = p => p.map(q => [q[0] - bb.x, q[1] - bb.y]);
    let L = P.layers.find(l => l.mode === "cut" && l.fitTest);
    if (!L) { L = addLayer("cut"); L.name = "Corte de la prueba de ajuste"; L.kerf = 0; L.fitTest = true; }
    const o = baseObj("path", "Prueba de ajuste · " + v.name, bb.w, bb.h);
    o.parts.push({ layer: L.id, kind: "paths", paths: r.cut.map(sh), cls: "cut" });
    if (r.line.length) o.parts.push({ layer: layerFor("line").id, kind: "paths", paths: r.line.map(sh), cls: "line" });
    o.fixed = true;
    placeNew(o); toast("Prueba en la mesa. Córtala y luego vuelve a Pruebas → «Prueba de ajuste de corte» → «Ya la he cortado».");
  }
  async function fitResult() {
    const d = LS.get("fitDraft", null) || { t: 3, name: "Material" };
    const opt = (id, arr, unit) => `<div class="seg fitpick" id="${id}">${arr.map((v, i) => `<button data-i="${i}">${i + 1}</button>`).join("")}</div>`;
    const r = await dialog("Resultado de la prueba", `<p class="muted" style="margin:0 0 8px;font-size:13px">Prueba de ${esc(d.name)} de ${r1(d.t)} mm.</p>
      <label class="f"><span>Arriba: primera pieza que entra justa en su agujero</span>${opt("fpK", FIT_K)}</label>
      <label class="f"><span>Abajo: ranura del peine que encaja como quieres</span>${opt("fpH", FIT_H)}</label>
      <label class="f"><span>Nombre para guardarlo</span><input id="fpN" value="${esc(d.name)}"></label>
      <p class="muted" style="margin:8px 0 0;font-size:13px">Lo que ya tienes hecho no cambia. El ajuste se usa en las capas de corte nuevas y en las figuras para montar que pongas a partir de ahora.</p>`,
      [{ label: "Cancelar", value: null }, { label: "Guardar ajuste", cls: "primary", check: () => { if (!document.querySelector("#fpK .on") || !document.querySelector("#fpH .on")) { toast("Elige un número arriba y otro abajo", true); return false; } }, value: () => ({ k: +document.querySelector("#fpK .on").dataset.i, h: +document.querySelector("#fpH .on").dataset.i, name: $("fpN").value.trim() || d.name }) }],
      b => b.querySelectorAll(".fitpick").forEach(g => g.querySelectorAll("button").forEach(x => x.onclick = e => { e.preventDefault(); g.querySelectorAll("button").forEach(y => y.classList.toggle("on", y === x)); })));
    if (!r) return;
    const f = { id: uid(), name: r.name, t: d.t, kerf: FIT_K[r.k], holgura: Math.round((FIT_H[r.h] + FIT_K[r.k]) * 100) / 100, date: Date.now() };
    const all = fitAll().filter(x => x.name !== f.name); all.push(f); LS.set("fits", all); LS.set("fitOn", f.id);
    toast(`Guardado «${f.name}»: kerf ${f.kerf} mm, holgura ${f.holgura} mm`); renderPanel();
  }
  function addLayer(mode) {
    const used = new Set(P.layers.map(l => l.color)), color = LAYER_COLORS.find(c => !used.has(c)) || LAYER_COLORS[P.layers.length % LAYER_COLORS.length];
    const L = { id: uid(), name: MODES[mode] + " " + (P.layers.filter(l => l.mode === mode).length + 1), color, mode, speed: mode === "cut" ? 10 : mode === "line" ? 40 : 100, passes: 1, on: true, step: 4, kerf: mode === "cut" ? fitKerf() : 0, tabsN: 0, tabsW: 0.6, tabsOuter: true, inside: true };
    if (mode === "cut") P.layers.push(L); else if (mode === "raster") P.layers.unshift(L); else { const i = P.layers.findIndex(l => l.mode === "cut"); P.layers.splice(i < 0 ? P.layers.length : i, 0, L); }
    return L;
  }
  const getObj = id => P.objects.find(o => o.id === id);
  const selObj = () => sel ? getObj(sel) : null;

  // --- historial (deshacer / rehacer) ---
  const replacer = (k, v) => k.startsWith("_") ? undefined : v;
  const snap = () => JSON.stringify({ name: P.name, layers: P.layers, objects: P.objects }, replacer);
  let hist = [], hi = -1, version = 0;
  function commit() {
    const s = snap(); if (hi >= 0 && hist[hi] === s) return;
    hist = hist.slice(0, hi + 1); hist.push(s); if (hist.length > 80) hist.shift(); hi = hist.length - 1;
    version++; updUndo(); dirtyEst(); saveSoon();
  }
  function restore(s) {
    const d = JSON.parse(s); P.name = d.name; P.layers = d.layers; P.objects = d.objects;
    if (sel && !getObj(sel)) sel = null; version++; $("projName").textContent = P.name; updUndo(); dirtyEst(); renderPanel(); draw(); saveSoon();
  }
  function undo() { if (hi > 0) { hi--; restore(hist[hi]); } }
  function redo() { if (hi < hist.length - 1) { hi++; restore(hist[hi]); } }
  function updUndo() { $("btnUndo").disabled = hi <= 0; $("btnRedo").disabled = hi >= hist.length - 1; }
  function resetHistory() { hist = []; hi = -1; commit(); }

  // --- guardado (IndexedDB): cada proyecto se guarda solo ---
  const DB = {
    db: null,
    open() { if (this.db) return Promise.resolve(this.db); return new Promise((res, rej) => { const r = indexedDB.open("k40studio", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => { this.db = r.result; res(this.db); }; r.onerror = () => rej(r.error); }); },
    async op(mode, fn) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction("kv", mode), s = t.objectStore("kv"), q = fn(s); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); },
    get(k) { return this.op("readonly", s => s.get(k)); }, set(k, v) { return this.op("readwrite", s => s.put(v, k)); }, del(k) { return this.op("readwrite", s => s.delete(k)); },
    keys() { return this.op("readonly", s => s.getAllKeys()); },
  };
  function usedSrcs() { const ids = new Set(); for (const o of P.objects) for (const p of o.parts) if (p.src) ids.add(p.src); const out = {}; for (const id of ids) if (SRC[id]) out[id] = SRC[id].data; return out; }
  function serialize() { return { v: 2, app: VERSION, id: P.id, name: P.name, created: P.created, updated: Date.now(), layers: P.layers, objects: JSON.parse(JSON.stringify(P.objects, replacer)), srcs: usedSrcs(), thumb: thumbnail() }; }
  let saveT = null;
  function saveSoon() { clearTimeout(saveT); saveT = setTimeout(saveNow, 1200); }
  async function saveNow() {
    if (!P.objects.length && P.name === "Sin título") return;
    try { const d = serialize(); await DB.set("proj:" + P.id, d); LS.set("current", P.id); cloudSoon(d); } catch (e) { console.warn(e); }
  }
  // ---- proyectos compartidos entre dispositivos (con un código privado) ----
  const CLOUD = { url: "https://gimoqpusrdltlkrwsykr.supabase.co/rest/v1/rpc/", key: "sb_publishable_Dm2D99VpArQO67x2zaZj_Q_iXQJ1C9W" };
  async function cloud(fn, args) {
    const r = await fetch(CLOUD.url + fn, { method: "POST", headers: { "Content-Type": "application/json", apikey: CLOUD.key, Authorization: "Bearer " + CLOUD.key }, body: JSON.stringify(args) });
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
    if (!r.ok) throw new Error((j && (j.message || j.hint)) || "Sin conexión con la nube (" + r.status + ")");
    return j;
  }
  const syncCode = () => LS.get("syncCode", "");
  let cloudT = null, cloudLast = 0;
  function cloudSoon(d) {
    if (!syncCode() || !LS.get("syncAuto", true) || !navigator.onLine) return;
    clearTimeout(cloudT); cloudT = setTimeout(() => cloudPut(d).catch(() => {}), Math.max(4000, 15000 - (Date.now() - cloudLast)));
  }
  async function cloudPut(d) {
    d = d || serialize(); cloudLast = Date.now();
    const { thumb, ...data } = d;
    await cloud("k40_put", { p_code: syncCode(), p_id: d.id, p_name: d.name, p_data: data, p_thumb: thumb || null });
  }
  function newCode() { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", b = crypto.getRandomValues(new Uint8Array(24)); return [...b].map(v => A[v % A.length]).join(""); }
  const fmtCode = c => c.replace(/(.{4})/g, "$1 ").trim();
  function loadImage(dataURL) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error("No se pudo leer la imagen.")); im.src = dataURL; }); }
  async function addSrcFromDataURL(id, data) {
    const im = await loadImage(data); const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
    c.getContext("2d").drawImage(im, 0, 0); SRC[id] = { data, canvas: c, w: c.width, h: c.height };
  }
  async function loadProject(d) {
    if (!d || !d.layers) throw new Error("No es un proyecto de K40 Studio.");
    for (const [id, data] of Object.entries(d.srcs || {})) if (!SRC[id]) await addSrcFromDataURL(id, data);
    P = { id: d.id || uid(), name: d.name || "Sin título", created: d.created || Date.now(), layers: d.layers, objects: d.objects || [] };
    sel = null; $("projName").textContent = P.name; resetHistory(); renderPanel(); fit(); draw(); LS.set("current", P.id);
  }
  function thumbnail() {
    const W = 240, H = 160, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    g.fillStyle = "#1d1a16"; g.fillRect(0, 0, W, H);
    const k = Math.min(W / bedW(), H / bedH()), ox = (W - bedW() * k) / 2, oy = (H - bedH() * k) / 2;
    g.setTransform(k, 0, 0, k, ox, oy); g.fillStyle = "#26221c"; g.fillRect(0, 0, bedW(), bedH());
    drawObjects(g, k, true); return c.toDataURL("image/jpeg", 0.7);
  }

  // ======================================================== añadir cosas ====
  function placeNew(o) {
    // centrado en lo que se ve, ajustado a la mesa
    const maxW = bedW() * 0.8, maxH = bedH() * 0.8;
    if (o.w > maxW || o.h > maxH) { const k = Math.min(maxW / o.w, maxH / o.h); o.w *= k; o.h *= k; }
    // el hueco libre más cercano al centro de lo que se ve (si no hay, encima, en el centro)
    const c = viewCenter(), boxes = P.objects.filter(q => !q.hidden).map(q => KG.objBox(q)), m = 4;
    let best = null, bd = Infinity;
    for (let y = 0; y <= bedH() - o.h + 1e-6; y += 5) for (let x = 0; x <= bedW() - o.w + 1e-6; x += 5) {
      if (boxes.some(b => x < b.x + b.w + m && x + o.w + m > b.x && y < b.y + b.h + m && y + o.h + m > b.y)) continue;
      const d = (x + o.w / 2 - c[0]) ** 2 + (y + o.h / 2 - c[1]) ** 2; if (d < bd) { bd = d; best = [x, y]; }
    }
    if (!best) best = [c[0] - o.w / 2, c[1] - o.h / 2];
    o.x = clamp(best[0], 0, Math.max(0, bedW() - o.w)); o.y = clamp(best[1], 0, Math.max(0, bedH() - o.h));
    P.objects.push(o); sel = o.id; commit(); setTab("obj"); draw();
  }
  function baseObj(type, name, w0, h0) { return { id: uid(), type, name, x: 0, y: 0, w: w0, h: h0, w0, h0, rot: 0, flipX: false, flipY: false, lock: true, parts: [] }; }
  async function importFile(f) {
    const name = f.name.replace(/\.[^.]+$/, ""), ext = (f.name.split(".").pop() || "").toLowerCase();
    if (ext === "k40" || ext === "json") { await loadProject(JSON.parse(await f.text())); toast("Proyecto abierto"); return; }
    if (ext === "svg" || f.type === "image/svg+xml") {
      const r = await KG.importSVG(await f.text()); await addVectorImport(name, r, "SVG"); return;
    }
    if (ext === "dxf") { const r = KG.importDXF(await f.text()); await addVectorImport(name, r, "DXF"); return; }
    if (/^image\//.test(f.type) || ["png", "jpg", "jpeg", "webp", "bmp", "gif"].includes(ext)) {
      const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(f); });
      const im = await loadImage(data);
      // limita a 2400 px y guarda en PNG con fondo blanco
      const k = Math.min(1, 2400 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      const id = uid(); SRC[id] = { data: c.toDataURL(ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "image/png", 0.92), canvas: c, w: c.width, h: c.height };
      const w0 = 80, h0 = 80 * c.height / c.width, o = baseObj("image", name, w0, h0);
      o.parts.push({ layer: layerFor("raster").id, kind: "img", src: id, img: KR.defaults() });
      placeNew(o); toast("Imagen añadida. Ajústala en el panel"); return;
    }
    throw new Error("Ese tipo de archivo no se puede abrir (" + ext + "). Usa PNG, JPG, SVG, DXF o un proyecto .k40.");
  }
  async function addVectorImport(name, r, kind) {
    const o = baseObj(kind.toLowerCase(), name, r.w0, r.h0);
    if (r.raster) { const id = uid(); SRC[id] = { data: r.raster.toDataURL("image/png"), canvas: r.raster, w: r.raster.width, h: r.raster.height }; o.parts.push({ layer: layerFor("raster").id, kind: "img", src: id, img: Object.assign(KR.defaults(), { mode: "threshold" }) }); }
    if (r.line.length) o.parts.push({ layer: layerFor("line").id, kind: "paths", paths: r.line, cls: "line" });
    if (r.cut.length) o.parts.push({ layer: layerFor("cut").id, kind: "paths", paths: r.cut, cls: "cut" });
    if (!o.parts.length) throw new Error("El " + kind + " está vacío.");
    placeNew(o);
    const parts = []; if (r.nCut) parts.push(r.nCut + " de corte (rojo)"); if (r.nLine) parts.push(r.nLine + " de línea (azul)"); if (r.raster) parts.push("imagen");
    toast(kind + ": " + parts.join(" · "));
  }
  async function openFiles(files) {
    for (const f of files) { try { await importFile(f); } catch (e) { toast(e.message, true); } }
  }

  // --- texto ---
  async function buildText(o) {
    if (o.contour && o.h0) o.text.size *= o.h / o.h0;   // con contorno se trabaja en mm reales
    const r = await KT.build(o.text); const k = o.contour ? 1 : (o.w0 ? o.h / o.h0 : 1);
    if (o.contour) o.parts = o.parts.filter(p => !p.contour);
    o.parts[0].paths = r.paths; o.w0 = r.w0; o.h0 = r.h0; o.w = r.w0 * k; o.h = r.h0 * k; o._prev = null;
    if (o.contour) { try { applyContour(o, o.contour); } catch (e) { o.contour = null; } }
  }
  // campos de texto de un diseño: textos de verdad (editables) puestos encima, en su sitio
  async function addTextFields(base, tx) {
    if (!base || !tx || !tx.length) return;
    const M = KG.matrix(base), k = base.w / base.w0, made = [];
    for (const f of tx) {
      const o = baseObj("text", "Texto de " + base.name, 1, 1);
      o.text = { text: f.t, font: f.f || "greatvibes", size: f.s * k, spacing: 0, align: "center", lineHeight: 1.25 };
      o.parts.push({ layer: layerFor("raster").id, kind: "paths", paths: [] });
      try { await buildText(o); } catch (e) { continue; }
      if (f.w && o.w > f.w * k) { o.text.size *= f.w * k / o.w; await buildText(o); }
      const c = KG.apply(M, [f.x, f.y]); o.x = c[0] - o.w / 2; o.y = c[1] - o.h / 2; o.rot = base.rot || 0; o.fitW = f.w ? f.w * k : 0;
      made.push(o);
    }
    if (!made.length) return;
    P.objects.push(...made); sel = made[0].id; commit(); renderPanel(); draw();
    toast("El texto se cambia tocándolo: escribe el tuyo en la casilla de arriba");
    setTimeout(() => { const t = $("txtIn"); if (t) { t.focus(); t.select(); } }, 80);
  }
  async function addText() {
    const o = baseObj("text", "Texto", 1, 1);
    o.text = { text: "Hola", font: "sans", size: 10, spacing: 0, align: "center", lineHeight: 1.25 };
    o.parts.push({ layer: layerFor("raster").id, kind: "paths", paths: [] });
    try { await buildText(o); } catch (e) { toast("No se pudo cargar la fuente: " + e.message, true); return; }
    placeNew(o); setTimeout(() => { const t = $("txtIn"); if (t) { t.focus(); t.select(); } }, 60);
  }
  // --- formas ---
  const SHAPES = [["rect", "Rectángulo", '<rect x="4" y="6" width="16" height="12"/>'], ["round", "Redondeado", '<rect x="4" y="6" width="16" height="12" rx="4"/>'], ["ellipse", "Círculo", '<circle cx="12" cy="12" r="8"/>'],
    ["polygon", "Polígono", '<path d="M12 3l8 5v8l-8 5-8-5V8z"/>'], ["star", "Estrella", '<path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z"/>'], ["heart", "Corazón", '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>']];
  function addShape(kind) {
    const w = kind === "rect" || kind === "round" ? 60 : 40, h = kind === "rect" || kind === "round" ? 40 : 40;
    const o = baseObj("shape", SHAPES.find(s => s[0] === kind)[1], w, h); o.lock = false;
    o.shape = { kind, n: kind === "star" ? 5 : 6, r: 6, inner: 0.45 };
    o.parts.push({ layer: layerFor("cut").id, kind: "paths", paths: KG.shape(kind, w, h, o.shape) });
    placeNew(o);
  }
  function rebuildShape(o) { o.w0 = o.w; o.h0 = o.h; o.parts[0].paths = KG.shape(o.shape.kind, o.w, o.h, o.shape); }
  async function chooseShape() {
    await dialog("Añadir forma", `<div class="shapes">${SHAPES.map(s => `<button data-s="${s[0]}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">${s[2]}</svg>${s[1]}</button>`).join("")}</div>
      <p class="muted" style="margin:0;font-size:13px">Las formas entran en la capa de <b>corte</b>. Cámbialas a línea o relleno en el panel.</p>`, [], (b, fin) => {
      b.querySelectorAll("[data-s]").forEach(x => x.onclick = () => { fin(null); addShape(x.dataset.s); });
    });
  }

  // --- selector de letras con muestra del texto ---
  const fontName = id => (KT.FONTS.find(f => f[0] === id) || [0, id])[1];
  async function fontPicker(cur, text) {
    const sample = (String(text || "").split("\n")[0] || "").trim().slice(0, 24) || "Lucía 123";
    let groups = {}; for (const f of KT.FONTS) (groups[f[2]] = groups[f[2]] || []).push(f);
    const body = `<p class="muted" style="margin:0;font-size:13px">Toca la letra que quieras. Todas son de uso libre, también para vender lo que hagas.</p>` +
      Object.entries(groups).map(([g, l]) => `<h4 style="margin:6px 0 0">${g}</h4><div class="fontgrid">${l.map(f => `<button type="button" data-font="${f[0]}" class="${f[0] === cur ? "on" : ""}"><svg data-fs="${f[0]}" height="56"></svg><small>${esc(f[1])}${f[0] === cur ? " · la que tienes" : ""}</small></button>`).join("")}</div>`).join("");
    return dialog("Tipos de letra", body, [{ label: "Cerrar", value: null }], (b, fin) => {
      b.querySelectorAll("[data-font]").forEach(x => x.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); fin(x.dataset.font); }));
      b.querySelectorAll("[data-fs]").forEach(async sv => {
        try { const r = await KT.sample(sv.dataset.fs, sample, 48); sv.setAttribute("viewBox", `-2 -4 ${r.w + 4} ${r.h + 8}`); sv.setAttribute("preserveAspectRatio", "xMinYMid meet"); sv.innerHTML = `<path d="${r.d}" fill="currentColor" fill-rule="evenodd"/>`; }
        catch (e) { sv.outerHTML = "<span class='muted'>no disponible sin internet</span>"; }
      });
    });
  }

  // --- escala de grises de prueba: 11 tonos con los mismos ajustes que la foto ---
  function addGrayTest(src, part) {
    const W = 1100, H = 160, c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
    for (let i = 0; i <= 10; i++) { const v = Math.round(255 * (1 - i / 10)); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(i * 100, 0, 100, 110); }
    g.fillStyle = "#000"; g.font = "bold 34px sans-serif"; g.textAlign = "center";
    for (let i = 0; i <= 10; i++) g.fillText(i * 10 + "", i * 100 + 50, 150);
    const id = uid(); SRC[id] = { data: c.toDataURL("image/png"), canvas: c, w: W, h: H };
    const o = baseObj("image", "Escala de grises", 66, 66 * H / W);
    o.parts.push({ layer: part.layer, kind: "img", src: id, img: Object.assign({}, part.img, { auto: false }) });
    placeNew(o);
    toast("Escala añadida con los mismos ajustes. Grábala en un trozo del mismo material: deberías distinguir bien los 11 tonos.");
  }

  // --- plantillas, QR y cajas ---
  const keepLayer = (o, i, mode) => (o.parts[i] && layerById(o.parts[i].layer) ? o.parts[i].layer : layerFor(mode).id);
  async function rebuildTpl(o) {
    const t = o.tpl;
    if (!t.shape) Object.assign(t, Object.assign(KX.newTemplate(t.kind in KX.TEMPLATES ? t.kind : "llavero"), t));   // plantillas de versiones anteriores
    if (t.shape === "text") { if (t.h && Math.abs(o.h - t.h) > 0.05) t.size = Math.max(2, (t.size || 10) * o.h / t.h); }
    else { t.w = Math.max(8, o.w); t.h = Math.max(6, o.h); }
    const r = await KX.buildTemplate(t);
    const lc = keepLayer(o, 0, "cut"), lt = keepLayer(o, 1, "raster"), lf = keepLayer(o, 2, "line");
    o.parts = [{ layer: lc, kind: "paths", paths: r.cut, cls: "cut" }, { layer: lt, kind: "paths", paths: r.text.concat(r.icon), iconN: r.icon.length }];
    if (r.frame.length) o.parts.push({ layer: lf, kind: "paths", paths: r.frame, cls: "line" });
    if (o.contour) o.contour = null;
    t.w = r.w; t.h = r.h;
    if (t.shape === "text") { const cx = o.x + o.w / 2, cy = o.y + o.h / 2; o.x = cx - r.w / 2; o.y = cy - r.h / 2; }
    o.w0 = o.w = r.w; o.h0 = o.h = r.h; o._prev = null;
  }
  async function addTemplate(kind) {
    const t = KX.newTemplate(kind), o = baseObj("tpl", t.name, t.w, t.h); o.lock = t.shape === "text"; delete t.name;
    o.tpl = t;
    try { await rebuildTpl(o); } catch (e) { toast(e.message, true); return; }
    placeNew(o); setTimeout(() => { const x = $("tplTxt"); if (x) { x.focus(); x.select(); } }, 60);
  }
  function rebuildQR(o) {
    const r = KX.qr(o.qr.text, o.qr.size, o.qr.ecl);
    o.parts = [{ layer: keepLayer(o, 0, "raster"), kind: "paths", paths: r.paths }];
    o.w0 = o.w = o.qr.size; o.h0 = o.h = o.qr.size; o._prev = null; o.qr.moduleMm = r.moduleMm;
  }
  async function addQR() {
    const r = await dialog("Código QR", `${`<label class="f"><span>Texto o enlace</span><input id="qrT" placeholder="https://..." value=""></label>`}
      <div class="g2">${num("qrS", "Tamaño (mm)", 30, 'min="10" max="200"')}<label class="f"><span>Corrección de errores</span><select id="qrE"><option value="L">Baja</option><option value="M" selected>Media</option><option value="Q">Alta</option><option value="H">Muy alta</option></select></label></div>
      <p class="muted" style="margin:0;font-size:13px">Se graba como relleno. Para que se lea bien con el móvil, cada cuadradito debería medir al menos 0,8 mm: si es un enlace largo, hazlo más grande.</p>`,
      [{ label: "Cancelar", value: null }, { label: "Crear", cls: "primary", value: () => ({ text: $("qrT").value.trim(), size: clamp(+$("qrS").value || 30, 10, 200), ecl: $("qrE").value }) }],
      b => b.querySelector("#qrT").focus());
    if (!r) return; if (!r.text) { toast("Escribe el texto o el enlace.", true); return; }
    const o = baseObj("qr", "QR", r.size, r.size); o.qr = r;
    try { rebuildQR(o); } catch (e) { toast("No se pudo crear: " + e.message, true); return; }
    placeNew(o); if (o.qr.moduleMm < 0.8) toast(`Cada cuadradito mide ${r1(o.qr.moduleMm)} mm: hazlo más grande para que se lea bien.`, true);
  }
  function rebuildBox(o) {
    const b = o.box, parts = KX.box(b.W, b.D, b.H, b.T, { lid: b.lid, lidType: b.lidType, coin: b.coin, fingerHole: b.fingerHole, divX: b.divX, divY: b.divY, bedW: bedW(), finger: b.finger || 0 });
    const all = parts.map(q => q.path), bb = KG.bbox(all);
    o.parts = [{ layer: keepLayer(o, 0, "cut"), kind: "paths", paths: all.map(p => p.map(q => [q[0] - bb.x, q[1] - bb.y])), cls: "cut" }];
    o.w0 = o.w = bb.w; o.h0 = o.h = bb.h; o._prev = null; o.name = `${b.coin ? "Hucha" : "Caja"} ${b.W}×${b.D}×${b.H}`;
  }
  async function boxDialog(o) {
    const b = o ? o.box : { W: 100, D: 70, H: 50, T: (fitActive() || {}).t || 3, lid: false };
    const r = await dialog("Caja con uniones de dientes", `<p class="muted" style="margin:0;font-size:13px">Medidas <b>exteriores</b> de la caja. Saca las piezas listas para cortar y encajar.</p>
      <div class="g3">${num("bW", "Ancho (mm)", b.W, 'min="20"')}${num("bD", "Fondo (mm)", b.D, 'min="20"')}${num("bH", "Alto (mm)", b.H, 'min="10"')}</div>
      <div class="g2">${num("bT", "Grosor del material (mm)", b.T, 'step="0.1" min="1" max="10"')}${num("bF", "Ancho de diente (mm, 0 = auto)", b.finger || 0, 'step="0.5" min="0"')}</div>
      <label class="f"><span>Tapa</span><select id="bLt"><option value="none">Sin tapa</option><option value="fixed">Fija, con dientes (para pegar)</option><option value="loose">Sobrepuesta, que se quita (con tope por dentro)</option></select></label>
      <div class="g2">${num("bDx", "Separadores a lo largo", b.divX || 0, 'min="0" max="8"')}${num("bDy", "Separadores a lo ancho", b.divY || 0, 'min="0" max="8"')}</div>
      <label class="chk"><input type="checkbox" id="bCo" ${b.coin ? "checked" : ""}> Hucha: ranura para monedas en la tapa</label>
      <label class="chk"><input type="checkbox" id="bFh" ${b.fingerHole ? "checked" : ""}> Agujero para el dedo en la tapa sobrepuesta</label>
      <p class="muted" style="margin:0;font-size:13px">Los separadores van sueltos y se cruzan entre sí; se meten cuando la caja está montada.</p>
      <p class="muted" style="margin:0;font-size:13px">Mide el grosor real de tu tabla con un calibre. Si las uniones quedan flojas, pon el kerf en la capa de corte (Capas → Kerf y puentes).</p>`,
      [{ label: "Cancelar", value: null }, { label: o ? "Cambiar" : "Crear", cls: "primary", check: () => { if ($("bCo").checked && $("bLt").value === "none") { toast("La hucha necesita tapa", true); return false; } }, value: () => ({ W: clamp(+$("bW").value || 100, 20, 1000), D: clamp(+$("bD").value || 70, 20, 1000), H: clamp(+$("bH").value || 50, 10, 1000), T: clamp(+$("bT").value || 3, 1, 10), finger: Math.max(0, +$("bF").value || 0), lidType: $("bLt").value, lid: $("bLt").value === "fixed", coin: $("bCo").checked, fingerHole: $("bFh").checked, divX: clamp(Math.round(+$("bDx").value || 0), 0, 8), divY: clamp(Math.round(+$("bDy").value || 0), 0, 8) }) }],
      bx => { bx.querySelector("#bLt").value = b.lidType || (b.lid ? "fixed" : "none"); });
    if (!r) return;
    if (Math.min(r.W, r.D, r.H) < r.T * 5) { toast("La caja es demasiado pequeña para ese grosor.", true); return; }
    if (o) { o.box = r; rebuildBox(o); commit(); renderPanel(); draw(); return; }
    const n = baseObj("box", "Caja", 1, 1); n.box = r; rebuildBox(n); placeNew(n);
    if (n.w > bedW() || n.h > bedH()) toast("Las piezas no caben juntas en la mesa: córtalas en varias tandas o haz la caja más pequeña.", true);
  }
  async function templatesDialog() {
    const btn = (id, label, svg) => `<button data-t="${id}"><svg viewBox="0 0 56 36" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${svg}</svg>${label}</button>`;
    await dialog("Plantillas", `<div class="tplgrid">${Object.entries(KX.TEMPLATES).map(([k, T]) => btn(k, T.name, KX.previewSVG(k))).join("")}
      ${btn("box", "Caja con dientes", '<path d="M8 12l20-8 20 8v14l-20 8-20-8z"/><path d="M8 12l20 8 20-8M28 20v14"/>')}
      ${btn("names", "Nombres recortados (marcasitios)", '<path d="M6 24c4-14 8-14 8-2s4 0 6-6 4 10 8 4 4-8 6 0 6 4 8-2"/><path d="M6 27h44"/>')}
      ${btn("series", "Llaveros en serie", '<rect x="4" y="6" width="22" height="10" rx="3"/><rect x="30" y="6" width="22" height="10" rx="3"/><rect x="4" y="20" width="22" height="10" rx="3"/><rect x="30" y="20" width="22" height="10" rx="3"/><circle cx="8" cy="11" r="1.5"/><circle cx="34" cy="11" r="1.5"/><circle cx="8" cy="25" r="1.5"/><circle cx="34" cy="25" r="1.5"/>')}
      ${btn("pattern", "Mandalas y patrones", '<circle cx="28" cy="18" r="14"/><circle cx="28" cy="18" r="4"/><path d="M28 4v28M14 18h28M18 8l20 20M38 8L18 28"/>')}
      ${btn("map", "Mapa de calles", '<path d="M6 30l10-22 10 14 8-8 16 16"/><path d="M4 18h48M20 4v28"/>')}
      ${btn("jig", "Plantilla para piezas compradas", '<rect x="4" y="4" width="48" height="28" rx="2"/><circle cx="14" cy="13" r="5"/><circle cx="28" cy="13" r="5"/><circle cx="42" cy="13" r="5"/><circle cx="14" cy="25" r="5"/><circle cx="28" cy="25" r="5"/><circle cx="42" cy="25" r="5"/>')}
      ${btn("frame", "Marco de fotos", '<rect x="8" y="3" width="40" height="30" rx="3"/><rect x="15" y="9" width="26" height="18"/><path d="M15 27l8-8 6 6 4-4 8 6"/>')}
      ${btn("hinge", "Bisagra flexible", '<path d="M10 6v10M10 20v10M16 4v8M16 16v12M16 32v0M22 6v10M22 20v10M28 4v8M28 16v12M34 6v10M34 20v10M40 4v8M40 16v12M46 6v10M46 20v10"/>')}
      ${btn("qr", "Código QR", '<rect x="16" y="4" width="10" height="10"/><rect x="30" y="4" width="10" height="10"/><rect x="16" y="20" width="10" height="10"/><path d="M31 21h3v3h-3zM37 27h3v3h-3zM31 27h3"/>')}</div>
      <p class="muted" style="margin:0;font-size:13px">Son puntos de partida: en el panel cambias la forma, los agujeros, el marco, el icono, el texto y las medidas. Y si quieres, editas los puntos del contorno o la separas en piezas.</p>`, [], (b, fin) => {
      b.querySelectorAll("[data-t]").forEach(x => x.onclick = () => { fin(null); const t = x.dataset.t; if (t === "box") boxDialog(null); else if (t === "hinge") hingeDialog(); else if (t === "frame") frameDialog(null); else if (t === "series") seriesDialog(); else if (t === "names") cutNamesDialog(); else if (t === "pattern") patternDialog(null); else if (t === "map") mapDialog(); else if (t === "jig") jigDialog(); else if (t === "focus") focusDialog(); else if (t === "qr") addQR(); else addTemplate(t); });
    });
  }

  // --- biblioteca de diseños listos (disenos/index.json): se ven en miniatura y se ponen en la mesa a su tamaño real ---
  // --- Mis diseños: packs propios guardados en este aparato (IndexedDB), con su miniatura ---
  async function getMine() { try { return (await DB.get("mine")) || { packs: [] }; } catch (e) { return { packs: [] }; } }
  async function setMine(m) { await DB.set("mine", m); }
  function thumbOf(objs) {
    const W = 220, c = document.createElement("canvas"); c.width = c.height = W; const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, W);
    let bb = null; for (const o of objs) bb = KG.unionBox(bb, KG.objBox(o));
    if (!bb) return c.toDataURL("image/png");
    const k = (W - 16) / Math.max(bb.w, bb.h), ox = (W - bb.w * k) / 2 - bb.x * k, oy = (W - bb.h * k) / 2 - bb.y * k;
    for (const o of objs) {
      const M = KG.matrix(o);
      for (const pt of o.parts) {
        const L = layerById(pt.layer) || {};
        if (pt.kind === "img") { const sr = SRC[pt.src]; if (sr && sr.canvas) { const cs = KG.corners(o); g.save(); g.setTransform((cs[1][0] - cs[0][0]) / sr.w * k, (cs[1][1] - cs[0][1]) / sr.w * k, (cs[3][0] - cs[0][0]) / sr.h * k, (cs[3][1] - cs[0][1]) / sr.h * k, cs[0][0] * k + ox, cs[0][1] * k + oy); g.drawImage(sr.canvas, 0, 0); g.restore(); } continue; }
        const paths = KG.applyPaths(M, pt.paths || []);
        g.beginPath(); for (const q of paths) { q.forEach((v, i) => i ? g.lineTo(v[0] * k + ox, v[1] * k + oy) : g.moveTo(v[0] * k + ox, v[1] * k + oy)); }
        if (L.mode === "raster") { g.fillStyle = "#111"; g.fill("evenodd"); } else { g.strokeStyle = L.mode === "cut" ? "#e0201a" : "#1d4fd8"; g.lineWidth = 1.2; g.stroke(); }
      }
    }
    return c.toDataURL("image/png");
  }
  // --- catálogo para vender: imagen con tus piezas de «Mis diseños», nombre y precio, para enseñar o mandar por WhatsApp ---
  async function catalogDialog() {
    const m = await getMine(), items = m.packs.flatMap(p => p.items.map(it => ({ it, pk: p })));
    if (!items.length) { toast("Primero guarda tus piezas en «Mis diseños» (Herramientas → ★ Guardar en Mis diseños)", true); return; }
    const c = LS.get("catalog", { title: "Mis trabajos en madera", sub: "Hechos a mano con láser · Pídelo personalizado", foot: "" });
    const v = await dialog("Catálogo para vender", `<div class="g2"><label class="f"><span>Título</span><input id="ctT" value="${esc(c.title)}"></label><label class="f"><span>Debajo del título</span><input id="ctS" value="${esc(c.sub)}"></label></div>
      <label class="f"><span>Al pie (por ejemplo, cómo pedirlo)</span><input id="ctF" value="${esc(c.foot)}" placeholder="Pídelo por WhatsApp o Instagram"></label>
      <div class="catlist">${items.map(({ it, pk }, i) => `<label class="catrow"><input type="checkbox" data-ci="${i}" ${it.inCat === false ? "" : "checked"}><img src="${it.thumb}" alt=""><span class="grow"><b>${esc(it.n)}</b><br><small class="muted">${esc(pk.n)} · ${r1(it.w)}×${r1(it.h)} mm</small></span><input type="text" inputmode="decimal" data-cp="${i}" value="${esc(it.price || "")}" placeholder="Precio €" style="width:96px"></label>`).join("")}</div>
      <p class="muted" style="margin:6px 0 0;font-size:13px">Los precios los pones tú (la calculadora de precio te ayuda). Se guardan para la próxima vez.</p>`,
      [{ label: "Cancelar", value: null }, { label: "Crear catálogo", cls: "primary", value: () => ({ title: $("ctT").value.trim(), sub: $("ctS").value.trim(), foot: $("ctF").value.trim(),
        pick: [...document.querySelectorAll("[data-ci]")].map(x => x.checked), price: [...document.querySelectorAll("[data-cp]")].map(x => x.value.trim()) }) }]);
    if (!v) return;
    LS.set("catalog", { title: v.title, sub: v.sub, foot: v.foot });
    items.forEach(({ it }, i) => { it.price = v.price[i]; it.inCat = v.pick[i]; }); await setMine(m);
    const sel = items.filter((x, i) => v.pick[i]);
    if (!sel.length) { toast("Marca al menos una pieza", true); return; }
    // dibujo: 1080 px de ancho, 2 columnas
    const W = 1080, pad = 48, col = 2, cw = (W - pad * 2 - 32) / col, ch = cw + 120, head = v.sub ? 220 : 170, rows = Math.ceil(sel.length / col);
    const H = head + rows * (ch + 32) + (v.foot ? 120 : 60);
    const cv2 = document.createElement("canvas"); cv2.width = W; cv2.height = H; const g = cv2.getContext("2d");
    g.fillStyle = "#f6efe4"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#2b2118"; g.textAlign = "center"; g.font = "700 60px Georgia, serif"; g.fillText(v.title || "Catálogo", W / 2, 110);
    if (v.sub) { g.font = "32px system-ui, sans-serif"; g.fillStyle = "#6b5a48"; g.fillText(v.sub, W / 2, 165); }
    const imgs = await Promise.all(sel.map(({ it }) => loadImage(it.thumb)));
    sel.forEach(({ it }, i) => {
      const x = pad + (i % col) * (cw + 32), y = head + Math.floor(i / col) * (ch + 32);
      g.fillStyle = "#fff"; g.beginPath(); g.roundRect ? g.roundRect(x, y, cw, ch, 24) : g.rect(x, y, cw, ch); g.fill();
      g.drawImage(imgs[i], x + 24, y + 24, cw - 48, cw - 48);
      const priceTxt = it.price ? (/€/.test(it.price) ? it.price : it.price + " €") : "";
      g.font = "700 40px system-ui, sans-serif"; let pw = priceTxt ? g.measureText(priceTxt).width : 0;
      if (pw > cw * .55) { g.font = "700 30px system-ui, sans-serif"; pw = g.measureText(priceTxt).width; }
      const pfont = g.font;
      g.fillStyle = "#2b2118"; g.textAlign = "left"; g.font = "600 34px system-ui, sans-serif";
      let name = it.n; while (g.measureText(name).width > cw - 48 - (pw ? pw + 20 : 0) && name.length > 4) name = name.slice(0, -2) + "…";
      g.fillText(name, x + 24, y + cw + 30);
      g.font = "26px system-ui, sans-serif"; g.fillStyle = "#8a7966"; g.fillText(`${Math.round(it.w)} × ${Math.round(it.h)} mm`, x + 24, y + cw + 72);
      if (priceTxt) { g.textAlign = "right"; g.fillStyle = "#b5541f"; g.font = pfont; g.fillText(priceTxt, x + cw - 24, y + cw + 40); }
    });
    if (v.foot) { g.textAlign = "center"; g.fillStyle = "#2b2118"; g.font = "600 34px system-ui, sans-serif"; g.fillText(v.foot, W / 2, H - 55); }
    const blob = await new Promise(r => cv2.toBlob(r, "image/jpeg", 0.9)), url = URL.createObjectURL(blob), file = new File([blob], "catalogo.jpg", { type: "image/jpeg" });
    await dialog("Tu catálogo", `<img src="${url}" alt="Catálogo" style="width:100%;border-radius:10px;max-height:60vh;object-fit:contain;background:#f6efe4">`,
      [{ label: "Cerrar", value: null }, { label: "Descargar", value: "dl" }, ...(navigator.canShare && navigator.canShare({ files: [file] }) ? [{ label: "Compartir (WhatsApp…)", cls: "primary", value: "share" }] : [])], (b, fin) => {
        const fb = $("dlgF"); [...fb.children].forEach(btn => { const lbl = btn.textContent;
          if (lbl === "Descargar") btn.onclick = () => { const a = document.createElement("a"); a.href = url; a.download = "catalogo.jpg"; a.click(); };
          if (lbl.startsWith("Compartir")) btn.onclick = async () => { try { await navigator.share({ files: [file], title: v.title }); } catch (e) {} };
        });
      });
    URL.revokeObjectURL(url);
  }
  async function saveMine(objs) {
    if (!objs.length) return;
    const m = await getMine();
    const v = await dialog("Guardar en Mis diseños", `<label class="f"><span>Nombre del diseño</span><input id="mnN" value="${esc(objs.length === 1 ? objs[0].name : P.name)}"></label>
      <label class="f"><span>Pack</span><select id="mnP">${m.packs.map(p => `<option value="${p.id}">${esc(p.n)}</option>`).join("")}<option value="_new">+ Pack nuevo…</option></select></label>
      <label class="f" id="mnNewL" style="${m.packs.length ? "display:none" : ""}"><span>Nombre del pack nuevo</span><input id="mnNew" value="Mis diseños"></label>
      <p class="muted" style="margin:0;font-size:13px">Se guarda tal cual está (tamaño, texto, capas). Lo encontrarás en «Diseños», arriba del todo.</p>`,
      [{ label: "Cancelar", value: null }, { label: "Guardar", cls: "primary", value: () => ({ n: $("mnN").value.trim() || "Diseño", p: $("mnP").value, np: $("mnNew").value.trim() || "Mis diseños" }) }],
      b => { const sl = b.querySelector("#mnP"); if (!m.packs.length) sl.value = "_new"; sl.onchange = () => { b.querySelector("#mnNewL").style.display = sl.value === "_new" ? "" : "none"; }; });
    if (!v) return;
    let pk = m.packs.find(p => p.id === v.p);
    if (!pk) { pk = { id: uid(), n: v.np, items: [] }; m.packs.push(pk); }
    const clean = JSON.parse(JSON.stringify(objs, replacer));
    clean.forEach(o => o.parts.forEach(pt => { pt.layerMode = (layerById(pt.layer) || {}).mode || "cut"; const L = layerById(pt.layer); if (L) pt.layerName = L.name; }));
    const srcs = {}; for (const o of objs) for (const pt of o.parts) if (pt.src && SRC[pt.src]) srcs[pt.src] = SRC[pt.src].data;
    let bb = null; for (const o of objs) bb = KG.unionBox(bb, KG.objBox(o));
    pk.items.push({ id: uid(), n: v.n, objs: clean, srcs, thumb: thumbOf(objs), w: r1(bb.w), h: r1(bb.h), date: Date.now() });
    await setMine(m); toast("Guardado en «" + pk.n + "»");
  }
  async function placeMine(it) {
    for (const [id, data] of Object.entries(it.srcs || {})) if (!SRC[id]) await addSrcFromDataURL(id, data);
    const objs = JSON.parse(JSON.stringify(it.objs));
    let bb = null; for (const o of objs) bb = KG.unionBox(bb, KG.objBox(o));
    // el grupo entero se coloca en el primer hueco libre, sin cambiar las posiciones entre piezas
    const c = viewCenter(), boxes = P.objects.filter(q => !q.hidden).map(q => KG.objBox(q)), mg = 4;
    let best = null, bd = Infinity;
    for (let y = 0; y <= bedH() - bb.h + 1e-6; y += 5) for (let x = 0; x <= bedW() - bb.w + 1e-6; x += 5) {
      if (boxes.some(b => x < b.x + b.w + mg && x + bb.w + mg > b.x && y < b.y + b.h + mg && y + bb.h + mg > b.y)) continue;
      const d = (x + bb.w / 2 - c[0]) ** 2 + (y + bb.h / 2 - c[1]) ** 2; if (d < bd) { bd = d; best = [x, y]; }
    }
    if (!best) best = [Math.max(0, c[0] - bb.w / 2), Math.max(0, c[1] - bb.h / 2)];
    for (const o of objs) {
      o.id = uid(); o.x += best[0] - bb.x; o.y += best[1] - bb.y;
      o.parts.forEach(pt => { const mode = pt.layerMode || "cut"; pt.layer = (P.layers.find(l => l.mode === mode && l.name === pt.layerName) || layerFor(mode)).id; delete pt.layerMode; delete pt.layerName; });
      P.objects.push(o);
    }
    sel = objs.length === 1 ? objs[0].id : null; commit(); setTab("obj"); renderPanel(); draw(); toast("«" + it.n + "» en la mesa");
  }
  // --- puzle sobre una foto: piezas con pestañas del tamaño de la imagen, en una capa de corte encima ---
  function jigsawPaths(W, H, cols, rows, seed) {
    let r = seed || 7; const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    const prof = [[0, 0], [.35, 0], [.37, .05], [.34, .14], [.33, .22], [.38, .30], [.5, .32], [.62, .30], [.67, .22], [.66, .14], [.63, .05], [.65, 0], [1, 0]];
    const edge = (x0, y0, x1, y1, sg) => { const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = -dy / L * sg, ny = dx / L * sg; return prof.map(([t, h]) => [x0 + dx * t + nx * h * L, y0 + dy * t + ny * h * L]); };
    const cw = W / cols, ch = H / rows, out = [[[0, 0], [W, 0], [W, H], [0, H], [0, 0]]];
    for (let j = 1; j < rows; j++) { let pts = []; for (let i = 0; i < cols; i++) { const e = edge(i * cw, j * ch, (i + 1) * cw, j * ch, rnd() < .5 ? 1 : -1); pts = pts.concat(i ? e.slice(1) : e); } out.push(pts); }
    for (let i = 1; i < cols; i++) { let pts = []; for (let j = 0; j < rows; j++) { const e = edge(i * cw, j * ch, i * cw, (j + 1) * ch, rnd() < .5 ? 1 : -1); pts = pts.concat(j ? e.slice(1) : e); } out.push(pts); }
    return out;
  }
  async function puzzleDialog(o) {
    const c = LS.get("puzzle", { cols: 4, rows: 3 });
    const v = await dialog("Puzle sobre la foto", `<p class="muted" style="margin:0 0 8px;font-size:13px">Se graba la foto y después se cortan encima las piezas, del mismo tamaño que la imagen (${r1(o.w)} × ${r1(o.h)} mm).</p>
      <div class="g2">${num("pzC", "Piezas a lo ancho", c.cols, 'min="2" max="20"')}${num("pzR", "Piezas a lo alto", c.rows, 'min="2" max="20"')}</div>
      <p class="muted" style="margin:0;font-size:13px">Consejo: piezas de 25 mm o más para que no se rompan. Usa DM o contrachapado de 3 mm y graba antes de cortar (el orden de capas ya lo hace así).</p>`,
      [{ label: "Cancelar", value: null }, { label: "Hacer el puzle", cls: "primary", value: () => ({ cols: clamp(Math.round(+$("pzC").value || 4), 2, 20), rows: clamp(Math.round(+$("pzR").value || 3), 2, 20) }) }]);
    if (!v) return; LS.set("puzzle", v);
    const paths = jigsawPaths(o.w0, o.h0, v.cols, v.rows, Math.floor(Math.random() * 9999) + 1);
    const pz = baseObj("path", `Puzle ${v.cols}×${v.rows} · ${o.name}`, o.w0, o.h0);
    Object.assign(pz, { x: o.x, y: o.y, w: o.w, h: o.h, rot: o.rot, flipX: o.flipX, flipY: o.flipY, lock: true, fixed: true });
    pz.parts.push({ layer: layerFor("cut").id, kind: "paths", paths, cls: "cut" });
    P.objects.push(pz); o.fixed = true; sel = pz.id; commit(); renderPanel(); draw();
    toast(`Puzle de ${v.cols * v.rows} piezas encima de la foto. Se moverán juntos si mueves los dos.`);
  }
  // --- nombre de pie: el texto se une con una barra por debajo, se convierte en contorno de corte y luego se le pone peana o soportes ---
  async function standingName(o) {
    const pt = o.parts[0]; if (!pt || !pt.paths || !pt.paths.length) return;
    const C = ClipperLib, S = 1000, toC = ps => ps.map(p => p.map(q => ({ X: Math.round(q[0] * S), Y: Math.round(q[1] * S) })));
    const k = o.h / o.h0, W = o.w0;
    // línea base = donde acaba por abajo la mayoría de las letras (mediana del fondo de cada trazo grande)
    const bots = pt.paths.filter(p => p.length > 2 && Math.abs(KG.area(p)) > 1).map(p => Math.max(...p.map(q => q[1]))).sort((a, b) => a - b);
    const base = bots.length ? bots[Math.floor(bots.length / 2)] : o.h0;
    // grosor extra para que las letras finas aguanten y queden unidas
    const co = new C.ClipperOffset(2, 0.25 * S), grown = new C.Paths(); co.AddPaths(toC(pt.paths.filter(p => p.length > 2)), C.JoinType.jtRound, C.EndType.etClosedPolygon); co.Execute(grown, 1.0 / k * S);
    const bar = [[1, base - 1.5 / k], [W - 1, base - 1.5 / k], [W - 1, base + 3.5 / k], [1, base + 3.5 / k]];
    const cl = new C.Clipper(), out = new C.Paths(); cl.AddPaths(grown, C.PolyType.ptSubject, true); cl.AddPaths(toC([bar]), C.PolyType.ptClip, true);
    cl.Execute(C.ClipType.ctUnion, out, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
    // solo la pieza más grande (lo que no queda unido a la barra se perdería al cortar)
    const rings = out.map(p => { const r = p.map(q => [q.X / S, q.Y / S]); r.push(r[0].slice()); return r; });
    const outer = rings.reduce((a, b) => Math.abs(KG.area(b)) > Math.abs(KG.area(a)) ? b : a);
    const keep = rings.filter(r => r === outer || KG.area(r) * KG.area(outer) < 0);
    const lost = rings.filter(r => !keep.includes(r) && Math.abs(KG.area(r)) > 2).length;
    const no = pathObjFrom(o, o.text.text.split("\n")[0] + " (de pie)", layerFor("cut").id, "cut", keep);
    P.objects = P.objects.filter(x => x !== o); P.objects.push(no); sel = no.id; commit(); renderPanel(); draw();
    if (lost) toast(`Ojo: ${lost} trozo(s) no quedaban unidos (puntos de la i, tildes…) y se han quitado`, true);
    await standDialog(no);
  }
  // --- hacer que una silueta se tenga de pie: pestañas + peana, o ranuras + soportes cruzados ---
  async function standDialog(o) {
    const cut = o.parts.find(pt => pt.kind === "paths" && pt.cls === "cut" && pt.paths.length) || o.parts.find(pt => pt.kind === "paths" && pt.paths.length);
    if (!cut) { toast("Este diseño no tiene contorno. Si es una foto, primero «Vectorizar» o «Contorno de corte».", true); return; }
    const f = fitActive();
    const v = await dialog("Que se tenga de pie", `<p class="muted" style="margin:0 0 8px;font-size:13px">Se usa la parte de abajo de la silueta (como está ahora en la mesa, sin girar).</p>
      <div class="seg" id="stK"><button data-k="peana" class="on">Con peana</button><button data-k="sop">Con soportes cruzados</button></div>
      <div class="g2" style="margin-top:8px">${num("stT", "Grosor (mm)", f ? f.t : LS.get("figT", 3), 'step="0.1" min="0.5" max="12"')}${num("stG", "Holgura (mm)", f ? f.holgura : LS.get("figG", 0.1), 'step="0.05" min="-0.5" max="1"')}</div>`,
      [{ label: "Cancelar", value: null }, { label: "Hacerlo", cls: "primary", value: () => ({ k: document.querySelector("#stK .on").dataset.k, t: clamp(+$("stT").value || 3, .5, 12), g: clamp(+$("stG").value || 0, -.5, 1) }) }],
      b => b.querySelectorAll("#stK button").forEach(x => x.onclick = e => { e.preventDefault(); b.querySelectorAll("#stK button").forEach(y => y.classList.toggle("on", y === x)); }));
    if (!v) return;
    const sx = o.w / o.w0, sy = o.h / o.h0, w = v.t + v.g;
    // puntos de apoyo: zonas del contorno a menos de 2 mm del fondo
    const all = cut.paths.flat(), maxY = Math.max(...all.map(q => q[1])), near = all.filter(q => (maxY - q[1]) * sy < 2).map(q => q[0]).sort((a, b) => a - b);
    const groups = []; for (const x of near) { const g = groups[groups.length - 1]; if (g && (x - g[1]) * sx < 4) g[1] = x; else groups.push([x, x]); }
    let feet;
    if (groups.length >= 2) feet = [groups[0], groups[groups.length - 1]].map(g => ({ x: (g[0] + g[1]) / 2, w: Math.max(4, Math.min(12, (g[1] - g[0]) * sx * .7)) }));
    else { const g = groups[0], span = g[1] - g[0]; feet = (span * sx > 30 ? [g[0] + span * .25, g[0] + span * .75] : [(g[0] + g[1]) / 2]).map(x => ({ x, w: Math.min(12, Math.max(4, span * sx * .3)) })); }
    const C = ClipperLib, S = 1000, toC = ps => ps.map(p => p.map(q => ({ X: Math.round(q[0] * S), Y: Math.round(q[1] * S) })));
    const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    let clip, ct;
    if (v.k === "peana") { clip = feet.map(ft => rect(ft.x - ft.w / 2 / sx, maxY - 1 / sy, ft.x + ft.w / 2 / sx, maxY + 6 / sy)); ct = C.ClipType.ctUnion; }
    else { clip = feet.map(ft => rect(ft.x - w / 2 / sx, maxY - 8 / sy, ft.x + w / 2 / sx, maxY + 2 / sy)); ct = C.ClipType.ctDifference; }
    const cl = new C.Clipper(), out = new C.Paths();
    cl.AddPaths(toC(cut.paths.filter(p => p.length > 2)), C.PolyType.ptSubject, true); cl.AddPaths(toC(clip), C.PolyType.ptClip, true);
    cl.Execute(ct, out, C.PolyFillType.pftEvenOdd, C.PolyFillType.pftNonZero);
    const newPaths = out.map(p => { const r = p.map(q => [q.X / S, q.Y / S]); r.push(r[0].slice()); return r; });
    if (o.parts.some(pt => pt.kind === "img")) {
      // con imagen dentro, el contorno pasa a ser un diseño aparte en el mismo sitio (para no deformar la imagen)
      o.parts = o.parts.filter(pt => pt !== cut);
      const co = pathObjFrom(o, o.name + " · contorno", cut.layer, "cut", newPaths); co.fixed = true; P.objects.push(co);
    } else {
      cut.paths = newPaths;
      if (v.k === "peana") { o.h0 += 6 / sy; o.h += 6; }
    }
    o.fixed = true; o._prev = null;
    // la pieza que la sostiene, al lado
    const fx = feet.map(ft => (ft.x * sx)), W0 = o.w;
    let paths = [];
    if (v.k === "peana") {
      const PW = W0 + 16, PD = 40; paths.push([[0, 0], [PW, 0], [PW, PD], [0, PD], [0, 0]]);
      feet.forEach((ft, i) => { const cx = 8 + fx[i], L = ft.w + .6; paths.push([[cx - L / 2, PD / 2 - w / 2], [cx + L / 2, PD / 2 - w / 2], [cx + L / 2, PD / 2 + w / 2], [cx - L / 2, PD / 2 + w / 2], [cx - L / 2, PD / 2 - w / 2]]); });
    } else {
      feet.forEach((ft, i) => { const x0 = i * 66; paths.push([[x0, 0], [x0 + 28 - w / 2, 0], [x0 + 28 - w / 2, 8], [x0 + 28 + w / 2, 8], [x0 + 28 + w / 2, 0], [x0 + 56, 0], [x0 + 56, 16], [x0, 16], [x0, 0]]); });
    }
    const sup = addPathsObj((v.k === "peana" ? "Peana de " : "Soportes de ") + o.name, paths, [], true);
    sel = o.id; commit(); renderPanel(); draw();
    toast(v.k === "peana" ? "Pestañas añadidas y peana en la mesa" : "Ranuras hechas y soportes en la mesa");
  }
  // --- figuras para montar: piezas con ranuras que se hacen a la medida del material ---
  // fig = {t0, pieces:[{cut:[[x,y]...]..., line:[...], slots:[{x, y, a, d}]}]}: cada ranura sale del borde en (x, y),
  // entra hacia el ángulo a (grados, 0 = derecha, 90 = abajo) una profundidad d, y su ancho es el grosor + holgura.
  function buildFig(fig, t, gap) {
    const C = ClipperLib, S = 1000, w = t + gap;
    const toC = p => p.map(q => ({ X: Math.round(q[0] * S), Y: Math.round(q[1] * S) }));
    const cut = [], line = [], pieces = [];
    for (const pc of fig.pieces) {
      const pr = { cut: [], line: pc.line || [] }; pieces.push(pr);
      let outer = [toC(pc.cut[0])];
      const holes = (pc.slots || []).filter(sl => sl.h), edge = (pc.slots || []).filter(sl => !sl.h);
      // agujeros pasantes (mortajas): rectángulo centrado en (x, y), largo d en la dirección a y ancho = grosor + holgura
      const mort = holes.map(sl => {
        const a = sl.a * Math.PI / 180, dx = Math.cos(a) * sl.d / 2, dy = Math.sin(a) * sl.d / 2, nx = -Math.sin(a) * w / 2, ny = Math.cos(a) * w / 2;
        const r = [[sl.x - dx + nx, sl.y - dy + ny], [sl.x + dx + nx, sl.y + dy + ny], [sl.x + dx - nx, sl.y + dy - ny], [sl.x - dx - nx, sl.y - dy - ny]]; r.push(r[0].slice()); return r;
      });
      if (edge.length) {
        const rects = edge.map(sl => {
          const a = sl.a * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), nx = -dy * w / 2, ny = dx * w / 2;
          const x0 = sl.x - dx * 2, y0 = sl.y - dy * 2, x1 = sl.x + dx * sl.d, y1 = sl.y + dy * sl.d;
          return toC([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]]);
        });
        const cl = new C.Clipper(), out = new C.Paths();
        cl.AddPaths(outer, C.PolyType.ptSubject, true); cl.AddPaths(rects, C.PolyType.ptClip, true);
        cl.Execute(C.ClipType.ctDifference, out, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
        outer = out;
      }
      for (const o of outer) { const r = o.map(q => [q.X / S, q.Y / S]); r.push(r[0].slice()); cut.push(r); pr.cut.push(r); }
      for (const h of pc.cut.slice(1)) { cut.push(h); pr.cut.push(h); }
      for (const m of mort) { cut.push(m); pr.cut.push(m); }
      for (const l of pc.line || []) line.push(l);
    }
    const bb = KG.bbox(cut.concat(line)), sh = p => p.map(q => [q[0] - bb.x, q[1] - bb.y]);
    return { w0: Math.max(bb.w, 0.1), h0: Math.max(bb.h, 0.1), cut: cut.map(sh), line: line.map(sh), raster: null, nCut: cut.length, nLine: line.length, pieces };
  }
  // --- vista 3D de una figura montada (three.js incluido en la app, se carga solo al usarlo) ---
  let threeP = null;
  function loadThree() {
    if (window.THREE && THREE.OrbitControls) return Promise.resolve();
    if (!threeP) threeP = ["lib/three/three.min.js", "lib/three/OrbitControls.js"].reduce((pr, src) => pr.then(() => new Promise((res, rej) => { const sc = document.createElement("script"); sc.src = src; sc.onload = res; sc.onerror = () => rej(new Error("No se pudo cargar la vista 3D")); document.head.appendChild(sc); })), Promise.resolve()).catch(e => { threeP = null; throw e; });
    return threeP;
  }
  async function view3D(fig, t, gap, name) {
    if (!fig.montaje) { toast("Esta figura aún no tiene vista 3D", true); return; }
    try { await loadThree(); } catch (e) { toast(e.message, true); return; }
    const r = buildFig(fig, t, gap);
    let renderer, raf = 0, ro = null;
    await dialog("Así queda montada · " + name, `<div id="v3d" class="v3d"></div><p class="muted" style="margin:6px 0 0;font-size:13px">Gírala con un dedo, acerca con dos. Grosor ${r1(t)} mm. Es una vista aproximada para hacerte una idea.</p>`, [{ label: "Cerrar", value: null }], b => {
      const host = b.querySelector("#v3d"), W = host.clientWidth || 600, H = host.clientHeight || 420;
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1d1a16);
      const cam = new THREE.PerspectiveCamera(40, W / H, 1, 5000);
      try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch (e) { host.innerHTML = '<p class="muted" style="padding:16px">Este aparato no puede mostrar 3D.</p>'; return; }
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(W, H); host.appendChild(renderer.domElement);
      scene.add(new THREE.HemisphereLight(0xfff4e0, 0x3a3026, 0.9)); const dl = new THREE.DirectionalLight(0xffffff, 0.7); dl.position.set(200, 400, 300); scene.add(dl);
      const mat = new THREE.MeshStandardMaterial({ color: 0xc9a06a, roughness: 0.8 }), edge = new THREE.LineBasicMaterial({ color: 0x6b4a22 });
      const group = new THREE.Group();
      r.pieces.forEach((pc, i) => {
        const m = fig.montaje[i]; if (!m || !pc.cut.length) return;
        // el contorno más grande es la pieza; los demás, huecos
        const rings = pc.cut.filter(q => q.length > 2).sort((a, b2) => Math.abs(KG.area(b2)) - Math.abs(KG.area(a)));
        const shape = new THREE.Shape(rings[0].map(q => new THREE.Vector2(q[0], -q[1])));
        for (const h of rings.slice(1)) shape.holes.push(new THREE.Path(h.map(q => new THREE.Vector2(q[0], -q[1]))));
        const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 4 }); geo.translate(0, 0, -t / 2);
        const mesh = new THREE.Mesh(geo, mat); mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edge));
        const M = new THREE.Matrix4();
        for (const [ax, deg] of m.ops) { const R = new THREE.Matrix4(); const a = deg * Math.PI / 180; if (ax === "x") R.makeRotationX(a); else if (ax === "y") R.makeRotationY(a); else R.makeRotationZ(a); M.premultiply(R); }
        M.premultiply(new THREE.Matrix4().makeTranslation(m.p[0] + t * m.pt[0], m.p[1] + t * m.pt[1], m.p[2] + t * m.pt[2]));
        mesh.applyMatrix4(M); group.add(mesh);
      });
      const bb = new THREE.Box3().setFromObject(group), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
      group.position.set(-c.x, -bb.min.y, -c.z); scene.add(group);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(Math.max(sz.x, sz.z) * 1.2, 48), new THREE.MeshStandardMaterial({ color: 0x2a251f })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.2; scene.add(floor);
      const d = Math.max(sz.x, sz.y, sz.z) * 1.9; cam.position.set(d * .7, d * .55, d * .8);
      const ctl = new THREE.OrbitControls(cam, renderer.domElement); ctl.target.set(0, sz.y * .4, 0); ctl.enableDamping = true; ctl.update();
      const tick = () => { raf = requestAnimationFrame(tick); ctl.update(); renderer.render(scene, cam); }; tick();
      ro = new ResizeObserver(() => { const w = host.clientWidth, h = host.clientHeight; if (w && h) { renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); } }); ro.observe(host);
    });
    cancelAnimationFrame(raf); if (ro) ro.disconnect(); if (renderer) { renderer.dispose(); renderer.forceContextLoss && renderer.forceContextLoss(); }
  }
  async function addFig(path, name, info) {
    const fig = await (await fetch("disenos/" + path)).json();
    const v = await dialog("Grosor del material", `<p class="muted" style="margin:0 0 8px;font-size:13px">Las ranuras se hacen a esta medida para que las piezas encajen. Mide tu tablero con un calibre si puedes.</p>
      <div class="g2">${num("figT", "Grosor (mm)", fitActive() ? fitActive().t : LS.get("figT", fig.t0 || 3), 'step="0.1" min="0.5" max="12"')}${num("figG", "Holgura (mm)", fitActive() ? fitActive().holgura : LS.get("figG", 0.1), 'step="0.05" min="-0.5" max="1"')}</div>
      ${fitActive() ? `<p class="muted" style="margin:8px 0 0;font-size:13px">Valores del ajuste «${esc(fitActive().name)}». El kerf lo pone la capa de corte.</p>` : `<p class="muted" style="margin:8px 0 0;font-size:13px">Consejo: haz la prueba de ajuste (Pruebas → Prueba de ajuste de corte) y estos valores saldrán solos.</p>`}
      <p class="muted" style="margin:8px 0 0;font-size:13px">Si entran muy duras, sube la holgura; si bailan, bájala (puede ser negativa). No le cambies el tamaño en la mesa: las ranuras dejarían de medir lo mismo que el material.${info ? "<br>" + esc(info) : ""}</p>`,
      [{ label: "Cancelar", value: null }, ...(fig.montaje ? [{ label: "Ver montada en 3D", value: () => ({ view: true, t: clamp(+$("figT").value || 3, 0.5, 12), g: clamp(+$("figG").value || 0, -0.5, 1) }) }] : []), { label: "Poner en la mesa", cls: "primary", value: () => ({ t: clamp(+$("figT").value || 3, 0.5, 12), g: clamp(+$("figG").value || 0, -0.5, 1) }) }]);
    if (!v) return;
    if (v.view) { LS.set("figT", v.t); LS.set("figG", v.g); await view3D(fig, v.t, v.g, name); return addFig(path, name, info); }
    LS.set("figT", v.t); LS.set("figG", v.g);
    await addVectorImport(name + " · " + r1(v.t) + " mm", buildFig(fig, v.t, v.g), "SVG");
    const o = selObj();
    if (o) {
      o.fixed = true;
      // con un ajuste en uso, las ranuras se cortan en una capa con su kerf (si no, la holgura guardada no cuadraría)
      const f = fitActive();
      if (f) {
        let L = P.layers.find(l => l.mode === "cut" && !l.fitTest && (l.kerf || 0) === f.kerf);
        if (!L) { L = addLayer("cut"); L.name = "Corte · ajuste " + f.name; L.kerf = f.kerf; }
        o.parts.forEach(pt => { if (pt.cls === "cut") pt.layer = L.id; });
      }
      commit(); renderPanel(); draw();
    }
  }
  async function designsDialog() {
    let idx;
    try { idx = await (await fetch("disenos/index.json")).json(); } catch (e) { toast("No se pudo abrir la biblioteca de diseños. Conéctate a internet una vez para guardarla.", true); return; }
    const mine = await getMine();
    const packs = mine.packs.filter(p => p.items.length).map(p => ({ id: "mine:" + p.id, n: p.n, cat: "Mis diseños", d: "Tus diseños guardados", mine: true, items: p.items, cover: null })).concat(idx.packs || []);
    const cats = ["Mis diseños"].concat(idx.cats || []).filter(c => packs.some(p => p.cat === c));
    packs.forEach(p => { if (!cats.includes(p.cat)) cats.push(p.cat); });
    const img = (pk, f) => pk.mine ? `<img src="${(pk.items.find(i => i.id === f) || pk.items[0]).thumb}" alt="">` : `<img src="disenos/${esc(pk.id)}/${esc(f)}" alt="" loading="lazy">`;
    // un diseño, con su estrella de favorito
    const favs = new Set(LS.get("disFav", []));
    const cell = (pk, it, conPack) => { const k = pk.id + "/" + it.f;
      return `<div class="discell"><button data-f="${esc(k)}" data-n="${esc(it.n)}" title="${esc(it.d)}"${it.fig ? ` data-fig="${esc(pk.id + "/" + it.fig)}" data-info="${esc(it.info || "")}"` : ""}${it.tx ? ` data-tx="${esc(JSON.stringify(it.tx))}"` : ""}>${img(pk, it.f)}<b>${esc(it.n)}</b><span class="muted">${it.tx ? "✎ " : ""}${conPack ? esc(pk.n) + " · " : ""}${it.fig ? "Ranuras a tu medida" : r1(it.w) + "×" + r1(it.h) + " mm"}</span></button><button class="disfav${favs.has(k) ? " on" : ""}" data-fav="${esc(k)}" title="${favs.has(k) ? "Quitar de favoritos" : "Guardar en favoritos"}" aria-label="Favorito">${favs.has(k) ? "★" : "☆"}</button></div>`; };
    const sinTildes = t => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const all = () => packs.filter(p => !p.mine).flatMap(p => p.items.map(it => ({ pk: p, it })));
    const searchView = q => { const ws = sinTildes(q).split(/\s+/).filter(Boolean);
      const hits = all().filter(({ pk, it }) => { const t = sinTildes(it.n + " " + (it.d || "") + " " + pk.n + " " + pk.cat); return ws.every(w => t.includes(w)); });
      return hits.length ? `<p class="muted" style="margin:0 0 8px;font-size:13px">${hits.length} diseño${hits.length > 1 ? "s" : ""}</p><div class="disgrid">${hits.slice(0, 120).map(h => cell(h.pk, h.it, true)).join("")}</div>`
        : `<p class="muted">No hay diseños con «${esc(q)}». Prueba con otra palabra: boda, bebé, corazón, Navidad, llavero, caja…</p>`; };
    const favView = () => { const hits = all().filter(({ pk, it }) => favs.has(pk.id + "/" + it.f));
      return hits.length ? `<h4 class="discat">Favoritos</h4><div class="disgrid">${hits.map(h => cell(h.pk, h.it, true)).join("")}</div>` : ""; };
    // pantalla 1: los packs, agrupados por tipo
    const home = () => favView() + cats.map(c => `<h4 class="discat">${esc(c)}</h4><div class="disgrid">${packs.filter(p => p.cat === c).map(p => `<button data-pk="${esc(p.id)}">${img(p, p.mine ? p.items[p.items.length - 1].id : (p.cover || p.items[0].f))}<b>${esc(p.n)}</b><span class="muted">${p.items.length} diseños${p.d ? " · " + esc(p.d) : ""}</span></button>`).join("")}</div>`).join("")
      + `<p class="muted" style="margin:8px 0 0;font-size:13px">Toca un pack para ver lo que trae. Rojo = corte · azul = línea · negro = grabado.</p>`;
    // pantalla 2: lo que hay dentro de un pack
    const inside = pk => `<div class="row" style="margin-bottom:8px;align-items:center"><button data-back>← Packs</button><b style="margin-left:6px">${esc(pk.n)}</b></div>
      ${pk.info ? `<p class="muted" style="margin:0 0 8px;font-size:13px">${esc(pk.info)}</p>` : ""}
      ${pk.mine ? `<button data-catgo style="width:100%;margin-bottom:8px">Hacer un catálogo para vender con mis diseños…</button>` : ""}
      ${pk.id === "marcos-fotos" ? `<button class="primary" data-framegen style="width:100%;margin-bottom:8px">Hacer un marco a mi medida y con el diseño que quiera…</button>` : ""}
      ${pk.mine ? `<div class="disgrid">${pk.items.map(it => `<div class="minecell"><button data-mine="${esc(it.id)}">${img(pk, it.id)}<b>${esc(it.n)}</b><span class="muted">${r1(it.w)}×${r1(it.h)} mm</span></button><button class="ghost minedel" data-minedel="${esc(it.id)}" title="Borrar de Mis diseños">Borrar</button></div>`).join("")}</div>` : ""}
      <div class="disgrid">${pk.mine ? "" : pk.items.map(it => cell(pk, it)).join("")}</div>
      <p class="muted" style="margin:8px 0 0;font-size:13px">Se ponen a su tamaño real. Si un diseño trae varias piezas juntas, en Herramientas → «Separar en piezas» las sueltas para mover, cambiar o borrar cada una.</p>`;
    await dialog("Diseños listos", `<input id="disQ" type="search" class="disq" placeholder="Buscar: boda, bebé, corazón, llavero…" autocomplete="off"><div id="disBox"></div>`, [], (b, fin) => {
      const box = b.querySelector("#disBox"), q = b.querySelector("#disQ");
      let timer = 0;
      q.oninput = () => { clearTimeout(timer); timer = setTimeout(() => q.value.trim() ? showSearch() : show(null), 200); };
      const bindCells = () => {
        box.querySelectorAll("[data-fav]").forEach(x => x.onclick = e => { e.stopPropagation(); const k = x.dataset.fav;
          if (favs.has(k)) favs.delete(k); else favs.add(k); LS.set("disFav", [...favs]);
          box.querySelectorAll(`[data-fav="${CSS.escape(k)}"]`).forEach(y => { y.classList.toggle("on", favs.has(k)); y.textContent = favs.has(k) ? "★" : "☆"; }); });
        box.querySelectorAll("[data-f]").forEach(x => x.onclick = async () => {
          fin(null);
          try {
            if (x.dataset.fig) await addFig(x.dataset.fig, x.dataset.n, x.dataset.info);
            else { const r = await KG.importSVG(await (await fetch("disenos/" + x.dataset.f)).text()); await addVectorImport(x.dataset.n, r, "SVG");
              if (x.dataset.tx) await addTextFields(selObj(), JSON.parse(x.dataset.tx)); }
          }
          catch (e) { toast("No se pudo cargar el diseño: " + e.message, true); }
        });
      };
      const showSearch = () => { box.innerHTML = searchView(q.value.trim()); box.scrollTop = 0; bindCells(); };
      const show = id => {
        const pk = packs.find(p => p.id === id);
        LS.set("disPack", pk ? id : null);
        box.innerHTML = pk ? inside(pk) : home(); box.scrollTop = 0;
        box.querySelectorAll("[data-pk]").forEach(x => x.onclick = () => { q.value = ""; show(x.dataset.pk); });
        const bk = box.querySelector("[data-back]"); if (bk) bk.onclick = () => show(null);
        const cg = box.querySelector("[data-catgo]"); if (cg) cg.onclick = () => { fin(null); catalogDialog(); };
        const fg = box.querySelector("[data-framegen]"); if (fg) fg.onclick = () => { fin(null); frameDialog(null); };
        box.querySelectorAll("[data-mine]").forEach(x => x.onclick = () => { const it = pk.items.find(i => i.id === x.dataset.mine); fin(null); placeMine(it).catch(e => toast(e.message, true)); });
        box.querySelectorAll("[data-minedel]").forEach(x => x.onclick = async () => {
          if (!x.classList.contains("armed")) { x.classList.add("armed"); x.textContent = "¿Seguro?"; return; }
          const m = await getMine(), mp = m.packs.find(q => "mine:" + q.id === pk.id); if (!mp) return;
          mp.items = mp.items.filter(i => i.id !== x.dataset.minedel); m.packs = m.packs.filter(q => q.items.length); await setMine(m);
          pk.items = mp.items; if (pk.items.length) show(pk.id); else { packs.splice(packs.indexOf(pk), 1); show(null); }
        });
        bindCells();
      };
      show(null);
    });
  }

  // --- ver cómo queda: foto de producto en el material elegido, para enseñarla al cliente antes de cortar ---
  const MATS = {
    clara: { n: "Contrachapado claro", wood: true, tint: null, burn: "#3b2312", edge: "#2a1608" },
    nogal: { n: "Nogal", wood: true, tint: "rgba(92,52,22,.62)", burn: "#1d0f06", edge: "#140a04" },
    dm: { n: "DM", wood: false, fill: "#b48a5c", noise: 10, burn: "#3a2414", edge: "#1e120a" },
    blanco: { n: "DM lacado blanco", wood: false, fill: "#f3f1ec", noise: 3, burn: "#5a4636", edge: "#6b5a4a" },
    acrilico: { n: "Metacrilato transparente", glass: true, fill: "rgba(205,228,236,.32)", burn: "rgba(255,255,255,.92)", edge: "rgba(255,255,255,.85)" },
    negro: { n: "Metacrilato negro", wood: false, fill: "#141414", noise: 2, burn: "#d9d9d9", edge: "#3a3a3a", gloss: true },
    pizarra: { n: "Pizarra", wood: false, fill: "#3b3f44", noise: 14, burn: "#c9cdd2", edge: "#26292c" }
  };
  function renderMock(matId, W) {
    const M0 = MATS[matId], vis = P.objects.filter(o => !o.hidden);
    let bb = null; for (const o of vis) bb = KG.unionBox(bb, KG.objBox(o));
    if (!bb) return null;
    const pad = Math.max(bb.w, bb.h) * .12 + 6, k = W / (bb.w + pad * 2), H = Math.round((bb.h + pad * 2) * k);
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    // fondo de foto de producto
    const bgG = g.createLinearGradient(0, 0, 0, H); bgG.addColorStop(0, "#efece6"); bgG.addColorStop(1, "#d9d4cb"); g.fillStyle = bgG; g.fillRect(0, 0, W, H);
    const toPx = (o) => { const m = KG.matrix(o); return [k * m.a, k * m.b, k * m.c, k * m.d, k * (m.e - bb.x + pad), k * (m.f - bb.y + pad)]; };
    const layerOn = part => { const L = layerById(part.layer); return L && L.on ? L : null; };
    // la pieza: todo lo que corta; si un diseño no corta nada, una tabla del tamaño del diseño
    const piece = new Path2D(); let anyCut = false;
    for (const o of vis) { const t = toPx(o), pm = new Path2D(), mtx = new DOMMatrix(t); let has = false;
      for (const part of o.parts) { const L = layerOn(part); if (!L || L.mode !== "cut" || part.kind !== "paths") continue;
        for (const p of part.paths) { if (p.length < 3) continue; pm.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) pm.lineTo(p[i][0], p[i][1]); pm.closePath(); has = true; } }
      if (has) { piece.addPath(pm, mtx); anyCut = true; } }
    if (!anyCut) { const r = 3 * k; const x = pad * k * .5, y = pad * k * .5, w = W - pad * k, h = H - pad * k; piece.roundRect ? piece.roundRect(x, y, w, h, r) : piece.rect(x, y, w, h); }
    // sombra
    g.save(); g.shadowColor = M0.glass ? "rgba(0,0,0,.18)" : "rgba(0,0,0,.35)"; g.shadowBlur = 14 * W / 1200; g.shadowOffsetX = 5 * W / 1200; g.shadowOffsetY = 8 * W / 1200;
    g.fillStyle = M0.glass ? "rgba(255,255,255,.25)" : "#888"; g.fill(piece, "evenodd"); g.restore();
    // material
    g.save(); g.clip(piece, "evenodd");
    if (M0.wood) { const pat = g.createPattern(KX.wood(), "repeat"); pat.setTransform && pat.setTransform(new DOMMatrix().scale(W / 900)); g.fillStyle = pat; g.fillRect(0, 0, W, H); if (M0.tint) { g.globalCompositeOperation = "multiply"; g.fillStyle = M0.tint; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "source-over"; } }
    else { g.fillStyle = M0.fill; g.fillRect(0, 0, W, H);
      if (M0.noise) { const n = document.createElement("canvas"); n.width = n.height = 128; const ng = n.getContext("2d"), d = ng.createImageData(128, 128); for (let i = 0; i < d.data.length; i += 4) { const v = (Math.random() - .5) * M0.noise * 2; d.data[i] = d.data[i + 1] = d.data[i + 2] = 128 + v; d.data[i + 3] = 40; } ng.putImageData(d, 0, 0); g.fillStyle = g.createPattern(n, "repeat"); g.fillRect(0, 0, W, H); }
      if (M0.gloss || M0.glass) { const gl = g.createLinearGradient(0, 0, W, H); gl.addColorStop(0, "rgba(255,255,255,.22)"); gl.addColorStop(.45, "rgba(255,255,255,0)"); gl.addColorStop(1, "rgba(255,255,255,.08)"); g.fillStyle = gl; g.fillRect(0, 0, W, H); } }
    // grabados y líneas
    for (const o of vis) { const t = toPx(o);
      for (const part of o.parts) { const L = layerOn(part); if (!L) continue;
        g.setTransform(...t);
        if (part.kind === "img") { const pv = imgPreview(o, part, BURN, true); if (!pv) continue;
          const tmp = document.createElement("canvas"); tmp.width = pv.width; tmp.height = pv.height; const tg = tmp.getContext("2d"); tg.drawImage(pv, 0, 0); tg.globalCompositeOperation = "source-in"; tg.fillStyle = M0.burn; tg.fillRect(0, 0, tmp.width, tmp.height);
          g.globalAlpha = .92; g.drawImage(tmp, 0, 0, o.w0, o.h0); g.globalAlpha = 1; continue; }
        if (part.kind !== "paths") continue;
        g.beginPath(); for (const p of part.paths) { g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); if (L.mode === "raster") g.closePath(); }
        const sc = Math.hypot(t[0], t[1]);
        if (L.mode === "raster") { g.fillStyle = M0.burn; g.globalAlpha = .9; g.fill("evenodd"); }
        else if (L.mode === "cut") { g.strokeStyle = M0.edge; g.globalAlpha = M0.glass ? .7 : .85; g.lineWidth = (M0.glass ? 1.2 : 1.6) / sc; g.stroke(); }
        else { g.strokeStyle = M0.burn; g.globalAlpha = .85; g.lineWidth = 0.35 * (W / 1200) * 2.4 / sc + 0.18; g.stroke(); }
        g.globalAlpha = 1;
      } }
    g.restore(); g.setTransform(1, 0, 0, 1, 0, 0);
    return c;
  }
  async function mockDialog() {
    if (!P.objects.some(o => !o.hidden)) { toast("Pon algo en la mesa primero", true); return; }
    let mat = LS.get("mockMat", "clara"), cnv = null;
    await dialog("Ver cómo queda", `<div class="seg mockmats" id="mkM">${Object.entries(MATS).map(([k, m]) => `<button data-v="${k}" class="${k === mat ? "on" : ""}">${m.n}</button>`).join("")}</div>
      <div id="mkBox" class="mockbox"></div><p class="muted" style="margin:6px 0 0;font-size:13px">Es una imagen aproximada para enseñar al cliente. Solo salen las capas encendidas; lo que se corta es la forma de la pieza.</p>`,
      [{ label: "Cerrar", value: null }, { label: "Descargar", value: "dl" }, { label: "Compartir", cls: "primary", value: "share" }], (b, fin) => {
        const box = b.querySelector("#mkBox");
        const paint = () => { cnv = renderMock(mat, 1400); box.innerHTML = ""; if (cnv) { cnv.className = "mockcv"; box.appendChild(cnv); } };
        b.querySelectorAll("#mkM button").forEach(x => x.onclick = e => { e.preventDefault(); mat = x.dataset.v; LS.set("mockMat", mat); b.querySelectorAll("#mkM button").forEach(y => y.classList.toggle("on", y === x)); paint(); });
        setTimeout(paint, 30);
        const send = async how => { if (!cnv) return; const blob = await new Promise(r => cnv.toBlob(r, "image/jpeg", .9)); const name = (P.name || "diseño").replace(/[^\wáéíóúñ -]/gi, "") + " - " + MATS[mat].n + ".jpg";
          const file = new File([blob], name, { type: "image/jpeg" });
          if (how === "share" && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); } catch (e) {} return; }
          const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
        $("dlgF").querySelectorAll("button").forEach(x => { const t = x.textContent.trim(); if (t === "Descargar") x.onclick = e => { e.preventDefault(); send("dl"); }; if (t === "Compartir") x.onclick = e => { e.preventDefault(); send("share"); }; });
      });
  }
  // --- separar cualquier diseño en piezas sueltas y volver a agruparlas ---
  // Lo que se toca o está muy cerca (a menos de «gap» mm) se queda junto: una pieza con sus agujeros, su grabado y su texto.
  function pieceMap(o, gap) {
    let K = 2; while ((o.w0 * K) * (o.h0 * K) > 1.6e6 && K > 0.5) K /= 1.5;
    const W = Math.ceil(o.w0 * K) + 2, H = Math.ceil(o.h0 * K) + 2;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"); g.setTransform(K, 0, 0, K, 1, 1); g.lineWidth = Math.max(0.6, 1 / K); g.lineJoin = "round"; g.fillStyle = g.strokeStyle = "#000";
    for (const p of o.parts) if (p.kind === "paths") for (const pts of p.paths) {
      if (pts.length < 2) continue; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const q of pts) g.lineTo(q[0], q[1]);
      const gapE = Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
      if (p.cls === "cut" && pts.length > 2 && gapE < 3) g.fill(); g.stroke();
    }
    const base = new Uint8Array(W * H), d = g.getImageData(0, 0, W, H).data;
    for (let i = 0; i < W * H; i++) if (d[i * 4 + 3] > 40) base[i] = 1;
    const rmask = new Uint8Array(W * H);   // dónde hay grabado de imagen
    for (const p of o.parts) if (p.kind === "img") {
      const sr = SRC[p.src]; if (!sr || !sr.canvas) continue;
      const t = document.createElement("canvas"); t.width = W; t.height = H; const tg = t.getContext("2d");
      tg.fillStyle = "#fff"; tg.fillRect(0, 0, W, H); tg.drawImage(sr.canvas, 1, 1, o.w0 * K, o.h0 * K);
      const td = tg.getImageData(0, 0, W, H).data;
      for (let i = 0; i < W * H; i++) if (0.299 * td[i * 4] + 0.587 * td[i * 4 + 1] + 0.114 * td[i * 4 + 2] < 200 && td[i * 4 + 3] > 40) { base[i] = 1; rmask[i] = 1; }
    }
    // engordar «gap/2» por cada lado para que lo cercano se junte
    const r = Math.max(1, Math.round(gap / 2 * K)), tmp = new Uint8Array(W * H), dil = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) { let run = -1e9; for (let x = 0; x < W; x++) { if (base[y * W + x]) run = x; if (x - run <= r) tmp[y * W + x] = 1; } run = 1e9; for (let x = W - 1; x >= 0; x--) { if (base[y * W + x]) run = x; if (run - x <= r) tmp[y * W + x] = 1; } }
    for (let x = 0; x < W; x++) { let run = -1e9; for (let y = 0; y < H; y++) { if (tmp[y * W + x]) run = y; if (y - run <= r) dil[y * W + x] = 1; } run = 1e9; for (let y = H - 1; y >= 0; y--) { if (tmp[y * W + x]) run = y; if (run - y <= r) dil[y * W + x] = 1; } }
    const lab = new Int32Array(W * H); let n = 0; const st = [];
    for (let i = 0; i < W * H; i++) if (dil[i] && !lab[i]) {
      n++; lab[i] = n; st.push(i);
      while (st.length) { const j = st.pop(), x = j % W, y = (j / W) | 0;
        if (x > 0 && dil[j - 1] && !lab[j - 1]) { lab[j - 1] = n; st.push(j - 1); } if (x < W - 1 && dil[j + 1] && !lab[j + 1]) { lab[j + 1] = n; st.push(j + 1); }
        if (y > 0 && dil[j - W] && !lab[j - W]) { lab[j - W] = n; st.push(j - W); } if (y < H - 1 && dil[j + W] && !lab[j + W]) { lab[j + W] = n; st.push(j + W); } }
    }
    const at = (x, y) => { const cx = Math.min(W - 1, Math.max(0, Math.round(x * K + 1))), cy = Math.min(H - 1, Math.max(0, Math.round(y * K + 1))); return lab[cy * W + cx]; };
    // zona de imagen de cada pieza (en mm)
    const rbox = {};
    for (let i = 0; i < W * H; i++) if (rmask[i]) { const L = lab[i], x = (i % W - 1) / K, y = (((i / W) | 0) - 1) / K; const b = rbox[L] || (rbox[L] = { x0: x, y0: y, x1: x, y1: y }); b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); }
    return { n, at, rbox, K, W, lab };
  }
  // crea un objeto con unas partes (en coordenadas locales de «src») sin moverlas en la mesa
  function subObj(src, name, bb, parts) {
    const sx = src.w / src.w0, sy = src.h / src.h0, M = KG.matrix(src);
    const o = baseObj(src.type === "tpl" || src.type === "text" || src.type === "box" ? "path" : src.type, name, Math.max(bb.w, 0.1), Math.max(bb.h, 0.1));
    o.parts = parts; o.w = o.w0 * sx; o.h = o.h0 * sy; o.rot = src.rot; o.flipX = src.flipX; o.flipY = src.flipY; o.lock = src.lock !== false; if (src.fixed) o.fixed = true;
    const c = KG.apply(M, [bb.x + bb.w / 2, bb.y + bb.h / 2]); o.x = c[0] - o.w / 2; o.y = c[1] - o.h / 2;
    return o;
  }
  function cropImg(src, p, bb, keep) {   // recorta la imagen de una parte a la caja bb (mm); keep(x,y) decide qué píxeles se quedan
    const sr = SRC[p.src], kx = sr.w / src.w0, ky = sr.h / src.h0;
    const x0 = Math.max(0, Math.floor(bb.x * kx)), y0 = Math.max(0, Math.floor(bb.y * ky)), x1 = Math.min(sr.w, Math.ceil((bb.x + bb.w) * kx)), y1 = Math.min(sr.h, Math.ceil((bb.y + bb.h) * ky));
    const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(sr.canvas, x0, y0, w, h, 0, 0, w, h);
    if (keep) { const id = g.getImageData(0, 0, w, h), d = id.data;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!keep((x0 + x + 0.5) / kx, (y0 + y + 0.5) / ky)) { const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = 255; }
      g.putImageData(id, 0, 0); }
    const nid = uid(); SRC[nid] = { data: c.toDataURL("image/png"), canvas: c, w, h };
    return { part: { layer: p.layer, kind: "img", src: nid, img: JSON.parse(JSON.stringify(p.img || {})) }, box: { x: x0 / kx, y: y0 / ky, w: w / kx, h: h / ky } };
  }
  function splitPieces(o, gap) {
    const pm = pieceMap(o, gap), groups = {};
    const G = L => groups[L] || (groups[L] = { paths: {}, bb: null });
    o.parts.forEach((p, pi) => { if (p.kind !== "paths") return;
      for (const pts of p.paths) { if (!pts.length) continue; const m = pts[Math.floor(pts.length / 2)]; let L = pm.at(pts[0][0], pts[0][1]) || pm.at(m[0], m[1]); const gr = G(L); (gr.paths[pi] || (gr.paths[pi] = [])).push(pts); gr.bb = KG.unionBox(gr.bb, KG.bbox([pts])); } });
    for (const L in pm.rbox) { const b = pm.rbox[L], gr = G(+L), e = 1 / pm.K; gr.bb = KG.unionBox(gr.bb, { x: b.x0 - e, y: b.y0 - e, w: b.x1 - b.x0 + 2 * e, h: b.y1 - b.y0 + 2 * e }); gr.img = true; }
    const keys = Object.keys(groups).filter(k => groups[k].bb);
    if (keys.length < 2) return null;
    keys.sort((a, b) => { const A = groups[a].bb, B = groups[b].bb; return Math.abs(A.y - B.y) > 8 ? A.y - B.y : A.x - B.x; });
    return keys.map((k, n) => {
      const gr = groups[k], bb = gr.bb, fin = [];
      if (gr.img) o.parts.forEach(p => { if (p.kind === "img" && SRC[p.src]) { const r = cropImg(o, p, bb, (x, y) => pm.at(x, y) === +k); fin.push(r.part); } });
      o.parts.forEach((p, pi) => { const ps = gr.paths[pi]; if (ps) fin.push({ layer: p.layer, kind: "paths", paths: ps.map(q => q.map(v => [v[0] - bb.x, v[1] - bb.y])), ...(p.cls ? { cls: p.cls } : {}) }); });
      return subObj(o, o.name.replace(/ · pieza \d+$/, "") + " · pieza " + (n + 1), bb, fin);
    });
  }
  function splitByKind(o) {
    const NAME = { cut: "corte", line: "línea" };
    const out = o.parts.map(p => {
      if (p.kind === "img") return subObj(o, o.name + " · grabado", { x: 0, y: 0, w: o.w0, h: o.h0 }, [{ ...p, img: JSON.parse(JSON.stringify(p.img || {})) }]);
      const bb = KG.bbox(p.paths); if (!bb) return null;
      const L = layerById(p.layer), nm = p.cls ? NAME[p.cls] || p.cls : (L ? L.name : "parte");
      return subObj(o, o.name + " · " + nm, bb, [{ layer: p.layer, kind: "paths", paths: p.paths.map(q => q.map(v => [v[0] - bb.x, v[1] - bb.y])), ...(p.cls ? { cls: p.cls } : {}) }]);
    }).filter(Boolean);
    return out.length > 1 ? out : null;
  }
  async function splitDialog(o) {
    const v = await dialog("Separar en piezas", `<p style="margin:0 0 8px">Cada pieza pasa a ser un diseño suelto: la mueves, la giras, le cambias el tamaño o la borras. Nada se mueve de sitio al separar.</p>
      <div class="seg" id="spM"><button data-v="pieces" class="on">Por piezas</button><button data-v="kind">Corte, línea y grabado aparte</button></div>
      <div id="spG" style="margin-top:8px"><label class="f"><span>Juntar lo que esté a menos de (mm)</span>${stepper("spGap", LS.get("splitGap", 3), 0.5, 20, 0.5)}</label>
      <p class="muted" style="margin:4px 0 0;font-size:13px">Una pieza se queda con sus agujeros, su grabado y su texto. Si te separa letras de una palabra, sube este número; si te deja dos piezas juntas, bájalo.</p></div>
      <p class="muted" style="margin:8px 0 0;font-size:13px">Para volver a juntarlas: «En la mesa» → «Agrupar…».</p>`,
      [{ label: "Cancelar", value: null }, { label: "Separar", cls: "primary", value: () => ({ m: (document.querySelector("#spM .on") || {}).dataset?.v || "pieces", gap: clamp(+$("spGap").value || 3, 0.5, 20) }) }],
      b => { const bs = b.querySelectorAll("#spM button"); bs.forEach(x => x.onclick = e => { e.preventDefault(); bs.forEach(y => y.classList.toggle("on", y === x)); b.querySelector("#spG").hidden = x.dataset.v !== "pieces"; }); bindSteppers && bindSteppers(b); });
    if (!v) return;
    LS.set("splitGap", v.gap);
    const out = v.m === "kind" ? splitByKind(o) : splitPieces(o, v.gap);
    if (!out) { toast(v.m === "kind" ? "Este diseño solo tiene un tipo de trazo" : "Es una sola pieza. Prueba con un número más bajo o «Corte, línea y grabado aparte».", true); return; }
    P.objects.splice(P.objects.indexOf(o), 1, ...out); sel = out[0].id; commit(); renderPanel(); draw();
    toast("Separado en " + out.length + " piezas. Tócalas en la mesa para moverlas o borrarlas.");
  }
  async function groupDialog() {
    const objs = P.objects.filter(o => !o.hidden && o.type !== "test");
    if (objs.length < 2) { toast("Necesitas al menos dos diseños en la mesa", true); return; }
    const v = await dialog("Agrupar", `<p class="muted" style="margin:0 0 6px;font-size:13px">Marca los diseños que quieres juntar en uno solo. Después se mueven, giran y cambian de tamaño juntos.</p>
      <div class="catlist">${objs.map((o, i) => `<label class="catrow"><input type="checkbox" data-gr="${i}" ${o.id === sel ? "checked" : ""}><span class="grow">${esc(o.name)}</span><small class="muted">${r1(o.w)}×${r1(o.h)}</small></label>`).join("")}</div>
      <button class="ghost" id="grAll" style="margin-top:6px;min-height:36px;font-size:13px">Marcar todos</button>`,
      [{ label: "Cancelar", value: null }, { label: "Agrupar", cls: "primary", value: () => [...document.querySelectorAll("[data-gr]")].map(x => x.checked) }],
      b => { b.querySelector("#grAll").onclick = e => { e.preventDefault(); b.querySelectorAll("[data-gr]").forEach(x => x.checked = true); }; });
    if (!v) return;
    const pick = objs.filter((o, i) => v[i]); if (pick.length < 2) { toast("Marca al menos dos", true); return; }
    try { const g = groupObjs(pick); const i = Math.min(...pick.map(o => P.objects.indexOf(o))); P.objects = P.objects.filter(o => !pick.includes(o)); P.objects.splice(i, 0, g); sel = g.id; commit(); renderPanel(); draw(); toast("Agrupados " + pick.length + " diseños"); }
    catch (e) { toast(e.message, true); }
  }
  function groupObjs(objs) {
    let bb = null; for (const o of objs) bb = KG.unionBox(bb, KG.objBox(o));
    const imgs = []; const byKey = new Map();
    for (const o of objs) { const M = KG.matrix(o);
      for (const p of o.parts) {
        if (p.kind === "img") { imgs.push({ o, p, M }); continue; }
        if (p.kind !== "paths" || !p.paths.length) continue;
        const key = p.layer + "|" + (p.cls || ""); if (!byKey.has(key)) byKey.set(key, { layer: p.layer, kind: "paths", paths: [], ...(p.cls ? { cls: p.cls } : {}) });
        byKey.get(key).paths.push(...KG.applyPaths(M, p.paths).map(q => q.map(v => [v[0] - bb.x, v[1] - bb.y])));
      } }
    const g = baseObj("svg", "Grupo de " + objs.length, bb.w, bb.h); g.x = bb.x; g.y = bb.y; if (objs.some(o => o.fixed)) g.fixed = true;
    if (imgs.length) {
      const s0 = JSON.stringify(imgs[0].p.img || {});
      if (imgs.some(i => JSON.stringify(i.p.img || {}) !== s0)) throw new Error("No se pueden agrupar fotos con ajustes distintos. Agrupa solo el resto.");
      let k = 0; for (const i of imgs) { const sr = SRC[i.p.src]; k = Math.max(k, sr.w / i.o.w); } k = Math.min(k, 4000 / Math.max(bb.w, bb.h));
      const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(bb.w * k)); c.height = Math.max(1, Math.round(bb.h * k));
      const cg = c.getContext("2d"); cg.fillStyle = "#fff"; cg.fillRect(0, 0, c.width, c.height); cg.globalCompositeOperation = "darken";
      for (const i of imgs) { const sr = SRC[i.p.src], M = i.M, ax = i.o.w0 / sr.w, ay = i.o.h0 / sr.h;
        cg.setTransform(k * M.a * ax, k * M.b * ax, k * M.c * ay, k * M.d * ay, k * (M.e - bb.x), k * (M.f - bb.y)); cg.drawImage(sr.canvas, 0, 0); }
      const nid = uid(); SRC[nid] = { data: c.toDataURL("image/png"), canvas: c, w: c.width, h: c.height };
      g.parts.push({ layer: imgs[0].p.layer, kind: "img", src: nid, img: JSON.parse(s0) });
    }
    g.parts.push(...byKey.values());
    return g;
  }

  // --- separar una plantilla en piezas sueltas (contorno, agujeros, texto, marco, icono) ---
  // Crea un objeto de trazados a partir de unos trazados en coordenadas locales de "src", sin moverlos en la mesa.
  function pathObjFrom(src, name, layerId, cls, paths) {
    const bb = KG.bbox(paths); if (!bb) return null;
    const sx = src.w / src.w0, sy = src.h / src.h0, M = KG.matrix(src);
    const o = baseObj("path", name, Math.max(bb.w, 0.1), Math.max(bb.h, 0.1));
    o.parts.push({ layer: layerId, kind: "paths", paths: paths.map(p => p.map(q => [q[0] - bb.x, q[1] - bb.y])), ...(cls ? { cls } : {}) });
    o.w = o.w0 * sx; o.h = o.h0 * sy; o.rot = src.rot; o.flipX = src.flipX; o.flipY = src.flipY; o.lock = true;
    const c = KG.apply(M, [bb.x + bb.w / 2, bb.y + bb.h / 2]); o.x = c[0] - o.w / 2; o.y = c[1] - o.h / 2;
    return o;
  }
  async function explodeTpl(o) {
    const t = o.tpl, made = [];
    const cut = o.parts[0], txt = o.parts[1], frame = o.parts[2];
    const name = (KX.TEMPLATES[t.kind] || { name: "Plantilla" }).name;
    if (cut && cut.paths.length) {
      const outer = t.shape === "text" ? cut.paths.filter(p => KG.area(p) !== 0 && Math.abs(KG.area(p)) > 30) : [cut.paths[0]];
      const holes = cut.paths.filter(p => !outer.includes(p));
      const ol = pathObjFrom(o, name + " · contorno", cut.layer, "cut", outer); if (ol) made.push(ol);
      holes.forEach((h, i) => { const hb = KG.bbox([h]); const c = pathObjFrom(o, "Agujero " + (i + 1), cut.layer, "cut", [h]); if (c) { c.type = "shape"; c.shape = { kind: "ellipse", n: 6, r: 6, inner: 0.45 }; c.lock = true; made.push(c); } });
    }
    if (frame && frame.paths.length) { const f = pathObjFrom(o, "Marco", frame.layer, "line", frame.paths); if (f) made.push(f); }
    if (txt && txt.paths.length) {
      // el texto vuelve a ser un texto editable, del mismo tamaño y en el mismo sitio
      const r = await KT.build({ text: t.text, font: t.font, size: 10, align: t.align || "center", lineHeight: t.shape === "text" ? 1.15 : 1.2 });
      const nI = txt.iconN || 0, iconPaths = nI ? txt.paths.slice(-nI) : [];
      const textOnly = txt.paths.slice(0, txt.paths.length - nI), tb = KG.bbox(textOnly);
      if (tb) {
        const k = tb.h / r.h0, to = baseObj("text", "Texto", 1, 1);
        to.text = { text: t.text, font: t.font, size: 10 * k, spacing: 0, align: t.align || "center", lineHeight: t.shape === "text" ? 1.15 : 1.2 };
        to.parts.push({ layer: txt.layer, kind: "paths", paths: [] }); await buildText(to);
        const sx = o.w / o.w0, sy = o.h / o.h0; to.w = to.w0 * sx; to.h = to.h0 * sy; to.rot = o.rot; to.flipX = o.flipX; to.flipY = o.flipY;
        const c = KG.apply(KG.matrix(o), [tb.x + tb.w / 2, tb.y + tb.h / 2]); to.x = c[0] - to.w / 2; to.y = c[1] - to.h / 2;
        made.push(to);
      }
      if (iconPaths.length) { const ic = pathObjFrom(o, "Icono", txt.layer, null, iconPaths); if (ic) made.push(ic); }
    }
    const i = P.objects.indexOf(o); P.objects.splice(i, 1, ...made); sel = made[0] ? made[0].id : null;
    commit(); renderPanel(); draw(); toast(`Separada en ${made.length} piezas. Ahora puedes mover y cambiar cada una.`);
  }

  // --- editar puntos de un contorno ---
  let nodeEdit = null;   // {oid, pi, sel: [pathIndex, pointIndex] | null}
  function nodeTarget() {
    if (!nodeEdit) return null; const o = P.objects.find(q => q.id === nodeEdit.oid);
    if (!o || o.id !== sel) { nodeEdit = null; return null; }
    const part = o.parts[nodeEdit.pi]; if (!part || part.kind !== "paths") { nodeEdit = null; return null; }
    return { o, part, paths: o.type === "tpl" ? [part.paths[0]] : part.paths };
  }
  function startNodeEdit(o) {
    let pi = o.type === "tpl" ? 0 : o.parts.findIndex(p => p.kind === "paths" && !p.contour);
    if (pi < 0) { toast("Este diseño no tiene contornos que editar.", true); return; }
    if (o.type === "shape") { o.type = "path"; delete o.shape; }   // deja de ser una forma con medidas: pasa a ser un trazado libre
    if (o.type === "tpl" && o.tpl.shape !== "custom") {
      // la forma actual pasa a ser forma libre (en proporción al tamaño, para que siga escalando)
      const p0 = o.parts[0].paths[0]; o.tpl.custom = KG.simplify(p0, 0.15).map(q => [q[0] / o.w0, q[1] / o.h0]); o.tpl.shape = "custom";
      o.parts[0].paths[0] = o.tpl.custom.map(q => [q[0] * o.w0, q[1] * o.h0]);
    } else if (o.type !== "tpl") {
      const part = o.parts[pi]; part.paths = part.paths.map(p => p.length > 60 ? KG.simplify(p, 0.12) : p);
    }
    nodeEdit = { oid: o.id, pi, sel: null }; commit(); renderPanel(); draw();
    toast("Arrastra los puntos. Toca dos veces sobre la línea para añadir uno.");
  }
  function stopNodeEdit() { nodeEdit = null; renderPanel(); draw(); }
  function nodeHit(sx, sy) {
    const T = nodeTarget(); if (!T) return null; const M = KG.matrix(T.o);
    let best = null, bd = 22;
    T.paths.forEach((p, pi) => p.forEach((q, i) => { const w = KG.apply(M, q), sc = toScr(w[0], w[1]), d = Math.hypot(sc[0] - sx, sc[1] - sy); if (d < bd) { bd = d; best = [pi, i]; } }));
    return best;
  }
  function nodeSegHit(sx, sy) {
    const T = nodeTarget(); if (!T) return null; const M = KG.matrix(T.o), inv = KG.invert(M);
    let best = null, bd = 16;
    T.paths.forEach((p, pi) => { for (let i = 0; i < p.length - 1; i++) {
      const a = toScr(...KG.apply(M, p[i])), b = toScr(...KG.apply(M, p[i + 1]));
      const vx = b[0] - a[0], vy = b[1] - a[1], L2 = vx * vx + vy * vy || 1, u = clamp(((sx - a[0]) * vx + (sy - a[1]) * vy) / L2, 0, 1);
      const d = Math.hypot(a[0] + u * vx - sx, a[1] + u * vy - sy); if (d < bd) { bd = d; best = [pi, i + 1, KG.apply(inv, toWorld(sx, sy))]; }
    } });
    return best;
  }
  function nodeSet(pi, i, q) {
    const T = nodeTarget(); const p = T.paths[pi], closed = KG.isClosed(p);
    p[i] = q; if (closed && i === 0) p[p.length - 1] = q.slice(); if (closed && i === p.length - 1) p[0] = q.slice();
  }
  function nodeCommit() {
    const T = nodeTarget(); if (!T) return; const o = T.o;
    if (o.type === "tpl") {
      // si el contorno se sale de la caja, la caja crece hasta abarcarlo (sin mover nada en la mesa)
      const pth = T.paths[0], bb = KG.bbox([pth]), sx = o.w / o.w0, sy = o.h / o.h0;
      const w0 = KG.apply(KG.matrix(o), [bb.x, bb.y]);
      o.tpl.custom = pth.map(q => [(q[0] - bb.x) / bb.w, (q[1] - bb.y) / bb.h]);
      o.w0 = bb.w; o.h0 = bb.h; o.w = bb.w * sx; o.h = bb.h * sy;
      const w1 = KG.apply(KG.matrix(o), [0, 0]); o.x += w0[0] - w1[0]; o.y += w0[1] - w1[1];
      rebuildTpl(o).then(() => { planCache.v = -1; commit(); renderPanel(); draw(); }); return;
    }
    normalizeObj(o); planCache.v = -1; commit(); draw();
  }
  // si los trazados se salen de la caja del objeto, rehace la caja sin mover nada en la mesa
  function normalizeObj(o) {
    const all = []; for (const p of o.parts) if (p.kind === "paths") all.push(...p.paths);
    const bb = KG.bbox(all); if (!bb || bb.w < 0.01 || bb.h < 0.01) return;
    if (Math.abs(bb.x) < 1e-6 && Math.abs(bb.y) < 1e-6 && Math.abs(bb.w - o.w0) < 1e-6 && Math.abs(bb.h - o.h0) < 1e-6) return;
    if (o.parts.some(p => p.kind === "img")) return;
    const sx = o.w / o.w0, sy = o.h / o.h0, w0 = KG.apply(KG.matrix(o), [bb.x, bb.y]);
    for (const p of o.parts) if (p.kind === "paths") p.paths = p.paths.map(q => q.map(v => [v[0] - bb.x, v[1] - bb.y]));
    o.w0 = bb.w; o.h0 = bb.h; o.w = bb.w * sx; o.h = bb.h * sy;
    const w1 = KG.apply(KG.matrix(o), [0, 0]); o.x += w0[0] - w1[0]; o.y += w0[1] - w1[1]; o._prev = null;
  }
  function nodeDelete() {
    const T = nodeTarget(); if (!T || !nodeEdit.sel) return; const [pi, i] = nodeEdit.sel, p = T.paths[pi], closed = KG.isClosed(p);
    const min = closed ? 4 : 2; if (p.length <= min) { toast("No se pueden quitar más puntos.", true); return; }
    if (closed && (i === 0 || i === p.length - 1)) { p.splice(p.length - 1, 1); p.shift(); p.push(p[0].slice()); } else p.splice(i, 1);
    nodeEdit.sel = null; nodeCommit(); renderPanel();
  }
  function drawNodes(g) {
    const T = nodeTarget(); if (!T) return; const M = KG.matrix(T.o);
    for (let pi = 0; pi < T.paths.length; pi++) { const p = T.paths[pi]; const n = KG.isClosed(p) ? p.length - 1 : p.length;
      for (let i = 0; i < n; i++) { const [x, y] = toScr(...KG.apply(M, p[i])); const on = nodeEdit.sel && nodeEdit.sel[0] === pi && nodeEdit.sel[1] === i;
        g.fillStyle = on ? "#ff7a1a" : "#fff"; g.strokeStyle = "#ff7a1a"; g.lineWidth = 2; g.beginPath(); g.rect(x - 5, y - 5, 10, 10); g.fill(); g.stroke(); } }
  }

  // --- nombres en serie: una copia por nombre, colocadas en filas dentro de la mesa ---
  const textOf = o => o.type === "text" ? o.text.text : o.type === "tpl" ? o.tpl.text : o.type === "qr" ? o.qr.text : "";
  async function setTextOf(o, v) {
    if (o.type === "text") { o.text.text = v; await buildText(o); }
    else if (o.type === "tpl") { o.tpl.text = v; await rebuildTpl(o); }
    else if (o.type === "qr") { o.qr.text = v; rebuildQR(o); }
  }
  async function namesDialog(o) {
    const r = await dialog("Nombres en serie", `<p class="muted" style="margin:0;font-size:14px">Escribe un nombre por línea. Se hace una copia de «${esc(o.name)}» por cada uno, colocadas en filas.</p>
      <textarea id="nmT" rows="8" placeholder="Lucía&#10;Mario&#10;Carmen">${esc(textOf(o))}</textarea>
      ${num("nmG", "Separación entre piezas (mm)", 3, 'step="0.5" min="0"')}`,
      [{ label: "Cancelar", value: null }, { label: "Crear", cls: "primary", value: () => ({ names: $("nmT").value.split("\n").map(x => x.trim()).filter(Boolean), gap: Math.max(0, +$("nmG").value || 0) }) }],
      b => b.querySelector("#nmT").focus());
    if (!r || !r.names.length) return;
    const made = []; let placed = 0;
    const startBox = KG.objBox(o); let x = startBox.x, y = startBox.y, rowH = 0;
    const left = [];
    for (let i = 0; i < r.names.length; i++) {
      const c = i === 0 ? o : JSON.parse(JSON.stringify(o, replacer));
      if (i > 0) { c.id = uid(); }
      try { await setTextOf(c, r.names[i]); } catch (e) { toast(e.message, true); return; }
      c.name = (o.type === "text" ? "Texto" : (KX.TEMPLATES[(o.tpl || {}).kind] || { name: o.name }).name) + " · " + r.names[i];
      const bb = KG.objBox(c), offx = c.x - bb.x, offy = c.y - bb.y;
      if (x + bb.w > bedW() + 0.01 && x > 0) { x = 0; y += rowH + r.gap; rowH = 0; }
      if (y + bb.h > bedH() + 0.01 || bb.w > bedW()) { left.push(r.names[i]); continue; }
      c.x = x + offx; c.y = y + offy; x += bb.w + r.gap; rowH = Math.max(rowH, bb.h);
      if (i > 0) { P.objects.push(c); made.push(c); } placed++;
    }
    commit(); renderPanel(); draw();
    if (left.length) {
      await dialog("No caben todos", `<p style="margin:0">Han cabido <b>${placed}</b>. Estos quedan para otra tanda (cópialos y úsalos después):</p><textarea rows="6" readonly>${esc(left.join("\n"))}</textarea>`, [{ label: "Entendido", cls: "primary", value: null }]);
    } else toast(`${placed} piezas creadas`);
  }

  // --- contorno de corte alrededor de un diseño ---
  async function contourDialog(o) {
    const prev = Object.assign({ d: 3, join: true, ring: "", ringD: 5, style: "round", double: false, doubleGap: 1.5 }, o.contour || {});
    const r = await dialog("Contorno de corte", `<p class="muted" style="margin:0;font-size:14px">Añade una línea de corte alrededor de «${esc(o.name)}», por ejemplo para hacer un llavero o una pegatina con su forma.</p>
      <label class="f"><span>Tipo de contorno</span><select id="ctS">${KX.CONTOURS.map(c => `<option value="${c[0]}" ${prev.style === c[0] ? "selected" : ""}>${c[1]}</option>`).join("")}</select></label>
      <div class="g2">${num("ctD", "Distancia al diseño (mm)", prev.d, 'step="0.5" min="0.5" max="30"')}<label class="f"><span>Anilla para llavero</span><select id="ctR"><option value="">Sin anilla</option><option value="left" ${prev.ring === "left" ? "selected" : ""}>A la izquierda</option><option value="top" ${prev.ring === "top" ? "selected" : ""}>Arriba</option></select></label></div>
      ${num("ctRD", "Agujero de la anilla (mm)", prev.ringD, 'step="0.5" min="2" max="15"')}
      <label class="chk"><input type="checkbox" id="ctJ" ${prev.join ? "checked" : ""}> Unir en una sola pieza (rellena los huecos entre letras)</label>
      <div class="g2"><label class="chk"><input type="checkbox" id="ctDb" ${prev.double ? "checked" : ""}> Doble línea: grabar otra por dentro</label>${num("ctDG", "Separación de la doble línea (mm)", prev.doubleGap, 'step="0.5" min="0.6" max="10"')}</div>`,
      [{ label: "Cancelar", value: null }, ...(o.contour ? [{ label: "Quitar contorno", value: "remove" }] : []), { label: o.contour ? "Cambiar" : "Añadir", cls: "primary", value: () => ({ d: clamp(+$("ctD").value || 3, 0.5, 30), ring: $("ctR").value, ringD: clamp(+$("ctRD").value || 5, 2, 15), join: $("ctJ").checked, style: $("ctS").value, double: $("ctDb").checked, doubleGap: clamp(+$("ctDG").value || 1.5, 0.6, 10) }) }]);
    if (!r) return;
    o.parts = o.parts.filter(p => !p.contour);
    if (r === "remove") { o.contour = null; commit(); renderPanel(); draw(); return; }
    try { applyContour(o, r); } catch (e) { toast(e.message, true); return; }
    commit(); renderPanel(); draw(); toast("Contorno añadido en la capa de corte");
  }
  function applyContour(o, r) {
    o.parts = o.parts.filter(p => !p.contour);
    // trazados en milímetros (el objeto puede estar estirado)
    const sx = o.w / o.w0, sy = o.h / o.h0, src = [];
    for (const p of o.parts) if (p.kind === "paths") for (const q of p.paths) src.push(q.map(v => [v[0] * sx, v[1] * sy]));
    if (!src.length) {   // solo imagen (un icono, un logo): saca primero su silueta
      const ip = o.parts.find(p => p.kind === "img"), sc = ip && SRC[ip.src];
      if (sc && sc.canvas) for (const q of KX.trace(sc.canvas, o.w0, o.h0, { threshold: (ip.img && ip.img.threshold) || 128, invert: ip.img && ip.img.invert, outerOnly: true })) src.push(q.map(v => [v[0] * sx, v[1] * sy]));
      if (!src.length) throw new Error("No encuentro la silueta de la imagen: prueba a subir el contraste.");
    }
    const cps = KX.contour(src, r.d, { join: r.join, ring: r.ring || null, ringD: r.ringD, style: r.style, double: r.double, doubleGap: r.doubleGap });
    const lines = cps.lines || [];
    // el contorno puede salirse de la caja del objeto: amplía la caja y desplaza todo sin que se mueva en la mesa
    if (o.parts.some(p => p.kind === "img")) {   // con imagen no se puede mover el contenido: el contorno queda alrededor
      o.parts.push({ layer: layerFor("cut").id, kind: "paths", paths: cps.map(q => q.map(v => [v[0] / sx, v[1] / sy])), cls: "cut", contour: true });
      if (lines.length) o.parts.push({ layer: layerFor("line").id, kind: "paths", paths: lines.map(q => q.map(v => [v[0] / sx, v[1] / sy])), cls: "line", contour: true });
      o.contour = r; o._prev = null; planCache.v = -1; return;
    }
    const bb = KG.bbox(cps.concat(src)), dx = -Math.min(0, bb.x), dy = -Math.min(0, bb.y);
    const nw = Math.max(o.w, bb.x + bb.w) + dx, nh = Math.max(o.h, bb.y + bb.h) + dy;
    const w0 = KG.apply(KG.matrix(o), [0, 0]);
    for (const p of o.parts) if (p.kind === "paths") p.paths = p.paths.map(q => q.map(v => [v[0] * sx + dx, v[1] * sy + dy]));
    o.parts.push({ layer: layerFor("cut").id, kind: "paths", paths: cps.map(q => q.map(v => [v[0] + dx, v[1] + dy])), cls: "cut", contour: true });
    if (lines.length) o.parts.push({ layer: layerFor("line").id, kind: "paths", paths: lines.map(q => q.map(v => [v[0] + dx, v[1] + dy])), cls: "line", contour: true });
    o.w0 = o.w = nw; o.h0 = o.h = nh; o.lock = true;
    if (o.type === "text") o.text.size = o.text.size * sy;
    const w1 = KG.apply(KG.matrix(o), [dx, dy]); o.x += w0[0] - w1[0]; o.y += w0[1] - w1[1];
    o.contour = r; o._prev = null; planCache.v = -1;
  }

  // --- vectorizar: logo o dibujo a trazados (corte, línea o relleno) ---
  async function traceDialog(o, pi) {
    const p = o.parts[pi], src = SRC[p.src]; if (!src || !src.canvas) { toast("No encuentro la imagen.", true); return; }
    let res = null, pickColor = null;
    const r = await dialog("Vectorizar", `<p class="muted" style="margin:0;font-size:13px">Convierte un logo o dibujo en formas limpias para cortar, grabar en línea o grabar macizo con bordes nítidos. Va mejor con colores planos.</p>
      <canvas id="trC" style="width:100%;max-height:300px;background:#fff;border-radius:10px;touch-action:none"></canvas>
      <div class="seg" id="trMode"><button data-tm="dark" class="on">Por oscuridad</button><button data-tm="color">Por color (toca el logo)</button></div>
      <label class="f" id="trThW"><span>Umbral <b id="trV">128</b></span><input id="trT" type="range" min="10" max="245" value="128"></label>
      <label class="f" id="trTolW" hidden><span>Margen de color <b id="trTolV">40</b> <span id="trSw" style="display:inline-block;width:14px;height:14px;border-radius:4px;vertical-align:middle;border:1px solid #888"></span></span><input id="trTol" type="range" min="5" max="120" value="40"></label>
      <div class="g2"><label class="f"><span>Suavizado <b id="trSmV">1</b></span><input id="trSm" type="range" min="0" max="4" value="1"></label><label class="f"><span>Quitar manchas menores de <b id="trMaV">1</b> mm²</span><input id="trMa" type="range" min="0" max="30" value="1"></label></div>
      <label class="chk"><input type="checkbox" id="trI"> Invertir (coger lo claro en vez de lo oscuro)</label>
      <label class="chk"><input type="checkbox" id="trO"> Solo el contorno exterior (sin huecos interiores)</label>
      <label class="f"><span>Resultado</span><select id="trL"><option value="raster">Relleno: grabar macizo con bordes nítidos</option><option value="cut">Corte</option><option value="line">Grabado de línea (solo el contorno)</option></select></label>
      <label class="chk"><input type="checkbox" id="trK" checked> Quitar la imagen original (dejar solo el vector)</label>
      <p class="muted" id="trN" style="margin:0;font-size:13px"></p>`,
      [{ label: "Cancelar", value: null }, { label: "Vectorizar", cls: "primary", value: () => ({ layer: $("trL").value, keep: !$("trK").checked }) }], b => {
        const cv2 = b.querySelector("#trC"), W = 560, H = Math.round(560 * o.h0 / o.w0); cv2.width = W; cv2.height = H;
        const g = cv2.getContext("2d"), q = id => b.querySelector("#" + id);
        let mode = "dark";
        const run = () => {
          const th = +q("trT").value; q("trV").textContent = th; q("trTolV").textContent = q("trTol").value; q("trSmV").textContent = q("trSm").value; q("trMaV").textContent = q("trMa").value;
          const opt = { threshold: th, invert: q("trI").checked, outerOnly: q("trO").checked, smooth: +q("trSm").value, minArea: +q("trMa").value };
          if (mode === "color") { if (!pickColor) { q("trN").textContent = "Toca en la imagen el color del logo."; drawBase(); return; } opt.color = pickColor; opt.tol = +q("trTol").value; }
          try { res = KX.trace(src.canvas, o.w0, o.h0, opt); } catch (e) { res = null; q("trN").textContent = e.message; return; }
          drawBase(); const k = W / o.w0;
          g.beginPath(); for (const pp of res) { g.moveTo(pp[0][0] * k, pp[0][1] * k); for (const v of pp) g.lineTo(v[0] * k, v[1] * k); g.closePath(); }
          if (q("trL").value === "raster") { g.fillStyle = "rgba(30,30,30,.85)"; g.fill("evenodd"); } else { g.strokeStyle = "#ff3b30"; g.lineWidth = 1.6; g.stroke(); }
          q("trN").textContent = res.length ? `${res.length} formas` : "No sale nada: mueve el umbral o el margen de color.";
        };
        const drawBase = () => { g.clearRect(0, 0, W, H); g.globalAlpha = 0.3; g.drawImage(src.canvas, 0, 0, W, H); g.globalAlpha = 1; };
        let t; const later = () => { clearTimeout(t); t = setTimeout(run, 140); };
        ["trT", "trTol", "trSm", "trMa", "trI", "trO", "trL"].forEach(id => q(id).oninput = later); q("trL").onchange = later;
        b.querySelectorAll("[data-tm]").forEach(x => x.onclick = () => { mode = x.dataset.tm; b.querySelectorAll("[data-tm]").forEach(y => y.classList.toggle("on", y === x)); q("trThW").hidden = mode !== "dark"; q("trTolW").hidden = mode !== "color"; run(); });
        cv2.onpointerdown = e => {
          if (mode !== "color") return; const rc = cv2.getBoundingClientRect();
          const x = Math.floor((e.clientX - rc.left) / rc.width * src.canvas.width), y = Math.floor((e.clientY - rc.top) / rc.height * src.canvas.height);
          const d = src.canvas.getContext("2d").getImageData(Math.max(0, x - 1), Math.max(0, y - 1), 3, 3).data; let r_ = 0, g_ = 0, b_ = 0; for (let i = 0; i < 9; i++) { r_ += d[i * 4]; g_ += d[i * 4 + 1]; b_ += d[i * 4 + 2]; }
          pickColor = [r_ / 9, g_ / 9, b_ / 9].map(Math.round); q("trSw").style.background = `rgb(${pickColor.join(",")})`; run();
        };
        run();
      });
    if (!r || !res || !res.length) return;
    const L = layerFor(r.layer);
    o.parts = o.parts.filter(qq => !qq.traced);
    o.parts.push({ layer: L.id, kind: "paths", paths: res, ...(r.layer !== "raster" ? { cls: r.layer } : {}), traced: true });
    if (!r.keep) o.parts = o.parts.filter(qq => qq !== p);
    o._prev = null; planCache.v = -1; commit(); renderPanel(); draw(); toast(`Vectorizado: ${res.length} formas`);
  }

  // --- quitar el fondo de una foto ---
  let selfieSeg = null;
  async function autoPersonMask(canvas) {
    if (!window.SelfieSegmentation) await new Promise((ok, ko) => { const sc = document.createElement("script"); sc.src = "lib/selfie/selfie_segmentation.js"; sc.onload = ok; sc.onerror = () => ko(new Error("No se pudo cargar el recorte automático (¿sin internet la primera vez?).")); document.head.appendChild(sc); });
    if (!selfieSeg) { selfieSeg = new SelfieSegmentation({ locateFile: f => "lib/selfie/" + f }); selfieSeg.setOptions({ modelSelection: 0 }); await selfieSeg.initialize(); }
    return new Promise((ok, ko) => { selfieSeg.onResults(res => ok(res.segmentationMask)); selfieSeg.send({ image: canvas }).catch(ko); });
  }
  async function bgDialog(o, pi) {
    const p = o.parts[pi], src = SRC[p.src]; if (!src || !src.canvas) { toast("No encuentro la imagen.", true); return; }
    const orig = src.orig || src.canvas;   // la foto sin tocar, para poder recuperar
    const work = document.createElement("canvas"); work.width = src.canvas.width; work.height = src.canvas.height;
    const wg = work.getContext("2d", { willReadFrequently: true }); wg.drawImage(src.canvas, 0, 0);
    const hist = []; const snap = () => { hist.push(wg.getImageData(0, 0, work.width, work.height)); if (hist.length > 15) hist.shift(); };
    let tool = "wand", brush = 30;
    const r = await dialog("Quitar el fondo", `<p class="muted" style="margin:0;font-size:13px">Lo que quede a cuadros no se graba. «Persona automática» recorta gente; para objetos o mascotas usa la varita o el pincel.</p>
      <canvas id="bgC" style="width:100%;max-height:52vh;object-fit:contain;border-radius:10px;touch-action:none;background:repeating-conic-gradient(#cfcfcf 0 25%,#f4f4f4 0 50%) 0 0/16px 16px"></canvas>
      <div class="row" style="flex-wrap:wrap"><button class="grow" id="bgAuto">✨ Persona automática</button><button class="grow" id="bgUndo">↶ Deshacer</button><button class="grow" id="bgReset">Foto original</button></div>
      <div class="seg" id="bgTools"><button data-bt="wand" class="on">Varita: toca el fondo</button><button data-bt="erase">Pincel: borrar</button><button data-bt="restore">Pincel: recuperar</button></div>
      <div class="g2"><label class="f" id="bgTolW"><span>Parecido del color <b id="bgTolV">30</b></span><input id="bgTol" type="range" min="5" max="90" value="30"></label><label class="f" id="bgBrW"><span>Tamaño del pincel <b id="bgBrV">30</b></span><input id="bgBr" type="range" min="5" max="150" value="30"></label></div>
      <label class="chk"><input type="checkbox" id="bgAll"> Varita en toda la foto (no solo la zona tocada)</label>
      <p class="muted" id="bgN" style="margin:0;font-size:13px"></p>`,
      [{ label: "Cancelar", value: null }, { label: "Usar", cls: "primary", value: "ok" }], b => {
        const cv2 = b.querySelector("#bgC"), q = id => b.querySelector("#" + id);
        cv2.width = work.width; cv2.height = work.height; const g = cv2.getContext("2d");
        const show = () => { g.clearRect(0, 0, cv2.width, cv2.height); g.drawImage(work, 0, 0); };
        show();
        const toImg = e => { const rc = cv2.getBoundingClientRect(); return [Math.floor((e.clientX - rc.left) / rc.width * work.width), Math.floor((e.clientY - rc.top) / rc.height * work.height), work.width / rc.width]; };
        q("bgTol").oninput = e => q("bgTolV").textContent = e.target.value;
        q("bgBr").oninput = e => { brush = +e.target.value; q("bgBrV").textContent = brush; };
        b.querySelectorAll("[data-bt]").forEach(x => x.onclick = () => { tool = x.dataset.bt; b.querySelectorAll("[data-bt]").forEach(y => y.classList.toggle("on", y === x)); });
        q("bgUndo").onclick = () => { const im = hist.pop(); if (im) { wg.putImageData(im, 0, 0); show(); } };
        q("bgReset").onclick = () => { snap(); wg.clearRect(0, 0, work.width, work.height); wg.drawImage(orig, 0, 0, work.width, work.height); show(); };
        q("bgAuto").onclick = async () => {
          const bt = q("bgAuto"); bt.disabled = true; bt.textContent = "Recortando…";
          try {
            const m = await autoPersonMask(work); snap();
            const mc = document.createElement("canvas"); mc.width = work.width; mc.height = work.height; const mg = mc.getContext("2d"); mg.filter = "blur(1px)"; mg.drawImage(m, 0, 0, work.width, work.height);
            const md = mg.getImageData(0, 0, work.width, work.height).data, id = wg.getImageData(0, 0, work.width, work.height), d = id.data;
            let kept = 0; for (let i = 0; i < d.length; i += 4) { const a = md[i] / 255; const na = a < 0.35 ? 0 : a > 0.65 ? 1 : (a - 0.35) / 0.3; d[i + 3] = Math.round(d[i + 3] * na); if (na > 0.5) kept++; }
            wg.putImageData(id, 0, 0); show();
            q("bgN").textContent = kept < d.length / 4 * 0.02 ? "No he encontrado a ninguna persona: usa la varita o el pincel." : "Listo. Repasa los bordes con el pincel si hace falta.";
          } catch (e) { q("bgN").textContent = e.message; }
          bt.disabled = false; bt.textContent = "✨ Persona automática";
        };
        let painting = false;
        const paint = e => {
          const [x, y, sc] = toImg(e), rr = brush * sc / 2;
          wg.save(); wg.beginPath(); wg.arc(x, y, rr, 0, 7); wg.clip();
          if (tool === "erase") wg.clearRect(x - rr, y - rr, rr * 2, rr * 2);
          else { wg.globalCompositeOperation = "source-over"; wg.clearRect(x - rr, y - rr, rr * 2, rr * 2); wg.drawImage(orig, 0, 0, work.width, work.height); }
          wg.restore(); show();
        };
        cv2.onpointerdown = e => {
          e.preventDefault(); cv2.setPointerCapture(e.pointerId);
          if (tool === "wand") {
            snap(); const [x, y] = toImg(e), id = wg.getImageData(0, 0, work.width, work.height), d = id.data, W = work.width, Hh = work.height;
            const i0 = (y * W + x) * 4; if (d[i0 + 3] === 0) return;
            const c0 = [d[i0], d[i0 + 1], d[i0 + 2]], tol = Math.pow(+q("bgTol").value * 2.2, 2);
            const near = i => { const dr = d[i] - c0[0], dg = d[i + 1] - c0[1], db = d[i + 2] - c0[2]; return d[i + 3] > 0 && dr * dr + dg * dg + db * db <= tol; };
            let n = 0;
            if (q("bgAll").checked) { for (let i = 0; i < d.length; i += 4) if (near(i)) { d[i + 3] = 0; n++; } }
            else {
              const seen = new Uint8Array(W * Hh), st = [y * W + x];
              while (st.length) { const k = st.pop(); if (seen[k]) continue; seen[k] = 1; const i = k * 4; if (!near(i)) continue; d[i + 3] = 0; n++;
                const px = k % W, py = (k / W) | 0; if (px > 0) st.push(k - 1); if (px < W - 1) st.push(k + 1); if (py > 0) st.push(k - W); if (py < Hh - 1) st.push(k + W); }
            }
            wg.putImageData(id, 0, 0); show(); q("bgN").textContent = n ? "Quitado. Toca más zonas del fondo o ajusta el parecido." : "";
            return;
          }
          snap(); painting = true; paint(e);
        };
        cv2.onpointermove = e => { if (painting) paint(e); };
        cv2.onpointerup = cv2.onpointercancel = () => { painting = false; };
      });
    if (r !== "ok") return;
    if (!src.orig) src.orig = orig;
    const c = document.createElement("canvas"); c.width = work.width; c.height = work.height; c.getContext("2d").drawImage(work, 0, 0);
    src.canvas = c; src.data = c.toDataURL("image/png");
    for (const ob of P.objects) for (const pp of ob.parts) if (pp.src === p.src) pp._pv = null;
    planCache.v = -1; commit(); renderPanel(); draw(); toast("Fondo quitado: esa zona no se grabará");
  }



  // --- prueba de material ---
  const lin = (a, b, n) => Array.from({ length: n }, (_, i) => n === 1 ? a : Math.round((a + (b - a) * i / (n - 1)) * 10) / 10);
  async function buildTest(o) {
    const t = o.test, sp = lin(t.s0, t.s1, t.sn), ps = Array.from({ length: t.pn }, (_, i) => Math.round(t.p0 + (t.p1 - t.p0) * (t.pn === 1 ? 0 : i / (t.pn - 1))));
    const cell = t.cell, gap = t.gap, lw = t.labels ? 16 : 0, th = t.labels ? 9 : 0;
    t.cells = [];
    sp.forEach((s, r) => ps.forEach((p, c) => {
      const x = lw + c * (cell + gap), y = th + r * (cell + gap);
      t.cells.push({ speed: s, passes: p, r, c, w: cell, h: cell, rect: [[x, y], [x + cell, y], [x + cell, y + cell], [x, y + cell], [x, y]] });
    }));
    const W = lw + ps.length * (cell + gap) - gap, H = th + sp.length * (cell + gap) - gap;
    t.labelPaths = [];
    if (t.labels) {
      const put = async (txt, cx, cy, h, alignRight) => {
        const r = await KT.build({ text: txt, font: "sans", size: h, align: "left" });
        const dx = alignRight ? cx - r.w0 : cx - r.w0 / 2, dy = cy - r.h0 / 2;
        for (const p of r.paths) t.labelPaths.push(p.map(q => [q[0] + dx, q[1] + dy]));
      };
      for (let r = 0; r < sp.length; r++) await put(String(sp[r]), lw - 2, th + r * (cell + gap) + cell / 2, 2.6, true);
      for (let c = 0; c < ps.length; c++) await put("×" + ps[c], lw + c * (cell + gap) + cell / 2, th / 2, 2.6, false);
    }
    o.w0 = W; o.h0 = H; o.w = W; o.h = H; o.lock = true; // la prueba va siempre a tamaño real
  }
  async function testDialog(existing) {
    const t = existing ? existing.test : Object.assign({ kind: "raster", s0: 60, s1: 300, sn: 5, p0: 1, p1: 3, pn: 3, cell: 8, gap: 2, step: 4, labels: true, labelSpeed: 40 }, LS.get("testDefaults", {}));
    const body = `
      <p class="muted" style="margin:0;font-size:14px">Una cuadrícula en la que cada cuadro se graba con una velocidad (filas) y unas pasadas (columnas). La potencia la pones con la rueda del K40 y es la misma para todos.</p>
      <div class="seg" id="tKind">${[["raster", "Grabado relleno"], ["line", "Grabado de línea"], ["cut", "Corte"]].map(k => `<button data-k="${k[0]}" class="${t.kind === k[0] ? "on" : ""}">${k[1]}</button>`).join("")}</div>
      <div class="g3"><label class="f"><span>Velocidad desde</span><input id="tS0" type="number" inputmode="decimal" value="${t.s0}"></label><label class="f"><span>hasta (mm/s)</span><input id="tS1" type="number" inputmode="decimal" value="${t.s1}"></label><label class="f"><span>Filas</span><input id="tSn" type="number" min="1" max="10" value="${t.sn}"></label></div>
      <div class="g3"><label class="f"><span>Pasadas desde</span><input id="tP0" type="number" min="1" max="10" value="${t.p0}"></label><label class="f"><span>hasta</span><input id="tP1" type="number" min="1" max="10" value="${t.p1}"></label><label class="f"><span>Columnas</span><input id="tPn" type="number" min="1" max="10" value="${t.pn}"></label></div>
      <div class="g3"><label class="f"><span>Cuadro (mm)</span><input id="tCell" type="number" min="3" max="40" value="${t.cell}"></label><label class="f"><span>Separación (mm)</span><input id="tGap" type="number" min="0.5" max="20" step="0.5" value="${t.gap}"></label>
        <label class="f"><span>Líneas (relleno)</span><select id="tStep">${[[2, "0,05 mm muy fino"], [3, "0,076 mm fino"], [4, "0,10 mm normal"], [6, "0,15 mm"], [10, "0,25 mm rápido"]].map(o => `<option value="${o[0]}" ${t.step == o[0] ? "selected" : ""}>${o[1]}</option>`).join("")}</select></label></div>
      <label class="chk"><input type="checkbox" id="tLab" ${t.labels ? "checked" : ""}> Grabar los números de velocidad y pasadas</label>
      <label class="f"><span>Velocidad de los números (mm/s)</span><input id="tLabS" type="number" value="${t.labelSpeed}"></label>
      <div class="warnbox" id="tInfo"></div>`;
    const read = () => ({ kind: document.querySelector("#tKind .on").dataset.k, s0: +$("tS0").value, s1: +$("tS1").value, sn: clamp(+$("tSn").value | 0, 1, 10), p0: clamp(+$("tP0").value | 0, 1, 10), p1: clamp(+$("tP1").value | 0, 1, 10), pn: clamp(+$("tPn").value | 0, 1, 10), cell: clamp(+$("tCell").value, 3, 40), gap: clamp(+$("tGap").value, 0.5, 20), step: +$("tStep").value, labels: $("tLab").checked, labelSpeed: clamp(+$("tLabS").value || 40, 1, 200) });
    const info = () => {
      const v = read(), lim = v.kind === "raster" ? [5, 500] : [0.5, 200];
      const n = v.sn * v.pn, W = (v.labels ? 16 : 0) + v.pn * (v.cell + v.gap) - v.gap, H = (v.labels ? 9 : 0) + v.sn * (v.cell + v.gap) - v.gap;
      $("tInfo").textContent = `${n} cuadros · ocupa ${r1(W)} × ${r1(H)} mm · velocidades permitidas para este tipo: ${lim[0]}–${lim[1]} mm/s`;
    };
    const res = await dialog(existing ? "Editar prueba de material" : "Prueba de material", body,
      [{ label: "Cancelar", value: null }, { label: existing ? "Aplicar" : "Poner en la mesa", cls: "primary", value: () => read() }],
      b => { b.querySelectorAll("#tKind button").forEach(x => x.onclick = () => { b.querySelectorAll("#tKind button").forEach(y => y.classList.remove("on")); x.classList.add("on"); info(); }); b.querySelectorAll("input,select").forEach(i => i.oninput = info); info(); });
    if (!res) return;
    const lim = res.kind === "raster" ? [5, 500] : [0.5, 200];
    res.s0 = clamp(res.s0, lim[0], lim[1]); res.s1 = clamp(res.s1, lim[0], lim[1]);
    LS.set("testDefaults", res);
    let o = existing;
    if (!o) { o = baseObj("test", "Prueba de material", 1, 1); o.parts = []; }
    o.test = Object.assign({}, res);
    const keepXY = existing ? [o.x, o.y] : null;
    await buildTest(o);
    if (keepXY) { o.x = keepXY[0]; o.y = keepXY[1]; o._prev = null; commit(); renderPanel(); draw(); }
    else placeNew(o);
  }

  // ======================================================== mesa (lienzo) ====
  const cv = $("cv"), ctx = cv.getContext("2d");
  let view = { s: 2, ox: 40, oy: 40 }, dpr = 1, fitted = false;
  function resize() {
    sizeStage();
    const r = cv.getBoundingClientRect(); dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
    if (!userView && fitted) fit(); else draw();
  }
  // La mesa ocupa todo su hueco: solo deja sitio a las reglas (arriba e izquierda) y un borde fino.
  let userView = false;   // si el usuario ha hecho zoom o ha movido la vista, no se reajusta sola
  const M = { l: 30, t: 22, r: 18, b: 10 };
  function fit() {
    const r = cv.getBoundingClientRect(); userView = false;
    view.s = Math.max(0.2, Math.min((r.width - M.l - M.r) / bedW(), (r.height - M.t - M.b) / bedH()));
    view.ox = M.l + (r.width - M.l - M.r - bedW() * view.s) / 2; view.oy = M.t + (r.height - M.t - M.b - bedH() * view.s) / 2; draw();
  }
  // En vertical, el hueco de la mesa se ajusta a su forma y el panel de abajo se queda con el resto.
  function sizeStage() {
    const w = $("stage").getBoundingClientRect().width;
    document.documentElement.style.setProperty("--stageH", Math.round((w - M.l - M.r) * bedH() / bedW() + M.t + M.b) + "px");
  }
  // ---- separador arrastrable entre la mesa y el panel de opciones ----
  const portrait = () => innerWidth < 900;
  function applySplit() {
    const st = document.documentElement.style, v = LS.get("splitV", null), h = LS.get("splitH", null);
    if (v) st.setProperty("--stageRow", Math.round(clamp(v, innerHeight * 0.2, innerHeight * 0.82)) + "px"); else st.removeProperty("--stageRow");
    if (h) st.setProperty("--panelW", Math.round(clamp(h, 280, innerWidth * 0.6)) + "px"); else st.removeProperty("--panelW");
  }
  (function () {
    const sp = $("split"); let drag = null, lastTap = 0;
    sp.addEventListener("pointerdown", e => {
      e.preventDefault(); sp.setPointerCapture(e.pointerId);
      const now = Date.now();
      if (now - lastTap < 350) { LS.set(portrait() ? "splitV" : "splitH", null); applySplit(); resize(); userView = false; fit(); toast("Tamaño normal"); lastTap = 0; return; }
      lastTap = now;
      drag = { y: e.clientY, x: e.clientX, h0: $("stage").getBoundingClientRect().height, w0: $("panel").getBoundingClientRect().width };
      sp.classList.add("drag"); document.body.classList.add("resizing"); $("panel").classList.remove("min");
    });
    sp.addEventListener("pointermove", e => {
      if (!drag) return;
      if (portrait()) LS.set("splitV", drag.h0 + (e.clientY - drag.y));
      else LS.set("splitH", drag.w0 - (e.clientX - drag.x));
      applySplit(); resize(); if (!userView) fit();
    });
    const end = () => { if (!drag) return; drag = null; sp.classList.remove("drag"); document.body.classList.remove("resizing"); resize(); if (!userView) fit(); };
    sp.addEventListener("pointerup", end); sp.addEventListener("pointercancel", end);
    addEventListener("resize", applySplit);
    applySplit();
  })();
  function fitIfFirst() { if (!fitted) { fitted = true; fit(); } }
  const toWorld = (x, y) => [(x - view.ox) / view.s, (y - view.oy) / view.s];
  const toScr = (x, y) => [view.ox + x * view.s, view.oy + y * view.s];
  function viewCenter() { const r = cv.getBoundingClientRect(); const c = toWorld(r.width / 2, r.height / 2); return [clamp(c[0], 0, bedW()), clamp(c[1], 0, bedH())]; }
  function zoomAt(f, sx, sy) { const [wx, wy] = toWorld(sx, sy); view.s = clamp(view.s * f, 0.15, 80); userView = true; view.ox = sx - wx * view.s; view.oy = sy - wy * view.s; draw(); }

  let raf = 0;
  function draw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); }
  const PREV_PX = 6; // píxeles por mm de las vistas previas de imagen
  // Vista previa de la foto tal y como se tramará: a la resolución real del grabado (0,1 mm), en positivo
  // (puntos quemados oscuros sobre el material claro), para que se vea como quedará.
  function imgPreview(o, part, color, real) {
    const sc = o.w / o.w0, key = part.src + JSON.stringify(part.img) + color + o.w0 + "x" + o.h0 + "|" + r1(sc) + (real ? "r" : "");
    part._pv = part._pv || {};
    if (part._pv.key !== key && part._pv.c && gest && gest.kind === "scale") return part._pv.c;   // mientras se estira, no se recalcula
    if (part._pv.key !== key) {
      const s = SRC[part.src]; if (!s) return null;
      const px = 10 * sc;   // 10 px por mm del grabado real
      part._pv = { key, c: KR.previewCanvas(s.canvas, part.img, o.w0, o.h0, KR.hexToRgb(real ? BURN : "#2b1d12"), px, real ? null : [236, 226, 208]) };
    }
    return part._pv.c;
  }
  const BURN = "#3b2312";
  function drawObjects(g, s, thumb) {
    for (const o of P.objects) {
      if (o.hidden) continue;
      const M = KG.matrix(o);
      g.save(); g.transform(M.a, M.b, M.c, M.d, M.e, M.f);
      const sc = Math.sqrt(Math.abs(M.a * M.d - M.b * M.c)) || 1, lw = (thumb ? 0.8 : 1.6) / (s * sc);
      if (o.type === "test") {
        const t = o.test, col = t.kind === "cut" ? "#ff3b30" : t.kind === "line" ? "#3d7bff" : "#e8e2d6";
        const sp = t.cells.map(c => c.speed), mn = Math.min(...sp), mx = Math.max(...sp);
        for (const c of t.cells) {
          const k = mx === mn ? 0.6 : 0.25 + 0.65 * (1 - (c.speed - mn) / (mx - mn)) * (0.6 + 0.4 * c.passes / 10);
          g.beginPath(); g.rect(c.rect[0][0], c.rect[0][1], c.w, c.h);
          if (t.kind === "raster") { g.globalAlpha = k; g.fillStyle = col; g.fill(); g.globalAlpha = 1; }
          g.strokeStyle = col; g.lineWidth = lw; g.stroke();
        }
        g.beginPath(); for (const p of t.labelPaths || []) { g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); }
        g.strokeStyle = "#3d7bff"; g.lineWidth = lw; g.stroke();
        g.restore(); continue;
      }
      const real = realView && !thumb;
      for (const part of o.parts) {
        const L = layerById(part.layer); if (!L) continue;
        if (real && !L.on) continue;
        g.globalAlpha = L.on ? 1 : 0.28;
        if (part.kind === "img") {
          const c = imgPreview(o, part, L.color, real);
          if (c) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; if (real) g.globalAlpha = 0.9; else g.globalAlpha *= L.on ? 1 : 0.5; g.drawImage(c, 0, 0, o.w0, o.h0); }
        } else {
          g.beginPath();
          for (const p of part.paths) { g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); if (L.mode === "raster") g.closePath(); }
          if (L.mode === "raster") { g.fillStyle = real ? BURN : L.color; g.globalAlpha *= real ? 0.86 : 0.9; g.fill("evenodd"); if (!real) { g.strokeStyle = "#2b1d12"; g.globalAlpha = L.on ? .85 : .25; g.lineWidth = lw * .7; g.lineJoin = "round"; g.stroke(); } }
          else if (real) { g.strokeStyle = L.mode === "cut" ? "#1b1009" : BURN; g.globalAlpha = L.mode === "cut" ? 0.95 : 0.8; g.lineWidth = Math.max((L.mode === "cut" ? 0.3 : 0.22) / sc, (L.mode === "cut" ? 1.3 : 1) / (s * sc)); g.lineJoin = "round"; g.stroke(); }
          else { g.strokeStyle = L.color; g.lineWidth = lw; g.lineJoin = "round"; g.stroke(); }
        }
        g.globalAlpha = 1;
      }
      g.restore();
    }
  }
  let guides = [], planCache = { v: -1, data: null };
  function plan() {
    if (planCache.v === version + ":" + lastBed) return planCache.data;
    const data = []; let pos = [0, 0];
    for (const L of P.layers) {
      if (!L.on || L.mode === "raster") continue;
      const paths = KJ.vectorPaths(P, L, null, pos); if (!paths.length) continue;
      data.push({ L, paths, start: pos }); pos = paths[paths.length - 1][paths[paths.length - 1].length - 1];
    }
    planCache = { v: version + ":" + lastBed, data }; return data;
  }
  function paint() {
    const W = cv.width / dpr, H = cv.height / dpr; const g = ctx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const s = view.s, bw = bedW(), bh = bedH();
    // mesa
    g.save(); g.translate(view.ox, view.oy); g.scale(s, s);
    g.fillStyle = "#221e19"; g.fillRect(0, 0, bw, bh);
    if (realView && !BG) { g.imageSmoothingEnabled = true; g.drawImage(KX.wood(), 0, 0, bw, bh); }
    if (BG) { g.imageSmoothingEnabled = true; g.globalAlpha = BG.op; g.drawImage(BG.canvas, 0, 0, bw, bh); g.globalAlpha = 1; }
    const minor = s > 6 ? 1 : s > 2.2 ? 5 : 10;
    if (!realView) {
    g.beginPath();
    for (let x = 0; x <= bw + 1e-6; x += minor) { g.moveTo(x, 0); g.lineTo(x, bh); }
    for (let y = 0; y <= bh + 1e-6; y += minor) { g.moveTo(0, y); g.lineTo(bw, y); }
    g.strokeStyle = "rgba(255,255,255,.045)"; g.lineWidth = 1 / s; g.stroke();
    g.beginPath();
    for (let x = 0; x <= bw + 1e-6; x += 50) { g.moveTo(x, 0); g.lineTo(x, bh); }
    for (let y = 0; y <= bh + 1e-6; y += 50) { g.moveTo(0, y); g.lineTo(bw, y); }
    g.strokeStyle = "rgba(255,255,255,.10)"; g.stroke();
    }
    g.strokeStyle = "#4a4237"; g.lineWidth = 1.5 / s; g.strokeRect(0, 0, bw, bh);
    drawObjects(g, s, false);
    // recorrido
    if (showPath) {
      const pl = plan(); let n = 0;
      for (const { L, paths, start } of pl) {
        let cur = start;
        for (const p of paths) {
          g.beginPath(); g.moveTo(cur[0], cur[1]); g.lineTo(p[0][0], p[0][1]); g.setLineDash([3 / s, 3 / s]); g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 1 / s; g.stroke(); g.setLineDash([]);
          g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.strokeStyle = L.color; g.lineWidth = 2.4 / s; g.stroke();
          n++; if (L.mode === "cut" && s > 1.2) { g.fillStyle = "#fff"; g.font = `${11 / s}px system-ui`; g.fillText(String(n), p[0][0] + 2 / s, p[0][1] - 2 / s); }
          cur = p[p.length - 1];
        }
      }
    }
    // guías de alineación
    if (guides.length) { g.beginPath(); for (const gd of guides) { if (gd[0] === "x") { g.moveTo(gd[1], -10); g.lineTo(gd[1], bh + 10); } else { g.moveTo(-10, gd[1]); g.lineTo(bw + 10, gd[1]); } } g.strokeStyle = "#ff7a1a"; g.setLineDash([4 / s, 3 / s]); g.lineWidth = 1 / s; g.stroke(); g.setLineDash([]); }
    // zona del trabajo en curso
    if (running && running.box) { const b = running.box; g.strokeStyle = "#ff7a1a"; g.lineWidth = 2 / s; g.setLineDash([6 / s, 4 / s]); g.strokeRect(b.x, b.y, b.w, b.h); g.setLineDash([]); }
    g.restore();
    drawNodes(g);
    // reglas (cada 50 mm)
    g.fillStyle = "#6e665b"; g.font = "11px system-ui"; g.textAlign = "center";
    for (let x = 0; x <= bw; x += 50) { const [sx] = toScr(x, 0); g.fillText(String(x), sx, view.oy - 8); }
    g.textAlign = "right"; for (let y = 50; y <= bh; y += 50) { const [, sy] = toScr(0, y); g.fillText(String(y), view.ox - 6, sy + 4); }
    g.textAlign = "left";
    // origen
    const [hx, hy] = toScr(0, 0); g.fillStyle = "#6e665b"; g.beginPath(); g.arc(hx, hy, 4, 0, 7); g.fill();
    // selección
    const o = selObj();
    if (o) {
      const cs = KG.corners(o).map(p => toScr(p[0], p[1]));
      g.beginPath(); g.moveTo(cs[0][0], cs[0][1]); for (let i = 1; i < 4; i++) g.lineTo(cs[i][0], cs[i][1]); g.closePath();
      g.strokeStyle = "#ff7a1a"; g.lineWidth = 1.5; g.setLineDash([6, 4]); g.stroke(); g.setLineDash([]);
      const rh = rotHandle(o); g.beginPath(); g.moveTo((cs[0][0] + cs[1][0]) / 2, (cs[0][1] + cs[1][1]) / 2); g.lineTo(rh[0], rh[1]); g.strokeStyle = "#ff7a1a"; g.lineWidth = 1.5; g.stroke();
      if (o.type !== "test" && !o.fixed) for (const c of cs) { g.beginPath(); g.arc(c[0], c[1], 9, 0, 7); g.fillStyle = "#14120f"; g.fill(); g.lineWidth = 2.5; g.strokeStyle = "#ff7a1a"; g.stroke(); }
      g.beginPath(); g.arc(rh[0], rh[1], 13, 0, 7); g.fillStyle = "#ff7a1a"; g.fill();
      g.strokeStyle = "#1d0e02"; g.lineWidth = 2; g.beginPath(); g.arc(rh[0], rh[1], 6, -2.4, 1.6); g.stroke();
      // medidas
      const bb = KG.objBox(o), [bx, by] = toScr(bb.x + bb.w / 2, bb.y + bb.h), label = `${r1(o.w)} × ${r1(o.h)} mm` + (o.rot ? ` · ${r1(o.rot)}°` : "") + (o.fixed ? " · bloqueado" : "");
      g.font = "600 12px system-ui"; const tw = g.measureText(label).width + 16;
      g.fillStyle = "rgba(20,18,15,.9)"; roundRect(g, bx - tw / 2, by + 10, tw, 24, 12); g.fill(); g.fillStyle = "#f2ece1"; g.textAlign = "center"; g.fillText(label, bx, by + 26); g.textAlign = "left";
    }
    // puntos guardados (soportes fijos)
    for (const q of savedPts()) {
      const [px, py] = toScr(q.x, q.y); g.strokeStyle = "#5ac8fa"; g.fillStyle = "#5ac8fa"; g.lineWidth = 1.4;
      if (snapPt && snapPt.q.id === q.id) { g.beginPath(); g.arc(px, py, 14, 0, 7); g.stroke(); }
      g.beginPath(); g.moveTo(px - 7, py); g.lineTo(px + 7, py); g.moveTo(px, py - 7); g.lineTo(px, py + 7); g.stroke();
      g.beginPath(); g.arc(px, py, 3, 0, 7); g.fill();
      g.font = "600 11px system-ui"; g.fillText(q.name, px + 7, py - 6);
    }
    // cabezal
    if (S.state !== "disconnected" && !S.lost) {
      const [px, py] = toScr(S.x_mm, S.y_mm); g.strokeStyle = "#ff7a1a"; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(px - 12, py); g.lineTo(px + 12, py); g.moveTo(px, py - 12); g.lineTo(px, py + 12); g.stroke();
      g.beginPath(); g.arc(px, py, 5, 0, 7); g.stroke();
    }
    $("hint").style.display = P.objects.length || hintClosed ? "none" : "";
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function rotHandle(o) {
    const cs = KG.corners(o).map(p => toScr(p[0], p[1])), mx = (cs[0][0] + cs[1][0]) / 2, my = (cs[0][1] + cs[1][1]) / 2;
    const cx = (cs[0][0] + cs[2][0]) / 2, cy = (cs[0][1] + cs[2][1]) / 2, d = Math.hypot(mx - cx, my - cy) || 1;
    return [mx + (mx - cx) / d * 34, my + (my - cy) / d * 34];
  }

  // ======================================================== tocar y arrastrar ====
  const pts = new Map(); let gest = null;
  function hitObject(sx, sy) {
    const w = toWorld(sx, sy), tol = 10 / view.s;
    for (let i = P.objects.length - 1; i >= 0; i--) {
      const o = P.objects[i]; if (o.hidden) continue;
      const inv = KG.invert(KG.matrix(o)), l = KG.apply(inv, w), kx = o.w / o.w0, ky = o.h / o.h0;
      if (l[0] >= -tol / kx && l[0] <= o.w0 + tol / kx && l[1] >= -tol / ky && l[1] <= o.h0 + tol / ky) return o;
    }
    return null;
  }
  function hitHandle(sx, sy) {
    const o = selObj(); if (!o || nodeEdit) return null;
    const rh = rotHandle(o); if (Math.hypot(sx - rh[0], sy - rh[1]) < 24) return { kind: "rot" };
    if (o.type === "test" || o.type === "box" || o.type === "marks" || o.fixed) return null; // prueba, caja y tamaños bloqueados no se estiran
    const cs = KG.corners(o).map(p => toScr(p[0], p[1]));
    for (let i = 0; i < 4; i++) if (Math.hypot(sx - cs[i][0], sy - cs[i][1]) < 24) return { kind: "corner", i };
    return null;
  }
  function local(e) { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  let lastTap = 0, lastTapP = [0, 0];
  window.__k40 = { project: () => P, toScr: (x, y) => toScr(x, y), matrix: o => KG.matrix(o) };   // para pruebas
  cv.addEventListener("pointerdown", e => {
    cv.setPointerCapture(e.pointerId); const p = local(e); pts.set(e.pointerId, p);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()]; gest = { kind: "pinch", d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], v: Object.assign({}, view), changed: gest && gest.changed };
      return;
    }
    if (pts.size > 2) return;
    if (nodeTarget()) {
      const nh = nodeHit(p[0], p[1]), now = Date.now();
      if (nh) { nodeEdit.sel = nh; gest = { kind: "node", pi: nh[0], i: nh[1], start: p, moved: false }; renderPanel(); draw(); lastTap = 0; return; }
      if (now - lastTap < 350 && Math.hypot(p[0] - lastTapP[0], p[1] - lastTapP[1]) < 24) {
        const sh = nodeSegHit(p[0], p[1]);
        if (sh) { const T = nodeTarget(); T.paths[sh[0]].splice(sh[1], 0, sh[2]); nodeEdit.sel = [sh[0], sh[1]]; nodeCommit(); renderPanel(); draw(); lastTap = 0; return; }
      }
      lastTap = now; lastTapP = p;
      gest = { kind: "pan", start: p, ox: view.ox, oy: view.oy, moved: false, keepSel: true }; return;
    }
    const h = hitHandle(p[0], p[1]), o = selObj();
    if (h && o) {
      if (h.kind === "rot") gest = { kind: "rot", o, start: p };
      else {
        const sg = [[-1, -1], [1, -1], [1, 1], [-1, 1]][h.i], opp = KG.corners(o)[(h.i + 2) % 4];
        gest = { kind: "scale", o, sg, anchor: opp, ow: o.w, oh: o.h, start: p };
      }
      return;
    }
    const hit = hitObject(p[0], p[1]);
    if (hit) {
      const prevSel = sel; sel = hit.id; if (prevSel !== sel) { renderPanel(); }
      gest = { kind: "move", o: hit, start: p, ox: hit.x, oy: hit.y, moved: false };
    } else gest = { kind: "pan", start: p, ox: view.ox, oy: view.oy, moved: false };
    draw();
  });
  cv.addEventListener("pointermove", e => {
    const p = local(e);
    if (!pts.has(e.pointerId)) { const w = toWorld(p[0], p[1]); $("coords").textContent = (w[0] >= 0 && w[1] >= 0 && w[0] <= bedW() && w[1] <= bedH()) ? `${r1(w[0])} , ${r1(w[1])} mm` : ""; return; }
    pts.set(e.pointerId, p); if (!gest) return;
    if (gest.kind === "pinch" && pts.size >= 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const f = d / gest.d, s = clamp(gest.v.s * f, 0.15, 80), wx = (gest.m[0] - gest.v.ox) / gest.v.s, wy = (gest.m[1] - gest.v.oy) / gest.v.s;
      view.s = s; userView = true; view.ox = m[0] - wx * s; view.oy = m[1] - wy * s; draw(); return;
    }
    const dx = p[0] - gest.start[0], dy = p[1] - gest.start[1];
    if (Math.hypot(dx, dy) > 4) gest.moved = true;
    if (gest.kind === "node") { const T = nodeTarget(); if (T) { const q = KG.apply(KG.invert(KG.matrix(T.o)), toWorld(p[0], p[1])); nodeSet(gest.pi, gest.i, q); planCache.v = -1; draw(); } return; }
    if (gest.kind === "pan") { userView = true; view.ox = gest.ox + dx; view.oy = gest.oy + dy; draw(); }
    else if (gest.kind === "move" && gest.moved) {
      const o = gest.o; o.x = gest.ox + dx / view.s; o.y = gest.oy + dy / view.s;
      snapMove(o); planCache.v = -1; draw(); updObjFields();
    } else if (gest.kind === "rot") {
      const o = gest.o, c = toScr(o.x + o.w / 2, o.y + o.h / 2); let a = Math.atan2(p[1] - c[1], p[0] - c[0]) * 180 / Math.PI + 90;
      a = ((a + 540) % 360) - 180; const sn = Math.round(a / 15) * 15; if (Math.abs(a - sn) < 3) a = sn;
      o.rot = r1(a); planCache.v = -1; draw(); updObjFields();
    } else if (gest.kind === "scale") {
      const o = gest.o, w = toWorld(p[0], p[1]), A = gest.anchor, r = o.rot * Math.PI / 180, u = [Math.cos(r), Math.sin(r)], v = [-Math.sin(r), Math.cos(r)];
      const d = [w[0] - A[0], w[1] - A[1]], du = (d[0] * u[0] + d[1] * u[1]) * gest.sg[0] * (o.flipX ? 1 : 1), dv = (d[0] * v[0] + d[1] * v[1]) * gest.sg[1];
      let nw, nh;
      if (o.lock) { const k = Math.max(0.01, (du * gest.ow + dv * gest.oh) / (gest.ow * gest.ow + gest.oh * gest.oh)); nw = gest.ow * k; nh = gest.oh * k; }
      else { nw = Math.max(1, du); nh = Math.max(1, dv); }
      nw = Math.max(1, nw); nh = Math.max(1, nh);
      const cx = A[0] + u[0] * gest.sg[0] * nw / 2 + v[0] * gest.sg[1] * nh / 2, cy = A[1] + u[1] * gest.sg[0] * nw / 2 + v[1] * gest.sg[1] * nh / 2;
      o.w = nw; o.h = nh; o.x = cx - nw / 2; o.y = cy - nh / 2; planCache.v = -1; draw(); updObjFields();
    }
  });
  function endPointer(e) {
    pts.delete(e.pointerId);
    if (!gest) return;
    if (gest.kind === "move" && snapPt && !pts.size) { toast(`En «${snapPt.q.name}» (${ANCHORS[snapPt.i].toLowerCase()})`); snapPt = null; }
    if (gest.kind === "pinch") { if (pts.size === 0) gest = null; else { const p = [...pts.values()][0]; gest = { kind: "pan", start: p, ox: view.ox, oy: view.oy, moved: true }; } return; }
    if (pts.size) return;
    const g = gest; gest = null; guides = [];
    if (g.kind === "node") { if (g.moved) nodeCommit(); draw(); return; }
    if (g.kind === "pan" && !g.moved && !g.keepSel) { if (sel) { sel = null; nodeEdit = null; renderPanel(); } }
    if (g.kind === "scale" && g.o.type === "shape") { rebuildShape(g.o); }
    if (g.kind === "scale" && g.o.type === "tpl") { rebuildTpl(g.o).then(() => { planCache.v = -1; commit(); renderPanel(); draw(); }); }
    if (g.kind === "scale" && g.o.type === "qr") { g.o.qr.size = Math.max(g.o.w, g.o.h); rebuildQR(g.o); }
    if (g.kind === "scale" && g.o.type === "text") { /* el alto de letra se recalcula en el panel */ }
    if ((g.kind === "move" && g.moved) || g.kind === "rot" || g.kind === "scale") { commit(); renderPanel(); }
    draw();
  }
  cv.addEventListener("pointerup", endPointer); cv.addEventListener("pointercancel", endPointer);
  cv.addEventListener("wheel", e => { e.preventDefault(); const p = local(e); zoomAt(Math.exp(-e.deltaY * 0.0015), p[0], p[1]); }, { passive: false });
  cv.addEventListener("pointerleave", () => { $("coords").textContent = ""; });
  cv.addEventListener("dblclick", () => { const o = selObj(); if (o && o.type === "text") { setTab("obj"); setTimeout(() => $("txtIn") && $("txtIn").focus(), 50); } });
  function snapMove(o) {
    guides = []; const bb = KG.objBox(o), tol = 8 / view.s, W = bedW(), H = bedH();
    const cand = [[bb.x, 0, "x", 0], [bb.x + bb.w / 2, W / 2, "x", W / 2], [bb.x + bb.w, W, "x", W], [bb.y, 0, "y", 0], [bb.y + bb.h / 2, H / 2, "y", H / 2], [bb.y + bb.h, H, "y", H]];
    let sx = null, sy = null;
    for (const [v, t, ax, gl] of cand) { if (Math.abs(v - t) < tol) { if (ax === "x" && sx === null) { sx = t - v; guides.push(["x", gl]); } if (ax === "y" && sy === null) { sy = t - v; guides.push(["y", gl]); } } }
    // imán a los soportes guardados: cualquier esquina, centro de lado o el centro del diseño se pega al punto
    snapPt = null;
    const ptol = 14 / view.s; let best = null;
    for (const q of savedPts()) for (let i = 0; i < 9; i++) {
      const ax = bb.x + bb.w * (i % 3) / 2, ay = bb.y + bb.h * Math.floor(i / 3) / 2, d = Math.hypot(ax - q.x, ay - q.y);
      if (d < ptol && (!best || d < best.d)) best = { d, dx: q.x - ax, dy: q.y - ay, q, i };
    }
    if (best) { o.x += best.dx; o.y += best.dy; guides = []; snapPt = best; return; }
    if (sx !== null) o.x += sx; if (sy !== null) o.y += sy;
  }
  let snapPt = null;

  // ======================================================== panel ====
  function setTab(t) { tab = t; document.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === t)); $("panel").classList.remove("min"); renderPanel(); }
  document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => { if (b.dataset.tab === tab && innerWidth < 900) { $("panel").classList.toggle("min"); return; } setTab(b.dataset.tab); });
  const num = (id, label, val, attrs) => `<label class="f"><span>${label}</span><input id="${id}" type="number" inputmode="decimal" value="${val}" ${attrs || ""}></label>`;
  const stepper = (id, val, min, max, st) => `<div class="stepper"><button data-dec="${id}">−</button><input id="${id}" type="number" inputmode="decimal" value="${val}" min="${min}" max="${max}" step="${st || 1}"><button data-inc="${id}">+</button></div>`;
  function bindSteppers(root) {
    root.querySelectorAll("[data-dec],[data-inc]").forEach(b => b.onclick = () => {
      const i = $(b.dataset.dec || b.dataset.inc), st = +i.step || 1, v = (+i.value || 0) + (b.dataset.dec ? -st : st);
      i.value = r2(clamp(v, +i.min, +i.max)); i.dispatchEvent(new Event("input")); i.dispatchEvent(new Event("change"));
    });
  }
  function renderPanel() {
    const b = $("pbody");
    if (tab === "obj") b.innerHTML = objPanel();
    else if (tab === "layers") b.innerHTML = layersPanel();
    else b.innerHTML = machinePanel();
    bindSteppers(b);
    if (tab === "obj") bindObj(); else if (tab === "layers") bindLayers(); else bindMachine();
    b.querySelectorAll("details[data-det]").forEach(d => d.addEventListener("toggle", () => LS.set(d.dataset.det, d.open)));
    document.querySelector('.tabs [data-tab="layers"]').innerHTML = `Capas <span class="n">${P.layers.filter(l => l.on).length}</span>`;
  }
  // ---- Diseño (objeto seleccionado) ----
  function layerSelect(id, part, o) {
    const allowed = P.layers.filter(L => part.kind === "img" ? L.mode === "raster" : true);
    return `<select id="${id}">${allowed.map(L => `<option value="${L.id}" ${L.id === part.layer ? "selected" : ""}>${esc(L.name)} · ${MODES[L.mode]}</option>`).join("")}</select>`;
  }
  // sección plegable que recuerda si estaba abierta
  const fold = (key, title, body, def) => `<details class="card mdet" data-det="${key}" ${LS.get(key, !!def) ? "open" : ""}><summary><h4>${title}</h4></summary>${body}</details>`;
  function objPanel() {
    const o = selObj();
    if (!o) {
      const list = P.objects.slice().reverse().map(x => `<button class="ghost" data-pick="${x.id}" style="justify-content:flex-start;width:100%"><span class="sw" style="background:${(layerById((x.parts[0] || {}).layer) || {}).color || "#888"}"></span>${esc(x.name)}<span class="muted" style="margin-left:auto;font-size:12px">${x.fixed ? "bloqueado · " : ""}${r1(x.w)}×${r1(x.h)}</span></button>`).join("");
      return `<div class="empty">Toca un diseño en la mesa para moverlo, girarlo o cambiar su tamaño.</div>
        ${P.objects.length ? `<div class="card"><h4>En la mesa (${P.objects.length})</h4>${list}<div class="row" style="margin-top:6px"><button class="grow" data-fixall="1">Bloquear el tamaño de todo</button><button class="grow" data-fixall="0">Desbloquear todo</button></div><div class="row" style="margin-top:6px"><button class="grow" data-group>Agrupar…</button><button class="grow" data-align>Alinear y repartir…</button></div><div class="row" style="margin-top:6px"><button class="grow" data-sim>Ver el láser trabajando</button><button class="grow primary" data-mock>Ver cómo queda</button></div><div class="row" style="margin-top:6px"><button class="grow" data-nest>Colocar piezas solo…</button><button class="grow" data-price>Calcular precio…</button></div>${LS.get("seriesLeft", null) ? `<button class="primary" style="width:100%;margin-top:6px" data-snext>Siguiente tanda de nombres (${LS.get("seriesLeft").list.length})</button>` : ""}<button style="width:100%;margin-top:6px" data-mineall>★ Guardar toda la mesa en Mis diseños…</button></div>` : ""}
        <div class="card"><h4>Añadir</h4><div class="g2"><button data-act="open">Archivo</button><button data-act="text">Texto</button><button data-act="shape">Forma</button><button data-act="test">Pruebas</button><button data-act="dis">Diseños</button></div></div>`;
    }
    const L0 = layerById((o.parts[0] || {}).layer);
    const editing = nodeEdit && nodeEdit.oid === o.id;
    let h = editing ? `<div class="card" style="border-color:#ff7a1a"><h4>Editando puntos</h4><p class="muted" style="margin:0;font-size:13px">Arrastra los cuadraditos. Toca dos veces sobre la línea para añadir un punto. Toca un punto y pulsa «Borrar punto» para quitarlo.</p>
      <div class="row"><button class="grow" data-o="nodedel" ${nodeEdit.sel ? "" : "disabled"}>Borrar punto</button><button class="grow primary" data-o="nodesoff">Terminar</button></div></div>` : "";
    let ed = "", secTools = "", secPos = "", secLaser = "";
    secPos += `<div class="card ocard">${`<div class="g4">${num("oX", "X", r1(o.x), 'step="0.5"')}${num("oY", "Y", r1(o.y), 'step="0.5"')}${num("oW", "Ancho", r1(o.w), 'step="0.5" min="1"')}${num("oH", "Alto", r1(o.h), 'step="0.5" min="1"')}</div>
      <div class="orot"><label class="f grow"><span>Giro (grados)</span><input id="oRot" type="number" inputmode="decimal" step="any" min="-360" max="360" value="${r1(o.rot)}"></label><button class="rot0" data-o="rot0" title="Dejar recto" ${o.rot ? "" : "disabled"}>0°</button>
        <label class="chk sm" title="Mantener proporción"><input type="checkbox" id="oLock" ${o.lock ? "checked" : ""}> Proporción</label></div>
      ${o.fixed ? `<p class="muted" style="margin:6px 0 0;font-size:13px">Tamaño bloqueado. Para cambiarlo, toca el candado de arriba.</p>` : ""}
      <div class="obtns"><button data-o="rotl" title="Girar a la izquierda">⟲ 90°</button><button data-o="rotr" title="Girar a la derecha">⟳ 90°</button><button class="${o.flipX ? "on" : ""}" data-o="flipx" title="Espejo horizontal">⇋</button><button class="${o.flipY ? "on" : ""}" data-o="flipy" title="Espejo vertical">⇵</button><button data-o="cx" title="Centrar en horizontal">↔</button><button data-o="cy" title="Centrar en vertical">↕</button><button data-o="corner" title="A la esquina">⌜</button></div>`}</div>`;
    if (o.type === "text") {
      const t = o.text, hl = r1(t.size * (o.h / o.h0));
      ed += `<div class="card"><h4>Texto</h4>
        <textarea id="txtIn" rows="2">${esc(t.text)}</textarea>
        <label class="f"><span>Letra</span><div class="row"><select id="txtFont" class="grow">${KT.options(t.font)}</select><button id="txtFontAll" title="Ver todas las letras con tu texto">Ver todas</button></div></label>
        <div class="g2"><label class="f"><span>Alto de las mayúsculas (mm)</span>${stepper("txtSize", hl, 1, 300, 1)}</label><label class="f"><span>Espacio entre letras</span>${stepper("txtSp", t.spacing || 0, -0.2, 1, 0.02)}</label></div>
        <label class="f"><span>Curva <b id="txtCuV">${!t.curve ? "recto" : (t.curve > 0 ? "arco arriba " : "arco abajo ") + Math.abs(t.curve) + " %"}</b></span><input id="txtCu" type="range" min="-100" max="100" step="1" value="${t.curve || 0}"></label>
        <p class="muted" style="margin:-4px 0 6px;font-size:12px">Para escribir alrededor de un posavasos o una medalla. 100 % es la vuelta entera; solo con una línea de texto.</p>
        <div class="seg" id="txtAl">${[["left", "Izquierda"], ["center", "Centro"], ["right", "Derecha"]].map(a => `<button data-al="${a[0]}" class="${t.align === a[0] ? "on" : ""}">${a[1]}</button>`).join("")}</div></div>`;
    }
    if (o.type === "shape") {
      const sh = o.shape;
      ed += `<div class="card"><h4>Forma</h4>${sh.kind === "round" ? `<label class="f"><span>Radio de esquina (mm)</span>${stepper("shR", sh.r, 0, 200, 0.5)}</label>` : ""}
        ${sh.kind === "polygon" || sh.kind === "star" ? `<label class="f"><span>${sh.kind === "star" ? "Puntas" : "Lados"}</span>${stepper("shN", sh.n, 3, 24, 1)}</label>` : ""}
        ${sh.kind === "star" ? `<label class="f"><span>Grosor de las puntas <b>${Math.round(sh.inner * 100)}%</b></span><input id="shI" type="range" min="15" max="85" value="${Math.round(sh.inner * 100)}"></label>` : ""}
        ${sh.kind === "rect" || sh.kind === "ellipse" || sh.kind === "heart" ? `<p class="muted" style="margin:0;font-size:13px">Cambia el tamaño con los puntos naranjas o con Ancho y Alto.</p>` : ""}</div>`;
    }
    if (o.type === "tpl") {
      const t = o.tpl, sel_ = (id, list, v) => `<select id="${id}">${list.map(x => `<option value="${x[0]}" ${v === x[0] ? "selected" : ""}>${x[1]}</option>`).join("")}</select>`;
      const isText = t.shape === "text";
      ed += `<div class="card"><h4>Texto</h4>
        <textarea id="tplTxt" rows="2" placeholder="Puedes escribir dos líneas">${esc(t.text)}</textarea>
        <label class="f"><span>Letra</span><div class="row"><select id="tplFont" class="grow">${KT.options(t.font)}</select><button id="tplFontAll" title="Ver todas las letras con tu texto">Ver todas</button></div></label>
        <div class="g2"><label class="f"><span>${isText ? "Alto de las mayúsculas (mm)" : "Alto máx. de mayúsculas (0 = lo que quepa)"}</span>${stepper("tplSize", r1(t.size || 0), 0, 200, 1)}</label>
        <label class="f"><span>Alineación</span>${sel_("tplAlign", [["left", "Izquierda"], ["center", "Centro"], ["right", "Derecha"]], t.align || "center")}</label></div></div>
      <details class="card mdet" data-det="detTplShape" ${LS.get("detTplShape", true) ? "open" : ""}><summary><h4>Forma, agujeros y marco</h4></summary>
        <label class="f"><span>Contorno</span>${sel_("tplShape", KX.SHAPES.filter(x => x[0] !== "custom" || t.custom), t.shape)}</label>
        ${t.shape === "round" ? `<label class="f"><span>Radio de las esquinas (mm)</span>${stepper("tplR", t.r, 0, 100, 0.5)}</label>` : ""}
        ${isText ? `<label class="f"><span>Tipo de borde</span>${sel_("tplCS", KX.CONTOURS, t.cstyle || "round")}</label><label class="f"><span>Distancia del borde al texto (mm)</span>${stepper("tplCD", t.contourD, 0.5, 20, 0.5)}</label><label class="chk"><input type="checkbox" id="tplJoin" ${t.join !== false ? "checked" : ""}> Una sola pieza (rellena los huecos entre letras)</label>` : ""}
        <div class="g2"><label class="f"><span>${isText ? "Anilla" : "Agujeros"}</span>${sel_("tplHoles", isText ? [["none", "Sin anilla"], ["left", "A la izquierda"], ["right", "A la derecha"], ["top", "Arriba"]] : KX.HOLES, t.holes)}</label>
        <label class="f"><span>Diámetro del agujero (mm)</span>${stepper("tplHD", t.holeD, 1.5, 20, 0.5)}</label></div>
        ${isText ? "" : `<label class="f"><span>Margen interior (mm)</span>${stepper("tplM", t.margin, 0, 30, 0.5)}</label>
        <label class="chk"><input type="checkbox" id="tplFrame" ${t.frame ? "checked" : ""}> Marco grabado por dentro del borde</label>
        ${t.frame ? `<label class="f"><span>Distancia del marco al borde (mm)</span>${stepper("tplFI", t.frameInset, 1, 30, 0.5)}</label>` : ""}
        <div class="g2"><label class="f"><span>Icono</span>${sel_("tplIcon", KX.ICONS, t.icon || "none")}</label><label class="f"><span>Posición del icono</span>${sel_("tplIconPos", [["left", "Izquierda"], ["right", "Derecha"], ["top", "Arriba"]], t.iconPos || "left")}</label></div>`}
        <p class="muted" style="margin:0;font-size:13px">${isText ? "El borde sigue la forma del texto. Cambia el tamaño con el alto de las mayúsculas." : "Cambia el tamaño con Ancho y Alto: los agujeros no se deforman y el texto se reajusta."}</p>
        <div class="row" style="flex-wrap:wrap">${isText ? "" : `<button class="grow" data-o="nodes">✎ Editar puntos del contorno</button>`}<button class="grow" data-o="explode">Separar en piezas</button></div></details>`;
    }
    if (o.type === "qr") {
      ed += `<div class="card"><h4>Código QR</h4><label class="f"><span>Texto o enlace</span><input id="qrTxt" value="${esc(o.qr.text)}"></label>
        <p class="muted" style="margin:0;font-size:13px">Cada cuadradito mide ${r1(o.qr.moduleMm || 0)} mm${o.qr.moduleMm < 0.8 ? ": <b>hazlo más grande</b> para que se lea bien" : ""}.</p></div>`;
    }
    if (o.type === "box") {
      const bx = o.box;
      ed += `<div class="card"><h4>Caja</h4><p style="margin:0">${bx.W} × ${bx.D} × ${bx.H} mm · material ${bx.T} mm${bx.lid ? " · con tapa" : ""}</p>
        <button data-o="boxedit">Cambiar medidas…</button></div>`;
    }
    if (o.type !== "test") {
      const hasPaths = o.parts.some(p => p.kind === "paths" && !p.contour);
      const tools = [];
      if (["text", "tpl", "qr"].includes(o.type)) tools.push(`<button class="grow" data-o="names">Nombres en serie…</button>`);
      if (o.type === "text") tools.push(`<button class="grow" data-o="standname">Nombre de pie (para cortar)…</button>`);
      const hasImg = o.parts.some(p => p.kind === "img");
      if ((hasPaths || hasImg) && !["tpl", "box", "qr", "marks"].includes(o.type)) tools.push(`<button class="grow" data-o="contour">${o.contour ? "Cambiar contorno…" : "Contorno de corte…"}</button>`);
      if (hasPaths && ["path", "shape", "svg", "dxf", "image"].includes(o.type) && !editing) tools.push(`<button class="grow" data-o="nodes">✎ Editar puntos</button>`);
      if (o.frameCfg) tools.unshift(`<button class="grow primary" data-o="frameedit">Cambiar marco…</button>`);
      if (o.patCfg) tools.unshift(`<button class="grow primary" data-o="patedit">Cambiar patrón…</button>`);
      tools.unshift(`<button class="grow" data-o="array">Repetir en filas…</button>`, `<button class="grow" data-o="mine">★ Guardar en Mis diseños…</button>`, `<button class="grow" data-o="nest">Colocar / llenar la plancha…</button>`, `<button class="grow" data-o="jig">Plantilla para piezas compradas…</button>`, `<button class="grow" data-o="price">Calcular precio…</button>`);
      const imgI = o.parts.findIndex(p => p.kind === "img");
      if (imgI >= 0) { tools.push(`<button class="grow" data-bg="${imgI}">✂ Quitar fondo…</button>`, `<button class="grow" data-trace="${imgI}">⬡ Vectorizar…</button>`, `<button class="grow" data-o="puzzle">Puzle sobre la foto…</button>`); }
      if (!["tpl", "text", "qr", "marks", "image"].includes(o.type) && (o.parts.length > 1 || hasPaths)) tools.unshift(`<button class="grow primary" data-o="split">Separar en piezas…</button>`);
      if (hasPaths && !["tpl", "box", "qr", "marks", "text"].includes(o.type)) tools.push(`<button class="grow" data-o="stand">Que se tenga de pie…</button>`);
      if (o.type === "tpl") tools.push(...(o.tpl.shape !== "text" ? [`<button class="grow" data-o="nodes">✎ Editar puntos del contorno</button>`] : []), `<button class="grow" data-o="explode">Separar en piezas</button>`);
      secTools = `<div class="card"><h4>Herramientas</h4><div class="obtns2">${tools.join("")}</div></div>`;
    }
    {
      const pl = savedPts();
      secPos += fold("detSup", `Llevar a un soporte${pl.length ? ` (${pl.length})` : ""}`, pl.length ? `
        <div class="mplace"><div><div class="anchor sm">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<button data-oan="${i}" class="${i === anchor ? "on" : ""}" aria-label="${ANCHORS[i]}" title="${ANCHORS[i]}"><i></i></button>`).join("")}</div>
          <div class="muted" style="font-size:11px;margin-top:4px;text-align:center">${ANCHORS[anchor]}</div></div>
          <div class="mplace-r">${pl.map(q => `<button data-tosup="${q.id}">→ ${esc(q.name)}</button>`).join("")}</div></div>
        <p class="muted" style="margin:0;font-size:12px">O arrástralo: cerca de la cruz azul de un soporte se queda pegado.</p>`
        : `<p class="muted" style="margin:0;font-size:13px">Guarda tus soportes en <b>Máquina → Soportes guardados</b> y aquí los llevas con un toque.</p><button data-gomach>Ir a Máquina</button>`, true);
    }
    if (o.type === "test") ed += testPanel(o);
    else {
      let lz = "";
      o.parts.forEach((p, i) => {
        const what = p.kind === "img" ? "Imagen" : p.contour ? "Contorno" : p.cls === "cut" ? "Corte" : p.cls === "line" ? "Líneas" : o.type === "text" ? "Letras" : "Trazos";
        const L = layerById(p.layer);
        lz += `<div class="lzrow"><label class="f grow"><span>${what}</span>${layerSelect("pl" + i, p, o)}</label>${L ? `<small class="muted">${L.speed} mm/s · ×${L.passes}</small>` : ""}</div>`;
      });
      secLaser = `<div class="card"><h4>Qué hace el láser</h4>${lz}<button class="ghost" data-golayers>Ajustar velocidad y potencia en Capas</button></div>`;
      o.parts.forEach((p, i) => { if (p.kind === "img") ed += imgPanel(p, i); });
    }
    // pestañas internas del diseño seleccionado
    const tabsO = [["edit", o.type === "test" ? "Prueba" : o.type === "image" ? "Imagen" : "Editar", ed], ["pos", "Posición", secPos], ["tools", "Herramientas", secTools], ["laser", "Láser", secLaser]].filter(t => t[2]);
    let cur = LS.get("osec", "edit"); if (!tabsO.some(t => t[0] === cur)) cur = tabsO[0][0];
    h += `<div class="card ocard ohcard"><div class="ohead"><span class="sw" style="background:${o.type === "test" ? "#888" : (L0 || {}).color}"></span><input id="oName" value="${esc(o.name)}">
        <button class="ico${o.fixed ? " on" : ""}" data-o="fix" title="${o.fixed ? "Tamaño bloqueado: toca para desbloquear" : "Bloquear el tamaño"}" aria-label="Bloquear tamaño" aria-pressed="${o.fixed ? "true" : "false"}">${o.fixed ? `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>` : `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/></svg>`}</button><button class="ico" data-o="dup" title="Duplicar" aria-label="Duplicar">⧉</button><button class="ico danger" data-o="del" title="Eliminar" aria-label="Eliminar">✕</button></div><div class="seg osub">${tabsO.map(t => `<button data-osec="${t[0]}" class="${t[0] === cur ? "on" : ""}">${t[1]}</button>`).join("")}</div></div>`;
    h += tabsO.find(t => t[0] === cur)[2];
    return h;
  }
  function imgPanel(p, i) {
    const s = p.img, sl = (k, label, min, max, st, v, unit) => `<label class="f"><span>${label} <b id="iv_${k}${i}">${v}${unit || ""}</b></span><input type="range" data-img="${k}" data-i="${i}" min="${min}" max="${max}" step="${st}" value="${v}"></label>`;
    const multi = s.multi | 0;
    return `<div class="card"><h4>Foto</h4>
      <div class="obtns2"><button data-bg="${i}">✂ Quitar fondo</button><button data-trace="${i}">⬡ Vectorizar</button></div>
      <label class="f"><span>Preparar para</span><select data-imgpreset="${i}">${KR.PRESETS.map(q => `<option value="${q[0]}" ${(s.preset || "") === q[0] ? "selected" : ""}>${q[1]}</option>`).join("")}</select></label>
      <label class="f"><span>Cómo se graba</span><div class="seg">${[[0, "Puntos"], [3, "Grises · 3"], [4, "4"], [5, "5 pasadas"]].map(m => `<button data-imgmulti="${m[0]}" data-i="${i}" class="${multi === m[0] ? "on" : ""}">${m[1]}</button>`).join("")}</div></label>
      <p class="muted" style="margin:0;font-size:12px">${multi ? `Grises por pasadas: graba ${multi} veces encima, cada vez solo lo más oscuro. Tonos más reales y algo de relieve; tarda más. Usa menos potencia que con puntos y no muevas la pieza.` : "Puntos: simula los grises con puntos, como un periódico. Una sola pasada."}</p></div>
      ${fold("detImgFine", "Ajustes finos de la imagen", `<button class="ghost" data-imgreset="${i}" style="min-height:34px;font-size:13px;align-self:flex-end">Restablecer</button>
      <div class="g2"><label class="f"><span>Tamaño del punto</span><select data-img="dotMm" data-i="${i}">${KR.DOTS.map(q => `<option value="${q[0]}" ${(+s.dotMm || 0) === q[0] ? "selected" : ""}>${q[1]}</option>`).join("")}</select></label>
      <label class="f"><span>Tramado</span><select data-img="mode" data-i="${i}">${KR.MODES.filter(m => !multi || !["bayer", "halftone", "pass"].includes(m[0])).map(m => `<option value="${m[0]}" ${s.mode === m[0] ? "selected" : ""}>${m[1]}</option>`).join("")}</select></label></div>
      <div class="g2"><label class="chk"><input type="checkbox" data-img="auto" data-i="${i}" ${s.auto ? "checked" : ""}> Niveles automáticos</label>${sl("white", "Proteger los claros", 0, 40, 1, s.white || 0, "%")}</div>
      <div class="g2">${sl("brightness", "Brillo", -100, 100, 1, s.brightness)}${sl("contrast", "Contraste", -100, 100, 1, s.contrast)}</div>
      <div class="g2">${sl("gamma", "Gamma (aclara medios tonos)", 0.3, 3, 0.05, s.gamma)}${sl("sharpen", "Nitidez", 0, 100, 1, s.sharpen)}</div>
      ${s.mode === "threshold" && !multi ? sl("threshold", "Umbral", 1, 254, 1, s.threshold) : ""}${s.mode === "halftone" && !multi ? sl("dotSize", "Tamaño de punto", 0.6, 4, 0.1, s.dotSize) : ""}
      <label class="chk"><input type="checkbox" data-img="invert" data-i="${i}" ${s.invert ? "checked" : ""}> Invertir (para materiales oscuros o pizarra)</label>`, false)}`;
  }
  function testPanel(o) {
    const t = o.test, ps = [...new Set(t.cells.map(c => c.passes))], sp = [...new Set(t.cells.map(c => c.speed))];
    return `<div class="card"><h4>Prueba de material</h4>
      <p class="muted" style="margin:0;font-size:13px">${{ raster: "Grabado relleno", line: "Grabado de línea", cut: "Corte" }[t.kind]} · ${t.cells.length} cuadros · ${sp[0]}–${sp[sp.length - 1]} mm/s · ${ps.join(", ")} pasadas</p>
      <button data-o="testedit">Cambiar valores…</button></div>
      <div class="card"><h4>¿Cuál quedó mejor?</h4><p class="muted" style="margin:0;font-size:13px">Después de grabarla, toca el cuadro que más te guste y guárdalo como material.</p>
      <div style="display:grid;grid-template-columns:auto repeat(${ps.length},1fr);gap:4px;align-items:center;font-size:12px">
        <span></span>${ps.map(p => `<span class="muted" style="text-align:center">×${p}</span>`).join("")}
        ${sp.map(s => `<span class="muted mono" style="text-align:right;padding-right:4px">${s}</span>${ps.map(p => `<button data-cell="${s}|${p}" style="min-height:40px;padding:0">✓</button>`).join("")}`).join("")}
      </div></div>`;
  }
  let fieldT = null;
  function updObjFields() {
    const o = selObj(); if (!o || tab !== "obj") return;
    const set = (id, v) => { const e = $(id); if (e && document.activeElement !== e) e.value = v; };
    set("oX", r1(o.x)); set("oY", r1(o.y)); set("oW", r1(o.w)); set("oH", r1(o.h)); set("oRot", r1(o.rot));
  }
  function bindObj() {
    // los campos de las pestañas internas que no se ven no existen: se usa un campo vacío de reserva
    const $ = id => document.getElementById(id) || document.createElement("input");
    const b = $("pbody");
    b.querySelectorAll("[data-pick]").forEach(x => x.onclick = () => { sel = x.dataset.pick; renderPanel(); draw(); });
    const al = b.querySelector("[data-align]"); if (al) al.onclick = alignDialog;
    const gp = b.querySelector("[data-group]"); if (gp) gp.onclick = groupDialog;
    const mk = b.querySelector("[data-mock]"); if (mk) mk.onclick = mockDialog;
    const sm = b.querySelector("[data-sim]"); if (sm) sm.onclick = simulateDialog;
    const sn = b.querySelector("[data-snext]"); if (sn) sn.onclick = seriesNext;
    const ns = b.querySelector("[data-nest]"); if (ns) ns.onclick = nestDialog;
    const pc = b.querySelector("[data-price]"); if (pc) pc.onclick = priceDialog;
    const ma = b.querySelector("[data-mineall]"); if (ma) ma.onclick = () => saveMine(P.objects.filter(q => !q.hidden));
    b.querySelectorAll("[data-fixall]").forEach(x => x.onclick = () => { const v = x.dataset.fixall === "1"; P.objects.forEach(q => { q.fixed = v; }); commit(); renderPanel(); draw(); toast(v ? "Tamaño bloqueado en todos los diseños" : "Tamaños desbloqueados"); });
    b.querySelectorAll("[data-act]").forEach(x => x.onclick = () => ACT[x.dataset.act]());
    const o = selObj(); if (!o) return;
    const live = () => { o._prev = null; planCache.v = -1; draw(); };
    const onNum = (id, fn) => { const e = $(id); if (!e) return; e.oninput = () => { const v = parseFloat(e.value); if (isFinite(v)) { fn(v); live(); } }; e.onchange = () => { commit(); updObjFields(); }; };
    $("oName").onchange = e => { o.name = e.target.value || o.name; commit(); };
    onNum("oX", v => o.x = v); onNum("oY", v => o.y = v);
    let tplT = null; const afterSize = () => { if (o.type === "shape") rebuildShape(o); if (o.type === "tpl") { clearTimeout(tplT); tplT = setTimeout(async () => { await rebuildTpl(o); planCache.v = -1; draw(); }, 200); } if (o.type === "qr") { o.qr.size = Math.max(o.w, o.h); o.w = o.h = o.qr.size; rebuildQR(o); } };
    onNum("oW", v => { v = Math.max(1, v); if (o.lock || o.type === "qr") o.h = o.h * v / o.w; o.w = v; afterSize(); updObjFields(); });
    onNum("oH", v => { v = Math.max(1, v); if (o.lock || o.type === "qr") o.w = o.w * v / o.h; o.h = v; afterSize(); updObjFields(); });
    if (o.type === "box" || o.fixed) { $("oW").disabled = $("oH").disabled = true; }
    if (o.fixed && $("txtSize")) $("txtSize").disabled = true;
    $("oLock").onchange = e => { o.lock = e.target.checked; commit(); };
    $("oRot").onchange = e => { let v = parseFloat(String(e.target.value).replace(",", ".")); if (!isFinite(v)) v = 0; v = ((v + 180) % 360 + 360) % 360 - 180; if (Math.abs(v) < 0.05) v = 0; o.rot = Math.round(v * 10) / 10; commit(); renderPanel(); };
    b.querySelectorAll("[data-o]").forEach(x => x.onclick = () => objAction(o, x.dataset.o, x));
    o.parts.forEach((p, i) => { const s = $("pl" + i); if (s) s.onchange = () => { p.layer = s.value; p._pv = null; commit(); renderPanel(); draw(); }; });
    // imagen
    b.querySelectorAll("[data-img]").forEach(x => {
      const p = o.parts[+x.dataset.i], k = x.dataset.img;
      const apply = () => { p.img[k] = x.type === "checkbox" ? x.checked : k === "dotMm" ? +x.value : x.tagName === "SELECT" ? x.value : +x.value; p.img.preset = ""; const lab = $("iv_" + k + x.dataset.i); if (lab) lab.textContent = x.value; clearTimeout(fieldT); fieldT = setTimeout(draw, 60); };
      x.oninput = apply; x.onchange = () => { apply(); commit(); if (k === "mode") renderPanel(); };
    });
    b.querySelectorAll("[data-imgpreset]").forEach(x => x.onchange = () => {
      const p = o.parts[+x.dataset.imgpreset], pr = KR.PRESETS.find(q => q[0] === x.value);
      p.img = Object.assign(KR.defaults(), pr && pr[2] ? pr[2] : { mode: p.img.mode }, { preset: x.value }); p._pv = null; commit(); renderPanel(); draw();
      if (pr && pr[2]) toast("Foto preparada para " + pr[1].toLowerCase() + ". Mira la vista realista.");
    });
    b.querySelectorAll("[data-graytest]").forEach(x => x.onclick = () => addGrayTest(o, o.parts[+x.dataset.graytest]));
    b.querySelectorAll("[data-imgmulti]").forEach(x => x.onclick = () => {
      const p = o.parts[+x.dataset.i]; p.img.multi = +x.dataset.imgmulti; if (p.img.multi && ["bayer", "halftone", "pass"].includes(p.img.mode)) p.img.mode = "jarvis";
      p._pv = null; planCache.v = -1; dirtyEst(); commit(); renderPanel(); draw();
      if (p.img.multi) toast(`Grises en ${p.img.multi} pasadas. Mira la vista Realista y baja la potencia.`);
    });
    b.querySelectorAll("[data-imgreset]").forEach(x => x.onclick = () => { const p = o.parts[+x.dataset.imgreset]; p.img = Object.assign(KR.defaults(), { mode: p.img.mode }); commit(); renderPanel(); draw(); });
    // texto
    if (o.type === "text") {
      const re = async () => { try {
        const cx = o.x + o.w / 2, cy = o.y + o.h / 2; await buildText(o);
        // los textos de un diseño se quedan centrados en su sitio y se achican si no caben
        if (o.fitW) { if (o.w > o.fitW) { o.text.size *= o.fitW / o.w; await buildText(o); } o.x = cx - o.w / 2; o.y = cy - o.h / 2; }
        planCache.v = -1; draw(); updObjFields(); } catch (e) { toast(e.message, true); } };
      let tt = null;
      $("txtIn").oninput = e => { o.text.text = e.target.value || " "; clearTimeout(tt); tt = setTimeout(re, 180); };
      $("txtIn").onchange = () => commit();
      $("txtFont").onchange = async e => { o.text.font = e.target.value; await re(); commit(); };
      $("txtFontAll").onclick = async () => { const f = await fontPicker(o.text.font, o.text.text); if (f) { o.text.font = f; await re(); commit(); renderPanel(); toast("Letra: " + fontName(f)); } };
      const sz = $("txtSize"); sz.oninput = async () => { const v = clamp(+sz.value, 1, 300); if (!v) return; const capNow = o.text.size * (o.h / o.h0); const k = v / capNow; o.w *= k; o.h *= k; draw(); updObjFields(); }; sz.onchange = () => commit();
      const spi = $("txtSp"); spi.oninput = async () => { o.text.spacing = +spi.value || 0; clearTimeout(tt); tt = setTimeout(re, 150); }; spi.onchange = () => setTimeout(commit, 300);
      b.querySelectorAll("[data-al]").forEach(x => x.onclick = async () => { o.text.align = x.dataset.al; await re(); commit(); renderPanel(); });
      const cu = $("txtCu"); if (cu) { cu.oninput = () => { const v = +cu.value; o.text.curve = Math.abs(v) < 3 ? 0 : v; $("txtCuV").textContent = !o.text.curve ? "recto" : (v > 0 ? "arco arriba " : "arco abajo ") + Math.abs(v) + " %"; clearTimeout(tt); tt = setTimeout(re, 120); }; cu.onchange = () => setTimeout(commit, 300); }
    }
    b.querySelectorAll("[data-oan]").forEach(x => x.onclick = () => { anchor = +x.dataset.oan; LS.set("anchor", anchor); renderPanel(); });
    b.querySelectorAll("[data-tosup]").forEach(x => x.onclick = () => { const q = savedPts().find(z => z.id === x.dataset.tosup); if (q) placeAtPoint(q); });
    const gm = b.querySelector("[data-gomach]"); if (gm) gm.onclick = () => setTab("machine");
    b.querySelectorAll("[data-osec]").forEach(x => x.onclick = () => { LS.set("osec", x.dataset.osec); renderPanel(); });
    const gl = b.querySelector("[data-golayers]"); if (gl) gl.onclick = () => setTab("layers");
    b.querySelectorAll("[data-trace]").forEach(x => x.onclick = () => traceDialog(o, +x.dataset.trace));
    b.querySelectorAll("[data-bg]").forEach(x => x.onclick = () => bgDialog(o, +x.dataset.bg));
    if (o.type === "tpl") {
      let tt = null; const t = o.tpl;
      const re = async (full) => { try { await rebuildTpl(o); planCache.v = -1; draw(); updObjFields(); if (full) renderPanel(); } catch (e) { toast(e.message, true); } };
      const later = (full) => { clearTimeout(tt); tt = setTimeout(async () => { await re(full); commit(); }, 180); };
      $("tplTxt").oninput = e => { t.text = e.target.value; later(); };
      const bindSel = (id, key, full) => { const e = $(id); if (e) e.onchange = () => { t[key] = e.value; later(full); }; };
      const bindNum = (id, key, min, max) => { const e = $(id); if (e) e.oninput = () => { const v = parseFloat(e.value); if (isFinite(v)) { t[key] = clamp(v, min, max); later(); } }; };
      bindSel("tplFont", "font"); bindSel("tplAlign", "align"); bindSel("tplCS", "cstyle");
      $("tplFontAll").onclick = async () => { const f = await fontPicker(t.font, t.text); if (f) { t.font = f; await re(true); commit(); toast("Letra: " + fontName(f)); } }; bindSel("tplHoles", "holes"); bindSel("tplIcon", "icon"); bindSel("tplIconPos", "iconPos");
      const sh = $("tplShape"); sh.onchange = () => { const was = t.shape; t.shape = sh.value; if (sh.value === "text") { t.size = t.size || 10; o.lock = true; if (!["none", "left", "right", "top"].includes(t.holes)) t.holes = "left"; } else if (was === "text") { o.w = t.w = Math.max(30, o.w); o.h = t.h = Math.max(15, o.h); o.lock = false; } later(true); };
      bindNum("tplSize", "size", 0, 200); bindNum("tplR", "r", 0, 100); bindNum("tplHD", "holeD", 1.5, 20); bindNum("tplM", "margin", 0, 30); bindNum("tplFI", "frameInset", 1, 30); bindNum("tplCD", "contourD", 0.5, 20);
      const fr = $("tplFrame"); if (fr) fr.onchange = () => { t.frame = fr.checked; later(true); };
      const jn = $("tplJoin"); if (jn) jn.onchange = () => { t.join = jn.checked; later(); };
    }
    if (o.type === "qr") {
      let tt = null; $("qrTxt").oninput = e => { const v = e.target.value.trim(); if (!v) return; o.qr.text = v; clearTimeout(tt); tt = setTimeout(() => { try { rebuildQR(o); planCache.v = -1; draw(); } catch (er) { toast(er.message, true); } }, 200); };
      $("qrTxt").onchange = () => setTimeout(() => { commit(); renderPanel(); }, 260);
    }
    if (o.type === "shape") {
      const sh = o.shape, re = () => { rebuildShape(o); planCache.v = -1; draw(); };
      const r = $("shR"); if (r) { r.oninput = () => { sh.r = Math.max(0, +r.value); re(); }; r.onchange = () => commit(); }
      const n = $("shN"); if (n) { n.oninput = () => { sh.n = clamp(+n.value | 0, 3, 24); re(); }; n.onchange = () => commit(); }
      const ii = $("shI"); if (ii) { ii.oninput = () => { sh.inner = +ii.value / 100; re(); }; ii.onchange = () => { commit(); renderPanel(); }; }
    }
    if (o.type === "test") b.querySelectorAll("[data-cell]").forEach(x => x.onclick = async () => {
      const [s, p] = x.dataset.cell.split("|").map(Number), t = o.test;
      const name = await ask("Guardar como material", "Nombre (ej.: Contrachapado 3 mm)", "");
      if (!name) return;
      saveMaterial({ name, mode: t.kind, speed: s, passes: p, step: t.kind === "raster" ? t.step : undefined, note: "De la prueba de material" });
      toast("Guardado en Materiales: " + name);
    });
  }
  async function objAction(o, a) {
    if (a === "rot0") o.rot = 0;
    else if (a === "rotl" || a === "rotr") { o.rot = ((o.rot + (a === "rotl" ? -90 : 90) + 540) % 360) - 180; }
    else if (a === "flipx") o.flipX = !o.flipX;
    else if (a === "flipy") o.flipY = !o.flipY;
    else if (a === "cx") { const bb = KG.objBox(o); o.x += bedW() / 2 - (bb.x + bb.w / 2); }
    else if (a === "cy") { const bb = KG.objBox(o); o.y += bedH() / 2 - (bb.y + bb.h / 2); }
    else if (a === "corner") { const bb = KG.objBox(o); o.x -= bb.x; o.y -= bb.y; }
    else if (a === "fix") { o.fixed = !o.fixed; toast(o.fixed ? "Tamaño bloqueado: puedes moverlo y girarlo, pero no estirarlo" : "Tamaño desbloqueado"); }
    else if (a === "dup") { const c = JSON.parse(JSON.stringify(o, replacer)); c.id = uid(); c.x += 5; c.y += 5; c.name = o.name + " (copia)"; P.objects.push(c); sel = c.id; }
    else if (a === "del") { P.objects = P.objects.filter(x => x !== o); sel = null; }
    else if (a === "testedit") { await testDialog(o); return; }
    else if (a === "array") { await arrayDialog(o); return; }
    else if (a === "mine") { await saveMine([o]); return; }
    else if (a === "nest") { await nestDialog(); return; }
    else if (a === "jig") { await jigDialog(); return; }
    else if (a === "puzzle") { await puzzleDialog(o); return; }
    else if (a === "frameedit") { await frameDialog(o); return; }
    else if (a === "patedit") { await patternDialog(o); return; }
    else if (a === "stand") { await standDialog(o); return; }
    else if (a === "standname") { await standingName(o); return; }
    else if (a === "price") { await priceDialog(); return; }
    else if (a === "names") { await namesDialog(o); return; }
    else if (a === "contour") { await contourDialog(o); return; }
    else if (a === "boxedit") { await boxDialog(o); return; }
    else if (a === "nodes") { startNodeEdit(o); return; }
    else if (a === "nodesoff") { stopNodeEdit(); return; }
    else if (a === "nodedel") { nodeDelete(); return; }
    else if (a === "explode") { await explodeTpl(o); return; }
    else if (a === "split") { await splitDialog(o); return; }
    commit(); renderPanel(); draw();
  }
  async function arrayDialog(o) {
    const r = await dialog("Repetir en cuadrícula", `<p class="muted" style="margin:0;font-size:14px">Hace copias de «${esc(o.name)}» en filas y columnas, por ejemplo para grabar varios llaveros a la vez.</p>
      <div class="g2">${num("aC", "Columnas", 3, 'min="1" max="30"')}${num("aR", "Filas", 2, 'min="1" max="30"')}</div>
      <div class="g2">${num("aGX", "Separación horizontal (mm)", 5, 'step="0.5"')}${num("aGY", "Separación vertical (mm)", 5, 'step="0.5"')}</div>`,
      [{ label: "Cancelar", value: null }, { label: "Repetir", cls: "primary", value: () => ({ c: clamp(+$("aC").value | 0, 1, 30), r: clamp(+$("aR").value | 0, 1, 30), gx: +$("aGX").value || 0, gy: +$("aGY").value || 0 }) }]);
    if (!r) return;
    const bb = KG.objBox(o);
    for (let i = 0; i < r.r; i++) for (let j = 0; j < r.c; j++) {
      if (!i && !j) continue;
      const c = JSON.parse(JSON.stringify(o, replacer)); c.id = uid(); c.x = o.x + j * (bb.w + r.gx); c.y = o.y + i * (bb.h + r.gy); c.name = o.name + ` ${i + 1}·${j + 1}`; P.objects.push(c);
    }
    commit(); renderPanel(); draw(); toast(`${r.c * r.r} en total`);
  }

  // ---- Capas ----
  const STEPS = [[2, "0,05 mm · muy fino"], [3, "0,076 mm · fino"], [4, "0,10 mm · normal"], [6, "0,15 mm"], [10, "0,25 mm · rápido (se ven rayas)"]];
  function layersPanel() {
    const used = id => P.objects.some(o => o.parts.some(p => p.layer === id));
    let h = `<p class="muted" style="margin:0;font-size:12px">Se hacen de arriba abajo: el corte, al final.</p>`;
    P.layers.forEach((L, i) => {
      const lim = L.mode === "raster" ? [5, 500] : [0.5, 200];
      h += `<div class="card layer ${L.on ? "" : "off"}" style="--c:${L.color}">
        <div class="head"><span class="mono muted" style="width:14px">${i + 1}</span><input type="color" data-l="color" data-id="${L.id}" value="${L.color}" class="lcolor">
          <input class="name" data-l="name" data-id="${L.id}" value="${esc(L.name)}">
          <div class="seg sm">${Object.entries(MODES).map(([m, n]) => `<button data-lmode="${m}" data-id="${L.id}" class="${L.mode === m ? "on" : ""}" title="${n}">${{ raster: "Relleno", line: "Línea", cut: "Corte" }[m]}</button>`).join("")}</div>
          <label class="switch" title="${L.on ? "Activa: se ejecuta" : "Apagada: no se ejecuta"}"><input type="checkbox" data-l="on" data-id="${L.id}" ${L.on ? "checked" : ""}><i></i></label></div>
        <div class="lrow"><label class="f"><span>Velocidad mm/s</span>${stepper("ls_" + L.id, L.speed, lim[0], lim[1], L.mode === "cut" ? 0.5 : 5)}</label><label class="f"><span>Pasadas</span>${stepper("lp_" + L.id, L.passes, 1, L.mode === "raster" ? 10 : 20, 1)}</label>
          ${L.mode === "raster" ? `<label class="f"><span>Líneas</span><select data-l="step" data-id="${L.id}">${STEPS.map(s => `<option value="${s[0]}" ${+L.step === s[0] ? "selected" : ""}>${s[1]}</option>`).join("")}</select></label>` : ""}</div>
        ${used(L.id) ? `<div class="row lrun"><button class="grow primary" data-lgo="${L.id}">▶ Solo esta capa${doneLayers.has(L.id) ? " ✓" : ""}</button><button data-lframe="${L.id}">Marco</button></div>` : ""}
        <details class="lmore" data-det="lmore_${L.id}" ${LS.get("lmore_" + L.id, false) ? "open" : ""}><summary>Más opciones${L.mode === "cut" && (L.kerf || L.tabsN) ? ` · kerf ${L.kerf || 0} · puentes ${L.tabsN || 0}` : ""}${L.mode === "cut" && L.perfCut > 0 && L.perfGap > 0 ? " · troquelado" : ""}</summary>
          <div class="lmore-b">
          ${L.mode === "cut" && fitActive() && !L.fitTest && (L.kerf || 0) !== fitActive().kerf ? `<button data-lfit="${L.id}" style="width:100%">Usar el ajuste «${esc(fitActive().name)}» (kerf ${fitActive().kerf} mm)</button>` : ""}
          ${L.mode === "cut" ? `<div class="g2"><label class="f"><span>Troquelado: corte (mm)</span>${stepper("lpc_" + L.id, L.perfCut || 0, 0, 50, 0.5)}</label><label class="f"><span>Troquelado: puente (mm)</span>${stepper("lpg_" + L.id, L.perfGap || 0, 0, 20, 0.5)}</label></div>
          <p class="muted" style="margin:-4px 0 6px;font-size:12px">Con los dos a más de 0, esta capa corta a trozos: para líneas de doblez en cartón o piezas que se separan con la mano. Mejor en una capa de corte aparte («+ Corte»).</p>` : ""}
          ${L.mode === "cut" ? `<div class="g3"><label class="f"><span>Kerf (mm)</span>${stepper("lk_" + L.id, L.kerf || 0, 0, 1, 0.02)}</label><label class="f"><span>Puentes</span>${stepper("lt_" + L.id, L.tabsN || 0, 0, 12, 1)}</label><label class="f"><span>Ancho puente</span>${stepper("lw_" + L.id, L.tabsW || 0.6, 0.2, 5, 0.1)}</label></div>
          <label class="chk"><input type="checkbox" data-l="tabsOuter" data-id="${L.id}" ${L.tabsOuter !== false ? "checked" : ""}> Puentes solo en el contorno exterior</label>
          <label class="chk"><input type="checkbox" data-l="inside" data-id="${L.id}" ${L.inside !== false ? "checked" : ""}> Cortar primero lo de dentro</label>` : ""}
          <div class="lact"><button data-lmat="${L.id}">Material…</button><button data-lsave="${L.id}">Guardar material</button>
            <button data-lup="${L.id}" ${i ? "" : "disabled"} aria-label="Subir" title="Antes">↑</button><button data-ldown="${L.id}" ${i < P.layers.length - 1 ? "" : "disabled"} aria-label="Bajar" title="Después">↓</button>
            <button class="danger" data-ldel="${L.id}" ${used(L.id) || P.layers.length < 2 ? "disabled" : ""} aria-label="Borrar capa" title="${used(L.id) ? "Tiene diseños: no se puede borrar" : "Borrar capa"}">✕</button></div></div></details>
      </div>`;
    });
    h += `<div class="row"><button class="grow" data-addl="raster">+ Relleno</button><button class="grow" data-addl="line">+ Línea</button><button class="grow" data-addl="cut">+ Corte</button></div>`;
    return h;
  }
  function bindLayers() {
    const b = $("pbody"), L = id => layerById(id);
    b.querySelectorAll("[data-l]").forEach(x => {
      const ly = L(x.dataset.id), k = x.dataset.l;
      const ev = x.type === "color" || x.dataset.l === "name" ? "oninput" : "onchange";
      x[ev] = () => { ly[k] = x.type === "checkbox" ? x.checked : k === "step" ? +x.value : x.value; for (const o of P.objects) for (const p of o.parts) p._pv = null; planCache.v = -1; draw(); if (k === "on" || k === "step") { commit(); renderPanel(); } };
      if (ev === "oninput") x.onchange = () => commit();
    });
    const nums = [["ls_", "speed"], ["lp_", "passes"], ["lk_", "kerf"], ["lt_", "tabsN"], ["lw_", "tabsW"], ["lpc_", "perfCut"], ["lpg_", "perfGap"]];
    for (const ly of P.layers) for (const [pre, k] of nums) {
      const i = $(pre + ly.id); if (!i) continue;
      i.oninput = () => { const v = parseFloat(i.value); if (isFinite(v)) { ly[k] = clamp(v, +i.min, +i.max); planCache.v = -1; dirtyEst(); draw(); } };
      i.onchange = () => { i.value = ly[k]; commit(); };
    }
    b.querySelectorAll("[data-lmode]").forEach(x => x.onclick = () => {
      const ly = L(x.dataset.id), m = x.dataset.lmode; if (ly.mode === m) return;
      if (m !== "raster" && P.objects.some(o => o.parts.some(p => p.layer === ly.id && p.kind === "img"))) { toast("Esta capa tiene imágenes: solo puede ser de relleno e imagen.", true); return; }
      ly.mode = m; const lim = m === "raster" ? [5, 500] : [0.5, 200]; ly.speed = clamp(ly.speed, lim[0], lim[1]); if (m === "raster") ly.passes = Math.min(ly.passes, 10);
      if (m === "raster" && !ly.step) ly.step = 4; commit(); renderPanel(); draw();
    });
    b.querySelectorAll("[data-addl]").forEach(x => x.onclick = () => { addLayer(x.dataset.addl); commit(); renderPanel(); });
    b.querySelectorAll("[data-lfit]").forEach(x => x.onclick = () => { const L = layerById(x.dataset.lfit), f = fitActive(); if (L && f) { L.kerf = f.kerf; commit(); renderPanel(); toast("Kerf " + f.kerf + " mm en «" + L.name + "»"); } });
    b.querySelectorAll("[data-ldel]").forEach(x => x.onclick = () => { P.layers = P.layers.filter(l => l.id !== x.dataset.ldel); commit(); renderPanel(); });
    b.querySelectorAll("[data-lup],[data-ldown]").forEach(x => x.onclick = () => {
      const id = x.dataset.lup || x.dataset.ldown, i = P.layers.findIndex(l => l.id === id), j = i + (x.dataset.lup ? -1 : 1);
      [P.layers[i], P.layers[j]] = [P.layers[j], P.layers[i]]; commit(); renderPanel();
    });
    b.querySelectorAll("[data-lgo]").forEach(x => x.onclick = () => {
      if (running) return;
      if (S.state !== "idle") { toast(S.state === "disconnected" || S.state === "error" ? "Conecta el láser primero." : "El láser está ocupado.", true); return; }
      if (!x.classList.contains("armed")) { x.classList.add("armed"); x.textContent = "¿Seguro? Toca otra vez"; setTimeout(() => { if (x.isConnected) renderPanel(); }, 5000); return; }
      startJobs({ onlyLayer: x.dataset.lgo });
    });
    b.querySelectorAll("[data-lframe]").forEach(x => x.onclick = () => frameShape(P.objects.filter(q => !q.hidden && q.type !== "test"), x.dataset.lframe, "Marco de la capa «" + L(x.dataset.lframe).name + "»"));
    b.querySelectorAll("[data-lmat]").forEach(x => x.onclick = () => materialsDialog(L(x.dataset.lmat)));
    b.querySelectorAll("[data-lsave]").forEach(x => x.onclick = async () => {
      const ly = L(x.dataset.lsave), name = await ask("Guardar ajustes como material", "Nombre (ej.: Cartón 2 mm, Contrachapado 3 mm)", "");
      if (!name) return; saveMaterial({ name, mode: ly.mode, speed: ly.speed, passes: ly.passes, step: ly.step, kerf: ly.kerf, tabsN: ly.tabsN, tabsW: ly.tabsW }); toast("Guardado: " + name);
    });
  }

  // ---- Máquina ----
  let jogStep = LS.get("jog", 10);
  // ---- puntos guardados: posiciones fijas de la mesa (soportes, plantillas de sujeción...) ----
  const savedPts = () => LS.get("points", []);
  const setPts = l => { LS.set("points", l); draw(); };
  async function pointDialog(q) {
    q = q || { name: "Soporte " + (savedPts().length + 1), x: r1(S.x_mm || 0), y: r1(S.y_mm || 0) };
    const r = await dialog(q.id ? "Cambiar punto" : "Nuevo punto", `<label class="f"><span>Nombre</span><input id="ptN" value="${esc(q.name)}"></label>
      <div class="g2">${num("ptX", "X (mm)", q.x, 'step="0.1" min="0"')}${num("ptY", "Y (mm)", q.y, 'step="0.1" min="0"')}</div>
      ${!S.lost && S.state !== "disconnected" ? `<button id="ptHere" class="ghost">Usar donde está ahora el cabezal (X ${r1(S.x_mm)} · Y ${r1(S.y_mm)})</button>` : ""}`,
      [{ label: "Cancelar", value: null }, { label: "Guardar", cls: "primary", value: () => ({ name: $("ptN").value.trim() || "Punto", x: clamp(+$("ptX").value || 0, 0, bedW()), y: clamp(+$("ptY").value || 0, 0, bedH()) }) }],
      b => { const h = b.querySelector("#ptHere"); if (h) h.onclick = () => { b.querySelector("#ptX").value = r1(S.x_mm); b.querySelector("#ptY").value = r1(S.y_mm); }; });
    if (!r) return;
    const l = savedPts();
    if (q.id) { const i = l.findIndex(z => z.id === q.id); if (i >= 0) l[i] = Object.assign(l[i], r); } else l.push(Object.assign({ id: uid() }, r));
    setPts(l); renderPanel();
  }
  async function gotoPoint(q) {
    if (S.state !== "idle") { toast("Conecta el láser primero.", true); return; }
    if (S.lost) { toast("Primero pulsa ⌂ (casa) para que la app sepa dónde está el cabezal.", true); return; }
    await act(() => api("/goto", { x_mm: q.x, y_mm: q.y })); toast("Cabezal en «" + q.name + "»");
  }
  // coloca el diseño (o lo seleccionado) con su punto elegido en la cuadrícula justo en el punto guardado
  function placeAtPoint(q) {
    const o = selObj(), objs = o ? [o] : P.objects.filter(z => !z.hidden);
    if (!objs.length) { toast("No hay nada en la mesa.", true); return; }
    const box = objs.map(z => KG.objBox(z)).reduce((a, b) => KG.unionBox(a, b), null);
    const ax = box.x + box.w * (anchor % 3) / 2, ay = box.y + box.h * Math.floor(anchor / 3) / 2;
    for (const z of objs) { z.x += q.x - ax; z.y += q.y - ay; }
    planCache.v = -1; commit(); draw(); renderPanel();
    toast(`Colocado en «${q.name}» (${ANCHORS[anchor].toLowerCase()}). Pulsa Marco para comprobarlo.`);
  }
  function placeAtHead() {
    const o = selObj(), objs = o ? [o] : P.objects.filter(q => !q.hidden);
    if (!objs.length) { toast("No hay nada en la mesa.", true); return; }
    const box = objs.map(q => KG.objBox(q)).reduce((a, b) => KG.unionBox(a, b), null);
    const ax = box.x + box.w * (anchor % 3) / 2, ay = box.y + box.h * Math.floor(anchor / 3) / 2;
    if (S.lost) {   // movido a mano: el diseño se queda donde está y la app aprende que el cabezal está en ese punto
      if (ax < 0 || ay < 0 || ax > bedW() || ay > bedH()) { toast("Ese punto del diseño está fuera de la mesa en pantalla. Mueve el diseño dentro.", true); return; }
      act(() => api("/setpos", { x_mm: ax, y_mm: ay })).then(r => { if (r) { S = r; renderPanel(); draw(); toast("Hecho: el diseño empezará donde está el cabezal. Pulsa Marco para comprobarlo."); } });
      return;
    }
    const dx = S.x_mm - ax, dy = S.y_mm - ay;
    for (const q of objs) { q.x += dx; q.y += dy; }
    planCache.v = -1; commit(); draw(); renderPanel();
    const nb = { x: box.x + dx, y: box.y + dy, w: box.w, h: box.h };
    const out = nb.x < -0.01 || nb.y < -0.01 || nb.x + nb.w > bedW() + 0.01 || nb.y + nb.h > bedH() + 0.01;
    toast(out ? "⚠ Colocado, pero se sale de la mesa: elige otro punto o mueve el cabezal" : "Colocado en el cabezal. Pulsa Marco para comprobarlo.", out);
  }
  function machinePanel() {
    const off = S.state === "disconnected" || S.state === "error";
    const cfg = MODE === "usb" ? K40Direct.getConfig() : null, pts = savedPts(), pSel = pts.find(q => q.id === LS.get("ptSel", "")) || pts[0];
    const hasDesign = P.objects.some(o => !o.hidden);
    const dis = off ? "disabled" : "";
    return `<div class="card mando">
        <div class="mhead"><div><div class="mpos mono" id="mPos"></div><div class="muted" id="mMsg" style="font-size:12px"></div></div>
          <button class="${off ? "primary" : ""}" data-m="conn">${off ? "Conectar" : "Desconectar"}</button></div>
        <div class="mgrid">
          <div class="pad"><span></span><button data-j="0,-1" aria-label="Arriba" ${dis}>▲</button><span></span><button data-j="-1,0" aria-label="Izquierda" ${dis}>◀</button><button data-m="home" aria-label="Ir a casa" title="Ir a casa (esquina de arriba a la izquierda)" ${dis}>⌂</button><button data-j="1,0" aria-label="Derecha" ${dis}>▶</button><span></span><button data-j="0,1" aria-label="Abajo" ${dis}>▼</button><span></span></div>
          <div class="mside">
            <div class="chips">${[0.1, 1, 5, 10, 50].map(v => `<button data-js="${v}" class="${v === jogStep ? "on" : ""}">${String(v).replace(".", ",")}</button>`).join("")}<span class="muted" style="align-self:center;font-size:12px">mm</span></div>
            <div class="mbtns">
              <button data-m="unlock" ${dis}>Soltar motores</button>
              <button data-m="toSel" ${selObj() && !off ? "" : "disabled"}>Ir a la selección</button>
              ${MODE === "usb" ? `<button data-m="zero" ${dis} title="Lleva el cabezal a mano hasta los topes y pulsa">Aquí es 0,0</button>` : ""}
            </div>
          </div>
        </div>
      </div>
      <div class="card"><h4>Colocar el diseño</h4>
        <div class="mplace">
          <div><div class="anchor sm">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<button data-an="${i}" class="${i === anchor ? "on" : ""}" aria-label="${ANCHORS[i]}" title="${ANCHORS[i]}"><i></i></button>`).join("")}</div>
            <div class="muted" style="font-size:11px;margin-top:4px;text-align:center">${ANCHORS[anchor]}</div></div>
          <div class="mplace-r">
            <button class="primary" data-m="place" ${off || !hasDesign ? "disabled" : ""}>${S.lost ? "El cabezal está aquí" : "Al cabezal"}</button>
            ${pts.length ? `<div class="row"><select id="ptSel" class="grow">${pts.map(q => `<option value="${q.id}" ${pSel && q.id === pSel.id ? "selected" : ""}>${esc(q.name)} · ${r1(q.x)}, ${r1(q.y)}</option>`).join("")}</select></div>
            <div class="row"><button class="grow" data-pt="place" ${hasDesign ? "" : "disabled"}>Al soporte</button><button class="grow" data-pt="go" ${dis}>Ir al soporte</button></div>` : `<p class="muted" style="margin:0;font-size:12px">Guarda tus soportes fijos abajo para llevar el diseño a ellos con un toque.</p>`}
          </div>
        </div>
        ${S.lost && !off ? `<p class="warnbox" style="margin:0;font-size:12px">Cabezal suelto o movido a mano: ponlo donde empiece el diseño y pulsa «El cabezal está aquí», o pulsa ⌂.</p>` : ""}
      </div>
      <details class="card mdet" ${LS.get("detPts", false) ? "open" : ""} data-det="detPts"><summary><h4>Soportes guardados (${pts.length})</h4></summary>
        ${pts.map(q => `<div class="ptrow"><div class="grow"><b>${esc(q.name)}</b> <small class="muted">X ${r1(q.x)} · Y ${r1(q.y)}</small></div>
          <button data-pt="edit" data-id="${q.id}" title="Cambiar">✎</button><button data-pt="del" data-id="${q.id}" class="danger" title="Borrar">✕</button></div>`).join("")}
        <button data-pt="new">+ Guardar un soporte</button>
        <p class="muted" style="margin:0;font-size:12px">Pulsa ⌂, lleva el cabezal al soporte y guárdalo. Se ven como cruces azules en la mesa.</p></details>
      ${resumeInfo() ? `<div class="card" style="border-color:#ff7a1a"><h4>Trabajo a medias</h4><p class="muted" style="margin:0 0 6px;font-size:13px">Se paró en «${esc(resumeInfo().label)}» hacia el ${Math.round(resumeInfo().frac * 100)} %.</p><button class="primary" style="width:100%" data-resume>Seguir desde donde se paró…</button></div>` : ""}
      <div class="card"><div class="row"><button class="grow" data-hist>Historial de trabajos</button><button class="grow" data-price>Calcular precio</button></div><button style="width:100%;margin-top:6px" data-catalog>Catálogo para vender…</button></div>
      <div class="card"><div class="row" style="align-items:center"><div class="grow"><b>Ajuste de corte</b><br><small class="muted">${fitActive() ? "En uso: " + esc(fitActive().name) : "Ninguno en uso"}</small></div><button data-tests>Pruebas y ajustes</button></div></div>
      <details class="card mdet" ${LS.get("detCfg", false) ? "open" : ""} data-det="detCfg"><summary><h4>Ajustes de la máquina</h4></summary>
        ${cfg ? `<div class="g2">${num("mW", "Ancho mesa (mm)", cfg.bed_w, 'min="50"')}${num("mH", "Alto mesa (mm)", cfg.bed_h, 'min="50"')}</div>
        <label class="f"><span>Placa</span><select id="mB"><option value="LASER-M2" ${cfg.board === "LASER-M2" ? "selected" : ""}>M2 Nano (la habitual del K40)</option><option value="LASER-M3" ${cfg.board === "LASER-M3" ? "selected" : ""}>M3 Nano</option></select></label>`
        : `<p class="muted" style="margin:0;font-size:13px">Mesa de ${bedW()} × ${bedH()} mm (la decide el servidor del PC).</p>`}
        <label class="f"><span>Velocidad del marco (mm/s)</span><input id="mF" type="number" value="${LS.get("frameSpeed", 40)}" min="5" max="200"></label>
        <p class="muted" style="margin:0;font-size:12px">Modo: ${MODE === "usb" ? "USB directo" : "servidor del PC"}. ⌂ va a la esquina de arriba a la izquierda. «Aquí es 0,0» sirve si ⌂ no llegara a los topes.</p></details>`;
  }
  function updateMachineLive() { const p = $("mPos"); if (p) p.textContent = S.state === "disconnected" ? "Sin conectar" : S.lost ? "Posición sin fijar" : `X ${S.x_mm.toFixed(1)}   Y ${S.y_mm.toFixed(1)}`; const m = $("mMsg"); if (m) m.textContent = (LABEL[S.state] || "") + (S.message && S.state !== "idle" ? " · " + S.message : "") + (S.progress && S.state === "running" ? " · " + S.progress : ""); }
  function bindMachine() {
    const b = $("pbody"); updateMachineLive();
    const hb = b.querySelector("[data-hist]"); if (hb) hb.onclick = historyDialog;
    const rb = b.querySelector("[data-resume]"); if (rb) rb.onclick = resumeDialog;
    const cb = b.querySelector("[data-catalog]"); if (cb) cb.onclick = catalogDialog;
    const pb = b.querySelector("[data-price]"); if (pb) pb.onclick = priceDialog;
    const tb = b.querySelector("[data-tests]"); if (tb) tb.onclick = testsDialog;
    b.querySelectorAll("[data-fit]").forEach(x => x.onclick = async () => {
      const a = x.dataset.fit, id = x.dataset.id;
      if (a === "test") return fitTest();
      if (a === "use") LS.set("fitOn", id);
      if (a === "off") LS.set("fitOn", null);
      if (a === "del") { if (!x.classList.contains("armed")) { x.classList.add("armed"); x.textContent = "¿Borrar?"; setTimeout(() => x.isConnected && renderPanel(), 3000); return; } LS.set("fits", fitAll().filter(f => f.id !== id)); if (LS.get("fitOn", null) === id) LS.set("fitOn", null); }
      renderPanel();
    });
    const ps = $("ptSel"); if (ps) ps.onchange = () => LS.set("ptSel", ps.value);
    b.querySelectorAll("[data-pt]").forEach(x => x.onclick = () => {
      const a = x.dataset.pt, q = savedPts().find(z => z.id === (x.dataset.id || (ps && ps.value)));
      if (a === "new") pointDialog(null);
      else if (a === "go") gotoPoint(q);
      else if (a === "place") placeAtPoint(q);
      else if (a === "edit") pointDialog(q);
      else if (a === "del") { if (!x.classList.contains("armed")) { x.classList.add("armed"); x.textContent = "¿Borrar?"; setTimeout(() => x.isConnected && renderPanel(), 3000); return; } setPts(savedPts().filter(z => z.id !== q.id)); renderPanel(); }
    });
    b.querySelectorAll("[data-an]").forEach(x => x.onclick = () => { anchor = +x.dataset.an; LS.set("anchor", anchor); renderPanel(); });
    b.querySelectorAll("[data-js]").forEach(x => x.onclick = () => { jogStep = +x.dataset.js; LS.set("jog", jogStep); renderPanel(); });
    b.querySelectorAll("[data-j]").forEach(x => x.onclick = () => { const [dx, dy] = x.dataset.j.split(",").map(Number); act(() => api("/jog", { dx_mm: dx * jogStep, dy_mm: dy * jogStep })); });
    b.querySelectorAll("[data-m]").forEach(x => x.onclick = () => {
      const m = x.dataset.m;
      if (m === "conn") connectToggle();
      else if (m === "home") act(() => api("/home", {})).then(r => { if (r) { S = r; updateMachineLive(); draw(); } });
      else if (m === "unlock") act(() => api("/unlock", {})).then(r => { if (!r) return; S = r; renderPanel(); toast("Motores sueltos: mueve el cabezal a mano y luego pulsa «El cabezal está aquí»."); });
      else if (m === "place") placeAtHead();
      else if (m === "zero") act(() => api("/setpos", { x_mm: 0, y_mm: 0 })).then(r => { if (r) { S = r; renderPanel(); draw(); toast("Listo: ese punto es ahora la esquina 0,0"); } });
      else if (m === "toSel") { const o = selObj(); if (o) { const bb = KG.objBox(o); goTo(Math.max(0, bb.x), Math.max(0, bb.y)); } }
    });
    const w = $("mW"), h = $("mH"), bd = $("mB");
    const saveBed = () => { K40Direct.setConfig({ bed_w: +w.value, bed_h: +h.value, board: bd.value }); poll().then(() => fit()); };
    if (w) { w.onchange = saveBed; h.onchange = saveBed; bd.onchange = saveBed; }
    $("mF").onchange = e => LS.set("frameSpeed", clamp(+e.target.value || 40, 5, 200));
  }
  async function goTo(x, y) {
    if (MODE === "usb") return act(() => api("/goto", { x_mm: x, y_mm: y }));
    await act(async () => { let dx = x - S.x_mm, dy = y - S.y_mm; while (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) { const sx = clamp(dx, -100, 100), sy = clamp(dy, -100, 100); await api("/jog", { dx_mm: sx, dy_mm: sy }); dx -= sx; dy -= sy; } });
  }
  async function act(fn) { try { const r = await fn(); poll(); return r; } catch (e) { toast(e.message, true); poll(); } }
  async function connectToggle() {
    const off = S.state === "disconnected" || S.state === "error";
    await act(() => off ? api("/connect", {}) : api("/disconnect", {}));
    renderPanel();
  }

  // ======================================================== materiales ====
  const getMats = () => LS.get("materials", []);
  function saveMaterial(m) { const all = getMats(); all.push(Object.assign({ id: uid(), created: Date.now() }, m)); LS.set("materials", all); }
  async function materialsDialog(targetLayer) {
    const render = () => {
      const all = getMats().filter(m => !targetLayer || m.mode === targetLayer.mode);
      if (!all.length) return `<div class="empty">${targetLayer ? "Aún no hay materiales de tipo «" + MODES[targetLayer.mode] + "»." : "Aún no tienes materiales guardados."}<br><br>Haz una <b>prueba de material</b> y guarda el cuadro que mejor quede, o pulsa «Guardar ajustes» en una capa.</div>`;
      return all.map(m => `<div class="card" style="flex-direction:row;align-items:center;gap:10px">
        <div class="grow"><b>${esc(m.name)}</b><div class="muted" style="font-size:12px">${MODES[m.mode]} · ${m.speed} mm/s · ${m.passes} pasada${m.passes > 1 ? "s" : ""}${m.mode === "raster" && m.step ? " · líneas " + (m.step * 0.0254).toFixed(3).replace(".", ",") + " mm" : ""}${m.kerf ? " · kerf " + m.kerf : ""}${m.note ? " · " + esc(m.note) : ""}</div></div>
        ${targetLayer ? `<button class="primary" data-use="${m.id}">Usar</button>` : ""}<button class="danger" data-delm="${m.id}" aria-label="Borrar">✕</button></div>`).join("");
    };
    await dialog(targetLayer ? "Materiales para «" + targetLayer.name + "»" : "Mis materiales", `<div id="matList" style="display:flex;flex-direction:column;gap:8px">${render()}</div>
      <p class="muted" style="margin:0;font-size:12px">La potencia del K40 se pone con la rueda de la máquina: apúntala en el nombre si cambia (ej.: «Cartón 2 mm · 10 mA»).</p>`, [{ label: "Cerrar", value: null }], (b, fin) => {
      const bind = () => {
        b.querySelectorAll("[data-use]").forEach(x => x.onclick = () => { const m = getMats().find(y => y.id === x.dataset.use); Object.assign(targetLayer, { speed: m.speed, passes: m.passes }); if (m.step) targetLayer.step = m.step; if (m.mode === "cut") Object.assign(targetLayer, { kerf: m.kerf || 0, tabsN: m.tabsN || 0, tabsW: m.tabsW || 0.6 }); commit(); renderPanel(); fin(null); toast("Aplicado: " + m.name); });
        b.querySelectorAll("[data-delm]").forEach(x => x.onclick = () => { LS.set("materials", getMats().filter(y => y.id !== x.dataset.delm)); $("matList").innerHTML = render(); bind(); });
      }; bind();
    });
  }

  // ======================================================== proyectos ====
  async function projectsDialog() {
    await saveNow();
    const keys = (await DB.keys()).filter(k => String(k).startsWith("proj:"));
    const list = []; for (const k of keys) { const d = await DB.get(k); if (d) list.push(d); }
    list.sort((a, b) => (b.updated || 0) - (a.updated || 0));
    const body = `<div class="row"><button class="primary grow" data-p="new">Proyecto nuevo</button><button class="grow" data-p="import">Abrir archivo .k40</button><button class="grow" data-p="export">Exportar este</button></div>
      <button data-p="cloud">${syncCode() ? "☁ Proyectos compartidos (tablet y ordenador)" : "☁ Compartir proyectos entre la tablet y el ordenador…"}</button>
      ${list.length ? `<div class="thumbs">${list.map(d => `<div class="it" data-open="${d.id}"><img src="${d.thumb || ""}" alt=""><b>${esc(d.name)}</b><small>${new Date(d.updated).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}${d.id === P.id ? " · abierto" : ""}</small>
        <div class="row"><button class="grow" data-dupp="${d.id}" style="min-height:36px;font-size:12px">Duplicar</button><button class="danger" data-delp="${d.id}" style="min-height:36px" aria-label="Borrar">✕</button></div></div>`).join("")}</div>` : `<div class="empty">Todavía no hay proyectos guardados. Se guardan solos mientras trabajas.</div>`}`;
    await dialog("Proyectos", body, [{ label: "Cerrar", value: null }], (b, fin) => {
      b.querySelectorAll("[data-open]").forEach(x => x.onclick = async e => { if (e.target.closest("button")) return; fin(null); try { await loadProject(await DB.get("proj:" + x.dataset.open)); } catch (er) { toast(er.message, true); } });
      b.querySelectorAll("[data-delp]").forEach(x => x.onclick = async () => { if (x.dataset.delp === P.id) { toast("Es el proyecto abierto: abre otro primero.", true); return; } if (!x.classList.contains("armed")) { x.classList.add("armed"); x.textContent = "¿Borrar?"; return; } await DB.del("proj:" + x.dataset.delp); fin(null); projectsDialog(); });
      b.querySelectorAll("[data-dupp]").forEach(x => x.onclick = async () => { const d = await DB.get("proj:" + x.dataset.dupp); d.id = uid(); d.name += " (copia)"; d.updated = Date.now(); await DB.set("proj:" + d.id, d); fin(null); projectsDialog(); });
      b.querySelectorAll("[data-p]").forEach(x => x.onclick = async () => {
        const a = x.dataset.p; fin(null);
        if (a === "new") { await saveNow(); P = newProject(); sel = null; $("projName").textContent = P.name; resetHistory(); renderPanel(); draw(); toast("Proyecto nuevo"); }
        else if (a === "import") $("projIn").click();
        else if (a === "export") exportProject();
        else if (a === "cloud") cloudDialog();
      });
    });
  }
  async function cloudDialog() {
    if (!syncCode()) {
      const r = await dialog("Compartir proyectos", `<p style="margin:0">Con un <b>código privado</b> tus proyectos se guardan también en internet, y los abres desde la tablet o desde el ordenador.</p>
        <p class="muted" style="margin:0;font-size:13px">Crea el código en un dispositivo y escríbelo en el otro. Quien tenga el código puede ver esos proyectos: no lo compartas.</p>
        <label class="f"><span>¿Ya tienes un código? Escríbelo aquí</span><input id="cdIn" placeholder="XXXX XXXX XXXX XXXX XXXX XXXX" autocapitalize="characters"></label>`,
        [{ label: "Cancelar", value: null }, { label: "Usar este código", value: () => ({ use: $("cdIn").value }) }, { label: "Crear código nuevo", cls: "primary", value: "new" }]);
      if (!r) return;
      let code = r === "new" ? newCode() : String(r.use || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (code.length < 20) { toast("El código no es válido: tiene 24 letras y números.", true); return; }
      try { await cloud("k40_list", { p_code: code }); } catch (e) { toast(e.message, true); return; }
      LS.set("syncCode", code); toast(r === "new" ? "Código creado. Apúntalo para el otro dispositivo." : "Conectado a tus proyectos compartidos");
      if (P.objects.length) cloudPut().catch(e => toast(e.message, true));
    }
    let list = [];
    try { list = await cloud("k40_list", { p_code: syncCode() }) || []; } catch (e) { toast(e.message, true); }
    const r = await dialog("Proyectos compartidos", `<div class="card"><h4>Tu código</h4><p class="mono" style="margin:0;font-size:20px;letter-spacing:1px;user-select:all">${fmtCode(syncCode())}</p>
        <p class="muted" style="margin:0;font-size:13px">Escríbelo en el otro dispositivo: Proyectos → Compartir → «Usar este código».</p>
        <label class="row" style="justify-content:space-between"><span>Subir solo los cambios mientras trabajo</span><input type="checkbox" id="cdAuto" ${LS.get("syncAuto", true) ? "checked" : ""}></label></div>
      <div class="row"><button class="primary grow" data-c="up">Subir el proyecto abierto ahora</button></div>
      ${list.length ? `<div class="thumbs">${list.map(d => `<div class="it" data-copen="${esc(d.id)}"><img src="${d.thumb || ""}" alt=""><b>${esc(d.name)}</b><small>${new Date(d.updated_at).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}${d.id === P.id ? " · abierto" : ""}</small>
        <div class="row"><button class="danger grow" data-cdel="${esc(d.id)}" style="min-height:36px;font-size:12px">Quitar de la nube</button></div></div>`).join("")}</div>` : `<div class="empty">Todavía no hay proyectos compartidos.</div>`}
      <button class="ghost" data-c="forget">Dejar de compartir en este dispositivo</button>`, [{ label: "Cerrar", value: null }], (b, fin) => {
        b.querySelector("#cdAuto").onchange = e => LS.set("syncAuto", e.target.checked);
        b.querySelectorAll("[data-copen]").forEach(x => x.onclick = async e => {
          if (e.target.closest("button")) return; fin(null);
          try { const d = await cloud("k40_get", { p_code: syncCode(), p_id: x.dataset.copen }); if (!d) throw new Error("No se encontró."); await saveNow(); await loadProject(d); await DB.set("proj:" + P.id, serialize()); toast("Abierto desde la nube"); } catch (er) { toast(er.message, true); }
        });
        b.querySelectorAll("[data-cdel]").forEach(x => x.onclick = async () => {
          if (!x.classList.contains("armed")) { x.classList.add("armed"); x.textContent = "¿Seguro? Toca otra vez"; return; }
          try { await cloud("k40_del", { p_code: syncCode(), p_id: x.dataset.cdel }); fin(null); cloudDialog(); } catch (er) { toast(er.message, true); }
        });
        b.querySelectorAll("[data-c]").forEach(x => x.onclick = async () => {
          if (x.dataset.c === "up") { x.disabled = true; x.textContent = "Subiendo…"; try { await saveNow(); await cloudPut(); fin(null); toast("Subido"); cloudDialog(); } catch (er) { toast(er.message, true); x.disabled = false; x.textContent = "Subir el proyecto abierto ahora"; } }
          if (x.dataset.c === "forget") { if (!x.classList.contains("armed")) { x.classList.add("armed"); x.textContent = "¿Seguro? Apunta antes el código. Toca otra vez"; return; } LS.set("syncCode", ""); fin(null); toast("Este dispositivo ya no comparte. Los proyectos siguen en la nube con el código."); }
        });
      });
  }
  function exportProject() {
    const blob = new Blob([JSON.stringify(serialize())], { type: "application/json" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = (P.name || "proyecto").replace(/[\\/:*?"<>|]/g, "_") + ".k40"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast("Guardado en Descargas como " + a.download);
  }

  // ======================================================== ajustes ====
  async function settingsDialog() {
    await dialog("Ajustes", `
      <div class="card"><h4>K40 Studio</h4><p style="margin:0">Versión <b>${VERSION}</b> · ${MODE === "usb" ? "USB directo" : "servidor del PC"}</p>
      <p class="muted" style="margin:0;font-size:13px">Tablet: dos dedos para acercar y mover la mesa; un dedo sobre un diseño para moverlo. Ordenador: rueda para zoom, flechas para mover la selección (Mayús = 10 mm), Supr para borrar, Ctrl+Z / Ctrl+Y, Ctrl+D duplica.</p></div>
      <div class="card"><h4>Al trabajar</h4>
        <label class="row" style="justify-content:space-between"><span>Volver al punto de inicio al terminar</span><input type="checkbox" id="setRet" ${LS.get("returnStart", true) ? "checked" : ""}></label>
        <label class="row" style="justify-content:space-between"><span>Aviso con sonido y vibración al terminar</span><input type="checkbox" id="setEnd" ${LS.get("endNotice", true) ? "checked" : ""}></label>
        <label class="row" style="justify-content:space-between"><span>Marco con la forma del diseño (si no, rectángulo)</span><input type="checkbox" id="setShape" ${LS.get("frameShape", true) ? "checked" : ""}></label>
        <button id="setTest">Probar el aviso</button></div>
      <div class="card"><h4>Seguridad</h4><p class="muted" style="margin:0;font-size:13px">No dejes el láser trabajando solo, con la tapa abierta ni sin el agua y el aire de la máquina en marcha. PARAR detiene el trabajo al momento.</p></div>
      <div class="card"><h4>La mesa y la placa</h4><p class="muted" style="margin:0;font-size:13px">Están en la pestaña <b>Máquina</b>.</p></div>`, [{ label: "Cerrar", value: null }], d => {
        d.querySelector("#setRet").onchange = e => LS.set("returnStart", e.target.checked);
        d.querySelector("#setEnd").onchange = e => LS.set("endNotice", e.target.checked);
        d.querySelector("#setShape").onchange = e => LS.set("frameShape", e.target.checked);
        d.querySelector("#setTest").onclick = () => { const v = LS.get("endNotice", true); LS.set("endNotice", true); notifyDone(); LS.set("endNotice", v); };
      });
  }

  // ======================================================== estimación y ejecución ====
  let estT = null;
  function dirtyEst() { clearTimeout(estT); estT = setTimeout(updEstimate, 250); }
  function quickPlan() {
    // sin tramar imágenes: solo cajas y longitudes (rápido)
    let total = 0, box = null, n = 0; const parts = [];
    let pos = [0, 0];
    for (const L of P.layers) {
      if (!L.on) continue;
      if (L.mode === "raster") {
        let b = null; for (const o of P.objects) if (!o.hidden && o.type !== "test") for (const p of o.parts) if (p.layer === L.id) b = KG.unionBox(b, p.kind === "img" ? KG.objBox(o) : KG.bbox(KG.applyPaths(KG.matrix(o), p.paths)));
        if (!b) continue; const rows = b.h / ((L.step || 4) * 0.0254); total += L.passes * rows * (b.w / L.speed + 0.04) + 3; box = KG.unionBox(box, b); n++; parts.push(L.name);
      } else {
        const paths = KJ.vectorPaths(P, L, null, pos); if (!paths.length) continue;
        let len = 0; for (const p of paths) len += KG.length(p); total += len * L.passes / L.speed + 0.3 * paths.length * L.passes + 3; box = KG.unionBox(box, KG.bbox(paths)); n++; parts.push(L.name);
        pos = paths[paths.length - 1][paths[paths.length - 1].length - 1];
      }
    }
    for (const o of P.objects) if (o.type === "test" && !o.hidden) {
      const t = o.test; box = KG.unionBox(box, KG.objBox(o)); n += t.cells.length; parts.push("prueba");
      for (const c of t.cells) total += (t.kind === "raster" ? c.passes * (c.h / ((t.step || 4) * 0.0254)) * (c.w / c.speed + 0.04) : (c.w * 4 * c.passes) / c.speed) + 3;
    }
    return { total, box, n, parts };
  }
  function updEstimate() {
    if (running) return;
    const q = quickPlan();
    if (!q.n) { $("estT").textContent = "—"; $("estS").textContent = "Añade algo a la mesa"; return; }
    const out = q.box && (q.box.x < -0.01 || q.box.y < -0.01 || q.box.x + q.box.w > bedW() + 0.01 || q.box.y + q.box.h > bedH() + 0.01);
    $("estT").textContent = "≈ " + KJ.fmt(q.total);
    $("estS").textContent = out ? "⚠ Algo se sale de la mesa" : `${q.parts.join(" → ")} · ${r1(q.box.w)} × ${r1(q.box.h)} mm`;
    $("estS").style.color = out ? "var(--warn)" : "";
  }
  let running = null, cancelled = false, armT = null;
  function disarm() { clearTimeout(armT); const b = $("btnGo"); b.classList.remove("armed"); b.querySelector("span").textContent = "Iniciar"; }
  $("btnGo").onclick = async () => {
    if (running) return;
    const q = quickPlan(); if (!q.n) { toast("No hay nada que grabar o cortar.", true); return; }
    if (S.state !== "idle") { toast(S.state === "disconnected" || S.state === "error" ? "Conecta el láser primero." : "El láser está ocupado.", true); return; }
    const b = $("btnGo");
    if (!b.classList.contains("armed")) { b.classList.add("armed"); b.querySelector("span").textContent = "¿Seguro? Toca otra vez"; armT = setTimeout(disarm, 5000); return; }
    disarm(); startJobs();
  };
  const doneLayers = new Set();   // capas ya hechas en esta sesión (solo para avisar)
  async function startJobs(opt) {
    opt = opt || {}; let built;
    if (S.lost) { toast("Aún no sé dónde está el cabezal. En Máquina pulsa ⌂ (casa) o «El cabezal está aquí».", true); setTab("machine"); return; }
    $("estT").textContent = "Preparando…"; $("estS").textContent = "Calculando el trabajo"; await sleep(30);
    try { built = KJ.build(P, SRC, { bed: [bedW(), bedH()], serverMode: MODE !== "usb", onlyLayer: opt.onlyLayer }); } catch (e) { toast(e.message, true); updEstimate(); return; }
    if (built.warnings.length) { await dialog("No se puede empezar", `<div class="warnbox">${built.warnings.map(esc).join("<br>")}</div>`, [{ label: "Entendido", cls: "primary", value: null }]); updEstimate(); return; }
    if (!built.jobs.length) { toast("No hay nada que grabar o cortar (¿capas apagadas?).", true); updEstimate(); return; }
    // reanudar: se salta lo ya hecho
    if (opt.resume) {
      const R = opt.resume, j0 = built.jobs[R.i];
      if (!j0) { toast("Ese trabajo ya no coincide con lo que hay en la mesa.", true); LS.set("resume", null); updEstimate(); return; }
      let head = [];
      if (j0.kind === "raster") head = R.rasterMode === "skip" ? [] : [j0];
      else { const L = layerById(j0.layer) || { speed: 10, passes: 1 }; head = KJ.resumeVector(j0, Math.max(0, R.frac - 0.03), L.speed, L.passes); }
      built.jobs = head.concat(built.jobs.slice(R.i + 1));
      if (!built.jobs.length) { toast("No queda nada por hacer de ese trabajo.", true); LS.set("resume", null); updEstimate(); return; }
    }
    const sig = projSig(), baseI = opt.resume ? opt.resume.i : 0, origJobs = opt.resume ? opt.resume.n : built.jobs.length;
    LS.set("resume", { pid: P.id, name: P.name, sig, opt: { onlyLayer: opt.onlyLayer || null }, i: baseI, frac: 0, n: origJobs, label: built.jobs[0].label, kind: built.jobs[0].kind, ts: Date.now(), partial: !!opt.resume });
    let lastSave = 0;
    running = { jobs: built.jobs, box: null }; cancelled = false; document.body.classList.add("busy"); updRepeat();
    const t0 = Date.now(), start = [S.x_mm, S.y_mm]; let ok = false;
    try {
      const apiS = (path, body) => api(path, body).then(r => { if (path === "/status") { S = r; showStatus(); } return r; });
      const r = await KJ.run(built.jobs, apiS, pr => {
        running.box = pr.job.box;
        if (Date.now() - lastSave > 1500 || pr.frac === 0) {
          lastSave = Date.now();
          // un trabajo que ya era una reanudación parcial: su índice se cuenta desde el original
          const head = opt.resume ? (built.jobs.length - (origJobs - opt.resume.i - 1)) : 0;
          const iOrig = opt.resume ? (pr.i < head ? opt.resume.i : opt.resume.i + 1 + (pr.i - head)) : pr.i;
          const fr = opt.resume && pr.i < head ? Math.max(opt.resume.frac - 0.03, 0) : pr.frac;   // dentro de la parte reanudada no se afina más
          const R = LS.get("resume", null); if (R) LS.set("resume", Object.assign(R, { i: iOrig, frac: fr, label: pr.job.label, kind: pr.job.kind, ts: Date.now() }));
        }
        $("prog").style.width = (100 * (pr.i + pr.frac) / pr.n).toFixed(1) + "%";
        $("estT").textContent = `${pr.i + 1}/${pr.n} · ${Math.round(100 * (pr.i + pr.frac) / pr.n)} %`;
        $("estS").textContent = `${pr.phase}: ${pr.job.label} · quedan ≈ ${KJ.fmt(pr.remaining)}`;
        draw();
      }, () => cancelled);
      ok = !r.stopped;
      if (ok) LS.set("resume", null);
      if (ok) for (const j of built.jobs) if (j.layer) doneLayers.add(j.layer);
      const nm = opt.onlyLayer ? "Capa «" + layerById(opt.onlyLayer).name + "» terminada" : "Terminado";
      toast(r.stopped ? "Trabajo parado" : `${nm} en ${KJ.fmt((Date.now() - t0) / 1000)}`, r.stopped);
    } catch (e) { toast("Se detuvo: " + e.message, true); }
    running = null; $("prog").style.width = "0"; document.body.classList.remove("busy"); updEstimate();
    try { await addHistory({ ok, secs: (Date.now() - t0) / 1000, onlyLayer: opt.onlyLayer || null }); } catch (e) { console.warn("historial", e); }
    if (ok) {
      lastRun = { onlyLayer: opt.onlyLayer || null };
      // vuelve al punto donde estaba el cabezal antes de empezar (como K40 Whisperer)
      if (LS.get("returnStart", true)) { try { await waitIdle(); const st = await api("/status"); if (Math.hypot(st.x_mm - start[0], st.y_mm - start[1]) > 0.05) await api("/goto", { x_mm: start[0], y_mm: start[1] }); } catch (e) {} }
      notifyDone();
    }
    poll(); draw(); updRepeat();
    if (tab === "layers") renderPanel();
  }
  function projSig() { const t = JSON.stringify([P.layers, P.objects], replacer); let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return h; }
  function resumeInfo() { const R = LS.get("resume", null); return R && R.pid === P.id ? R : null; }
  async function resumeDialog() {
    const R = resumeInfo(); if (!R) return;
    if (R.sig !== projSig()) { const go = await dialog("El diseño ha cambiado", `<p style="margin:0">Desde que se paró el trabajo has cambiado algo en la mesa o en las capas. Si sigues, puede que no coincida con lo que ya está hecho.</p>`, [{ label: "Cancelar", value: null }, { label: "Seguir igualmente", cls: "danger", value: true }]); if (!go) return; }
    const raster = R.kind === "raster";
    const v = await dialog("Seguir el trabajo", `<p style="margin:0 0 8px">Se paró en <b>${esc(R.label)}</b>, hacia el <b>${Math.round(R.frac * 100)} %</b>${R.n > 1 ? ` (parte ${R.i + 1} de ${R.n})` : ""}.</p>
      <ol style="margin:0 0 8px;padding-left:20px;font-size:14px"><li>No muevas la pieza de la mesa.</li><li>Si se fue la luz o el cabezal se movió, pulsa ⌂ (casa) en Máquina para que sepa dónde está.</li><li>Pulsa «Seguir».</li></ol>
      ${raster ? `<label class="f"><span>Esta parte es un grabado de imagen</span><select id="rsR"><option value="redo">Repetirla entera (puede quedar algo más oscura donde ya estaba)</option><option value="skip">Saltarla y seguir con lo siguiente</option></select></label>`
        : `<p class="muted" style="margin:0;font-size:13px">Empieza un poco antes de donde se paró, para que no quede ningún tramo sin cortar.</p>`}`,
      [{ label: "Descartar", value: "drop" }, { label: "Cancelar", value: null }, { label: "Seguir", cls: "primary", value: () => ({ rasterMode: raster ? $("rsR").value : null }) }]);
    if (!v) return;
    if (v === "drop") { LS.set("resume", null); renderPanel(); toast("Trabajo a medias descartado"); return; }
    startJobs(Object.assign({}, R.opt, { resume: Object.assign({}, R, v) }));
  }
  let lastRun = null;
  async function waitIdle() { for (let i = 0; i < 100; i++) { const st = await api("/status"); if (st.state === "idle") return st; await sleep(150); } }
  function updRepeat() { const b = $("btnRepeat"); b.hidden = !lastRun; b.disabled = !!running; b.classList.remove("armed"); b.querySelector("span").textContent = lastRun && lastRun.onlyLayer ? "Repetir capa" : "Repetir"; }
  $("btnRepeat").onclick = () => {
    const b = $("btnRepeat"); if (!lastRun || running) return;
    if (S.state !== "idle") { toast("El láser no está listo.", true); return; }
    if (!b.classList.contains("armed")) { b.classList.add("armed"); b.querySelector("span").textContent = "¿Otra vez? Toca"; setTimeout(updRepeat, 4000); return; }
    if (lastRun.onlyLayer && !layerById(lastRun.onlyLayer)) { lastRun = null; updRepeat(); return; }
    startJobs(lastRun.onlyLayer ? { onlyLayer: lastRun.onlyLayer } : {});
  };
  // Aviso al terminar: unos pitidos y vibración (se puede quitar en Ajustes)
  // --- historial de trabajos (últimos 40, en este aparato) ---
  async function getHistory() { try { return (await DB.get("history")) || []; } catch (e) { return []; } }
  async function addHistory(r) {
    const h = await getHistory();
    const lay = P.layers.filter(l => l.on !== false && (!r.onlyLayer || l.id === r.onlyLayer) && P.objects.some(o => !o.hidden && o.parts.some(pt => pt.layer === l.id)))
      .map(l => ({ n: l.name, mode: l.mode, speed: l.speed, passes: l.passes, kerf: l.kerf || 0 }));
    h.unshift({ id: uid(), date: Date.now(), name: P.name, ok: r.ok, secs: Math.round(r.secs), layers: lay, fit: (fitActive() || {}).name || "", snap: serialize() });
    h.length = Math.min(h.length, 40);
    await DB.set("history", h);
  }
  async function historyDialog() {
    const h = await getHistory();
    const when = d => new Date(d).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    await dialog("Historial de trabajos", h.length ? `<div class="histlist">${h.map(x => `<div class="histrow">
        <img src="${x.snap && x.snap.thumb || ""}" alt=""><div class="grow"><b>${esc(x.name)}</b> <small class="${x.ok ? "muted" : "warn"}">${x.ok ? "terminado" : "parado a medias"}</small>
        <div class="muted" style="font-size:12px">${when(x.date)} · ${KJ.fmt(x.secs)}${x.fit ? " · ajuste " + esc(x.fit) : ""}</div>
        <div class="muted" style="font-size:12px">${x.layers.map(l => `${esc(l.n)}: ${l.speed} mm/s × ${l.passes}${l.mode === "cut" && l.kerf ? " · kerf " + l.kerf : ""}`).join(" · ")}</div></div>
        <button data-hopen="${x.id}">Abrir</button></div>`).join("")}</div>
        <p class="muted" style="margin:8px 0 0;font-size:13px">«Abrir» lo pone en la mesa como un proyecto nuevo, con las mismas capas y ajustes; luego solo tienes que pulsar Iniciar.</p>`
      : `<p class="muted" style="margin:0">Todavía no has hecho ningún trabajo con esta tablet. Aquí irán apareciendo.</p>`, [], (b, fin) => {
      b.querySelectorAll("[data-hopen]").forEach(x => x.onclick = async () => {
        const it = h.find(z => z.id === x.dataset.hopen); if (!it || !it.snap) return; fin(null);
        const d = JSON.parse(JSON.stringify(it.snap)); d.id = uid(); d.name = it.name + " (repetición)"; d.created = Date.now();
        try { await saveNow(); } catch (e) {}
        await loadProject(d); commit(); toast("Abierto «" + d.name + "»: revisa y pulsa Iniciar");
      });
    });
  }
  // --- calculadora de precio de lo que hay en la mesa ---
  async function priceDialog() {
    const q = quickPlan();
    if (!q.n) { toast("Pon algo en la mesa primero", true); return; }
    const c = LS.get("price", { sheet: 0, sw: 300, sh: 200, watts: 0, kwh: 0, tube: 0, hour: 0, extra: 0, margin: 50, units: 1 });
    const body = `<p class="muted" style="margin:0 0 8px;font-size:13px">Tiempo de láser calculado: <b>${KJ.fmt(q.total)}</b> · zona usada ${r1(q.box.w)} × ${r1(q.box.h)} mm. Pon tus precios; se guardan para la próxima vez.</p>
      <div class="g3">${num("pcS", "Precio de la plancha (€)", c.sheet, 'step="0.1" min="0"')}${num("pcW", "Ancho plancha (mm)", c.sw, 'min="10"')}${num("pcH", "Alto plancha (mm)", c.sh, 'min="10"')}</div>
      <div class="g3">${num("pcP", "Consumo del láser (W)", c.watts, 'min="0"')}${num("pcK", "Luz (€/kWh)", c.kwh, 'step="0.01" min="0"')}${num("pcT", "Desgaste del tubo (€/hora)", c.tube, 'step="0.1" min="0"')}</div>
      <div class="g3">${num("pcM", "Tu trabajo (€/hora)", c.hour, 'step="0.5" min="0"')}${num("pcE", "Otros por pieza (€)", c.extra, 'step="0.1" min="0"')}${num("pcG", "Margen (%)", c.margin, 'min="0" max="500"')}</div>
      ${num("pcU", "Piezas que salen de lo que hay en la mesa", c.units, 'min="1"')}
      <div id="pcOut" class="pcout"></div>`;
    await dialog("Calculadora de precio", body, [{ label: "Cerrar", value: null }], b => {
      const calc = () => {
        const v = { sheet: +$("pcS").value || 0, sw: +$("pcW").value || 300, sh: +$("pcH").value || 200, watts: +$("pcP").value || 0, kwh: +$("pcK").value || 0, tube: +$("pcT").value || 0, hour: +$("pcM").value || 0, extra: +$("pcE").value || 0, margin: +$("pcG").value || 0, units: Math.max(1, Math.round(+$("pcU").value || 1)) };
        LS.set("price", v);
        const h = q.total / 3600, mat = v.sheet * (q.box.w * q.box.h) / (v.sw * v.sh), luz = v.watts / 1000 * h * v.kwh, tubo = v.tube * h, mano = v.hour * h, otros = v.extra * v.units;
        const coste = mat + luz + tubo + mano + otros, precio = coste * (1 + v.margin / 100), e = x => x.toFixed(2).replace(".", ",") + " €";
        const rows = [["Material (la parte de plancha que ocupa)", mat], ["Luz", luz], ["Tubo", tubo], ["Tu trabajo", mano], ["Otros", otros]];
        b.querySelector("#pcOut").innerHTML = `<table class="pct">${rows.map(r => `<tr><td>${r[0]}</td><td>${e(r[1])}</td></tr>`).join("")}
          <tr class="sum"><td>Coste total</td><td>${e(coste)}</td></tr><tr class="sum"><td>Precio con margen</td><td>${e(precio)}</td></tr>
          ${v.units > 1 ? `<tr class="sum"><td>Por pieza (${v.units})</td><td>${e(coste / v.units)} coste · ${e(precio / v.units)} precio</td></tr>` : ""}</table>
          <p class="muted" style="margin:6px 0 0;font-size:12px">El material se calcula por la zona rectangular que ocupa lo de la mesa; si aprovechas los huecos, sale algo menos.</p>`;
      };
      b.querySelectorAll("input").forEach(i => i.oninput = calc); calc();
    });
  }
  // --- colocar piezas solo: llena la plancha juntando las piezas (por su caja), girando 90° si cabe mejor ---
  async function nestDialog() {
    const so = selObj(), c = LS.get("nest", { gap: 3, rot: true, w: bedW(), h: bedH(), x0: 0, y0: 0, fill: false });
    const v = await dialog("Colocar piezas solo", `<p class="muted" style="margin:0 0 8px;font-size:13px">Junta todo lo de la mesa en la zona de la plancha para gastar menos material. No cambia el tamaño de nada.</p>
      <div class="g2">${num("nsW", "Ancho de la plancha (mm)", Math.min(c.w, bedW()), 'min="10"')}${num("nsH", "Alto de la plancha (mm)", Math.min(c.h, bedH()), 'min="10"')}</div>
      <div class="g3">${num("nsX", "Desde X (mm)", c.x0, 'min="0"')}${num("nsY", "Desde Y (mm)", c.y0, 'min="0"')}${num("nsG", "Espacio entre piezas (mm)", c.gap, 'step="0.5" min="0" max="20"')}</div>
      <label class="chk"><input type="checkbox" id="nsR" ${c.rot ? "checked" : ""}> Girar 90° las piezas si así caben mejor</label>
      ${so ? `<label class="chk"><input type="checkbox" id="nsF"> Llenar la plancha con copias de «${esc(so.name)}»</label>` : ""}`,
      [{ label: "Cancelar", value: null }, { label: "Colocar", cls: "primary", value: () => ({ w: clamp(+$("nsW").value || bedW(), 10, bedW()), h: clamp(+$("nsH").value || bedH(), 10, bedH()), x0: Math.max(0, +$("nsX").value || 0), y0: Math.max(0, +$("nsY").value || 0), gap: clamp(+$("nsG").value || 0, 0, 20), rot: $("nsR").checked, fill: !!($("nsF") && $("nsF").checked) }) }]);
    if (!v) return; LS.set("nest", v);
    let items = P.objects.filter(o => !o.hidden && o.type !== "marks");
    if (v.fill && so) {
      // rejilla de copias del seleccionado, con el giro que más quepa
      const rot0 = so.rot; let best = null;
      for (const dr of v.rot ? [0, 90] : [0]) {
        so.rot = ((rot0 + dr + 540) % 360) - 180; const bb = KG.objBox(so);
        const cols = Math.floor((v.w + v.gap) / (bb.w + v.gap)), rows = Math.floor((v.h + v.gap) / (bb.h + v.gap));
        if (!best || cols * rows > best.n) best = { dr, cols, rows, n: cols * rows, bb };
      }
      so.rot = ((rot0 + best.dr + 540) % 360) - 180;
      if (!best.n) { so.rot = rot0; toast("No cabe ninguna en esa plancha", true); return; }
      let k = 0;
      for (let r = 0; r < best.rows; r++) for (let c = 0; c < best.cols; c++) {
        const o = k === 0 ? so : Object.assign(JSON.parse(JSON.stringify(so, replacer)), { id: uid(), name: so.name + " " + (k + 1) });
        const bb = KG.objBox(o); o.x += v.x0 + c * (best.bb.w + v.gap) - bb.x; o.y += v.y0 + r * (best.bb.h + v.gap) - bb.y;
        if (k) P.objects.push(o); k++;
      }
      commit(); renderPanel(); draw(); toast(`${best.n} en la plancha (${best.cols} × ${best.rows})`); return;
    }
    const placed = [], X1 = v.x0 + v.w, Y1 = v.y0 + v.h, step = 1;
    const fits = (x, y, w, h) => x + w <= X1 + 1e-6 && y + h <= Y1 + 1e-6 && !placed.some(b => x < b.x + b.w + v.gap && x + w + v.gap > b.x && y < b.y + b.h + v.gap && y + h + v.gap > b.y);
    const order = items.slice().sort((a, b) => { const A = KG.objBox(a), B = KG.objBox(b); return B.w * B.h - A.w * A.h; });
    if (v.fill) order.sort(() => 0);
    let n = 0, left = [];
    for (const o of v.fill ? items : order) {
      const rot0 = o.rot, opts = [];
      for (const dr of v.rot ? [0, 90] : [0]) {
        o.rot = ((rot0 + dr + 540) % 360) - 180; const bb = KG.objBox(o);
        let found = null;
        for (let y = v.y0; y + bb.h <= Y1 + 1e-6 && !found; y += step) for (let x = v.x0; x + bb.w <= X1 + 1e-6; x += step) if (fits(x, y, bb.w, bb.h)) { found = [x, y]; break; }
        if (found) opts.push({ dr, x: found[0], y: found[1], bb });
      }
      o.rot = rot0;
      if (!opts.length) { left.push(o); if (v.fill) break; continue; }
      opts.sort((a, b) => (a.y + a.bb.h) - (b.y + b.bb.h) || a.x - b.x);
      const best = opts[0];
      o.rot = ((rot0 + best.dr + 540) % 360) - 180; const bb = KG.objBox(o);
      o.x += best.x - bb.x; o.y += best.y - bb.y;
      placed.push({ x: best.x, y: best.y, w: bb.w, h: bb.h }); n++;
      if (v.fill && o !== so) P.objects.push(o);
    }
    commit(); renderPanel(); draw();
    toast(v.fill ? `${n} copias en la plancha` : left.length ? `Colocadas ${n}; no caben ${left.length} (se quedan donde estaban)` : `Colocadas ${n} piezas`);
  }
  function notifyDone() {
    if (!LS.get("endNotice", true)) return;
    try { navigator.vibrate && navigator.vibrate([250, 120, 250, 120, 400]); } catch (e) {}
    try {
      const A = new (window.AudioContext || window.webkitAudioContext)(), t = A.currentTime;
      [[880, 0], [1175, 0.22], [1568, 0.44]].forEach(([f, d]) => { const o = A.createOscillator(), g = A.createGain(); o.frequency.value = f; o.type = "sine"; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.35, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.2); o.connect(g).connect(A.destination); o.start(t + d); o.stop(t + d + 0.22); });
      setTimeout(() => A.close(), 1200);
    } catch (e) {}
  }
  $("btnStop").onclick = () => { cancelled = true; api("/stop", {}).then(poll).catch(e => toast(e.message, true)); };
  $("btnPause").onclick = () => act(() => api("/pause", {}));
  // Puntos del diseño (ya colocados en la mesa) para el marco con la forma real
  function shapePoints(objs, layerId) {
    const pts = [];
    for (const o of objs) {
      if (o.type === "test") { pts.push(...KG.corners(o)); continue; }
      const M = KG.matrix(o);
      for (const p of o.parts) {
        if (layerId && p.layer !== layerId) continue;
        if (!layerId) { const L = layerById(p.layer); if (L && !L.on) continue; }
        if (p.kind === "img") pts.push(...KG.corners(o));
        else for (const path of p.paths) for (const q of path) pts.push(KG.apply(M, q));
      }
    }
    return pts;
  }
  async function frameShape(objs, layerId, label) {
    if (S.state !== "idle") { toast("Conecta el láser primero.", true); return; }
    const pts = shapePoints(objs, layerId);
    if (pts.length < 2) { toast("No hay nada en la mesa.", true); return; }
    const box = KG.bbox([pts]);
    const x = clamp(box.x, 0, bedW()), y = clamp(box.y, 0, bedH()), w = Math.min(box.w, bedW() - x), h = Math.min(box.h, bedH() - y);
    const body = { x_mm: x, y_mm: y, w_mm: Math.max(1, w), h_mm: Math.max(1, h), feed_mm_s: LS.get("frameSpeed", 40) };
    if (LS.get("frameShape", true)) {
      const hull = KG.hull(pts).map(q => [clamp(q[0], 0, bedW()), clamp(q[1], 0, bedH())]);
      if (hull.length >= 3) {   // empieza por el punto más cercano a la esquina de arriba a la izquierda
        let k = 0; hull.forEach((q, i) => { if (q[0] + q[1] < hull[k][0] + hull[k][1]) k = i; });
        const ring = hull.slice(k).concat(hull.slice(0, k)); ring.push(ring[0]);
        body.x_mm = ring[0][0]; body.y_mm = ring[0][1]; body.path_mm = ring;
      }
    }
    await act(() => api("/job/frame", body));
    toast(label);
  }
  $("btnFrame").onclick = () => { const o = selObj(); frameShape(o ? [o] : P.objects.filter(q => !q.hidden), null, o ? "Marco de «" + o.name + "»" : "Marco de todo el trabajo"); };

  // ======================================================== acciones y atajos ====
  // lo que se ha compartido con la app desde otra (galería, WhatsApp…): se abre en la mesa
  (async () => {
    if (!/[?&]compartido=1/.test(location.search) || !window.caches) return;
    try {
      const c = await caches.open("k40-compartido"), keys = await c.keys(), files = [];
      for (const k of keys) { const r = await c.match(k), b = await r.blob(); files.push(new File([b], decodeURIComponent(r.headers.get("X-Nombre") || "imagen"), { type: b.type })); await c.delete(k); }
      history.replaceState(null, "", location.pathname);
      if (files.length) { await sleep(600); await openFiles(files); toast(files.length > 1 ? files.length + " archivos recibidos" : "Archivo recibido: «" + files[0].name + "»"); }
    } catch (e) { toast("No se pudo abrir lo compartido: " + e.message, true); }
  })();
  setTimeout(() => { try { if (resumeInfo()) toast("Hay un trabajo a medias de este proyecto: en Máquina puedes seguirlo."); } catch (e) {} }, 2500);
  const ACT = { open: () => $("fileIn").click(), text: addText, shape: chooseShape, test: testsDialog, dis: designsDialog };
  document.querySelectorAll("[data-act]").forEach(x => x.onclick = () => ACT[x.dataset.act]());
  $("rOpen").onclick = ACT.open; $("rText").onclick = ACT.text; $("rShape").onclick = ACT.shape; $("rTest").onclick = ACT.test; $("hintX").onclick = () => { hintClosed = true; draw(); }; $("rTpl").onclick = templatesDialog; $("rDis").onclick = designsDialog;
  $("rLib").onclick = () => materialsDialog(null); $("rProj").onclick = projectsDialog; $("rCfg").onclick = settingsDialog;
  $("fileIn").onchange = e => { openFiles([...e.target.files]); e.target.value = ""; };
  $("projIn").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; try { await loadProject(JSON.parse(await f.text())); toast("Proyecto abierto"); } catch (er) { toast(er.message, true); } };
  $("btnUndo").onclick = undo; $("btnRedo").onclick = redo;
  $("btnConn").onclick = connectToggle;
  $("projName").onclick = async () => { const n = await ask("Nombre del proyecto", "Nombre", P.name); if (n) { P.name = n; $("projName").textContent = n; commit(); } };
  $("zIn").onclick = () => { const r = cv.getBoundingClientRect(); zoomAt(1.25, r.width / 2, r.height / 2); };
  $("zOut").onclick = () => { const r = cv.getBoundingClientRect(); zoomAt(0.8, r.width / 2, r.height / 2); };
  $("zFit").onclick = fit;
  $("btnPath").onclick = () => { showPath = !showPath; $("btnPath").classList.toggle("on", showPath); draw(); };
  $("btnReal").onclick = () => { realView = !realView; $("btnReal").classList.toggle("on", realView); for (const o of P.objects) for (const p of o.parts) p._pv = null; draw(); if (realView) toast("Vista realista: así quedará grabado (aproximado)"); };
  // ---- foto de la pieza en la mesa ----
  $("btnPhoto").onclick = async () => {
    if (!BG) { $("photoIn").click(); return; }
    const r = await dialog("Foto de la mesa", `<label class="f"><span>Transparencia de la foto <b id="phV">${Math.round(BG.op * 100)}%</b></span><input id="phO" type="range" min="15" max="100" value="${Math.round(BG.op * 100)}"></label>
      <p class="muted" style="margin:0;font-size:13px">Coloca el diseño encima de la pieza que ves en la foto. Si mueves la pieza, haz otra foto.</p>`,
      [{ label: "Quitar foto", value: "off" }, { label: "Ajustar puntos", value: "calib" }, { label: "Nueva foto", value: "new" }, { label: "Listo", cls: "primary", value: null }], b => {
        b.querySelector("#phO").oninput = e => { BG.op = +e.target.value / 100; LS.set("photoOp", BG.op); b.querySelector("#phV").textContent = e.target.value + "%"; draw(); };
      });
    if (r === "off") { BG = null; $("btnPhoto").classList.remove("on"); draw(); }
    else if (r === "new") $("photoIn").click();
    else if (r === "calib") calibPhoto(BG.img);
  };
  $("photoIn").onchange = async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try { const url = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(f); }); calibPhoto(await loadImage(url)); }
    catch (er) { toast("No se pudo abrir la foto: " + er.message, true); }
  };
  async function calibPhoto(img) {
    const bw = bedW(), bh = bedH(), m = 10;
    const REFS = { corners: [[0, 0], [bw, 0], [bw, bh], [0, bh]], crosses: [[m, m], [bw - m, m], [bw - m, bh - m], [m, bh - m]] };
    let pts = LS.get("photoPts", [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]]), ref = LS.get("photoRef", "corners");
    const r = await dialog("Ajustar la foto", `<p class="muted" style="margin:0;font-size:14px">Arrastra los 4 puntos naranjas a <b id="phWhat">${ref === "corners" ? "las 4 esquinas de la zona de trabajo" : "las 4 cruces de referencia"}</b>, en orden: 1 arriba a la izquierda, 2 arriba a la derecha, 3 abajo a la derecha y 4 abajo a la izquierda (según el láser, no según la foto).</p>
      <div class="calib" id="phBox"><img src="${img.src}" alt="">${[0, 1, 2, 3].map(i => `<div class="pt" data-p="${i}">${i + 1}</div>`).join("")}</div>
      <label class="f"><span>Los puntos son</span><select id="phRef"><option value="corners" ${ref === "corners" ? "selected" : ""}>Las esquinas de la zona de trabajo (0,0 y ${bw},${bh})</option><option value="crosses" ${ref === "crosses" ? "selected" : ""}>Cruces de referencia (a ${m} mm de cada esquina)</option></select></label>
      <button id="phMarks" class="ghost">Añadir las cruces de referencia a la mesa para grabarlas</button>`,
      [{ label: "Cancelar", value: null }, { label: "Usar la foto", cls: "primary", value: "ok" }], b => {
        const box = b.querySelector("#phBox"), els = [...box.querySelectorAll(".pt")];
        const place = () => els.forEach((el, i) => { el.style.left = pts[i][0] * 100 + "%"; el.style.top = pts[i][1] * 100 + "%"; });
        place();
        els.forEach((el, i) => {
          el.onpointerdown = ev => { ev.preventDefault(); el.setPointerCapture(ev.pointerId); el.onpointermove = mv => { const rc = box.getBoundingClientRect(); pts[i] = [clamp((mv.clientX - rc.left) / rc.width, 0, 1), clamp((mv.clientY - rc.top) / rc.height, 0, 1)]; place(); }; };
          el.onpointerup = () => { el.onpointermove = null; };
        });
        b.querySelector("#phRef").onchange = e => { ref = e.target.value; b.querySelector("#phWhat").textContent = ref === "corners" ? "las 4 esquinas de la zona de trabajo" : "las 4 cruces de referencia"; };
        b.querySelector("#phMarks").onclick = () => { addRefMarks(m); toast("Cruces añadidas en la capa de línea. Grábalas en un cartón fijo a la mesa."); };
      });
    if (r !== "ok") return;
    LS.set("photoPts", pts); LS.set("photoRef", ref);
    const iw = img.naturalWidth, ih = img.naturalHeight;
    try {
      const pxmm = Math.min(5, 1600 / Math.max(bw, bh));
      const canvas = KX.warpPhoto(img, pts.map(q => [q[0] * iw, q[1] * ih]), REFS[ref], bw, bh, pxmm);
      BG = { canvas, img, op: LS.get("photoOp", 0.85) }; $("btnPhoto").classList.add("on"); draw();
      toast("Foto colocada. Ahora pon el diseño encima de la pieza.");
    } catch (e) { toast(e.message, true); }
  }
  function addRefMarks(m) {
    const bw = bedW(), bh = bedH(), c = 4, pts = [[m, m], [bw - m, m], [bw - m, bh - m], [m, bh - m]], paths = [];
    for (const [x, y] of pts) { paths.push([[x - c, y], [x + c, y]]); paths.push([[x, y - c], [x, y + c]]); }
    const o = baseObj("marks", "Cruces de referencia", bw, bh); o.parts.push({ layer: layerFor("line").id, kind: "paths", paths, cls: "line" });
    P.objects.push(o); sel = o.id; commit(); renderPanel(); draw();
  }
  document.addEventListener("keydown", e => {
    if (e.target.closest("input,textarea,select,dialog")) return;
    const o = selObj(), k = e.key, mod = e.ctrlKey || e.metaKey;
    if (mod && k.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (mod && k.toLowerCase() === "y") { e.preventDefault(); redo(); }
    else if (mod && k.toLowerCase() === "d" && o) { e.preventDefault(); objAction(o, "dup"); }
    else if ((k === "Delete" || k === "Backspace") && o) { e.preventDefault(); objAction(o, "del"); }
    else if (k === "Escape") { sel = null; renderPanel(); draw(); }
    else if (o && k.startsWith("Arrow")) {
      e.preventDefault(); const st = e.shiftKey ? 10 : 1;
      if (k === "ArrowLeft") o.x -= st; if (k === "ArrowRight") o.x += st; if (k === "ArrowUp") o.y -= st; if (k === "ArrowDown") o.y += st;
      planCache.v = -1; draw(); updObjFields(); clearTimeout(fieldT); fieldT = setTimeout(commit, 400);
    }
  });
  // arrastrar archivos encima (ordenador)
  ["dragover", "drop"].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); if (ev === "drop" && e.dataTransfer.files.length) openFiles([...e.dataTransfer.files]); }));
  window.addEventListener("resize", resize);
  new ResizeObserver(resize).observe($("stage"));
  window.addEventListener("beforeunload", () => { saveNow(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) saveNow(); });

  // ======================================================== arranque ====
  (async () => {
    $("ver").textContent = "v" + VERSION;
    MODE = await detectMode();
    if (MODE === "usb") {
      if (!K40USB.supported()) toast("Este navegador no permite USB. Usa Chrome en Android, o el modo servidor en el PC.", true);
      K40Direct.ensurePy().catch(() => {});
      if ("serviceWorker" in navigator) {
        const hadCtrl = !!navigator.serviceWorker.controller; let reloaded = false;
        navigator.serviceWorker.register("sw.js").then(r => r.update()).catch(() => {});
        // cuando llega una versión nueva, se recarga sola (nunca en mitad de un trabajo)
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (!hadCtrl || reloaded) return;
          const go = () => { if (running) { setTimeout(go, 3000); return; } reloaded = true; saveNow().finally(() => location.reload()); };
          toast("Hay una versión nueva de la app: se pone sola en un momento"); setTimeout(go, 1500);
        });
      }
    }
    await poll();
    // retoma el último proyecto
    try { const id = LS.get("current", null); if (id) { const d = await DB.get("proj:" + id); if (d) await loadProject(d); } } catch (e) {}
    if (hi < 0) resetHistory();
    renderPanel(); resize(); fit();
    setInterval(() => { if (!running) poll(); }, 800);
    // KT carga las fuentes en segundo plano para que el primer texto sea inmediato
    ["sans", "serif", "script", "stencil"].forEach(f => KT.load(f).catch(() => {}));
  })();
  window.K40Studio = { get P() { return P; }, SRC, KJ, api, version: VERSION, _fit: fit, _draw: draw };
})();

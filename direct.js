/* direct.js — modo "tablet": el propio navegador habla con el láser por USB (WebUSB)
   y prepara los trabajos con el mismo código Python del servidor, ejecutado con Pyodide.
   Expone window.directApi(path, body) con las mismas rutas que server.py, así que
   la pantalla (index.html) funciona igual en los dos modos. */
(function () {
  "use strict";
  const LS = {
    get(k, d) { try { const v = localStorage.getItem("k40_" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("k40_" + k, JSON.stringify(v)); } catch (e) {} },
  };
  const MAX_JOG_MM = 100;
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const D = {
    cfg: { bed_w: LS.get("bed_w", 300), bed_h: LS.get("bed_h", 200), board: LS.get("board", "LASER-M2") },
    state: "disconnected", message: "", progress: "", x: 0, y: 0, paused: false,
    usb: new K40USB(), call: null, pyReady: null, wake: null, pyBase: "",
  };
  D.usb.onStatus = m => { D.progress = m; };

  // ------------------------------------------------------------- Python ----
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement("script"); s.src = src; s.onload = res;
      s.onerror = () => rej(new Error("No se pudo cargar " + src)); document.head.appendChild(s);
    });
  }
  async function loadPy() {
    D.message = "Cargando motor de cálculo…";
    await loadScript(D.pyBase + "pyodide/pyodide.js");
    const py = await loadPyodide({ indexURL: D.pyBase + "pyodide/" });
    const dir = "/home/pyodide";
    for (const f of ["egv.py", "interpolate.py", "LaserSpeed.py", "k40core.py", "k40web.py"]) {
      const r = await fetch(D.pyBase + "py/" + f);
      if (!r.ok) throw new Error("Falta el archivo py/" + f);
      py.FS.writeFile(dir + "/" + f, await r.text());
    }
    D.call = py.runPython("import sys\nif '/home/pyodide' not in sys.path: sys.path.insert(0,'/home/pyodide')\nimport k40web\nk40web.call");
    if (D.message.startsWith("Cargando")) D.message = "";
  }
  function ensurePy() {
    if (!D.pyReady) D.pyReady = loadPy().catch(e => { D.pyReady = null; D.message = "Error al cargar el motor: " + e.message; throw e; });
    return D.pyReady;
  }
  async function pycall(name, body) {
    await ensurePy();
    await sleep(0);   // deja respirar a la pantalla antes de un cálculo largo
    const cfg = Object.assign({}, D.cfg, { x: D.x, y: D.y });
    const r = JSON.parse(D.call(name, JSON.stringify(body || {}), JSON.stringify(cfg)));
    if (r.error) throw new Error(r.error);
    return r.ok;
  }
  const unb64 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };

  // ------------------------------------------------------------- estado ----
  const status = () => ({
    state: D.state, message: D.message, progress: D.progress,
    x_mm: Math.round(D.x * 100) / 100, y_mm: Math.round(D.y * 100) / 100,
    bed_mm: [D.cfg.bed_w, D.cfg.bed_h], board: D.cfg.board, simulation: false, mode: "usb", lost: !!D.lost,
  });
  const needLaser = () => { if (D.state === "disconnected" || D.state === "error" || !D.usb.dev) throw new Error("Láser no conectado. Pulsa Conectar."); };
  const needFree = () => { if (D.busy) throw new Error("Espera: el cabezal está yendo a casa."); };
  const needIdle = () => { if (D.state === "running" || D.state === "paused") throw new Error("Hay un trabajo en curso. Páralo con PARAR."); };

  if (navigator.usb) {
    navigator.usb.addEventListener("disconnect", e => {
      if (D.usb.dev && e.device === D.usb.dev) {
        D.usb.dev = null; D.usb.stopFlag.v = true; D.state = "disconnected"; D.message = "Se desconectó el cable USB";
      }
    });
  }

  // --------------------------------------------------------- movimientos ----
  async function rapid(dx, dy) {
    const nx = Math.min(Math.max(D.x + dx, 0), D.cfg.bed_w), ny = Math.min(Math.max(D.y + dy, 0), D.cfg.bed_h);
    const dxm = Math.round((nx - D.x) / 25.4 * 1000), dym = Math.round(-(ny - D.y) / 25.4 * 1000);
    if (dxm !== 0 || dym !== 0) {
      const r = await pycall("move", { dx_mils: dxm, dy_mils: dym });
      await D.usb.sendData(unb64(r.data), false);
    }
    D.x = nx; D.y = ny;
  }
  async function gotoXY(x, y) {
    const dx = x - D.x, dy = y - D.y;
    const steps = Math.max(1, Math.floor(Math.max(Math.abs(dx), Math.abs(dy)) / MAX_JOG_MM) + 1);
    for (let i = 0; i < steps; i++) await rapid(dx / steps, dy / steps);
  }

  // --------------------------------------------------------- trabajos -------
  async function wakeOn() { try { D.wake = await navigator.wakeLock.request("screen"); } catch (e) {} }
  async function wakeOff() { try { if (D.wake) await D.wake.release(); } catch (e) {} D.wake = null; }

  async function runJob(stages) {
    D.state = "running"; D.progress = ""; D.usb.stopFlag.v = false;
    await wakeOn();
    try {
      for (let n = 0; n < stages.length; n++) {
        const [label, b64] = stages[n];
        D.message = `Etapa ${n + 1}/${stages.length}: ${label}`;
        await D.usb.sendData(unb64(b64), true, p => { D.progress = "Enviando " + p.toFixed(0) + "%"; });
        if (D.usb.stopFlag.v) throw new Error("Action Stopped by User.");
      }
      D.state = "idle"; D.message = "Trabajo terminado"; D.progress = "100%";
    } catch (e) {
      D.state = D.usb.stopFlag.v ? "idle" : "error";
      D.message = "Trabajo detenido: " + (e && e.message || e);
    } finally { D.paused = false; await wakeOff(); }
  }
  const startJob = stages => { runJob(stages); };   // sin await: sigue en segundo plano

  // ------------------------------------------------------------ API ----------
  async function directApi(path, body) {
    body = body || {};
    switch (path) {
      case "/status": return status();

      case "/connect": {
        needIdle();
        if (!K40USB.supported()) throw new Error("Este navegador no permite USB. Usa Chrome en Android o el modo servidor en el PC.");
        let dev;
        try { dev = await K40USB.pick(); } catch (e) { throw new Error("No se eligió ningún dispositivo USB. (" + e.message + ")"); }
        D.state = "disconnected"; D.message = "Conectando…";
        try {
          if (D.usb.dev) await D.usb.release();
          await D.usb.open(dev);
          const h = await D.usb.sayHello();
          if (h === null) throw new Error("La placa no responde. ¿Está encendido el láser?");
          D.lost = true;   // al conectar no se sabe dónde está el cabezal (ya NO se sueltan los motores al conectar, como K40 Whisperer)
          D.state = "idle"; D.message = "Conectado";
        } catch (e) {
          try { await D.usb.release(); } catch (_) {}
          D.state = "error"; D.message = "No se pudo conectar: " + e.message;
          throw new Error(D.message);
        }
        ensurePy().catch(() => {});
        return status();
      }
      case "/disconnect": { needIdle(); await D.usb.release(); D.state = "disconnected"; D.message = ""; return status(); }

      case "/jog": {
        needLaser(); needIdle(); needFree();
        if (Math.abs(body.dx_mm || 0) > MAX_JOG_MM || Math.abs(body.dy_mm || 0) > MAX_JOG_MM) throw new Error("Movimiento demasiado grande (máx " + MAX_JOG_MM + " mm por orden).");
        D.usb.stopFlag.v = false; await rapid(body.dx_mm || 0, body.dy_mm || 0); return status();
      }
      case "/goto": {
        needLaser(); needIdle(); needFree();
        if (!(body.x_mm >= 0 && body.x_mm <= D.cfg.bed_w && body.y_mm >= 0 && body.y_mm <= D.cfg.bed_h)) throw new Error("Fuera del área de trabajo.");
        D.usb.stopFlag.v = false; await gotoXY(body.x_mm, body.y_mm); return status();
      }
      case "/home": {
        needLaser(); needIdle(); needFree();
        D.busy = true; D.usb.stopFlag.v = false; const prev = D.message; D.message = "Yendo a casa…";
        try { await D.usb.home(); D.x = D.y = 0; D.lost = !!D.usb.stopFlag.v; D.message = D.usb.stopFlag.v ? "Parado por el usuario" : "En casa (0,0)"; }
        catch (e) { D.message = prev; throw e; }
        finally { D.busy = false; }
        return status();
      }
      case "/unlock": { needLaser(); needIdle(); needFree(); await D.usb.unlockRail(); D.lost = true; return status(); }
      // Pruebas de casa: a = como Whisperer, b = repetida, c = bloquear motores y casa
      case "/home/test": {
        needLaser(); needIdle(); needFree();
        D.busy = true; D.usb.stopFlag.v = false; D.message = "Probando casa (" + body.mode + ")…";
        try {
          if (body.mode === "c") { await D.usb.lockRail(); await sleep(400); }
          await D.usb.homeRaw();
          if (body.mode === "b") { await sleep(5000); await D.usb.homeRaw(); }
          await sleep(body.mode === "b" ? 6000 : 9000);   // sin hablar con la placa mientras va a casa
          D.x = D.y = 0; D.lost = false; D.message = "Prueba de casa terminada";
        } finally { D.busy = false; }
        return status();
      }
      // El cabezal se ha movido a mano: no se mueve nada, solo se dice a la app dónde está.
      case "/setpos": {
        needLaser(); needIdle(); needFree();
        if (!(body.x_mm >= 0 && body.x_mm <= D.cfg.bed_w && body.y_mm >= 0 && body.y_mm <= D.cfg.bed_h)) throw new Error("Ese punto queda fuera de la mesa.");
        D.x = +body.x_mm; D.y = +body.y_mm; D.lost = false; return status();
      }

      case "/stop": {
        D.usb.stopFlag.v = true;
        if (D.usb.dev) { try { await D.usb.eStop(); } catch (e) {} }
        D.paused = false;
        if (D.state === "running" || D.state === "paused") D.message = "Parado por el usuario";
        return status();
      }
      case "/pause": {
        needLaser();
        if (D.state !== "running" && D.state !== "paused") throw new Error("No hay trabajo en curso.");
        await D.usb.pauseToggle();
        D.paused = !D.paused; D.state = D.paused ? "paused" : "running";
        return status();
      }

      case "/job/combo/preview": return (await pycall("combo_preview", body)).info;
      case "/job/combo": {
        needLaser(); needIdle(); needFree();
        const r = await pycall("combo", body);
        D.usb.stopFlag.v = false;
        await gotoXY(body.x_mm || 0, body.y_mm || 0);
        startJob(r.stages);
        return Object.assign({}, r.info, { started: true });
      }
      case "/job/frame": {
        needLaser(); needIdle(); needFree();
        D.usb.stopFlag.v = false;
        await gotoXY(body.x_mm, body.y_mm);
        const r = await pycall("frame", body);
        startJob(r.stages);
        return { started: true };
      }
      default: throw new Error("Orden no disponible en modo tablet: " + path);
    }
  }

  window.K40Direct = {
    api: directApi,
    ensurePy,
    getConfig: () => Object.assign({}, D.cfg),
    setConfig(c) {
      D.cfg = { bed_w: Math.max(50, +c.bed_w || 300), bed_h: Math.max(50, +c.bed_h || 200), board: c.board === "LASER-M3" ? "LASER-M3" : "LASER-M2" };
      LS.set("bed_w", D.cfg.bed_w); LS.set("bed_h", D.cfg.bed_h); LS.set("board", D.cfg.board);
    },
    setBase(b) { D.pyBase = b || ""; },
    _D: D,
  };
})();

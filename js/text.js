/* text.js — texto convertido en trazados (mm) con fuentes incluidas en la app (funciona sin internet). */
(function () {
  "use strict";
  const T = {};
  // [id, nombre, tipo]  — todas con licencia libre (SIL Open Font License), incluidas en la app
  T.FONTS = [
    ["sans", "Inter", "Modernas"], ["montserrat", "Montserrat", "Modernas"], ["poppins", "Poppins", "Modernas"], ["raleway", "Raleway", "Modernas"], ["nunito", "Nunito (suave)", "Modernas"],
    ["lato", "Lato", "Modernas"], ["quicksand", "Quicksand (fina y redonda)", "Modernas"], ["rubik", "Rubik", "Modernas"], ["archivoblack", "Archivo Black (muy gruesa)", "Modernas"],
    ["oswald", "Oswald (estrecha)", "Modernas"], ["barlowcond", "Barlow Condensed (estrecha)", "Modernas"], ["teko", "Teko (alta)", "Modernas"], ["bebas", "Bebas Neue (mayúsculas)", "Modernas"],
    ["anton", "Anton (gruesa)", "Modernas"], ["russo", "Russo One (deportiva)", "Modernas"], ["fredoka", "Fredoka (redondeada)", "Modernas"], ["baloo", "Baloo (infantil)", "Modernas"],
    ["serif", "Roboto Slab", "Clásicas"], ["bree", "Bree Serif", "Clásicas"], ["playfair", "Playfair Display", "Clásicas"], ["dmserif", "DM Serif Display", "Clásicas"], ["lora", "Lora", "Clásicas"],
    ["merriweather", "Merriweather", "Clásicas"], ["baskerville", "Libre Baskerville", "Clásicas"], ["cormorant", "Cormorant Garamond (elegante)", "Clásicas"], ["abril", "Abril Fatface", "Clásicas"], ["cinzel", "Cinzel (romana)", "Clásicas"],
    ["script", "Pacifico", "Manuscritas"], ["dancing", "Dancing Script", "Manuscritas"], ["courgette", "Courgette", "Manuscritas"], ["cookie", "Cookie", "Manuscritas"], ["yellowtail", "Yellowtail (retro)", "Manuscritas"],
    ["lobster", "Lobster", "Manuscritas"], ["satisfy", "Satisfy", "Manuscritas"], ["kaushan", "Kaushan Script (pincel)", "Manuscritas"], ["greatvibes", "Great Vibes (elegante)", "Manuscritas"],
    ["parisienne", "Parisienne", "Manuscritas"], ["alexbrush", "Alex Brush", "Manuscritas"], ["allura", "Allura (boda)", "Manuscritas"], ["pinyon", "Pinyon Script (caligrafía)", "Manuscritas"], ["sacramento", "Sacramento (fina)", "Manuscritas"],
    ["caveat", "Caveat (a mano)", "A mano"], ["patrick", "Patrick Hand", "A mano"], ["indie", "Indie Flower", "A mano"], ["shadows", "Shadows Into Light", "A mano"], ["gloria", "Gloria Hallelujah (cómic)", "A mano"],
    ["marker", "Permanent Marker (rotulador)", "A mano"], ["amatic", "Amatic SC (tiza)", "A mano"],
    ["stencil", "Allerta Stencil", "Para cortar (stencil)"], ["stardos", "Stardos Stencil", "Para cortar (stencil)"], ["sairastencil", "Saira Stencil", "Para cortar (stencil)"], ["bigstencil", "Big Shoulders Stencil (gruesa)", "Para cortar (stencil)"],
    ["bungee", "Bungee (rótulo)", "Decorativas"], ["righteous", "Righteous (retro)", "Decorativas"], ["bangers", "Bangers (cómic)", "Decorativas"], ["blackops", "Black Ops One (militar)", "Decorativas"],
    ["audiowide", "Audiowide (futurista)", "Decorativas"], ["orbitron", "Orbitron (espacial)", "Decorativas"], ["specialelite", "Special Elite (máquina de escribir)", "Decorativas"],
    ["rye", "Rye (oeste)", "Decorativas"], ["sancreek", "Sancreek (oeste)", "Decorativas"], ["creepster", "Creepster (terror)", "Decorativas"], ["fredericka", "Fredericka (tiza doble)", "Decorativas"],
    ["pixel", "Press Start (píxel)", "Decorativas"], ["gotica", "UnifrakturMaguntia (gótica)", "Decorativas"],
  ];

  // <option> agrupadas por tipo para los desplegables
  T.options = function (cur) {
    const groups = {}; for (const f of T.FONTS) (groups[f[2]] = groups[f[2]] || []).push(f);
    return Object.entries(groups).map(([g, l]) => `<optgroup label="${g}">${l.map(f => `<option value="${f[0]}" ${f[0] === cur ? "selected" : ""}>${f[1]}</option>`).join("")}</optgroup>`).join("");
  };
  // Muestra de una letra como trazado SVG (para el selector de letras)
  T.sample = async function (id, text, h) {
    const r = await T.build({ text, font: id, size: 10 }); const k = h / Math.max(r.h0, 1);
    return { d: r.paths.map(p => "M" + p.map(q => (q[0] * k).toFixed(1) + " " + (q[1] * k).toFixed(1)).join("L") + "Z").join(""), w: r.w0 * k, h: r.h0 * k };
  };
  const cache = {};
  T.load = function (id) {
    if (!cache[id]) cache[id] = fetch("fonts/" + id + ".woff").then(r => { if (!r.ok) throw new Error("Falta la fuente " + id); return r.arrayBuffer(); })
      .then(buf => opentype.parse(buf)).catch(e => { delete cache[id]; throw e; });
    return cache[id];
  };
  // t = {text, font, size (alto de mayúsculas en mm), spacing (em), lineHeight, align}
  T.build = async function (t) {
    const font = await T.load(t.font || "sans");
    const capH = (font.tables.os2 && font.tables.os2.sCapHeight) ? font.tables.os2.sCapHeight / font.unitsPerEm : 0.7;
    const fs = (t.size || 10) / capH, lh = fs * (t.lineHeight || 1.25);
    const lines = String(t.text || "").split("\n");
    const tol = Math.max(0.02, fs / 400);
    // texto en curva (una línea): curve de -100 a 100 = cuánto del círculo ocupa (100 = vuelta entera); + arriba, - abajo
    if (t.curve && Math.abs(t.curve) >= 1 && lines.length === 1 && lines[0].length) {
      const ln = lines[0], opt = { kerning: true, letterSpacing: t.spacing || 0 };
      const total = font.getAdvanceWidth(ln, fs, opt), ang = Math.min(Math.abs(t.curve), 100) / 100 * 2 * Math.PI;
      const R = total / ang, up = t.curve > 0, chars = Array.from(ln);
      let all = [], pre = "";
      for (const ch of chars) {
        const x0 = font.getAdvanceWidth(pre, fs, opt); pre += ch;
        const paths = KG.fromCommands(font.getPath(ch, x0, 0, fs, opt).commands, tol);
        for (const q of paths) all.push(q.map(([x, y]) => {
          const phi = (x - total / 2) / R;
          if (up) { const r = R - y; return [r * Math.sin(phi), -r * Math.cos(phi)]; }
          const r = R + y; return [r * Math.sin(phi), r * Math.cos(phi)];
        }));
      }
      if (window.ClipperLib && all.length) {
        try {
          const C = ClipperLib, S = 1000, cl = new C.Clipper(), out = new C.Paths();
          cl.AddPaths(all.filter(p => p.length > 2).map(p => p.map(q => ({ X: Math.round(q[0] * S), Y: Math.round(q[1] * S) }))), C.PolyType.ptSubject, true);
          cl.Execute(C.ClipType.ctUnion, out, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
          if (out.length) all = out.map(p => { const r = p.map(q => [q.X / S, q.Y / S]); r.push(r[0].slice()); return r; });
        } catch (e) { console.warn("unión de letras", e); }
      }
      const bb = KG.bbox(all);
      if (!bb) return { paths: [], w0: 1, h0: 1 };
      return { paths: all.map(p => p.map(v => [v[0] - bb.x, v[1] - bb.y])), w0: Math.max(bb.w, 0.1), h0: Math.max(bb.h, 0.1), radius: R };
    }
    const per = lines.map((ln, i) => {
      const path = font.getPath(ln, 0, i * lh, fs, { kerning: true, letterSpacing: t.spacing || 0 });
      const paths = KG.fromCommands(path.commands, tol);
      const adv = font.getAdvanceWidth(ln, fs, { kerning: true, letterSpacing: t.spacing || 0 });
      return { paths, adv };
    });
    const maxW = Math.max(...per.map(p => p.adv), 0.1);
    let all = [];
    for (const p of per) {
      const dx = t.align === "center" ? (maxW - p.adv) / 2 : t.align === "right" ? maxW - p.adv : 0;
      all = all.concat(p.paths.map(q => q.map(v => [v[0] + dx, v[1]])));
    }
    // Une los trazos que se solapan (en las letras enlazadas, como las manuscritas, las uniones se pisan
    // y quedaban huecas). Con la regla "nonzero" los huecos de verdad (dentro de la o, la a...) se mantienen.
    if (all.length && window.ClipperLib) {
      try {
        const C = ClipperLib, S = 1000, cl = new C.Clipper(), out = new C.Paths();
        cl.AddPaths(all.filter(p => p.length > 2).map(p => p.map(q => ({ X: Math.round(q[0] * S), Y: Math.round(q[1] * S) }))), C.PolyType.ptSubject, true);
        cl.Execute(C.ClipType.ctUnion, out, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
        if (out.length) all = out.map(p => { const r = p.map(q => [q.X / S, q.Y / S]); r.push(r[0].slice()); return r; });
      } catch (e) { console.warn("unión de letras", e); }
    }
    const bb = KG.bbox(all);
    if (!bb) return { paths: [], w0: 1, h0: 1 };
    return { paths: all.map(p => p.map(v => [v[0] - bb.x, v[1] - bb.y])), w0: Math.max(bb.w, 0.1), h0: Math.max(bb.h, 0.1) };
  };
  window.KT = T;
})();

/* text.js — texto convertido en trazados (mm) con fuentes incluidas en la app (funciona sin internet). */
(function () {
  "use strict";
  const T = {};
  T.FONTS = [
    ["sans", "Moderna (Inter)"],
    ["serif", "Clásica (Roboto Slab)"],
    ["script", "Manuscrita (Pacifico)"],
    ["stencil", "Plantilla para cortar (Allerta Stencil)"],
  ];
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
    const bb = KG.bbox(all);
    if (!bb) return { paths: [], w0: 1, h0: 1 };
    return { paths: all.map(p => p.map(v => [v[0] - bb.x, v[1] - bb.y])), w0: Math.max(bb.w, 0.1), h0: Math.max(bb.h, 0.1) };
  };
  window.KT = T;
})();

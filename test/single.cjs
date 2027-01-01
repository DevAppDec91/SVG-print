// Trait à passage unique (Relief SVG) et jointure biseautée (Relief SVG et Modèle 3D), vérifiés dans le G-code produit.
// Lancement : node test/single.cjs
const fs = require('fs');
const path = require('path');
const { DOMParser } = require('@xmldom/xmldom');
function patchedCura() {
  const t = fs.readFileSync(path.join(__dirname, 'slice3d.cjs'), 'utf8');
  const fn = t.slice(t.indexOf('function patchedCura()'), t.indexOf('function box('));
  return new Function('require', 'fs', 'path', '__dirname', `${fn}; return patchedCura();`)(require, fs, path, __dirname);
}
(async () => {
  let ok = true;
  const check = (c, m) => { console.log(`${c ? 'OK ' : 'ÉCHEC'} ${m}`); if (!c) ok = false; };
  const { parseSVG, bounds, SCALE } = await import('../src/core/svg.js');
  const { transformLines, linesArea } = await import('../src/core/slicer.js');
  const { slice } = await import('../src/core/gcode.js');
  const { defaultPrint, defaultFilament } = await import('../src/core/profiles.js');
  const { scarfLoop, scarfOuterWalls } = await import('../src/core/scarf.js');
  const { chainLines, singlePass } = await import('../src/core/single.js');
  const svg = (b) => `<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100">${b}</svg>`;
  // Segments extrudés du motif : [{ x0, y0, x1, y1, z, e, f (débit relatif) }]
  const relief = (body, over = {}) => {
    const r = parseSVG(svg(body), { DOMParser, mode: 'single' });
    const print = { ...defaultPrint('cc'), ...over }, fil = defaultFilament('cc');
    const lines = transformLines(r.lines, { scale: 1, centerX: 128, centerY: 128 });
    const res = slice(linesArea(lines, print.lineWidth), 'cc', print, fil, { lines });
    const w = print.lineWidth, h = 0.2, unit = (((w - h) * h + (Math.PI * h * h) / 4) * fil.flow) / (Math.PI * 0.875 ** 2);
    const segs = []; let x = 0, y = 0, z = 0, on = false;
    for (const l of res.gcode.split('\n')) {
      if (l.startsWith(';LAYER:')) on = +l.slice(7) >= Math.round(print.plateThickness / 0.2);
      if (!l.startsWith('G1 ')) continue;
      const q = (c) => { const m = new RegExp(`${c}(-?[\\d.]+)`).exec(l); return m ? +m[1] : null; };
      const X = q('X') ?? x, Y = q('Y') ?? y, E = q('E'); z = q('Z') ?? z;
      const d = Math.hypot(X - x, Y - y);
      if (on && E > 0 && d > 0) segs.push({ x0: x, y0: y, x1: X, y1: Y, z, e: E, d, k: E / d / unit });
      x = X; y = Y;
    }
    return { segs, res, r, matter: segs.reduce((a, s) => a + s.d * s.k, 0), run: segs.reduce((a, s) => a + s.d, 0) };
  };
  let t = relief('<path d="M10 20H90" stroke="#000" stroke-width="6" fill="none"/>');
  check(t.segs.length === 1 && Math.abs(t.run - 80) < 0.01, `trait de 6 mm de large : ${t.segs.length} passage de ${t.run.toFixed(1)} mm`);
  check(t.res.stats.layers === 6, `hauteur par défaut : une couche sur la plaque (${t.res.stats.layers} couches en tout)`);
  t = relief('<path d="M10 20H50"/><path d="M50 20H90"/><path d="M90 20H10" stroke="red"/><line x1="10" y1="20" x2="60" y2="20" stroke="#000"/>');
  check(Math.abs(t.run - 80) < 0.3, `lignes en double tracées une seule fois : ${t.run.toFixed(1)} mm`);
  t = relief('<path d="M10 50H90M50 10V90" stroke="#000"/>');
  const low = t.segs.filter((s) => s.k < 0.5);
  check(Math.abs(t.run - 160) < 0.1 && low.length === 1 && low[0].d < 0.5, `croisement : débit réduit sur ${low[0] && low[0].d.toFixed(2)} mm`);
  t = relief('<path d="M10 50H90M50 50V90" stroke="#000"/>');
  check(Math.abs(t.run - 120) < 0.4 && t.run < 119.95, `jonction en T : la ligne s'arrête au bord de l'autre (${t.run.toFixed(2)} mm)`);
  check(chainLines([{ pts: [[0, 0], [10, 0]] }, { pts: [[10, 10], [10, 0]] }, { pts: [[10, 10], [0, 10]] }, { pts: [[0, 0], [0, 10]] }]).length === 1, 'quatre segments bout à bout : une seule boucle');

  t = relief('<circle cx="50" cy="50" r="20" fill="#000"/>');
  const turn = 2 * Math.PI * 20, zs = t.segs.map((s) => s.z);
  check(Math.abs(t.matter - turn) < 0.1 && Math.abs(t.run - turn - 10) < 0.1, `cercle plein : un seul tour, matière ${t.matter.toFixed(1)} mm pour ${turn.toFixed(1)} mm`);
  check(Math.min(...zs) < 1.07 && Math.abs(zs[zs.length - 1] - 1.2) < 1e-6 && zs.every((z, i) => !i || z >= zs[i - 1] - 1e-9), `biseau : la buse monte de ${Math.min(...zs)} à ${Math.max(...zs)} mm`);
  check(t.segs[0].k < 0.25 && t.segs[t.segs.length - 1].k < 0.1, `débit : ${t.segs[0].k.toFixed(2)} au départ, ${t.segs[t.segs.length - 1].k.toFixed(2)} à la fin`);
  check(relief('<circle cx="50" cy="50" r="20"/>', { scarfSeam: false }).segs.every((s) => s.z > 1.19), 'option décochée : aucune montée progressive');
  t = relief('<circle cx="50" cy="50" r="20"/>', { plateThickness: 0 });
  check(t.segs.every((s) => Math.abs(s.z - 0.2) < 1e-6), 'sur le plateau (1re couche) : pas de biseau');
  const holes = (b) => parseSVG(svg(b), { DOMParser, mode: 'single' }).lines.length;
  check(holes('<rect width="100" height="100" fill="#fff"/><circle cx="50" cy="50" r="20"/><circle cx="50" cy="50" r="9" fill="white"/>') === 2, 'fond blanc ignoré, trou blanc tracé');
  const near = singlePass([{ pts: [[0, 0], [30, 0]] }, { pts: [[0, 0.45], [30, 0.45]] }], 0.45);
  check(near.length === 2, 'deux lignes voisines d’une largeur de buse : toutes deux tracées');
  check(scarfLoop([[0, 0], [1, 0], [1, 1], [0, 0]]) === null, 'boucle minuscule : jointure simple');

  // Modèle 3D : cylindre + cube, parois externes de CuraEngine
  const { makeObject, prepareSlice } = await import('../src/model3d/job.js');
  const { defaultJob } = await import('../src/model3d/settings.js');
  const { postProcess } = await import('../src/model3d/post.js');
  const { makeSliceCura } = await import('../src/model3d/engine-core.js');
  const { materialProfile } = await import('../src/core/materials.js');
  const tri = [], N = 64, R = 12, H = 6, P = (i, z) => [R * Math.cos((i / N) * 2 * Math.PI), R * Math.sin((i / N) * 2 * Math.PI), z];
  for (let i = 0; i < N; i++) tri.push(...P(i, 0), ...P(i + 1, 0), ...P(i + 1, H), ...P(i, 0), ...P(i + 1, H), ...P(i, H), 0, 0, 0, ...P(i + 1, 0), ...P(i, 0), 0, 0, H, ...P(i, H), ...P(i + 1, H));
  const o = makeObject({ name: 'cyl', parts: [{ name: 'c', positions: new Float32Array(tri) }] }); o.x = o.y = 128;
  const prep = prepareSlice([o], { ...defaultJob('cc'), support: 'none' }, [{ fil: materialProfile('petg_hs', 'cc'), color: '#888', slot: 0 }], false);
  const raw = await makeSliceCura(patchedCura())({ definition: prep.definition, command: prep.command, files: prep.files });
  const A = raw.gcode.split('\n'), S = scarfOuterWalls(A);
  const sumE = (l) => l.reduce((a, x) => { const m = /^G1 .*E([\d.]+)/.exec(x); return a + (m ? +m[1] : 0); }, 0);
  check(S.count === 29, `cylindre de 30 couches : ${S.count} jointures biseautées (1re couche exclue)`);
  check(Math.abs(sumE(S.lines) / sumE(A) - 1) < 2e-3, `matière inchangée : ${sumE(A).toFixed(2)} → ${sumE(S.lines).toFixed(2)} mm`);
  // Hauteur rétablie après chaque boucle, et jamais sous la couche précédente
  let layer = -1, type = '', z = 0, below = 0, zl = 0, bad = 0, ends = 0;
  for (const l of S.lines) {
    if (l.startsWith(';LAYER:')) { layer = +l.slice(7); below = zl; continue; }
    if (l.startsWith(';TYPE:')) { type = l.slice(6); continue; }
    const m = /^G[01] .*Z([\d.]+)/.exec(l); if (m) z = +m[1];
    if (/^G1 .*E\d/.test(l) && /[XY]/.test(l)) { if (layer > 0 && z < below - 1e-6) bad++; if (type !== 'WALL-OUTER') { zl = z; if (layer > 0 && Math.abs(z - below - 0.2) > 1e-3) ends++; } }
  }
  check(!bad && !ends, 'buse jamais sous la couche précédente, hauteur rétablie après la boucle');
  const ctx = { printerId: 'cc', tools: prep.tools, metadata: raw.metadata };
  const on = postProcess(raw.gcode, { ...ctx, scarf: true }), off = postProcess(raw.gcode, ctx);
  check(on.stats.scarfs === 29 && off.stats.scarfs === 0 && Math.abs(on.stats.maxZ - off.stats.maxZ) < 1e-6 && !/NaN|undefined/.test(on.gcode), `G-code final : hauteur ${on.stats.maxZ} mm, ${on.stats.layers} couches`);
  const vase = scarfOuterWalls([';LAYER:0', ';TYPE:WALL-OUTER', 'G0 X0 Y0 Z0.2', 'G1 X9 Y0 E1', ';LAYER:1', 'G0 X0 Y0 Z0.4', 'G1 X9 Y0 Z0.45 E1', 'G1 X9 Y9 Z0.5 E1', 'G1 X0 Y0 Z0.6 E1']);
  check(vase.count === 0, 'mode vase laissé tel quel');
  console.log(ok ? 'RÉSULTAT : OK' : 'RÉSULTAT : ÉCHEC');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });

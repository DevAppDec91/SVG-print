// Catalogue d'imprimantes : chaque modèle tranche un motif SVG et un cube 3D (CuraEngine),
// avec un G-code cohérent (démarrage, plateau, diamètre de filament, en-tête Griffin pour UltiMaker).
// Lancement : node test/catalog.cjs
const fs = require('fs');
const path = require('path');
function patchedCura() {
  const src = fs.readFileSync(require.resolve('cura-wasm/dist/cjs.js'), 'utf8');
  const old = "engine.FS.writeFile(\\'Model.stl\\', stl);";
  const build = fs.readFileSync(path.join(__dirname, '..', 'build.mjs'), 'utf8');
  const neu = eval(build.slice(build.indexOf("const neu = ") + 12, build.indexOf(";\n", build.indexOf("const neu = "))));
  const out = path.join(__dirname, 'out_cura_patched.cjs');
  fs.writeFileSync(out, src.replace(old, neu));
  return require(out).CuraWASM;
}
const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };

function cube(s) {
  const p = [];
  const v = (x, y, z) => p.push(x, y, z);
  const q = (a, b, c, d) => { v(...a); v(...b); v(...c); v(...a); v(...c); v(...d); };
  const P = [[0, 0, 0], [s, 0, 0], [s, s, 0], [0, s, 0], [0, 0, s], [s, 0, s], [s, s, s], [0, s, s]];
  q(P[0], P[3], P[2], P[1]); q(P[4], P[5], P[6], P[7]); q(P[0], P[1], P[5], P[4]);
  q(P[1], P[2], P[6], P[5]); q(P[2], P[3], P[7], P[6]); q(P[3], P[0], P[4], P[7]);
  return new Float32Array(p);
}

(async () => {
  let ok = true;
  const check = (c, m) => { console.log(`${c ? 'OK ' : 'ÉCHEC'} ${m}`); if (!c) ok = false; };
  const { DOMParser } = require('@xmldom/xmldom');
  const { parseSVG } = await import('../src/core/svg.js');
  const { transformPattern } = await import('../src/core/slicer.js');
  const { slice } = await import('../src/core/gcode.js');
  const { PRINTERS, defaultFilament, defaultPrint, printerOptions } = await import('../src/core/profiles.js');
  const { PROTOCOLS } = await import('../src/core/catalog.js');
  const { parseModel, toBinarySTL } = await import('../src/model3d/mesh.js');
  const { makeObject, prepareSlice } = await import('../src/model3d/job.js');
  const { postProcess } = await import('../src/model3d/post.js');
  const { defaultJob } = await import('../src/model3d/settings.js');
  const { makeSliceCura } = await import('../src/model3d/engine-core.js');
  const { materialProfile } = await import('../src/core/materials.js');
  const sliceCura = makeSliceCura(patchedCura());

  const ids = Object.keys(PRINTERS);
  const brands = new Set(ids.map((i) => PRINTERS[i].brand));
  check(['elegoo', 'creality', 'bambu', 'prusa', 'ultimaker'].every((b) => brands.has(b)), `${ids.length} modèles, marques : ${[...brands].join(', ')}`);
  check(ids.every((i) => PROTOCOLS[PRINTERS[i].proto]), 'chaque modèle a un protocole d’envoi et de surveillance');
  const opts = printerOptions('p1s');
  check((opts.match(/<option/g) || []).length === ids.length && /<option value="p1s" selected/.test(opts), 'liste de choix groupée par marque');

  const svg = parseSVG(fs.readFileSync(path.join(__dirname, 'sample.svg'), 'utf8'), { DOMParser });
  const bad = [];
  for (const id of ids) {
    const P = PRINTERS[id];
    // ---- Relief SVG
    const pat = transformPattern(svg.paths, { mirrorX: false, rotation: 0, width: 60, centerX: P.bed.x / 2, centerY: P.bed.y / 2 });
    const fil = defaultFilament(id, 'pla_hs');
    const r = slice(pat, id, { ...defaultPrint(id), polarity: 'positive' }, fil, {});
    const g = r.gcode;
    const xs = [...g.matchAll(/^G1 X([\d.]+) Y([\d.]+)/gm)];
    const maxX = Math.max(...xs.map((m) => +m[1])), maxY = Math.max(...xs.map((m) => +m[2]));
    const issues = [];
    if (/NaN|undefined/.test(g)) issues.push('NaN/undefined');
    if (maxX > P.bed.x || maxY > P.bed.y) issues.push(`hors plateau ${maxX}×${maxY}`);
    if (!/M109 S\d+|START_PRINT EXTRUDER_TEMP=\d+/.test(g)) issues.push('pas de chauffe buse');
    if (P.flavor === 'griffin' && !g.startsWith(';START_OF_HEADER\n;HEADER_VERSION:0.1\n;FLAVOR:Griffin')) issues.push('en-tête Griffin absent');
    if (P.filament === 2.85 && fil.diameter !== 2.85) issues.push('diamètre 2,85 non repris');
    // ---- Modèle 3D (CuraEngine)
    const o = makeObject(parseModel(toBinarySTL(cube(15)), 'cube.stl').objects[0]);
    o.x = P.bed.x / 2; o.y = P.bed.y / 2;
    const job = { ...defaultJob(id), support: 'none', printer: id };
    const prep = prepareSlice([o], job, [{ fil: materialProfile('pla_hs', id), color: '#202020', slot: 0 }], false);
    const res = await sliceCura({ definition: prep.definition, command: prep.command, files: prep.files });
    const post = postProcess(res.gcode, { printerId: id, tools: prep.tools, metadata: res.metadata, thumbnails: [] });
    const g3 = post.gcode;
    if (/NaN|undefined/.test(g3)) issues.push('3D : NaN/undefined');
    if (!(post.stats.layers >= 70 && post.stats.layers <= 80)) issues.push(`3D : ${post.stats.layers} couches`);
    if (P.flavor === 'griffin' && !g3.startsWith(';START_OF_HEADER')) issues.push('3D : en-tête Griffin absent');
    if (P.flavor === 'griffin' && !/;EXTRUDER_TRAIN\.0\.MATERIAL\.VOLUME_USED:[1-9]/.test(g3)) issues.push('3D : volume Griffin nul');
    // Le filament de 2,85 mm consomme ~2,65 fois moins de longueur que du 1,75 mm
    if (id === 'ums5' || id === 'p1s') fs.writeFileSync(path.join(__dirname, `out_catalog_${id}.gcode`), g3);
    if (issues.length) bad.push(`${id} : ${issues.join(', ')}`);
    else console.log(`   ${P.name.padEnd(26)} ${P.proto.padEnd(10)} SVG ${r.stats.layers ?? ''} couches, 3D ${post.stats.layers} couches, ${(post.stats.filamentMM / 1000).toFixed(2)} m`);
  }
  check(!bad.length, bad.length ? bad.join(' | ') : 'tous les modèles tranchent un G-code cohérent (SVG + 3D)');
  const um = fs.readFileSync(path.join(__dirname, 'out_catalog_ums5.gcode'), 'utf8');
  const bl = fs.readFileSync(path.join(__dirname, 'out_catalog_p1s.gcode'), 'utf8');
  const len = (t) => +((t.match(/;Filament used: ([\d.]+)m/) || [])[1]);
  check(len(um) > 0 && len(bl) / len(um) > 2.3 && len(bl) / len(um) < 3, `filament 2,85 mm (UltiMaker) : ${len(um)} m contre ${len(bl)} m en 1,75 mm`);
  console.log(ok ? 'RÉSULTAT : OK' : 'RÉSULTAT : ÉCHEC');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });

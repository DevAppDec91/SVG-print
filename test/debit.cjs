// Débit réellement demandé dans le G-code : il ne doit pas dépasser le débit volumique max du filament.
// Lancement : node test/debit.cjs
const fs = require('fs');
const path = require('path');
function patchedCura() {
  const t = fs.readFileSync(path.join(__dirname, 'slice3d.cjs'), 'utf8');
  const fn = t.slice(t.indexOf('function patchedCura()'), t.indexOf('function box('));
  return new Function('require', 'fs', 'path', '__dirname', `${fn}; return patchedCura();`)(require, fs, path, __dirname);
}
const AREA = Math.PI * 0.875 ** 2;
/** Débit de pointe (mm³/s) par type de ligne ; f0 : couche de départ. */
function peaks(gcode) {
  const r = {}; let x = 0, y = 0, z = 0, f = 0, type = '', layer = -1;
  for (const l of gcode.split('\n')) {
    if (l.startsWith(';LAYER:')) { layer = +l.slice(7); continue; }
    if (l.startsWith(';TYPE:')) { type = l.slice(6).trim(); continue; }
    if (!/^G[01] /.test(l)) continue;
    const q = (c) => { const m = new RegExp(`\\b${c}(-?[\\d.]+)`).exec(l); return m ? +m[1] : null; };
    const X = q('X') ?? x, Y = q('Y') ?? y, Z = q('Z') ?? z, E = q('E'); f = q('F') ?? f;
    const d = Math.hypot(X - x, Y - y, Z - z);
    if (layer >= 0 && E > 0 && d > 1) { const k = `${type}${layer === 0 ? ' (1re couche)' : ''}`; r[k] = Math.max(r[k] || 0, ((E * AREA) / d) * (f / 60)); }
    x = X; y = Y; z = Z;
  }
  return r;
}
const top = (p) => Object.entries(p).sort((a, b) => b[1] - a[1])[0];
function box(x0, y0, z0, x1, y1, z1) {
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  return [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].flatMap((t) => t.flatMap((i) => v[i]));
}
(async () => {
  let ok = true;
  const check = (c, m) => { console.log(`${c ? 'OK ' : 'ÉCHEC'} ${m}`); if (!c) ok = false; };
  const { makeObject, prepareSlice } = await import('../src/model3d/job.js');
  const { defaultJob } = await import('../src/model3d/settings.js');
  const { postProcess } = await import('../src/model3d/post.js');
  const { makeSliceCura } = await import('../src/model3d/engine-core.js');
  const { materialProfile, MATERIAL_IDS } = await import('../src/core/materials.js');
  const { defaultPrint } = await import('../src/core/profiles.js');
  const { slice } = await import('../src/core/gcode.js');
  const cura = makeSliceCura(patchedCura());
  const run = async (fil, pid, over) => {
    // Pont en T : parois, remplissage, dessus et supports
    const o = makeObject({ name: 't', parts: [{ name: 't', positions: new Float32Array([...box(0, 0, 0, 30, 30, 6), ...box(-15, 0, 5.9, 45, 30, 10)]) }] }); o.x = o.y = 110;
    const job = { ...defaultJob(pid), support: 'part', infill: 30, ...over };
    const p = prepareSlice([o], job, [{ fil, color: '#888', slot: 0 }], false);
    const raw = await cura({ definition: p.definition, command: p.command, files: p.files });
    return top(peaks(postProcess(raw.gcode, { printerId: pid, tools: p.tools, metadata: raw.metadata, scarf: true }).gcode));
  };
  const LIM = 1.01; // arrondis du G-code
  const line = (n, [t, q], fil) => check(q <= fil.maxVolumetric * LIM, `${n} : pointe ${q.toFixed(2)} mm³/s sur ${fil.maxVolumetric} (${Math.round((q / fil.maxVolumetric) * 100)} %, ${t})`);
  for (const pid of ['cc', 'k1']) for (const id of MATERIAL_IDS) { const fil = materialProfile(id, pid); line(`${pid} ${id}`, await run(fil, pid, {}), fil); }
  const tpu = materialProfile('tpu', 'cc');
  for (const h of [0.12, 0.28]) line(`cc tpu couche ${h}`, await run(tpu, 'cc', { layerHeight: h }), tpu);
  line('cc tpu 1re couche très écrasée', await run(tpu, 'cc', { firstLayer: 'strong' }), tpu);
  const gras = { ...tpu, flow: 1.1 };
  line('cc tpu débit 110 %', await run(gras, 'cc', {}), gras);
  const large = await run(tpu, 'cc', { expert: { infill_line_width: 0.6, wall_line_width_x: 0.6 } });
  line('cc tpu lignes élargies à 0,6 mm (expert)', large, tpu);
  // Relief SVG
  const sq = [[{ X: 50000, Y: 50000 }, { X: 90000, Y: 50000 }, { X: 90000, Y: 90000 }, { X: 50000, Y: 90000 }]];
  for (const fil of [tpu, gras]) line(`relief SVG tpu débit ${Math.round(fil.flow * 100)} %`, top(peaks(slice(sq, 'cc', defaultPrint('cc'), fil, {}).gcode)), fil);
  // Calibration « Débit volumique max » : le débit imprimé à une hauteur est celui que le test annonce
  const { buildTest } = await import('../src/core/calibration.js');
  const petg = materialProfile('petg_hs', 'cc'), T = buildTest('maxflow', { from: 4, to: 20 }, 'cc', { x: 256, y: 256 }, 'petg_hs');
  const co = T.objects.map((q) => { const m = makeObject({ name: 'c', parts: [{ name: 'c', positions: q.positions }] }); m.x = q.x; m.y = q.y; return m; });
  const cp = prepareSlice(co, { ...defaultJob('cc'), support: 'none', layerHeight: 0.2, ...T.job }, [{ fil: petg, color: '#888', slot: 0 }], false);
  const cr = await cura({ definition: cp.definition, command: cp.command, files: cp.files });
  const cg = T.transform(postProcess(cr.gcode, { printerId: 'cc', tools: cp.tools, metadata: cr.metadata }).gcode);
  const cut = cg.slice(cg.indexOf(';LAYER:125\n'), cg.indexOf(';LAYER:126\n')), got = top(peaks(cut))[1], want = T.rawAt(25.2);
  check(Math.abs(got / want - 1) < 0.03, `calibration du débit max : ${got.toFixed(2)} mm³/s imprimés pour ${want} annoncés à 25 mm`);
  console.log(ok ? 'RÉSULTAT : OK' : 'RÉSULTAT : ÉCHEC');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });

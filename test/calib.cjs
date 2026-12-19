// Impressions de calibration : chaque test est tranché par CuraEngine puis modifié couche par couche.
// Lancement : node test/calib.cjs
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

(async () => {
  let ok = true;
  const check = (c, m) => { console.log(`${c ? 'OK ' : 'ÉCHEC'} ${m}`); if (!c) ok = false; };
  const { parseModel, toBinarySTL } = await import('../src/model3d/mesh.js');
  const { makeObject, prepareSlice } = await import('../src/model3d/job.js');
  const { postProcess } = await import('../src/model3d/post.js');
  const { defaultJob } = await import('../src/model3d/settings.js');
  const { makeSliceCura } = await import('../src/model3d/engine-core.js');
  const { PRINTERS } = await import('../src/core/profiles.js');
  const { materialProfile } = await import('../src/core/materials.js');
  const C = await import('../src/core/calibration.js');
  const sliceCura = makeSliceCura(patchedCura());

  // Fiche de calibration : sans réglage → valeurs par défaut ; avec réglages → repris au tranchage
  const cal = C.newCalibration({ name: 'eSUN PLA+ noir', base: 'pla_hs', machine: { model: 'cc', ip: '192.168.1.50', name: 'Centauri 1' } });
  let p = materialProfile(cal.id, 'cc');
  const d = materialProfile('pla_hs', 'cc');
  check(p.nozzle === d.nozzle && p.flow === d.flow && !p.calibrated, 'filament non calibré : réglages par défaut du PLA HS');
  C.recordResult(cal.id, 'temp', 'nozzle', 215, 'étage 4');
  C.updateCalibration(cal.id, (c) => { c.params.flowPct = 96.5; c.params.pressureAdvance = 0.025; c.params.retractLength = 0.6; c.params.maxVolumetric = 18; });
  p = materialProfile(cal.id, 'cc');
  check(p.nozzle === 215 && p.nozzleFirst === 215 + (d.nozzleFirst - d.nozzle) && p.flow === 0.965 && p.pressureAdvance === 0.025 && p.retractLength === 0.6 && p.maxVolumetric === 18 && p.calibrated,
    'filament calibré : température, débit, avance de pression, rétraction et débit max repris');
  check(materialProfile(cal.id, 'k1').calibMismatch === true, 'calibré pour la Centauri : signalé sur la K1');

  const P = PRINTERS.cc;
  for (const id of Object.keys(C.TESTS)) {
    const vals = C.testDefaults(id, cal.id);
    const t = C.buildTest(id, vals, 'cc', P.bed, cal.id);
    const objs = t.objects.map((m) => { const o = makeObject(parseModel(toBinarySTL(m.positions), `${m.name}.stl`).objects[0]); o.x = m.x; o.y = m.y; return o; });
    const job = { ...defaultJob('cc'), support: 'none', layerHeight: 0.2, ...t.job, printer: 'cc' };
    const prep = prepareSlice(objs, job, [{ fil: materialProfile(cal.id, 'cc'), color: '#202020', slot: 0 }], false);
    const res = await sliceCura({ definition: prep.definition, command: prep.command, files: prep.files });
    const post = postProcess(res.gcode, { printerId: 'cc', tools: prep.tools, metadata: res.metadata, thumbnails: [] });
    const g = t.transform(post.gcode);
    fs.writeFileSync(path.join(__dirname, `out_calib_${id}.gcode`), g);
    const L = post.stats.layers;
    if (id === 'temp') {
      const m = [...g.matchAll(/^M10[49] S(\d+) ; calibration/gm)].map((x) => +x[1]);
      check(m.length === t.bands.length && m[0] === t.bands[0].value && m[m.length - 1] === t.bands[t.bands.length - 1].value, `température : ${m.join(' → ')} °C (${L} couches)`);
      check(/SET_PRESSURE_ADVANCE ADVANCE=0.025/.test(g), 'avance de pression calibrée dans le démarrage');
    }
    if (id === 'flow') {
      const m = [...new Set([...g.matchAll(/^M221 S([\d.]+)/gm)].map((x) => +x[1]))];
      check(t.bands.every((b, i) => m.includes(+(92 + 2 * i).toFixed(1))), `débit : multiplicateurs ${m.sort((a, b) => a - b).join(', ')} %`);
      check(t.bands[4].value === 96.5, `carré du milieu = débit actuel (${t.bands[4].text})`);
    }
    if (id === 'pa') {
      const m = [...g.matchAll(/^SET_PRESSURE_ADVANCE ADVANCE=([\d.]+)$/gm)].map((x) => +x[1]);
      check(m.length >= L - 1 && m[m.length - 1] > m[1] && Math.abs(m[m.length - 1] - t.heightToValue(40)) < 0.01, `avance de pression : ${m[1]} → ${m[m.length - 1]} s sur ${m.length} couches`);
      check(Math.abs(t.heightToValue(20) - 0.04) < 0.001, 'hauteur 20 mm → 0,04 s');
    }
    if (id === 'retract') {
      const m = [...new Set([...g.matchAll(/^G1 F\d+(?:\.\d+)? E-([\d.]+)$/gm)].map((x) => +x[1]))].sort((a, b) => a - b);
      check(m.length >= t.bands.length - 1 && m[m.length - 1] === 2, `rétraction : ${m.length} longueurs, ${m[0]} → ${m[m.length - 1]} mm`);
    }
    if (id === 'maxflow') {
      const fs2 = [...g.matchAll(/^G1 F(\d+) X/gm)].map((x) => +x[1]);
      check(/spiralize|magic/.test(prep.command) && fs2.length > 100 && fs2[fs2.length - 1] > fs2[10] * 2, `débit max : vitesse ${Math.round(fs2[10] / 60)} → ${Math.round(fs2[fs2.length - 1] / 60)} mm/s`);
      check(Math.abs(t.rawAt(26) - 15.5) < 0.6, `hauteur 26 mm → ${t.rawAt(26)} mm³/s`);
    }
  }
  console.log(ok ? 'RÉSULTAT : OK' : 'RÉSULTAT : ÉCHEC');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });

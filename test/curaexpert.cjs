// Supports posés sur la pièce, surplombs rendus imprimables et réglages experts façon Cura.
// Lancement : node test/curaexpert.cjs
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
function patchedCura() {
  const src = fs.readFileSync(require.resolve('cura-wasm/dist/cjs.js'), 'utf8');
  const old = "engine.FS.writeFile(\\'Model.stl\\', stl);";
  const build = fs.readFileSync(path.join(root, 'build.mjs'), 'utf8');
  const neu = eval(build.slice(build.indexOf("const neu = ") + 12, build.indexOf(";\n", build.indexOf("const neu = "))));
  const out = path.join(__dirname, 'out_cura_patched.cjs');
  fs.writeFileSync(out, src.replace(old, neu));
  return require(out).CuraWASM;
}
const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
function boxTri(x0, y0, z0, x1, y1, z1) {
  const P = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const o = []; const q = (a, b, c, d) => o.push(...P[a], ...P[b], ...P[c], ...P[a], ...P[c], ...P[d]);
  q(0, 3, 2, 1); q(4, 5, 6, 7); q(0, 1, 5, 4); q(1, 2, 6, 5); q(2, 3, 7, 6); q(3, 0, 4, 7); return o;
}
// Couches : [{ z, moves: [{ type, x, y }] }]
function layers(gcode) {
  const out = []; let z = 0, type = '', cur = null;
  for (const l of gcode.split('\n')) {
    if (l.startsWith(';LAYER:')) { cur = { z: 0, moves: [] }; out.push(cur); }
    const m = /^G[01] .*Z([\d.]+)/.exec(l); if (m) { z = +m[1]; if (cur) cur.z = z; }
    if (l.startsWith(';TYPE:')) type = l.slice(6);
    const e = /^G1 (?:F[\d.]+ )?X([\d.]+) Y([\d.]+) (?:Z[\d.]+ )?E/.exec(l);
    if (e && cur) cur.moves.push({ type, x: +e[1], y: +e[2] });
  }
  return out;
}

(async () => {
  let ok = true;
  const check = (c, m) => { console.log(`${c ? 'OK ' : 'ÉCHEC'} ${m}`); if (!c) ok = false; };
  const { ALL_FIELDS, PRINT_EXPERT, FILAMENT_EXPERT, cleanExpert, autoValues } = await import('../src/model3d/curaexpert.js');
  const { CURA_DEFAULTS } = await import('../src/model3d/cura-defaults.js');
  const { makeObject, prepareSlice } = await import('../src/model3d/job.js');
  const { defaultJob, buildCura } = await import('../src/model3d/settings.js');
  const { makeSliceCura } = await import('../src/model3d/engine-core.js');
  const { materialProfile } = await import('../src/core/materials.js');
  const sliceCura = makeSliceCura(patchedCura());

  // ---- 1. Chaque réglage proposé existe dans le CuraEngine embarqué, avec le bon type
  const d = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/cura-wasm/src/definitions/fdmprinter.def.json')));
  const all = {}; (function w(o) { for (const [k, v] of Object.entries(o || {})) { all[k] = v; w(v.children); } })(d.settings);
  const bad = [];
  for (const f of ALL_FIELDS) {
    const s = all[f.k];
    if (!s) { bad.push(`${f.k} absent`); continue; }
    if (f.t === 'b' && s.type !== 'bool') bad.push(`${f.k} ${s.type}`);
    if (f.t === 'n' && !['float', 'int'].includes(s.type)) bad.push(`${f.k} ${s.type}`);
    if (f.t === 'e') for (const o of Object.keys(f.o)) if (!s.options || !(o in s.options)) bad.push(`${f.k}=${o}`);
    if (CURA_DEFAULTS[f.k] !== s.default_value) bad.push(`${f.k} : défaut à régénérer`);
  }
  const keys = ALL_FIELDS.map((f) => f.k);
  check(!bad.length && new Set(keys).size === keys.length, `${PRINT_EXPERT.length} catégories d’impression + ${FILAMENT_EXPERT.length} de filament, ${keys.length} réglages Cura valides${bad.length ? ' — ' + bad.join(', ') : ''}`);
  const ce = cleanExpert({ ironing_enabled: 'true', z_seam_type: 'nimporte', brim_gap: 9, skirt_line_count: '', inconnu: 3 });
  check(ce.ironing_enabled === true && !('z_seam_type' in ce) && ce.brim_gap === 1 && !('skirt_line_count' in ce) && !('inconnu' in ce), 'valeurs nettoyées (bornes, listes, champs vides = automatique)');

  // ---- Formules de Cura : valeurs dérivées connues
  const { resolveCura } = await import('../src/model3d/curavalues.js');
  const R1 = resolveCura({ infill_sparse_density: 20, infill_pattern: 'grid', layer_height: 0.2, top_thickness: 1 }, [{}]);
  const R2 = resolveCura({ support_infill_rate: 10, support_pattern: 'triangles', support_interface_density: 50, support_interface_pattern: 'lines' }, [{}, { support_infill_rate: 30 }]);
  check(R1.global.infill_line_distance === 4 && R1.global.top_layers === 5 && !R1.errors.length
    && R2.global.support_line_distance === 12 && R2.tools[1].support_line_distance === 4 && R2.global.support_roof_line_distance === 0.8 && !R2.errors.length,
  `formules de Cura évaluées (écart remplissage 20 % grille ${R1.global.infill_line_distance} mm, couches du dessus ${R1.global.top_layers}, toit 50 % ${R2.global.support_roof_line_distance} mm)`);

  // ---- 2. Pièce : marche 40×20×8, pilier au fond, plateau en surplomb à 26..30 mm au-dessus de la marche
  const pos = new Float32Array([...boxTri(0, 0, 0, 40, 20, 8), ...boxTri(30, 0, 0, 40, 20, 30), ...boxTri(0, 0, 26, 40, 20, 30)]);
  const slice = async (over, filCura) => {
    const o = makeObject({ name: 'marche', parts: [{ name: 'p', positions: pos }] }); o.x = 128; o.y = 128;
    const fil = materialProfile('pla_hs', 'cc');
    if (filCura) fil.cura = filCura;
    const job = { ...defaultJob('cc'), ...over };
    const prep = prepareSlice([o], job, [{ fil, color: '#888', slot: 0 }], false);
    const res = await sliceCura({ definition: prep.definition, command: prep.command, files: prep.files });
    return { gcode: res.gcode, L: layers(res.gcode), command: prep.command };
  };
  const sup = (L) => L.filter((l) => l.moves.some((m) => /SUPPORT/.test(m.type)));
  const nSup = (L) => L.reduce((a, l) => a + l.moves.filter((m) => /SUPPORT/.test(m.type)).length, 0);

  const tree = await slice({ support: 'tree' });
  const part = await slice({ support: 'part' });
  const tz = Math.min(...sup(tree.L).map((l) => l.z)), pz = Math.min(...sup(part.L).map((l) => l.z));
  check(tz < 1, `arborescents : partent du plateau (z ${tz} mm), ${nSup(tree.L)} mouvements`);
  check(pz >= 8.5 && pz < 9, `posés sur la pièce : partent du dessus de la marche, 2 couches vides au-dessus (z ${pz} mm)`);
  check(nSup(part.L) < nSup(tree.L) / 3, `posés sur la pièce : ${nSup(part.L)} mouvements de support contre ${nSup(tree.L)}`);
  const floor = part.L.filter((l) => l.z < 12 && l.moves.some((m) => m.type === 'SUPPORT-INTERFACE'));
  check(floor.length === 0, 'pas de semelle dense collée sur la pièce (support facile à retirer)');
  // Toit d'interface aéré : ~60 % de densité (lignes), et non plein ; une seule couche vide sous la pièce
  const len = (l, re) => { let n = 0, p = null; for (const m of l.moves) { if (p && re.test(m.type) && Math.hypot(m.x - p.x, m.y - p.y) < 40) n += Math.hypot(m.x - p.x, m.y - p.y); p = m; } return n; };
  const roofL = part.L.filter((l) => l.moves.some((m) => m.type === 'SUPPORT-INTERFACE'));
  const roofTop = roofL[roofL.length - 1];
  const dens = len(roofTop, /INTERFACE/) * 0.42 / (30 * 20);
  check(dens > 0.25 && dens < 0.55, `toit d’interface à ${Math.round(dens * 100)} % (lignes espacées, se décolle)`);
  const slabFirst = part.L.find((l) => l.z > 26 && l.moves.some((m) => /WALL/.test(m.type) && m.x < 138));
  check(slabFirst && Math.abs(slabFirst.z - roofTop.z - 0.4) < 0.01, `une couche vide entre le support (${roofTop.z} mm) et la pièce (${slabFirst && slabFirst.z} mm)`);
  // Niveaux de retrait : écart sous la pièce, densité du toit et débit réellement appliqués
  const removal = async (r, layerHeight = 0.2) => {
    const s = await slice({ support: 'part', supportRemoval: r, layerHeight });
    const rl = s.L.filter((l) => l.moves.some((m) => m.type === 'SUPPORT-INTERFACE'));
    const top = rl[rl.length - 1];
    const first = s.L.find((l) => l.z > 25.9 && l.moves.some((m) => /WALL/.test(m.type) && m.x < 138));
    return { gap: +(first.z - layerHeight - top.z).toFixed(2), roof: len(top, /INTERFACE/), flow: +/-e0 .*?-s support_interface_material_flow=([\d.]+)/.exec(s.command)[1] };
  };
  const RV = await removal('veryeasy'), RE = await removal('easy'), RB = await removal('balanced'), RC = await removal('clean');
  check(RV.gap === 0.4 && RE.gap === 0.2 && RB.gap === 0.2 && RC.gap === 0.2, `retrait des supports : écart ${RV.gap} mm (très facile), ${RE.gap} mm (autres) en couches de 0,2`);
  check(RV.roof < RE.roof && RE.roof < RB.roof * 0.75 && RB.roof < RC.roof && RV.flow < RE.flow && RE.flow < RB.flow,
    `retrait des supports : contact croissant ${[RV, RE, RB, RC].map((x) => Math.round(x.roof)).join(' < ')} mm de lignes, débit ${RV.flow} < ${RE.flow} < ${RB.flow} %`);
  check((await removal('easy', 0.12)).gap === 0.24, 'retrait facile en couches de 0,12 : deux couches vides (0,24 mm)');
  check(/ -s support_roof_density=77 /.test((await slice({ support: 'part', supportRemoval: 'veryeasy', expert: { support_roof_density: 77 } })).command), 'réglage expert prioritaire sur le niveau de retrait');
  const lowPart = part.L.filter((l) => l.z < 8).some((l) => l.moves.some((m) => /SUPPORT/.test(m.type)));
  check(!lowPart, 'aucun support sous 8 mm : rien ne descend au plateau');

  // ---- Densité de remplissage réellement appliquée (réglages dérivés recalculés comme Cura)
  const fillLen = async (infill) => { const r = await slice({ support: 'none', infill, pattern: 'grid' }); const l = r.L.find((x) => Math.abs(x.z - 5) < 0.11); return len(l, /FILL/); };
  const f20 = await fillLen(20), f60 = await fillLen(60);
  check(f60 / f20 > 2.5 && f60 / f20 < 3.5, `remplissage 20 % → 60 % : ${Math.round(f20)} → ${Math.round(f60)} mm de lignes (×${(f60 / f20).toFixed(1)})`);

  // ---- 3. Surplombs rendus imprimables : la pièce s'élargit sous le plateau, sans support
  const none = await slice({ support: 'none' });
  const cone = await slice({ support: 'none', overhangPrintable: true, supportAngle: 50 });
  const at = (L, z) => L.find((l) => Math.abs(l.z - z) < 0.11);
  const minX = (l) => Math.min(...l.moves.filter((m) => /WALL/.test(m.type)).map((m) => m.x));
  const x0 = minX(at(none.L, 20)), x1 = minX(at(cone.L, 20));
  check(x1 < x0 - 3 && /conical_overhang_enabled=true/.test(cone.command), `surplombs imprimables : à 20 mm, la paroi va jusqu’à X ${x1.toFixed(1)} au lieu de ${x0.toFixed(1)}`);

  // ---- 4. Réglages experts réellement appliqués par CuraEngine
  const base = await slice({ support: 'none', adhesion: 'skirt' });
  const exp = await slice({ support: 'none', adhesion: 'skirt', expert: { skirt_line_count: 4, magic_fuzzy_skin_enabled: true, ironing_enabled: true, z_seam_type: 'random' } }, { cool_fan_speed_0: 60 });
  // Longueur de jupe extrudée sur la 1re couche (≈ 4 fois plus avec 4 lignes)
  const skirt = (L) => { let n = 0, p = null; for (const m of L[0].moves) { if (m.type === 'SKIRT' && p) n += Math.hypot(m.x - p.x, m.y - p.y); p = m; } return Math.round(n); };
  const outer = (L) => L.reduce((a, l) => a + l.moves.filter((m) => m.type === 'WALL-OUTER').length, 0);
  // Un tour de jupe ≈ périmètre de la pièce (40 × 20) écartée de 3 mm ; sans réglage, Cura fait 2 tours (250 mm minimum)
  const tour = 2 * (46 + 26), t0 = skirt(base.L) / tour, t1 = skirt(exp.L) / tour;
  check(Math.round(t0) === 2 && Math.round(t1) === 4, `lignes de jupe : ${t0.toFixed(1)} → ${t1.toFixed(1)} tours (réglage : 4)`);
  check(outer(exp.L) > 2 * outer(base.L), `surface texturée : paroi externe ${outer(base.L)} → ${outer(exp.L)} mouvements`);
  const fan0 = (g) => { const i = g.indexOf(';LAYER:0'); const j = g.indexOf(';LAYER:1'); return (g.slice(i, j).match(/M106 S(\d+)/) || [])[1]; };
  check(fan0(base.gcode) === undefined && Math.abs(+fan0(exp.gcode) - 153) <= 1, `filament : ventilateur 1re couche 60 % (M106 S${fan0(exp.gcode)})`);
  const av = autoValues(exp.command);
  check(av.ironing_enabled === 'true' && av.z_seam_type === 'random', 'réglages d’impression transmis aussi à l’extrudeur');
  const plain = autoValues(buildCura({ ...defaultJob('cc'), printer: 'cc' }, [{ fil: materialProfile('pla_hs', 'cc'), color: '#888' }], [], { startGcode: '', endGcode: '' }).command);
  check(plain.speed_wall_0 > 0 && plain.support_structure === 'tree', `valeurs automatiques lues pour l’affichage (paroi externe ${plain.speed_wall_0} mm/s)`);

  // ---- 5. Beaucoup de réglages à la fois : CuraEngine tranche toujours
  const many = {
    adaptive_layer_height_enabled: true, outer_inset_first: true, alternate_extra_perimeter: true, z_seam_type: 'back', z_seam_position: 'front',
    xy_offset_layer_0: -0.1, hole_xy_offset: 0.1, roofing_layer_count: 1, top_bottom_pattern: 'zigzag', ironing_enabled: true,
    infill_wall_line_count: 1, gradual_infill_steps: 2, infill_sparse_thickness: 0.4, zig_zaggify_infill: true, infill_support_enabled: true,
    acceleration_enabled: true, acceleration_print: 4000, jerk_enabled: true, retraction_combing: 'all', support_pattern: 'gyroid',
    support_conical_enabled: true, support_brim_enable: true, support_wall_count: 1, brim_gap: 0.2, bridge_wall_speed: 20,
    conical_overhang_enabled: false, magic_fuzzy_skin_enabled: true, small_hole_max_size: 2, slicing_tolerance: 'inclusive',
  };
  const big = await slice({ support: 'part', expert: many }, { coasting_enable: true, wall_0_material_flow: 95, cool_min_layer_time: 8 });
  check(big.L.length > 50 && /;TYPE:SUPPORT/.test(big.gcode), `${Object.keys(many).length + 3} réglages experts ensemble : ${big.L.length} couches, supports posés sur la pièce`);

  console.log(ok ? 'RÉSULTAT : OK' : 'RÉSULTAT : ÉCHEC');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });

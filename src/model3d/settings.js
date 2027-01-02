// Réglages d'impression 3D → définitions et ligne de commande CuraEngine.
import { PRINTERS } from '../core/profiles.js';
import { cleanExpert } from './curaexpert.js';
import { resolveCura } from './curavalues.js';

// Préréglages proposés dans l'onglet Modèle 3D
export const QUALITY = {
  fast: { label: 'Rapide', layerHeight: 0.28, walls: 2, topLayers: 3, bottomLayers: 3, infill: 15, pattern: 'grid' },
  standard: { label: 'Standard', layerHeight: 0.2, walls: 3, topLayers: 4, bottomLayers: 4, infill: 20, pattern: 'gyroid' },
  strong: { label: 'Solide', layerHeight: 0.2, walls: 4, topLayers: 5, bottomLayers: 5, infill: 40, pattern: 'gyroid' },
  max: { label: 'Résistance max', layerHeight: 0.2, walls: 6, topLayers: 6, bottomLayers: 6, infill: 60, pattern: 'gyroid' },
};
export const INFILL_PATTERNS = { gyroid: 'Gyroïde (solide dans tous les sens)', cubic: 'Cubique', grid: 'Grille', lines: 'Lignes', triangles: 'Triangles' };

// Première couche : débit et largeur de ligne augmentés pour l'écraser sur le plateau
export const FIRST_LAYER = {
  normal: { label: 'Normale', flow: 100, width: 100 },
  squish: { label: 'Écrasée', flow: 110, width: 115 },
  strong: { label: 'Très écrasée', flow: 118, width: 125 },
};

// Retrait des supports (réglages automatiques). gap : écart visé sous la pièce (mm, arrondi à un nombre entier de
// couches comme le fait CuraEngine) ; roof : densité du toit ; flow : débit des supports par rapport au filament ;
// infill : densité du corps ; xy / xyMin : écart avec les parois. « Équilibré » = réglage unique d'avant ce choix.
export const SUPPORT_REMOVAL = {
  veryeasy: { label: 'Très facile', gap: 0.4, roof: 35, flow: 85, infill: 10, xy: 1.2, xyMin: 0.8, note: 'dessous de la pièce plus rugueux' },
  easy: { label: 'Facile', gap: 0.25, roof: 40, flow: 90, infill: 10, xy: 1, xyMin: 0.7, note: 'dessous légèrement strié' },
  balanced: { label: 'Équilibré', gap: 0, roof: 60, flow: 100, infill: 15, xy: 0.8, xyMin: 0.5, note: 'tient mieux la pièce, plus dur à retirer' },
  clean: { label: 'Surface soignée', gap: 0, roof: 85, flow: 100, infill: 15, xy: 0.8, xyMin: 0.5, note: 'dessous le plus lisse, le plus dur à retirer' },
};
/** Niveau de retrait appliqué, avec l'écart réel sous la pièce (layers couches vides, gapMm). */
export function supportRemoval(job) {
  const r = SUPPORT_REMOVAL[job.supportRemoval] || SUPPORT_REMOVAL.easy;
  const layers = Math.max(1, Math.round(r.gap / job.layerHeight));
  return { ...r, layers, gapMm: Math.round(layers * job.layerHeight * 1000) / 1000 };
}

/** Adhérence réellement appliquée (« automatique » : bordure pour nylon et TPU, jupe sinon) et largeur de bordure. */
export function resolveAdhesion(job, fils) {
  let type = job.adhesion || 'auto';
  if (type === 'auto') type = fils.some((f) => f.type === 'PA' || f.type === 'TPU') ? 'brim' : 'skirt';
  return { type, brimWidth: Math.max(4, ...fils.map((f) => (f.type === 'PA' ? 6 : 4))), skirtGap: 3 };
}

export function defaultJob(printerId) {
  return {
    quality: 'strong',
    layerHeight: 0.2, walls: 4, topLayers: 5, bottomLayers: 5, infill: 40, pattern: 'gyroid',
    support: 'tree', // tree | part (posés sur la pièce) | normal | none
    supportRemoval: 'easy', // veryeasy | easy | balanced | clean (SUPPORT_REMOVAL)
    supportAngle: 50,
    supportBuildplateOnly: false,
    overhangPrintable: false, // élargir la pièce en cône sous les surplombs (« Rendre les surplombs imprimables » de Cura)
    expert: {}, // réglages experts façon Cura : { clé Cura: valeur }, vide = automatique
    adhesion: 'auto', // auto | skirt | brim | none
    scarfSeam: true, // jointure biseautée des parois externes, façon Bambu Studio (core/scarf.js)
    firstLayer: 'squish', // normal | squish | strong
    orientMode: 'strength', // strength | supports
    primeTower: true,
    flushMultiplier: 1,
    printer: printerId,
  };
}

const LW = 0.42; // largeur d'extrusion (buse 0,4)

// Vitesse limitée par le débit volumique max du filament et par son plafond éventuel (TPU, nylon)
// CuraEngine dépose largeur × hauteur × débit (flow : 1 = 100 %) : c'est cette section qui compte.
function cap(v, fil, h, w, flow) {
  return Math.max(5, Math.floor(Math.min(v, fil.maxVolumetric / (w * h * flow), fil.speedCap || Infinity)));
}

/**
 * Construit l'appel CuraEngine.
 * job : réglages de l'onglet ; tools : [{ fil, color, slot }] (index = extrudeur Cura) ;
 * meshes : [{ file, tool }] ; extra : { startGcode, endGcode, primeTowerPos }
 */
export function buildCura(job, tools, meshes, extra) {
  const P = PRINTERS[job.printer];
  const sp = P.speeds;
  const h = job.layerHeight;
  const h0 = Math.min(0.3, Math.max(0.2, h));
  const fil0 = tools[0].fil;
  const multi = tools.length > 1;
  const anyType = (t) => tools.some((x) => x.fil.type === t);
  const adh = resolveAdhesion(job, tools.map((t) => t.fil));
  const adhesion = adh.type;
  const brimWidth = adh.brimWidth;
  const FL = FIRST_LAYER[job.firstLayer] || FIRST_LAYER.squish;
  const expert = cleanExpert(job.expert);
  const rem = supportRemoval(job);

  const g = { // réglages communs
    machine_width: P.bed.x, machine_depth: P.bed.y, machine_height: P.bed.z,
    machine_heated_bed: true, machine_center_is_zero: false, machine_nozzle_size: 0.4,
    relative_extrusion: true,
    machine_extruder_count: tools.length,
    layer_height: h, layer_height_0: h0,
    initial_layer_line_width_factor: FL.width,
    line_width: LW, wall_line_width_0: LW, wall_line_width_x: 0.45, infill_line_width: 0.45, skin_line_width: 0.42,
    wall_line_count: job.walls, top_layers: job.topLayers, bottom_layers: job.bottomLayers,
    infill_sparse_density: job.infill, infill_pattern: job.pattern,
    infill_overlap: 15, skin_overlap: 10, infill_wipe_dist: 0,
    z_seam_type: 'sharpest_corner', z_seam_corner: 'z_seam_corner_weighted',
    optimize_wall_printing_order: true, outer_inset_first: false,
    travel_avoid_other_parts: true, travel_avoid_supports: true, retraction_combing: 'noskin', retraction_min_travel: 1.5,
    material_bed_temperature: fil0.bed, material_bed_temperature_layer_0: fil0.bedFirst,
    acceleration_enabled: true, jerk_enabled: false,
    acceleration_print: Math.min(sp.accel, fil0.accelCap || Infinity),
    acceleration_travel: Math.min(sp.accelTravel, fil0.accelCap ? fil0.accelCap * 2 : Infinity),
    acceleration_layer_0: Math.min(sp.accelFirst, fil0.accelCap || Infinity),
    acceleration_wall_0: Math.min(Math.round(sp.accel * 0.7), fil0.accelCap || Infinity),
    support_enable: job.support !== 'none',
    // Arborescents : les branches contournent la pièce pour descendre au plateau.
    // « Posés sur la pièce » : supports droits qui partent de la surface de la pièce juste sous le surplomb,
    // avec une semelle d'interface pour ne pas marquer la pièce.
    support_structure: job.support === 'tree' ? 'tree' : 'normal',
    support_type: job.support === 'part' ? 'everywhere' : job.support === 'normal' && job.supportBuildplateOnly ? 'buildplate' : 'everywhere',
    support_angle: job.supportAngle,
    // Selon le retrait choisi (SUPPORT_REMOVAL) : couches vides sous la pièce, densité du toit d'interface (lignes),
    // écart avec les parois. Toujours deux couches vides quand un support se pose sur la pièce, sans semelle collée.
    support_z_distance: rem.gapMm, support_top_distance: rem.gapMm, support_bottom_distance: Math.max(0.3, 2 * h),
    support_xy_distance: rem.xy, support_xy_distance_overhang: rem.xyMin, support_xy_overrides_z: 'z_overrides_xy',
    support_infill_rate: rem.infill, support_pattern: 'zigzag', support_line_width: 0.42,
    support_interface_enable: true, support_roof_enable: true, support_bottom_enable: false,
    conical_overhang_enabled: !!job.overhangPrintable, conical_overhang_angle: job.supportAngle,
    support_interface_height: Math.max(0.6, 3 * h), support_interface_density: rem.roof, support_interface_pattern: 'lines',
    support_tree_angle: 45, support_tree_branch_diameter: 3, support_tree_branch_distance: 1,
    support_extruder_nr: 0,
    adhesion_type: adhesion, skirt_line_count: 1, skirt_gap: adh.skirtGap, brim_width: brimWidth, brim_outside_only: true,
    prime_tower_enable: multi && job.primeTower, prime_tower_size: 25, prime_tower_min_volume: 15,
    prime_tower_position_x: extra.primeTowerPos ? extra.primeTowerPos.x : P.bed.x - 20,
    prime_tower_position_y: extra.primeTowerPos ? extra.primeTowerPos.y : P.bed.y - 20,
    prime_tower_brim_enable: true, prime_tower_wipe_enabled: true,
    prime_blob_enable: false, ooze_shield_enabled: false,
    cool_fan_enabled: true, cool_min_layer_time: anyType('PLA') ? 6 : 4, cool_min_speed: 10, cool_lift_head: false,
    magic_spiralize: false, ironing_enabled: false,
    bridge_settings_enabled: true,
    meshfix_union_all: true, meshfix_union_all_remove_holes: false,
    small_feature_speed_factor: 50,
    ...expert, // réglages experts de l'onglet Modèle 3D
    ...(job.curaExtra || {}), // impressions de calibration : réglages imposés par le test
  };

  const perTool = tools.map((t, i) => {
    const f = t.fil;
    const S = f.speeds || {};
    const fullFanLayer = (f.fanFirstLayers || 0) + 1;
    // Dimensions réelles de chaque type de ligne, réglages experts compris, pour limiter la vitesse au débit du filament
    const own = { ...g, ...cleanExpert(f.cura), ...expert };
    const fl = (...keys) => Math.max(...keys.map((k) => own[k] ?? f.flow * 100)) / 100;
    const hMax = h + (own.adaptive_layer_height_enabled ? own.adaptive_layer_height_variation || 0 : 0);
    const hInfill = Math.max(hMax, own.infill_sparse_thickness || 0);
    const wide = Math.max(own.wall_line_width_0, own.wall_line_width_x, own.skin_line_width, own.infill_line_width) * (own.initial_layer_line_width_factor ?? FL.width) / 100;
    const first = (v) => cap(v, f, own.layer_height_0 ?? h0, wide,
      // 1re couche : CuraEngine multiplie le débit de la ligne par celui de la 1re couche
      fl('wall_0_material_flow', 'wall_x_material_flow', 'skin_material_flow', 'infill_material_flow') * (own.material_flow_layer_0 ?? f.flow * FL.flow) / 100);
    const supFlow = Math.max(f.flow * rem.flow / 100, fl('support_material_flow'));
    return {
      extruder_nr: i,
      material_diameter: P.filament || 1.75,
      material_print_temperature: f.nozzle,
      material_print_temperature_layer_0: f.nozzleFirst,
      material_initial_print_temperature: f.nozzle,
      material_final_print_temperature: f.nozzle,
      material_standby_temperature: f.nozzle,
      material_flow: Math.round(f.flow * 100),
      material_flow_layer_0: Math.round(f.flow * FL.flow),
      support_material_flow: Math.round(f.flow * rem.flow), support_interface_material_flow: Math.round(f.flow * rem.flow),
      retraction_enable: true,
      retraction_amount: f.retractLength,
      retraction_speed: f.retractSpeed, retraction_retract_speed: f.retractSpeed, retraction_prime_speed: f.retractSpeed,
      retraction_hop_enabled: f.zHop > 0, retraction_hop: f.zHop || 0.2, retraction_hop_only_when_collides: true,
      switch_extruder_retraction_amount: 0, switch_extruder_extra_prime_amount: 0,
      cool_fan_speed: f.fan, cool_fan_speed_min: f.fan, cool_fan_speed_max: Math.max(f.fan, f.fanMax ?? Math.min(100, f.fan + 20)),
      cool_fan_full_layer: fullFanLayer, cool_fan_speed_0: 0,
      // Vitesses du filament (mode expert) sinon celles de l'imprimante ; toujours limitées par le débit max
      speed_print: cap(S.infill ?? sp.infill, f, hInfill, own.infill_line_width, fl('infill_material_flow')),
      speed_infill: cap(S.infill ?? sp.infill, f, hInfill, own.infill_line_width, fl('infill_material_flow')),
      speed_wall_0: cap(S.outerWall ?? sp.outerWall, f, hMax, own.wall_line_width_0, fl('wall_material_flow', 'wall_0_material_flow')),
      speed_wall_x: cap(S.innerWall ?? sp.innerWall, f, hMax, own.wall_line_width_x, fl('wall_material_flow', 'wall_x_material_flow')),
      speed_topbottom: cap(S.topBottom ?? Math.round(sp.outerWall * 0.9), f, hMax, own.skin_line_width, fl('skin_material_flow')),
      speed_support: cap(S.support ?? Math.round(sp.infill * 0.7), f, hMax, own.support_line_width, supFlow),
      speed_support_interface: cap(Math.round((S.outerWall ?? sp.outerWall) * 0.5), f, hMax, own.support_line_width, supFlow),
      speed_prime_tower: cap(Math.round((S.outerWall ?? sp.outerWall) * 0.6), f, hMax, LW, fl('prime_tower_flow')),
      speed_layer_0: first(S.firstLayer ?? sp.firstLayer), speed_print_layer_0: first(S.firstLayer ?? sp.firstLayer),
      speed_travel: S.travel ?? (f.speedCap ? Math.min(sp.travel, 250) : sp.travel),
      speed_travel_layer_0: Math.min(150, S.travel ?? 150),
      skirt_brim_speed: first(S.firstLayer ?? sp.firstLayer),
      machine_extruder_start_code: '', machine_extruder_end_code: '',
      machine_nozzle_offset_x: 0, machine_nozzle_offset_y: 0,
      ...cleanExpert(f.cura), // réglages experts du filament (onglet Filaments)
      ...expert, // réglages experts d'impression : aussi par extrudeur, sinon les valeurs du filament l'emporteraient
      ...(job.curaExtraTool || {}),
    };
  });

  const printer = {
    version: 2, name: `SVG2Print ${P.name}`, inherits: 'fdmprinter',
    metadata: { visible: false, machine_extruder_trains: Object.fromEntries(tools.map((_, i) => [String(i), `extruder-${i}`])) },
    overrides: {
      machine_name: { default_value: P.name },
      machine_gcode_flavor: { default_value: P.flavor === 'griffin' ? 'Griffin' : 'RepRap (Marlin/Sprinter)' },
      machine_start_gcode: { default_value: extra.startGcode },
      machine_end_gcode: { default_value: extra.endGcode },
      machine_extruder_count: { default_value: tools.length },
      machine_width: { default_value: P.bed.x }, machine_depth: { default_value: P.bed.y }, machine_height: { default_value: P.bed.z },
    },
  };
  const extruders = tools.map((_, i) => ({
    version: 2, name: `Extrudeur ${i + 1}`, inherits: 'fdmextruder',
    metadata: { machine: 'svg2print', position: String(i) },
    overrides: { extruder_nr: { default_value: i, maximum_value: String(tools.length - 1) }, machine_nozzle_size: { default_value: 0.4 }, material_diameter: { default_value: P.filament || 1.75 } },
  }));

  const val = (v) => (typeof v === 'boolean' ? (v ? 'true' : 'false') : typeof v === 'number' ? String(Math.round(v * 1e6) / 1e6) : String(v));
  const args = ['slice', '-j', 'definitions/printer.def.json', '-o', 'Model.gcode'];
  // Réglages dérivés recalculés comme dans Cura (densités → écarts de lignes, interfaces, épaisseurs…)
  const R = resolveCura(g, perTool);
  for (const [k, v] of Object.entries(R.global)) args.push('-s', `${k}=${val(v)}`);
  R.tools.forEach((s, i) => {
    args.push(`-e${i}`);
    for (const [k, v] of Object.entries(s)) args.push('-s', `${k}=${val(v)}`);
  });
  meshes.forEach((m) => { args.push(`-e${m.tool}`, '-l', m.file); });
  const bad = args.find((a) => /\s/.test(a));
  if (bad) throw new Error(`Réglage invalide (espace dans « ${bad} »).`);
  return { definition: { printer, extruders }, command: args.join(' '), adhesion };
}

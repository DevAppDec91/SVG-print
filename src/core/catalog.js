// Catalogue des imprimantes prises en charge : seules celles que l'on peut à la fois surveiller
// à distance ET à qui l'on peut envoyer puis lancer une impression sur le réseau local.
// proto : sdcp (Elegoo Centauri), creality (Creality OS : HTTP + WebSocket 9999), moonraker (Klipper),
//         prusalink (Prusa), bambu (MQTT + FTPS, mode LAN + développeur), ultimaker (API locale).
// like : profil de vitesses des filaments le plus proche (cc = CoreXY rapide, k1 = Creality).

const klipperStart = (name) => (s, b) => `;===== START (${name}) =====
M140 S${s.bedFirst}
M104 S${Math.min(150, s.nozzleFirst)}
G90
M83
G28
M190 S${s.bedFirst}
M109 S${s.nozzleFirst}
${s.pressureAdvance > 0 ? `SET_PRESSURE_ADVANCE ADVANCE=${s.pressureAdvance}` : ''}
G1 Z5 F3000
G1 X5 Y5 F6000
G1 Z0.3 F600
G92 E0
G1 X${Math.min(80, b.x - 20)} E12 F1500 ; ligne de purge
G1 Y5.4 F3000
G1 X5 E10 F1500
G92 E0
G1 Z1 F600
;LAYER_COUNT:${s.totalLayers}`;
const klipperEnd = (s, b) => `G91
G1 E-1 F1800
G1 Z5 F600
G90
G1 X5 Y${b.y - 10} F6000
M104 S0
M140 S0
M106 S0
M84`;

const crealityStart = (s) => `;===== START (Creality OS) =====
START_PRINT EXTRUDER_TEMP=${s.nozzleFirst} BED_TEMP=${s.bedFirst}
T0
M204 S2000
M109 S${s.nozzleFirst}
${s.pressureAdvance > 0 ? `SET_PRESSURE_ADVANCE ADVANCE=${s.pressureAdvance}` : ''}
G1 Z3 F600
M83
G92 E0
G1 Z1 F600
;LAYER_COUNT:${s.totalLayers}`;

// Prusa (firmware Buddy) : chauffe, origine, palpage du plateau, purge à l'avant (dans le plateau)
const prusaStart = (model) => (s) => `;===== START (Prusa ${model}) =====
${model === 'XL' ? 'T0 ; outil 1 (XL)\n' : ''}M17
G90
M83
M140 S${s.bedFirst}
M104 S170
M109 R170
G28
G29 ; palpage du plateau
M104 S${s.nozzleFirst}
M190 S${s.bedFirst}
M109 S${s.nozzleFirst}
G92 E0
G1 Z5 F720
G1 X5 Y5 F6000
G1 Z0.3 F720
G1 X60 E9 F1000 ; ligne de purge
G1 X100 E12.5 F1000
G1 Z2 F720
G92 E0
M221 S100`;
const prusaEnd = (s, b) => `G1 E-1 F2100
G91
G1 Z5 F720
G90
M104 S0
M140 S0
M107
G1 X0 Y${b.y - 10} F3000
M84`;

// Bambu Lab : G-code simple (sans AMS), lancé par la commande gcode_file
const bambuStart = (model) => (s, b) => `;===== START (Bambu Lab ${model}) =====
M140 S${s.bedFirst}
M104 S${Math.min(150, s.nozzleFirst)}
G90
M83
G28
M190 S${s.bedFirst}
G29 ; nivellement automatique
M109 S${s.nozzleFirst}
G1 Z5 F1200
G1 X18 Y1 F12000
G1 Z0.3 F1200
G92 E0
G1 X${Math.round(b.x * 0.45)} E15 F1500 ; ligne de purge
G1 X${b.x - 16} E6 F3000
G92 E0
G1 Z1 F1200
;LAYER_COUNT:${s.totalLayers}`;
const bambuEnd = (s, b) => `G1 E-0.8 F1800
G91
G1 Z5 F900
G90
G1 X${Math.round(b.x / 4)} Y${b.y - 11} F12000
M104 S0
M140 S0
M106 S0
M84`;

// UltiMaker (Griffin) : l'imprimante fait elle-même la chauffe et l'amorçage ; l'en-tête est écrit par CuraEngine
const ultimakerStart = () => (s) => `M140 S${s.bedFirst}
M104 S${s.nozzleFirst}
M190 S${s.bedFirst}
M109 S${s.nozzleFirst}
G92 E0
M83
;LAYER_COUNT:${s.totalLayers}`;

/**
 * En-tête « Griffin » exigé par les UltiMaker (S3/S5/S7, UM3, 2+ Connect) en tout début de fichier.
 * i : { machine, timeSec, tools: [{ nozzle, mm }], bed, filament, bounds: {minX,maxX,minY,maxY,maxZ} }
 */
export function griffinHeader(i) {
  const area = Math.PI * ((i.filament || 2.85) / 2) ** 2;
  const b = i.bounds || {};
  const n = (v) => (Number.isFinite(v) ? v.toFixed(3) : '0');
  const L = [';START_OF_HEADER', ';HEADER_VERSION:0.1', ';FLAVOR:Griffin', ';GENERATOR.NAME:Cura_SteamEngine', ';GENERATOR.VERSION:5.7.0', ';GENERATOR.BUILD_DATE:2024-01-01',
    `;TARGET_MACHINE.NAME:${i.machine}`];
  i.tools.forEach((t, k) => {
    L.push(`;EXTRUDER_TRAIN.${k}.INITIAL_TEMPERATURE:${Math.round(t.nozzle)}`);
    L.push(`;EXTRUDER_TRAIN.${k}.MATERIAL.VOLUME_USED:${Math.round(t.mm * area)}`);
    L.push(`;EXTRUDER_TRAIN.${k}.NOZZLE.DIAMETER:0.4`);
    L.push(`;EXTRUDER_TRAIN.${k}.NOZZLE.NAME:AA 0.4`);
  });
  L.push(';BUILD_PLATE.TYPE:glass', `;BUILD_PLATE.INITIAL_TEMPERATURE:${Math.round(i.bed)}`, `;PRINT.TIME:${Math.round(i.timeSec)}`, ';PRINT.GROUPS:1',
    `;PRINT.SIZE.MIN.X:${n(b.minX)}`, `;PRINT.SIZE.MIN.Y:${n(b.minY)}`, ';PRINT.SIZE.MIN.Z:0.2',
    `;PRINT.SIZE.MAX.X:${n(b.maxX)}`, `;PRINT.SIZE.MAX.Y:${n(b.maxY)}`, `;PRINT.SIZE.MAX.Z:${n(b.maxZ)}`, ';END_OF_HEADER');
  return L.join('\n') + '\n';
}
const ultimakerEnd = () => `G91
G1 Z5 F600
G90
M104 S0
M140 S0
M106 S0`;

const SP = {
  fast: { firstLayer: 50, outerWall: 150, innerWall: 200, infill: 220, travel: 500, accel: 6000, accelFirst: 1000, accelTravel: 10000 },
  k1: { firstLayer: 40, outerWall: 120, innerWall: 180, infill: 200, travel: 400, accel: 5000, accelFirst: 1000, accelTravel: 8000 },
  slinger: { firstLayer: 40, outerWall: 100, innerWall: 150, infill: 160, travel: 300, accel: 4000, accelFirst: 800, accelTravel: 6000 },
  prusa: { firstLayer: 30, outerWall: 90, innerWall: 140, infill: 160, travel: 300, accel: 3000, accelFirst: 800, accelTravel: 5000 },
  bowden: { firstLayer: 25, outerWall: 45, innerWall: 60, infill: 80, travel: 200, accel: 2000, accelFirst: 600, accelTravel: 3000 },
};
const R = { direct: { length: 0.8, speed: 35, zhop: 0.4 }, bowden: { length: 4, speed: 45, zhop: 0.4 }, um: { length: 6.5, speed: 25, zhop: 0.4 } };

function model(id, brand, name, proto, bed, o = {}) {
  return {
    id, brand, name, proto, bed, like: o.like || 'cc', filament: o.filament || 1.75,
    flavor: o.flavor || 'marlin', layerStats: !!o.layerStats, thumbnails: o.thumbnails || [[300, 300]],
    retract: o.retract || R.direct, speeds: o.speeds || SP.fast, notes: o.notes || '',
    defaultPorts: o.ports || {}, canvas: !!o.canvas, camera: o.camera || null,
    startGcode: (st) => o.start(st, bed), endGcode: (st) => o.end(st || {}, bed), experimental: !!o.experimental,
  };
}

export const BRANDS = { elegoo: 'Elegoo', creality: 'Creality', bambu: 'Bambu Lab', prusa: 'Prusa', ultimaker: 'UltiMaker' };
export const PROTOCOLS = {
  sdcp: 'Elegoo SDCP (WebSocket 3030)',
  creality: 'Creality OS (WebSocket 9999)',
  moonraker: 'Klipper / Moonraker (port 7125)',
  prusalink: 'PrusaLink',
  bambu: 'Bambu Lab LAN (MQTT + FTPS)',
  ultimaker: 'API locale UltiMaker',
};

const cs = crealityStart;
const ce = () => 'END_PRINT';
export const CATALOG = [
  // ---------------- Elegoo
  // Centauri Carbon : profil détaillé dans profiles.js (id « cc »)
  model('n4', 'elegoo', 'Neptune 4', 'moonraker', { x: 225, y: 225, z: 265 }, { like: 'k1', speeds: SP.slinger, start: klipperStart('Neptune 4'), end: klipperEnd, ports: { http: 7125 }, camera: 'moonraker' }),
  model('n4pro', 'elegoo', 'Neptune 4 Pro', 'moonraker', { x: 225, y: 225, z: 265 }, { like: 'k1', speeds: SP.slinger, start: klipperStart('Neptune 4 Pro'), end: klipperEnd, ports: { http: 7125 }, camera: 'moonraker' }),
  model('n4plus', 'elegoo', 'Neptune 4 Plus', 'moonraker', { x: 320, y: 320, z: 385 }, { like: 'k1', speeds: SP.slinger, start: klipperStart('Neptune 4 Plus'), end: klipperEnd, ports: { http: 7125 }, camera: 'moonraker' }),
  model('n4max', 'elegoo', 'Neptune 4 Max', 'moonraker', { x: 420, y: 420, z: 480 }, { like: 'k1', speeds: SP.slinger, start: klipperStart('Neptune 4 Max'), end: klipperEnd, ports: { http: 7125 }, camera: 'moonraker' }),
  model('giga', 'elegoo', 'OrangeStorm Giga', 'moonraker', { x: 800, y: 800, z: 1000 }, { like: 'k1', speeds: SP.slinger, start: klipperStart('OrangeStorm Giga'), end: klipperEnd, ports: { http: 7125 }, camera: 'moonraker' }),
  // ---------------- Creality (Creality OS, firmware d'origine sans root)
  // K1 / K1C : profil détaillé dans profiles.js (id « k1 »)
  model('k1max', 'creality', 'K1 Max', 'creality', { x: 300, y: 300, z: 300 }, { like: 'k1', speeds: SP.k1, start: cs, end: ce, camera: 'creality', thumbnails: [[96, 96], [300, 300]] }),
  model('k1se', 'creality', 'K1 SE', 'creality', { x: 220, y: 220, z: 250 }, { like: 'k1', speeds: SP.k1, start: cs, end: ce, camera: 'creality', thumbnails: [[96, 96], [300, 300]] }),
  model('k2plus', 'creality', 'K2 Plus', 'creality', { x: 350, y: 350, z: 350 }, { like: 'k1', speeds: SP.k1, start: cs, end: ce, camera: 'creality', thumbnails: [[96, 96], [300, 300]] }),
  model('hi', 'creality', 'Hi', 'creality', { x: 260, y: 260, z: 300 }, { like: 'k1', speeds: SP.slinger, start: cs, end: ce, camera: 'creality', thumbnails: [[96, 96], [300, 300]] }),
  model('e3v3', 'creality', 'Ender-3 V3', 'creality', { x: 220, y: 220, z: 250 }, { like: 'k1', speeds: SP.k1, start: cs, end: ce, thumbnails: [[96, 96], [300, 300]] }),
  model('e3v3ke', 'creality', 'Ender-3 V3 KE', 'creality', { x: 220, y: 220, z: 240 }, { like: 'k1', speeds: SP.slinger, start: cs, end: ce, thumbnails: [[96, 96], [300, 300]] }),
  model('e3v3plus', 'creality', 'Ender-3 V3 Plus', 'creality', { x: 300, y: 300, z: 330 }, { like: 'k1', speeds: SP.k1, start: cs, end: ce, thumbnails: [[96, 96], [300, 300]] }),
  model('cr10se', 'creality', 'CR-10 SE', 'creality', { x: 220, y: 220, z: 265 }, { like: 'k1', speeds: SP.slinger, start: cs, end: ce, thumbnails: [[96, 96], [300, 300]] }),
  // ---------------- Bambu Lab (mode LAN + mode développeur)
  model('x1c', 'bambu', 'X1 Carbon', 'bambu', { x: 256, y: 256, z: 256 }, { start: bambuStart('X1C'), end: bambuEnd, camera: 'bambu-rtsps' }),
  model('x1e', 'bambu', 'X1E', 'bambu', { x: 256, y: 256, z: 256 }, { start: bambuStart('X1E'), end: bambuEnd, camera: 'bambu-rtsps' }),
  model('p1s', 'bambu', 'P1S', 'bambu', { x: 256, y: 256, z: 256 }, { start: bambuStart('P1S'), end: bambuEnd, camera: 'bambu-jpeg' }),
  model('p1p', 'bambu', 'P1P', 'bambu', { x: 256, y: 256, z: 256 }, { start: bambuStart('P1P'), end: bambuEnd, camera: 'bambu-jpeg' }),
  model('a1', 'bambu', 'A1', 'bambu', { x: 256, y: 256, z: 256 }, { speeds: SP.slinger, start: bambuStart('A1'), end: bambuEnd, camera: 'bambu-jpeg' }),
  model('a1mini', 'bambu', 'A1 mini', 'bambu', { x: 180, y: 180, z: 180 }, { speeds: SP.slinger, start: bambuStart('A1 mini'), end: bambuEnd, camera: 'bambu-jpeg' }),
  model('h2d', 'bambu', 'H2D (buse droite)', 'bambu', { x: 325, y: 320, z: 325 }, { start: bambuStart('H2D'), end: bambuEnd, camera: 'bambu-rtsps', experimental: true, notes: 'Une seule buse utilisée.' }),
  // ---------------- Prusa (PrusaLink)
  model('mk4s', 'prusa', 'MK4S', 'prusalink', { x: 250, y: 210, z: 220 }, { like: 'k1', speeds: SP.prusa, start: prusaStart('MK4S'), end: prusaEnd }),
  model('mk4', 'prusa', 'MK4', 'prusalink', { x: 250, y: 210, z: 220 }, { like: 'k1', speeds: SP.prusa, start: prusaStart('MK4'), end: prusaEnd }),
  model('mk39', 'prusa', 'MK3.9 / MK3.9S', 'prusalink', { x: 250, y: 210, z: 210 }, { like: 'k1', speeds: SP.prusa, start: prusaStart('MK3.9'), end: prusaEnd }),
  model('coreone', 'prusa', 'Core One', 'prusalink', { x: 250, y: 220, z: 270 }, { like: 'k1', speeds: SP.prusa, start: prusaStart('COREONE'), end: prusaEnd }),
  model('xl', 'prusa', 'XL (1 tête)', 'prusalink', { x: 360, y: 360, z: 360 }, { like: 'k1', speeds: SP.prusa, start: prusaStart('XL'), end: prusaEnd }),
  model('mini', 'prusa', 'MINI / MINI+', 'prusalink', { x: 180, y: 180, z: 180 }, { like: 'k1', speeds: SP.bowden, retract: R.bowden, start: prusaStart('MINI'), end: prusaEnd }),
  // ---------------- UltiMaker (API locale, filament 2,85 mm)
  model('ums7', 'ultimaker', 'S7', 'ultimaker', { x: 330, y: 240, z: 300 }, { like: 'k1', speeds: SP.bowden, retract: R.um, filament: 2.85, flavor: 'griffin', start: ultimakerStart(), end: ultimakerEnd, camera: 'ultimaker', thumbnails: [] }),
  model('ums5', 'ultimaker', 'S5', 'ultimaker', { x: 330, y: 240, z: 300 }, { like: 'k1', speeds: SP.bowden, retract: R.um, filament: 2.85, flavor: 'griffin', start: ultimakerStart(), end: ultimakerEnd, camera: 'ultimaker', thumbnails: [] }),
  model('ums3', 'ultimaker', 'S3', 'ultimaker', { x: 230, y: 190, z: 200 }, { like: 'k1', speeds: SP.bowden, retract: R.um, filament: 2.85, flavor: 'griffin', start: ultimakerStart(), end: ultimakerEnd, camera: 'ultimaker', thumbnails: [] }),
  model('um3', 'ultimaker', 'Ultimaker 3 / 3 Extended', 'ultimaker', { x: 215, y: 215, z: 200 }, { like: 'k1', speeds: SP.bowden, retract: R.um, filament: 2.85, flavor: 'griffin', start: ultimakerStart(), end: ultimakerEnd, camera: 'ultimaker', thumbnails: [] }),
  model('um2c', 'ultimaker', 'Ultimaker 2+ Connect', 'ultimaker', { x: 223, y: 220, z: 205 }, { like: 'k1', speeds: SP.bowden, retract: R.um, filament: 2.85, flavor: 'griffin', start: ultimakerStart(), end: ultimakerEnd, thumbnails: [] }),
];

/** Modèles exclus : pas de surveillance ou de lancement à distance sur le réseau local. */
export const EXCLUDED = [
  'Creality Ender-3 S1 / V2, CR-10 classiques : pas de réseau d’origine.',
  'Elegoo Neptune 3 et plus anciennes : pas de réseau d’origine.',
  'Elegoo Centauri Carbon 2 : protocole réseau pas encore documenté.',
  'Prusa MK3S+ : pas de PrusaLink sans carte Raspberry Pi ajoutée.',
  'Bambu Lab sans mode LAN + développeur : pilotage local refusé par le firmware.',
];

// Calibration des filaments : bibliothèque (filament, machine, réglages calibrés) et impressions de test.
// Les tests suivent ceux des trancheurs Creality Print / OrcaSlicer : température, débit,
// avance de pression, rétraction et débit volumique max. Chaque test est un petit modèle tranché
// par CuraEngine (onglet Modèle 3D), puis modifié couche par couche (température, débit…).
import { setCalibrations, materialProfile, familyOf, CALIB_FIELDS, LINE_AREA } from './materials.js';

const KEY = 'svg2print.calib.v1';
let list = [];
try { list = JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch { list = []; }
setCalibrations(list); // chargé avant les sélecteurs de filament des autres onglets
const listeners = new Set();
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* */ }
  setCalibrations(list);
  for (const fn of listeners) { try { fn(); } catch { /* */ } }
}
export const onCalibChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const calibList = () => list;
export const calibOf = (id) => list.find((c) => c.id === id) || null;

export function newCalibration({ name, brand = '', color = '#cccccc', base = 'pla_hs', machine = null }) {
  const c = {
    id: `cal:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    name: name || 'Nouveau filament', brand, color, base, machine,
    params: Object.fromEntries(CALIB_FIELDS.map(([k]) => [k, ''])),
    history: [], notes: '', updated: Date.now(),
  };
  list.push(c); persist();
  return c;
}
export function updateCalibration(id, fn) {
  const c = calibOf(id); if (!c) return null;
  fn(c); c.updated = Date.now(); persist();
  return c;
}
export function deleteCalibration(id) { list = list.filter((c) => c.id !== id); persist(); }
/** Résultat d'un test enregistré dans la fiche : réglage mis à jour + historique. */
export function recordResult(id, test, field, value, detail) {
  return updateCalibration(id, (c) => {
    c.params[field] = value;
    c.history.unshift({ test, field, value, detail, date: Date.now() });
    c.history = c.history.slice(0, 30);
  });
}

// ------------------------------------------------------------------ Maillages simples (triangles, mm)
function box(out, x0, y0, z0, x1, y1, z1) {
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  for (const t of f) for (const i of t) out.push(...v[i]);
  return out;
}
function cylinder(out, r, z0, z1, n = 48) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
    const p = [r * Math.cos(a), r * Math.sin(a)], q = [r * Math.cos(b), r * Math.sin(b)];
    out.push(0, 0, z0, q[0], q[1], z0, p[0], p[1], z0); // fond
    out.push(0, 0, z1, p[0], p[1], z1, q[0], q[1], z1); // dessus
    out.push(p[0], p[1], z0, q[0], q[1], z0, q[0], q[1], z1, p[0], p[1], z0, q[0], q[1], z1, p[0], p[1], z1); // côté
  }
  return out;
}
/** Tour de N étages : chaque étage est séparé du suivant par une gorge (repère visuel). */
function tower(out, w, d, n, bandH, ox = 0, oy = 0, base = 1) {
  if (base > 0) box(out, ox - w / 2 - 4, oy - d / 2 - 4, 0, ox + w / 2 + 4, oy + d / 2 + 4, base);
  for (let k = 0; k < n; k++) {
    const z = base + k * bandH;
    box(out, ox - w / 2, oy - d / 2, z, ox + w / 2, oy + d / 2, z + bandH - 1);
    box(out, ox - w / 2 + 1.5, oy - d / 2 + 1.5, z + bandH - 1, ox + w / 2 - 1.5, oy + d / 2 - 1.5, z + bandH);
  }
  return out;
}

// ------------------------------------------------------------------ Lecture du G-code par couche
const H0 = 0.2;
const LH = 0.2;
const zOfLayer = (n) => H0 + n * LH; // dessus de la couche n (hauteur de couche imposée à 0,2 mm)
/** Parcourt les lignes ; onLayer(n, zBas) peut renvoyer des lignes insérées au début de la couche. */
function eachLayer(gcode, onLayer, onLine) {
  const lines = gcode.split('\n');
  const out = [];
  let layer = -1;
  for (const l of lines) {
    if (l.startsWith(';LAYER:')) {
      out.push(l);
      layer = +l.slice(7);
      const add = onLayer ? onLayer(layer, layer <= 0 ? 0 : zOfLayer(layer - 1)) : null;
      if (add && add.length) out.push(...add);
      continue;
    }
    out.push(onLine ? onLine(l, layer) : l);
  }
  return out.join('\n');
}
const steps = (from, to, step) => {
  const s = Math.abs(step) || 1;
  const n = Math.max(1, Math.floor(Math.abs(to - from) / s + 1e-6) + 1);
  const dir = to >= from ? 1 : -1;
  return Array.from({ length: Math.min(n, 30) }, (_, i) => +(from + dir * i * s).toFixed(4));
};
const fr = (v) => String(v).replace('.', ',');

// Valeurs de départ par matière
const DEF = {
  pla: { temp: [230, 190], flowStep: 2, pa: [0, 0.08], retract: [0.2, 2], maxflow: [5, 26] },
  petg: { temp: [260, 225], flowStep: 2, pa: [0, 0.1], retract: [0.2, 2], maxflow: [4, 20] },
  tpu: { temp: [240, 210], flowStep: 2, pa: [0, 0.2], retract: [0, 1.4], maxflow: [2, 8] },
  nylon: { temp: [275, 240], flowStep: 2, pa: [0, 0.1], retract: [0.2, 2], maxflow: [4, 16] },
};

/**
 * Tests proposés. build(cfg) renvoie :
 *  objects : maillages ({ name, positions, x, y } ; x, y = centre sur le plateau),
 *  job : réglages imposés au tranchage, transform(gcode) : modifications couche par couche,
 *  bands : tableau des valeurs testées (pour lire le résultat), result : comment saisir le résultat.
 */
export const TESTS = {
  temp: {
    label: 'Température',
    field: 'nozzle',
    intro: 'Tour à étages : chaque étage est imprimé à une température différente, de la plus chaude (en bas) à la plus froide. Gardez l’étage le plus net : surfaces lisses, ponts propres, peu de fils, couches bien soudées.',
    params: (fam) => [
      ['from', 'Température en bas', '°C', DEF[fam].temp[0]],
      ['to', 'Température en haut', '°C', DEF[fam].temp[1]],
      ['step', 'Écart entre étages', '°C', 5],
    ],
    build({ from, to, step, bed }) {
      const temps = steps(+from, +to, +step);
      const bandH = 6, base = 1;
      const pos = tower([], 20, 20, temps.length, bandH, 0, 0, base);
      return {
        objects: [{ name: 'calib-temperature', positions: new Float32Array(pos), x: bed.x / 2, y: bed.y / 2 }],
        job: { infill: 15, walls: 2, curaExtra: {} },
        transform: (g) => {
          let cur = null;
          return eachLayer(g, (n, z) => {
            const k = Math.max(0, Math.min(temps.length - 1, Math.floor((z - base) / bandH)));
            if (n === 0) { cur = temps[0]; return [`M109 S${temps[0]} ; calibration : étage 1`]; }
            if (temps[k] !== cur) { cur = temps[k]; return [`M104 S${temps[k]} ; calibration : étage ${k + 1}`]; }
            return null;
          });
        },
        bands: temps.map((t, i) => ({ label: `Étage ${i + 1}`, value: t, text: `${t} °C` })),
        result: { kind: 'band', question: 'Quel étage est le plus réussi ? (1 = en bas)' },
      };
    },
  },
  flow: {
    label: 'Débit',
    field: 'flowPct',
    intro: 'Neuf carrés imprimés côte à côte, chacun avec un débit différent, du plus faible (à gauche, près du repère) au plus fort. Gardez le carré dont le dessus est le plus lisse et plein, sans sillons (trop peu) ni bourrelets (trop).',
    params: () => [
      ['from', 'Débit du 1er carré', '% du réglage actuel', 92],
      ['to', 'Débit du dernier carré', '% du réglage actuel', 108],
    ],
    build({ from, to, bed, fil }) {
      const n = 9;
      const vals = Array.from({ length: n }, (_, i) => +(+from + ((+to - +from) * i) / (n - 1)).toFixed(1));
      const size = 18, gap = 4, H = 2;
      const total = n * size + (n - 1) * gap;
      const x0 = bed.x / 2 - total / 2;
      const yc = bed.y / 2;
      const pos = [];
      const cx = [];
      for (let i = 0; i < n; i++) {
        const c = x0 + i * (size + gap) + size / 2;
        cx.push(c);
        box(pos, c - size / 2 - bed.x / 2, -size / 2, 0, c + size / 2 - bed.x / 2, size / 2, H);
      }
      box(pos, x0 - bed.x / 2, size / 2 + 3, 0, x0 + 5 - bed.x / 2, size / 2 + 8, 4); // repère à gauche, derrière le 1er carré
      const base = Math.round((fil?.flow ?? 1) * 1000) / 10;
      return {
        objects: [{ name: 'calib-debit', positions: new Float32Array(pos), x: bed.x / 2, y: yc + 2.5 }],
        job: { infill: 100, walls: 2, topLayers: 4, bottomLayers: 3, curaExtra: { top_bottom_pattern: 'lines', ironing_enabled: false } },
        // Un multiplicateur M221 par carré, choisi d'après la position de chaque trait
        transform: (g) => {
          let cur = 100;
          const which = (x) => { for (let i = 0; i < n; i++) if (Math.abs(x - cx[i]) <= size / 2 + 1) return i; return -1; };
          let x = 0;
          return eachLayer(g, null, (l) => {
            if (!/^G[01] /.test(l)) return l;
            const mx = / X(-?[\d.]+)/.exec(l);
            const nx = mx ? +mx[1] : x;
            const ext = /^G1 /.test(l) && / E[\d.]/.test(l) && mx;
            x = nx;
            if (!ext) return l;
            const i = which(nx);
            const want = i >= 0 ? vals[i] : 100;
            if (want === cur) return l;
            cur = want;
            return `M221 S${want}\n${l}`;
          }).replace(/(;End of Gcode|;SVG2PRINT_END|$)/, 'M221 S100\n$1');
        },
        bands: vals.map((v, i) => ({ label: `Carré ${i + 1}`, value: +(base * v / 100).toFixed(1), text: `${fr(v)} % → débit ${fr(+(base * v / 100).toFixed(1))} %` })),
        result: { kind: 'band', question: 'Quel carré a le plus beau dessus ? (1 = à gauche, près du repère)' },
      };
    },
  },
  pa: {
    label: 'Avance de pression',
    field: 'pressureAdvance',
    intro: 'Tour creuse imprimée vite : l’avance de pression augmente avec la hauteur. Repérez la hauteur où les angles sont les plus nets (ni arrondis ni bombés) et mesurez-la au pied à coulisse.',
    params: (fam) => [
      ['from', 'Valeur en bas', 's', DEF[fam].pa[0]],
      ['to', 'Valeur en haut', 's', DEF[fam].pa[1]],
    ],
    build({ from, to, bed, fil }) {
      const H = 40;
      const pos = box([], -25, -25, 0, 25, 25, H);
      const a = +from, b = +to;
      const paAt = (z) => +(a + ((b - a) * Math.max(0, z)) / H).toFixed(4);
      const fast = Math.min(150, Math.floor(((fil?.maxVolumetric || 12) * 0.8) / LINE_AREA));
      return {
        objects: [{ name: 'calib-avance-pression', positions: new Float32Array(pos), x: bed.x / 2, y: bed.y / 2 }],
        job: {
          infill: 0, walls: 2, topLayers: 0, bottomLayers: 3,
          curaExtra: { magic_spiralize: false },
          curaExtraTool: { speed_wall_0: fast, speed_wall_x: fast },
        },
        transform: (g) => eachLayer(g, (n, z) => [`SET_PRESSURE_ADVANCE ADVANCE=${paAt(z)}`]),
        bands: null,
        heightToValue: paAt,
        height: H,
        result: { kind: 'height', question: 'À quelle hauteur (mm) les angles sont-ils les plus nets ?', max: H },
      };
    },
  },
  retract: {
    label: 'Rétraction',
    field: 'retractLength',
    intro: 'Deux piliers : la buse passe de l’un à l’autre à chaque couche, avec une rétraction plus longue à chaque étage. Gardez le premier étage (en partant du bas) sans fils entre les piliers.',
    params: (fam) => [
      ['from', 'Rétraction en bas', 'mm', DEF[fam].retract[0]],
      ['to', 'Rétraction en haut', 'mm', DEF[fam].retract[1]],
      ['step', 'Écart entre étages', 'mm', 0.2],
    ],
    build({ from, to, step, bed }) {
      const vals = steps(+from, +to, +step);
      const bandH = 4, base = 1;
      const pos = [];
      box(pos, -32, -9, 0, 32, 9, base);
      for (const ox of [-25, 25]) {
        for (let k = 0; k < vals.length; k++) {
          const z = base + k * bandH;
          box(pos, ox - 5, -5, z, ox + 5, 5, z + bandH - 0.6);
          box(pos, ox - 4, -4, z + bandH - 0.6, ox + 4, 4, z + bandH);
        }
      }
      return {
        objects: [{ name: 'calib-retraction', positions: new Float32Array(pos), x: bed.x / 2, y: bed.y / 2 }],
        job: {
          infill: 15, walls: 2,
          curaExtra: { retraction_combing: 'off', retraction_min_travel: 0.5, travel_avoid_other_parts: false },
          curaExtraTool: { retraction_hop_enabled: false, retraction_amount: 1 },
        },
        // Les rétractions (G1 F… E-…) et les remises en pression sont mises à la longueur de l'étage
        transform: (g) => {
          let len = vals[0];
          return eachLayer(g, (n, z) => {
            const k = Math.max(0, Math.min(vals.length - 1, Math.floor((z - base) / bandH)));
            len = vals[k];
            return n > 0 && z >= base ? [`; calibration : rétraction ${len} mm (étage ${k + 1})`] : null;
          }, (l, layer) => {
            if (layer < 1) return l;
            const m = /^G1 F(\d+(?:\.\d+)?) E(-?)(\d*\.?\d+)\s*$/.exec(l);
            if (!m) return l;
            return `G1 F${m[1]} E${m[2]}${len.toFixed(3)}`;
          });
        },
        bands: vals.map((v, i) => ({ label: `Étage ${i + 1}`, value: v, text: `${fr(v)} mm` })),
        result: { kind: 'band', question: 'Quel est le premier étage sans fils ? (1 = en bas)' },
      };
    },
  },
  maxflow: {
    label: 'Débit volumique max',
    field: 'maxVolumetric',
    intro: 'Vase à paroi unique imprimé de plus en plus vite : le débit de plastique augmente avec la hauteur. Repérez la hauteur où la paroi devient irrégulière ou trouée (le filament ne fond plus assez vite) et mesurez-la.',
    params: (fam) => [
      ['from', 'Débit en bas', 'mm³/s', DEF[fam].maxflow[0]],
      ['to', 'Débit en haut', 'mm³/s', DEF[fam].maxflow[1]],
    ],
    build({ from, to, bed, fil }) {
      const H = 50, start = 2;
      const area = 0.45 * 0.2 * (fil?.flow ?? 1); // matière réellement déposée par CuraEngine, comme pour la limite de vitesse
      const pos = cylinder([], 20, 0, H, 64);
      const qAt = (z) => +(+from + ((+to - +from) * Math.max(0, z - start)) / (H - start)).toFixed(2);
      return {
        objects: [{ name: 'calib-debit-max', positions: new Float32Array(pos), x: bed.x / 2, y: bed.y / 2 }],
        job: {
          infill: 0, walls: 1, topLayers: 0, bottomLayers: 3,
          curaExtra: { magic_spiralize: true, cool_min_layer_time: 0, wall_line_width_0: 0.45, line_width: 0.45 },
        },
        // Vitesse de chaque trait = débit voulu à cette hauteur ÷ section déposée (0,45 × 0,2 mm × débit)
        transform: (g) => {
          let f = null;
          return eachLayer(g, (n, z) => { f = z >= start ? Math.round((qAt(z) / area) * 60) : null; return null; },
            (l) => {
              if (f == null || !/^G1 /.test(l) || !/ E\d/.test(l) || !/ [XY]-?\d/.test(l)) return l;
              return / F\d/.test(l) ? l.replace(/ F\d+(\.\d+)?/, ` F${f}`) : l.replace(/^G1 /, `G1 F${f} `);
            });
        },
        bands: null,
        heightToValue: (h) => +(qAt(h) * 0.95).toFixed(1), // 5 % de marge sous la limite observée
        rawAt: qAt,
        height: H,
        result: { kind: 'height', question: 'À quelle hauteur (mm) la paroi commence-t-elle à se dégrader ?', max: H },
      };
    },
  },
};

/** Valeurs par défaut des paramètres d'un test pour un filament. */
export function testDefaults(testId, matId) {
  const fam = familyOf(matId);
  return Object.fromEntries(TESTS[testId].params(DEF[fam] ? fam : 'pla').map(([k, , , v]) => [k, v]));
}
export function testParams(testId, matId) {
  const fam = familyOf(matId);
  return TESTS[testId].params(DEF[fam] ? fam : 'pla');
}
/** Construit le test pour une imprimante (bed = plateau) et un filament (profil calibré ou non). */
export function buildTest(testId, values, printerId, bed, matId) {
  const fil = materialProfile(matId, printerId);
  return { ...TESTS[testId].build({ ...values, bed, fil }), id: testId, label: TESTS[testId].label, field: TESTS[testId].field, intro: TESTS[testId].intro };
}

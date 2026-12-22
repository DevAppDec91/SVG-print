// Génère src/model3d/cura-defaults.js : valeur par défaut de Cura pour chaque réglage expert proposé
// (affichée en indication dans les champs laissés en automatique). Lancement : node scripts/gen-cura-defaults.mjs
import fs from 'fs';
import { ALL_FIELDS } from '../src/model3d/curaexpert.js';
const d = JSON.parse(fs.readFileSync(new URL('../node_modules/cura-wasm/src/definitions/fdmprinter.def.json', import.meta.url)));
const all = {}; (function w(o) { for (const [k, v] of Object.entries(o || {})) { all[k] = v; w(v.children); } })(d.settings);
const out = Object.fromEntries(ALL_FIELDS.map((f) => [f.k, all[f.k].default_value]));
fs.writeFileSync(new URL('../src/model3d/cura-defaults.js', import.meta.url),
  `// Généré par scripts/gen-cura-defaults.mjs depuis les définitions de CuraEngine (ne pas modifier à la main)\nexport const CURA_DEFAULTS = ${JSON.stringify(out)};\n`);
console.log(Object.keys(out).length, 'valeurs');

// Génère src/model3d/cura-formulas.js : pour chaque réglage de CuraEngine, valeur par défaut, formule (« value »),
// fonction de résolution globale (« resolve ») et type. Sert à recalculer les réglages dérivés comme le fait Cura.
// Lancement : node scripts/gen-cura-formulas.mjs
import fs from 'fs';
const read = (n) => JSON.parse(fs.readFileSync(new URL(`../node_modules/cura-wasm/src/definitions/${n}.def.json`, import.meta.url)));
const all = {};
for (const d of [read('fdmprinter'), read('fdmextruder')]) (function w(o) { for (const [k, v] of Object.entries(o || {})) { if (v.type !== 'category') all[k] = { ...(all[k] || {}), ...v }; w(v.children); } })(d.settings);
const out = {};
for (const [k, s] of Object.entries(all)) {
  const e = [s.type, s.default_value];
  if (typeof s.value === 'string' || s.resolve) e.push(typeof s.value === 'string' ? s.value : null);
  if (s.resolve) e.push(s.resolve);
  if (s.settable_per_extruder === false) e[4] = 1; // réglage seulement global
  out[k] = e;
}
fs.writeFileSync(new URL('../src/model3d/cura-formulas.js', import.meta.url),
  `// Généré par scripts/gen-cura-formulas.mjs depuis les définitions de CuraEngine (ne pas modifier à la main)\n// clé : [type, valeur par défaut, formule, résolution globale, seulement global]\nexport const CURA_FORMULAS = ${JSON.stringify(out)};\n`);
console.log(Object.keys(out).length, 'réglages');

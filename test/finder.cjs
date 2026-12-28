// Recherche de fichiers (moteur repris de Gestion) : mots, accents, filtres, tris, parcours des dossiers.
// Lancement : node test/finder.cjs
const fs = require('fs');
const os = require('os');
const path = require('path');
(async () => {
  let ok = true;
  const check = (c, m) => { console.log(`${c ? 'OK ' : 'ÉCHEC'} ${m}`); if (!c) ok = false; };
  const { searchFiles, naturalCompare } = await import('../src/files/finder-engine.js');
  const now = 1e12, J = 864e5;
  const F = (name, folder, size, days) => ({ path: `/${folder}/${name}`, name, folder, size, modified: now - days * J });
  const files = [F('Pièce 10.stl', 'Download', 5, 1), F('pièce 2.STL', 'Download', 9, 40), F('support_camera.3mf', 'Documents/Imprimante', 7, 3), F('Boîte.obj', 'Pieces', 1, 400)];
  const names = (q) => searchFiles(files, q, now).map((f) => f.name).join(' | ');
  check(names({ text: 'PIECE' }) === 'Pièce 10.stl | pièce 2.STL | Boîte.obj', `accents et majuscules ignorés, noms avant dossiers : ${names({ text: 'PIECE' })}`);
  check(names({ text: 'camera support' }) === 'support_camera.3mf', 'plusieurs mots, dans n’importe quel ordre');
  check(names({ text: 'imprimante cam' }) === 'support_camera.3mf', 'mots répartis entre dossier et nom');
  check(names({ text: 'piece', sort: 'name' }).startsWith('pièce 2.STL | Pièce 10'), 'tri naturel : 2 avant 10');
  check(names({ sort: 'size' }).startsWith('pièce 2'), 'tri par taille');
  check(names({ ext: 'stl' }).split(' | ').length === 2 && names({ days: 7 }) === 'Pièce 10.stl | support_camera.3mf', 'filtres par format et par date');
  check(names({ text: 'inconnu' }) === '' && naturalCompare('a01', 'a1') === 0, 'aucun résultat, zéros de tête ignorés');

  const { scan } = require('../electron/finder.cjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'finder-'));
  for (const p of ['a.stl', 'x/y/é #1 %.3MF', 'x/note.txt', '.cache/z.stl', 'AppData/k.stl', 'node_modules/n.obj']) {
    fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), 'x');
  }
  const r = await scan([root, path.join(root, 'x'), path.join(root, 'absent')], ['stl', '3mf', 'obj']);
  check(r.files.map((f) => f.name).sort().join('|') === 'a.stl|é #1 %.3MF' && !r.truncated, `parcours : sous-dossiers, sans doublon, cachés et système ignorés (${r.files.length} fichiers)`);
  fs.rmSync(root, { recursive: true });
  console.log(ok ? 'RÉSULTAT : OK' : 'RÉSULTAT : ÉCHEC');
  process.exit(ok ? 0 : 1);
})();

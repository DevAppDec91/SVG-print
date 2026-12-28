// Recherche de fichiers : moteur repris de l'appli Gestion (FsEngine.search, FileScanner, NaturalOrder).
// Tous les mots doivent être trouvés, dans n'importe quel ordre ; tri naturel des noms (« pièce 2 » avant « pièce 10 »).
// Ajouts : accents ignorés, mots cherchés aussi dans le dossier (les noms trouvés passent d'abord).

export const KINDS = {
  model: { label: 'modèle 3D', exts: ['stl', '3mf', 'obj'], multiple: true },
  svg: { label: 'SVG', exts: ['svg'], multiple: false },
  image: { label: 'image', exts: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif'], multiple: false },
};
export const DATES = { 0: 'Dates', 1: '24 h', 7: '7 jours', 30: '30 jours', 365: '1 an' };
export const SORTS = { date: 'Récents', name: 'Nom', size: 'Taille', folder: 'Dossier' };

export const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const extOf = (name) => (/\.([a-z0-9]+)$/i.exec(name) || ['', ''])[1].toLowerCase();

/** Ordre naturel : les suites de chiffres sont comparées comme des nombres. */
export function naturalCompare(a, b) {
  const A = norm(a).match(/\d+|\D/g) || [], B = norm(b).match(/\d+|\D/g) || [];
  for (let i = 0; i < Math.min(A.length, B.length); i++) {
    if (/\d/.test(A[i]) && /\d/.test(B[i])) {
      const x = A[i].replace(/^0+/, ''), y = B[i].replace(/^0+/, '');
      if (x.length !== y.length) return x.length - y.length;
      if (x !== y) return x < y ? -1 : 1;
    } else if (A[i] !== B[i]) return A[i] < B[i] ? -1 : 1;
  }
  return A.length - B.length;
}

/** files : [{ path, name, folder, size, modified }] ; q : { text, ext, days, sort }. */
export function searchFiles(files, q = {}, now = Date.now()) {
  const words = norm(q.text).split(/\s+/).filter(Boolean);
  const out = [];
  for (const f of files) {
    if (q.ext && extOf(f.name) !== q.ext) continue;
    if (+q.days && now - f.modified > q.days * 864e5) continue;
    const name = norm(f.name);
    let rank = 0;
    if (words.length && !words.every((w) => name.includes(w))) {
      const all = `${norm(f.folder)}/${name}`;
      if (!words.every((w) => all.includes(w))) continue;
      rank = 1;
    }
    out.push({ f, rank });
  }
  const by = {
    name: (a, b) => naturalCompare(a.name, b.name),
    size: (a, b) => b.size - a.size,
    folder: (a, b) => naturalCompare(a.folder, b.folder) || naturalCompare(a.name, b.name),
  }[q.sort] || ((a, b) => b.modified - a.modified);
  return out.sort((a, b) => a.rank - b.rank || by(a.f, b.f)).map((x) => x.f);
}

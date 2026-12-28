// Recherche de fichiers sous Windows (parcours repris de l'appli Gestion : dossiers cachés ignorés, 16 niveaux au plus).
const fs = require('fs');
const path = require('path');
const MAX_DEPTH = 16, MAX_FILES = 20000;
const SKIP = new Set(['appdata', 'node_modules', '$recycle.bin', 'system volume information']);

/** Liste les fichiers dont l'extension est dans exts ; les dossiers illisibles sont ignorés. */
async function scan(roots, exts) {
  const want = new Set(exts.map((e) => String(e).toLowerCase()));
  const files = [], seen = new Set();
  const stack = roots.map((r) => ({ dir: path.resolve(r), depth: 0 })).reverse();
  let truncated = false;
  while (stack.length && !truncated) {
    const { dir, depth } = stack.pop();
    if (seen.has(dir)) continue;
    seen.add(dir);
    let list;
    try { list = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of list) {
      if (e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (depth < MAX_DEPTH && !SKIP.has(e.name.toLowerCase())) stack.push({ dir: p, depth: depth + 1 }); continue; }
      if (!e.isFile() || !want.has(path.extname(e.name).slice(1).toLowerCase())) continue;
      if (files.length >= MAX_FILES) { truncated = true; break; }
      try { const s = await fs.promises.stat(p); files.push({ path: p, name: e.name, folder: dir, size: s.size, modified: s.mtimeMs }); } catch { /* disparu */ }
    }
  }
  return { files, truncated };
}

/** Branche la recherche sur la fenêtre ; seuls les fichiers trouvés par une recherche peuvent être lus. */
function register({ app, ipcMain, dialog, BrowserWindow }) {
  const found = new Set();
  const store = () => path.join(app.getPath('userData'), 'dossiers-recherche.json');
  const extra = () => { try { const l = JSON.parse(fs.readFileSync(store(), 'utf8')); return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []; } catch { return []; } };
  ipcMain.handle('findFiles', async (_e, exts) => {
    const r = await scan([app.getPath('home'), ...extra()], Array.isArray(exts) ? exts : []);
    r.files.forEach((f) => found.add(f.path));
    return r;
  });
  ipcMain.handle('readFound', async (_e, p) => {
    if (!found.has(p)) throw new Error('fichier inconnu');
    return fs.promises.readFile(p);
  });
  ipcMain.handle('addSearchFolder', async (e) => {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openDirectory'], title: 'Dossier à inclure dans la recherche' });
    if (r.canceled || !r.filePaths[0]) return false;
    fs.writeFileSync(store(), JSON.stringify([...new Set([...extra(), r.filePaths[0]])]));
    return true;
  });
}
module.exports = { scan, register };

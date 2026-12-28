// Fenêtre « Rechercher un fichier », commune aux onglets Vectoriser, Relief SVG et Modèle 3D.
import { KINDS, DATES, SORTS, searchFiles, extOf } from './finder-engine.js';
import { platform } from '../net/transport.js';

const $ = (s) => document.querySelector(s);
const MAX_ROWS = 200;
const MIME = { svg: 'image/svg+xml', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif' };
const native = () => globalThis.Capacitor.Plugins.FileFinder;

/** Accès aux fichiers selon l'appareil : { access, ask, scan, read, addFolder }. */
function backend() {
  const p = platform();
  if (p === 'windows' && globalThis.electronAPI.findFiles) {
    const e = globalThis.electronAPI;
    return { access: async () => true, scan: (exts) => e.findFiles(exts), read: (f) => e.readFound(f.path), addFolder: () => e.addSearchFolder() };
  }
  if (p === 'android' && native()) {
    return {
      access: async () => (await native().access()).granted,
      ask: () => native().requestAccess(),
      scan: (exts) => native().scan({ exts }),
      read: async (f) => {
        const url = globalThis.Capacitor.convertFileSrc(f.path.split('/').map(encodeURIComponent).join('/'));
        const r = await fetch(url);
        if (!r.ok) throw new Error('fichier illisible');
        return r.arrayBuffer();
      },
    };
  }
  return null;
}

const cache = {}; // dernière liste par type : affichée tout de suite, puis actualisée
const fmtSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`);
const fmtDate = (t) => new Date(t).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });

let session = null; // { kind, onFiles, fallback, picked }

/**
 * Ouvre la recherche. kind : clé de KINDS ; onFiles(File[]) ; fallback() : sélecteur du système.
 * Sans accès natif (navigateur), passe directement au sélecteur du système.
 */
export function openFinder(kind, onFiles, fallback) {
  const b = backend();
  if (!b) { fallback(); return; }
  init();
  const K = KINDS[kind];
  session = { kind, K, b, onFiles, fallback, picked: new Map(), scan: 0 };
  $('#ffTitle').textContent = K.multiple ? `Rechercher des fichiers 3D` : kind === 'svg' ? 'Rechercher un SVG' : 'Rechercher une image';
  $('#ffQ').value = '';
  $('#ffDate').value = '0';
  $('#ffExt').innerHTML = `<option value="">Formats</option>${K.exts.map((e) => `<option value="${e}">${e.toUpperCase()}</option>`).join('')}`;
  $('#ffExtRow').hidden = K.exts.length < 2;
  $('#ffAdd').hidden = !b.addFolder;
  $('#ffOpen').hidden = !K.multiple;
  $('#ffMsg').textContent = '';
  if (!$('#finderDlg').open) $('#finderDlg').showModal();
  render();
  refresh();
  $('#ffQ').focus();
}

async function refresh() {
  const s = session;
  if (!s) return;
  const run = ++s.scan;
  const current = () => session === s && s.scan === run;
  try {
    const ok = await s.b.access();
    if (!current()) return;
    $('#ffAccess').hidden = ok;
    if (!ok) { cache[s.kind] = null; render(); return; }
    $('#ffBusy').hidden = false;
    const r = await s.b.scan(s.K.exts);
    if (!current()) return;
    cache[s.kind] = r.files;
    $('#ffMsg').textContent = r.truncated ? 'Beaucoup de fichiers : la liste est incomplète.' : '';
  } catch (e) {
    if (current()) $('#ffMsg').textContent = `Recherche impossible : ${e.message}`;
  }
  if (current()) { $('#ffBusy').hidden = true; render(); }
}

function render() {
  const s = session;
  if (!s) return;
  const all = cache[s.kind];
  const res = searchFiles(all || [], { text: $('#ffQ').value, ext: $('#ffExt').value, days: +$('#ffDate').value, sort: $('#ffSort').value });
  const list = $('#ffList');
  list.textContent = '';
  for (const f of res.slice(0, MAX_ROWS)) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = f.path;
    if (s.K.multiple) btn.setAttribute('aria-pressed', String(s.picked.has(f.path)));
    const put = (tag, text, cls) => { const el = document.createElement(tag); el.textContent = text; if (cls) el.className = cls; btn.append(el); };
    put('span', extOf(f.name).toUpperCase(), 'ffext');
    put('b', f.name);
    put('small', `${f.folder || '/'} · ${fmtDate(f.modified)} · ${fmtSize(f.size)}`);
    btn.addEventListener('click', () => {
      if (!s.K.multiple) { load([f]); return; }
      if (s.picked.has(f.path)) s.picked.delete(f.path); else s.picked.set(f.path, f);
      btn.setAttribute('aria-pressed', String(s.picked.has(f.path)));
      count();
    });
    li.append(btn);
    list.append(li);
  }
  $('#ffCount').textContent = !all ? '' : !res.length ? 'Aucun fichier trouvé'
    : `${res.length} fichier${res.length > 1 ? 's' : ''}${res.length > MAX_ROWS ? ` (${MAX_ROWS} affichés, précisez la recherche)` : ''}`;
  count();
}
function count() {
  const n = session ? session.picked.size : 0;
  $('#ffOpen').disabled = !n;
  $('#ffOpen').textContent = n ? `Ouvrir (${n})` : 'Ouvrir';
}

async function load(items) {
  const s = session;
  if (!s || s.loading) return;
  s.loading = true;
  $('#ffMsg').textContent = 'Ouverture…';
  try {
    const files = [];
    for (const f of items) files.push(new File([await s.b.read(f)], f.name, { type: MIME[extOf(f.name)] || '', lastModified: f.modified }));
    if (session !== s) return; // fenêtre fermée entre-temps
    $('#finderDlg').close();
    s.onFiles(files);
  } catch (e) {
    $('#ffMsg').textContent = `Ouverture impossible : ${e.message}`;
  } finally { s.loading = false; }
}

let ready = false;
function init() {
  if (ready) return;
  ready = true;
  $('#ffDate').innerHTML = Object.entries(DATES).map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
  $('#ffSort').innerHTML = Object.entries(SORTS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
  let t = 0;
  $('#ffQ').addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 120); });
  for (const id of ['#ffExt', '#ffDate', '#ffSort']) $(id).addEventListener('change', render);
  $('#ffOpen').addEventListener('click', () => load([...session.picked.values()]));
  $('#ffClose').addEventListener('click', () => $('#finderDlg').close());
  $('#finderDlg').addEventListener('close', () => { session = null; });
  $('#ffSystem').addEventListener('click', () => { const f = session.fallback; $('#finderDlg').close(); f(); });
  $('#ffAdd').addEventListener('click', async () => { if (await session.b.addFolder()) refresh(); });
  $('#ffAllow').addEventListener('click', async () => { try { await session.b.ask(); } catch (e) { $('#ffMsg').textContent = e.message; } refresh(); });
  // Retour des réglages Android après avoir donné l'accès
  document.addEventListener('visibilitychange', () => { if (!document.hidden && session && !$('#ffAccess').hidden) refresh(); });
}

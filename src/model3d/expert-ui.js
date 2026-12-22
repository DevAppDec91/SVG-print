// Affichage des réglages experts façon Cura (onglet Modèle 3D et onglet Filaments) :
// catégories repliables, recherche, champ vide = automatique avec la valeur automatique en indication.
import { CURA_DEFAULTS } from './cura-defaults.js';

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const fmt = (v) => {
  if (v === '' || v == null) return '';
  const n = +v;
  return Number.isFinite(n) && String(v).trim() !== '' && typeof v !== 'boolean' ? String(Math.round(n * 1000) / 1000).replace('.', ',') : String(v);
};

/** Chaque mot recherché doit commencer un mot du réglage (« lissage » ne trouve pas « remplissage »). */
function matches(text, q) {
  if (!q) return true;
  const words = norm(text).split(/[^a-z0-9]+/).filter(Boolean);
  return q.split(/\s+/).filter(Boolean).every((t) => words.some((w) => w.startsWith(t)));
}

/** Valeur automatique d'un réglage : celle envoyée par l'application, sinon celle de Cura. */
export function autoOf(f, auto) {
  const v = auto && auto[f.k] !== undefined ? auto[f.k] : CURA_DEFAULTS[f.k];
  if (f.t === 'b') return v === true || v === 'true';
  return v;
}

/**
 * box : conteneur ; groups : catégories ; values : réglages saisis ; auto : valeurs automatiques ;
 * onChange(clé, valeur | undefined) ; query : texte recherché. Renvoie le nombre de réglages modifiés.
 */
export function renderExpertGroups(box, groups, values, auto, onChange, query = '', open = new Set()) {
  const q = norm(query).trim();
  box.innerHTML = '';
  let total = 0;
  for (const g of groups) {
    const fields = g.fields.filter((f) => matches(`${g.label} ${f.l} ${f.h || ''} ${f.k.replace(/_/g, ' ')}`, q));
    const set = g.fields.filter((f) => values[f.k] !== undefined).length;
    total += set;
    if (!fields.length) continue;
    const d = document.createElement('details');
    d.className = 'filgroup xgroup';
    d.dataset.g = g.id;
    if (q || open.has(g.id)) d.open = true;
    d.innerHTML = `<summary>${esc(g.label)}${set ? ` <span class="xcount">${set} modifié${set > 1 ? 's' : ''}</span>` : ''}</summary>`;
    const grid = document.createElement('div');
    grid.className = 'grid2';
    for (const f of fields) {
      const v = values[f.k];
      const a = autoOf(f, auto);
      const lab = document.createElement('label');
      lab.className = `field${v !== undefined ? ' xset' : ''}`;
      lab.title = f.k;
      let ctl;
      if (f.t === 'n') {
        ctl = `<input type="number" step="any"${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''} value="${v ?? ''}" placeholder="auto : ${esc(fmt(a))}" data-xk="${f.k}">`;
      } else if (f.t === 'b') {
        ctl = `<select data-xk="${f.k}"><option value="">Auto (${a ? 'oui' : 'non'})</option><option value="true"${v === true ? ' selected' : ''}>Oui</option><option value="false"${v === false ? ' selected' : ''}>Non</option></select>`;
      } else {
        ctl = `<select data-xk="${f.k}"><option value="">Auto (${esc(f.o[a] || a || '—')})</option>${Object.entries(f.o)
          .map(([k, l]) => `<option value="${k}"${v === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
      }
      lab.innerHTML = `${esc(f.l)}${f.u ? ` (${esc(f.u)})` : ''}${ctl}${f.h ? `<small>${esc(f.h)}</small>` : ''}`;
      grid.append(lab);
    }
    d.append(grid);
    box.append(d);
  }
  if (!box.children.length) box.innerHTML = '<p class="hint">Aucun réglage ne correspond.</p>';
  box.onchange = (e) => {
    const k = e.target.dataset.xk;
    if (!k) return;
    const raw = e.target.value;
    let v;
    if (raw === '') v = undefined;
    else if (e.target.tagName === 'SELECT') v = raw === 'true' ? true : raw === 'false' ? false : raw;
    else { v = parseFloat(String(raw).replace(',', '.')); if (!Number.isFinite(v)) v = undefined; }
    onChange(k, v);
  };
  box.ontoggle = null;
  return total;
}

/** Catégories ouvertes (pour les garder ouvertes après un nouvel affichage). */
export function openGroups(box) {
  return new Set([...box.querySelectorAll('details.xgroup[open]')].map((d) => d.dataset.g));
}

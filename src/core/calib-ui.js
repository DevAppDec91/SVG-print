// Onglet « Calibration » : bibliothèque des filaments calibrés (filament + machine + réglages)
// et impressions de test (température, débit, avance de pression, rétraction, débit volumique max).
import { CALIB_FIELDS, materialProfile } from './materials.js';
import { materialPicker } from './matpicker.js';
import {
  calibList, calibOf, newCalibration, updateCalibration, deleteCalibration, recordResult, onCalibChange,
  TESTS, testParams, testDefaults, buildTest,
} from './calibration.js';
import { PRINTERS, printerLabel } from './profiles.js';

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fr = (v) => String(v).replace('.', ',');
const num = (v) => parseFloat(String(v).replace(',', '.'));
const date = (t) => new Date(t).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' });
const MODEL = { cc: 'Centauri Carbon', k1: 'Creality K1' };

/** opts : { printers(): [{ id, name, ip, model }], prepare(entry, testId, values), currentPrinter() } */
export function initCalibUI(opts) {
  let current = calibList()[0]?.id || null;
  let testSel = null;
  let basePick = null;
  const cur = () => calibOf(current);
  const modelOf = (c) => c?.machine?.model || opts.currentPrinter() || 'cc';

  function machines() {
    const seen = new Set();
    const list = opts.printers().filter((p) => p.ip && !seen.has(p.ip) && seen.add(p.ip));
    return [
      ...list.map((p) => ({ key: `ip:${p.ip}`, model: p.model, ip: p.ip, name: p.name, label: `${p.name} — ${p.ip}` })),
      // Modèles : l'imprimante choisie, ceux de « Mes imprimantes », celui de la fiche, puis les deux d'origine
      ...[...new Set([opts.currentPrinter(), ...list.map((p) => p.model), cur()?.machine?.model, 'cc', 'k1'].filter((m) => m && PRINTERS[m]))]
        .map((m) => ({ key: `model:${m}`, model: m, ip: '', name: printerLabel(m), label: `${printerLabel(m)} (toutes)` })),
    ];
  }
  const keyOf = (m) => (m ? (m.ip ? `ip:${m.ip}` : `model:${m.model}`) : 'model:cc');

  // ---------------- Liste
  function renderList() {
    const ul = $('#calList');
    const l = calibList();
    ul.innerHTML = l.length ? '' : '<li class="fil-empty">Aucun filament calibré pour l’instant.</li>';
    for (const c of l) {
      const n = CALIB_FIELDS.filter(([k]) => c.params[k] !== '' && c.params[k] != null).length;
      const li = document.createElement('li');
      li.className = c.id === current ? 'on' : '';
      li.innerHTML = `<span class="sw" style="background:${esc(c.color)}"></span><span class="nm">${esc(c.name)}<small>${esc(c.machine?.name || MODEL[modelOf(c)])} · ${n}/${CALIB_FIELDS.length} réglages calibrés</small></span>`;
      li.addEventListener('click', () => { current = c.id; testSel = null; render(); });
      ul.append(li);
    }
  }

  // ---------------- Fiche
  function renderEditor() {
    const c = cur();
    $('#calEditor').hidden = !c;
    $('#calNone').hidden = !!c;
    if (!c) return;
    const a = document.activeElement;
    if (!(a && a.id === 'calName')) $('#calName').value = c.name;
    if (!(a && a.id === 'calBrand')) $('#calBrand').value = c.brand || '';
    $('#calColor').value = c.color || '#cccccc';
    if (!(a && a.id === 'calNotes')) $('#calNotes').value = c.notes || '';
    const ms = machines();
    $('#calMachine').innerHTML = ms.map((m) => `<option value="${esc(m.key)}">${esc(m.label)}</option>`).join('');
    $('#calMachine').value = keyOf(c.machine);
    if (!$('#calMachine').value && c.machine) { // machine retirée de « Mes imprimantes »
      $('#calMachine').insertAdjacentHTML('afterbegin', `<option value="${esc(keyOf(c.machine))}">${esc(c.machine.name || c.machine.ip)} (enregistrée)</option>`);
      $('#calMachine').value = keyOf(c.machine);
    }
    if (!basePick) {
      basePick = materialPicker($('#calBase'), {
        value: c.base, printer: () => modelOf(cur()), noCalib: true,
        onChange: (id) => { if (!String(id).startsWith('cal:')) updateCalibration(current, (x) => { x.base = id; }); },
      });
    } else basePick.set(c.base);
    renderParams(c);
    renderTests(c);
    renderResult(c);
    renderHistory(c);
  }

  function renderParams(c) {
    const def = materialProfile(c.base, modelOf(c));
    const dv = {
      nozzle: def.nozzle, bed: def.bed, flowPct: Math.round(def.flow * 1000) / 10, pressureAdvance: def.pressureAdvance,
      retractLength: def.retractLength, retractSpeed: def.retractSpeed, maxVolumetric: def.maxVolumetric,
    };
    const box = $('#calParams');
    const a = document.activeElement;
    if (a && box.contains(a)) return; // saisie en cours
    box.innerHTML = CALIB_FIELDS.map(([k, l, u]) => {
      const v = c.params[k];
      const set = v !== '' && v != null;
      return `<label class="field cal-param${set ? ' set' : ''}">${l}${u ? ` (${u})` : ''}
        <input type="text" inputmode="decimal" data-p="${k}" value="${set ? fr(v) : ''}" placeholder="${fr(dv[k] ?? '')}">
        <small>${set ? 'calibré' : `par défaut : ${fr(dv[k] ?? '—')}`}</small></label>`;
    }).join('');
  }

  function renderTests(c) {
    const box = $('#calTests');
    box.innerHTML = Object.entries(TESTS).map(([id, t]) => {
      const v = c.params[t.field];
      const done = v !== '' && v != null;
      const last = c.history.find((h) => h.test === id);
      return `<button type="button" class="cal-test${done ? ' done' : ''}${testSel === id ? ' on' : ''}" data-test="${id}">
        <b>${t.label}</b><small>${done ? `Calibré : ${fr(v)}${last ? ` (${date(last.date)})` : ''}` : 'Pas encore fait'}</small></button>`;
    }).join('');
    const run = $('#calRun');
    run.hidden = !testSel;
    if (!testSel) return;
    const t = TESTS[testSel];
    const vals = { ...testDefaults(testSel, c.id), ...(c.testValues?.[testSel] || {}) };
    run.innerHTML = `<p>${esc(t.intro)}</p>
      <div class="grid2">${testParams(testSel, c.id).map(([k, l, u]) => `<label class="field">${l}${u ? ` (${u})` : ''}<input type="text" inputmode="decimal" data-tv="${k}" value="${fr(vals[k])}"></label>`).join('')}</div>
      <div class="row"><button class="primary" id="calPrepare">Préparer l’impression du test</button></div>
      <p class="hint">Le test s’ouvre dans l’onglet Modèle 3D, sur ${esc(c.machine?.name || MODEL[modelOf(c)])}, avec les réglages déjà calibrés de ce filament. Tranchez, envoyez, puis revenez ici saisir le résultat.</p>`;
    $('#calPrepare').addEventListener('click', () => {
      const values = {};
      for (const el of run.querySelectorAll('[data-tv]')) { const v = num(el.value); values[el.dataset.tv] = Number.isFinite(v) ? v : vals[el.dataset.tv]; }
      updateCalibration(current, (x) => {
        x.testValues = { ...(x.testValues || {}), [testSel]: values };
        x.pending = { test: testSel, values, model: modelOf(x), date: Date.now() };
      });
      opts.prepare(cur(), testSel, values);
    });
  }

  // Saisie du résultat du dernier test préparé
  function renderResult(c) {
    const p = c.pending;
    $('#calResultBox').hidden = !p;
    if (!p) return;
    const t = buildTest(p.test, p.values, p.model, PRINTERS[p.model].bed, c.id);
    const box = $('#calResult');
    let html = `<p><b>${t.label}</b> (préparé le ${date(p.date)}). ${esc(t.result.question)}</p>`;
    if (t.result.kind === 'band') {
      html += `<div class="cal-bands">${t.bands.map((b, i) => `<label><input type="radio" name="calBand" value="${i}"> ${esc(b.label)} : ${esc(b.text)}</label>`).join('')}</div>`;
    } else {
      html += `<label class="field">Hauteur mesurée (mm, 0 à ${t.result.max})<input type="text" inputmode="decimal" id="calHeight"></label><p class="hint" id="calHeightOut"></p>`;
    }
    html += '<div class="row"><button class="primary" id="calSave">Enregistrer le résultat</button><button class="ghost" id="calSkip">Ignorer</button></div>';
    box.innerHTML = html;
    const fieldLabel = CALIB_FIELDS.find(([k]) => k === t.field);
    const h = $('#calHeight');
    if (h) h.addEventListener('input', () => {
      const v = num(h.value);
      $('#calHeightOut').textContent = Number.isFinite(v) ? `→ ${fieldLabel[1].toLowerCase()} : ${fr(t.heightToValue(Math.min(t.result.max, Math.max(0, v))))} ${fieldLabel[2]}${p.test === 'maxflow' ? ` (limite observée ${fr(t.rawAt(v))} ${fieldLabel[2]}, 5 % de marge)` : ''}` : '';
    });
    $('#calSave').addEventListener('click', () => {
      let value; let detail;
      if (t.result.kind === 'band') {
        const r = box.querySelector('input[name="calBand"]:checked');
        if (!r) { alertMsg('Choisissez le meilleur étage ou carré.'); return; }
        const b = t.bands[+r.value]; value = b.value; detail = `${b.label} (${b.text})`;
      } else {
        const v = num(h.value);
        if (!Number.isFinite(v)) { alertMsg('Saisissez la hauteur mesurée.'); return; }
        value = t.heightToValue(Math.min(t.result.max, Math.max(0, v))); detail = `hauteur ${fr(v)} mm`;
      }
      recordResult(current, p.test, t.field, value, detail);
      updateCalibration(current, (x) => { delete x.pending; });
      testSel = null;
    });
    $('#calSkip').addEventListener('click', () => updateCalibration(current, (x) => { delete x.pending; }));
  }
  function alertMsg(m) { const b = $('#calResult'); let e = b.querySelector('.warn'); if (!e) { e = document.createElement('p'); e.className = 'warn'; b.append(e); } e.textContent = m; }

  function renderHistory(c) {
    const lab = Object.fromEntries(CALIB_FIELDS.map(([k, l, u]) => [k, [l, u]]));
    $('#calHist').innerHTML = c.history.length
      ? c.history.map((h) => `<li>${date(h.date)} · ${esc(TESTS[h.test]?.label || 'Saisie')} : ${esc(lab[h.field]?.[0] || h.field)} = ${fr(h.value)} ${esc(lab[h.field]?.[1] || '')}${h.detail ? ` — ${esc(h.detail)}` : ''}</li>`).join('')
      : '<li>Aucun test enregistré.</li>';
  }

  function render() { renderList(); renderEditor(); }

  // ---------------- Évènements
  $('#calNew').addEventListener('click', () => {
    const m = machines()[0];
    const c = newCalibration({ name: 'Nouveau filament', base: 'pla_hs', machine: { model: m.model, ip: m.ip, name: m.name } });
    current = c.id; testSel = null; render();
    $('#calName').focus(); $('#calName').select();
  });
  $('#calName').addEventListener('change', (e) => updateCalibration(current, (c) => { c.name = e.target.value.trim() || 'Filament'; }));
  $('#calBrand').addEventListener('change', (e) => updateCalibration(current, (c) => { c.brand = e.target.value.trim(); }));
  $('#calColor').addEventListener('change', (e) => updateCalibration(current, (c) => { c.color = e.target.value; }));
  $('#calNotes').addEventListener('change', (e) => updateCalibration(current, (c) => { c.notes = e.target.value; }));
  $('#calMachine').addEventListener('change', (e) => {
    const m = machines().find((x) => x.key === e.target.value);
    if (m) updateCalibration(current, (c) => { c.machine = { model: m.model, ip: m.ip, name: m.name }; });
  });
  $('#calParams').addEventListener('change', (e) => {
    const k = e.target.dataset.p; if (!k) return;
    const v = num(e.target.value);
    const raw = e.target.value;
    e.target.blur(); // avant l'enregistrement : la liste des réglages est redessinée
    e.target.value = raw;
    updateCalibration(current, (c) => {
      c.params[k] = raw.trim() === '' || !Number.isFinite(v) ? '' : v;
      if (c.params[k] !== '') c.history.unshift({ test: 'manual', field: k, value: v, detail: 'saisie manuelle', date: Date.now() });
    });
  });
  $('#calTests').addEventListener('click', (e) => {
    const b = e.target.closest('[data-test]'); if (!b) return;
    testSel = testSel === b.dataset.test ? null : b.dataset.test;
    renderTests(cur());
  });
  $('#calDup').addEventListener('click', () => {
    const c = cur(); if (!c) return;
    const d = newCalibration({ name: `${c.name} (copie)`, brand: c.brand, color: c.color, base: c.base, machine: c.machine });
    updateCalibration(d.id, (x) => { x.params = { ...c.params }; x.notes = c.notes; });
    current = d.id; render();
  });
  $('#calDel').addEventListener('click', () => {
    const c = cur(); if (!c) return;
    if (!confirm(`Supprimer la fiche « ${c.name} » ?`)) return;
    deleteCalibration(c.id); current = calibList()[0]?.id || null; testSel = null; render();
  });
  onCalibChange(render);
  render();
  return { show: render };
}

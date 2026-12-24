// Onglet Modèle 3D : supports posés sur la pièce, surplombs imprimables, réglages experts façon Cura ;
// onglet Filaments : réglages avancés du mode expert. Vérifie le G-code produit.
// Lancement : xvfb-run -a node_modules/electron/dist/electron --no-sandbox test/electron_expert.cjs [--shots=dossier]
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
app.commandLine.appendSwitch('use-angle', 'swiftshader');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
require('../electron/main.cjs');
const outDir = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Pièce en marche : surplomb au-dessus de la marche (supports posés sur la pièce)
function stepStl() {
  const boxes = [[0, 0, 0, 40, 20, 8], [30, 0, 0, 40, 20, 30], [0, 0, 26, 40, 20, 30]];
  let s = 'solid m\n';
  for (const [x0, y0, z0, x1, y1, z1] of boxes) {
    const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    for (const t of [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]) {
      s += `facet normal 0 0 0\nouter loop\n${t.map((i) => `vertex ${v[i].join(' ')}`).join('\n')}\nendloop\nendfacet\n`;
    }
  }
  return `${s}endsolid m\n`;
}

app.whenReady().then(async () => {
  let ok = true;
  const check = (c, m) => { console.log(`${c ? 'OK ' : 'ÉCHEC'} ${m}`); if (!c) ok = false; };
  try {
    await wait(2500);
    const win = BrowserWindow.getAllWindows()[0];
    win.setSize(1300, 1100);
    const wc = win.webContents;
    wc.on('console-message', (_e, level, msg) => { if (level >= 2) console.log('[page]', msg); });
    const run = (js) => wc.executeJavaScript(`(async () => { ${js} })()`);
    const shot = async (n) => { if (outDir) fs.writeFileSync(path.join(outDir, n), (await wc.capturePage()).toPNG()); };
    await run(`localStorage.clear();`);
    wc.reload(); await wait(2500);

    // ---- Filaments : réglages avancés du mode expert
    await run(`document.querySelector('.tabs [data-tab="filaments"]').click(); document.querySelector('#filNew').click();
      document.querySelector('#filMode [data-mode="expert"]').click();`);
    await wait(300);
    const fg = await run(`return [...document.querySelectorAll('#filExpertCura details.xgroup summary')].map((s) => s.textContent.trim());`);
    check(fg.length === 5 && fg.includes('Débit par élément') && fg.includes('Refroidissement (avancé)'), `filament expert : ${fg.join(', ')}`);
    await run(`const d = document.querySelector('#filExpertCura details[data-g="fcool"]'); d.open = true;
      const i = d.querySelector('[data-xk="cool_fan_speed_0"]'); i.value = '60'; i.dispatchEvent(new Event('change', { bubbles: true }));`);
    await wait(200);
    const fs1 = await run(`const l = JSON.parse(localStorage.getItem('svg2print.filaments.v1')); return l[0].expert.cura;`);
    check(fs1 && fs1.cool_fan_speed_0 === 60, 'filament : ventilateur 1re couche 60 % enregistré');
    if (outDir) { await run(`document.querySelector('#filExpertCura details[data-g="fflow"]').open = true;`); await wait(200); await shot('expert_filament.png'); }
    const filName = await run(`return document.querySelector('#filName').value;`);

    // ---- Modèle 3D : supports et réglages experts
    await run(`document.querySelector('.tabs [data-tab="model"]').click(); (() => { const s = document.querySelector('#m3PrinterSeg'); s.value = 'cc'; s.dispatchEvent(new Event('change', { bubbles: true })); })();`);
    await wait(400);
    await run(`const s = document.querySelector('[data-j="support"]'); s.value = 'part'; s.dispatchEvent(new Event('change', { bubbles: true }));`);
    const sp = await run(`return { plate: document.querySelector('#m3PlateOnlyRow').hidden, info: document.querySelector('#m3SupInfo').textContent };`);
    check(sp.plate && /partent de la pièce/.test(sp.info), `supports posés sur la pièce : ${sp.info}`);
    const rm = await run(`const s = document.querySelector('[data-j="supportRemoval"]'); const d = s.value; const i = document.querySelector('#m3RemovalInfo');
      const set = (v) => { s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return i.textContent; };
      const a = set('veryeasy'); const stored = Object.values(localStorage).some((x) => x.includes('"supportRemoval":"veryeasy"')); const b = set('easy');
      const sup = document.querySelector('[data-j="support"]'); const sw = (v) => { sup.value = v; sup.dispatchEvent(new Event('change', { bubbles: true })); return document.querySelector('#m3RemovalRow').hidden; };
      const h = sw('none'); const v = sw('part'); return { d, a, b, stored, h, v };`);
    check(rm.d === 'easy' && /0,4 mm \(2 couches\)/.test(rm.a) && /0,2 mm \(1 couche\)/.test(rm.b) && rm.stored && rm.h && !rm.v, `retrait des supports : ${rm.a} | ${rm.b}`);
    if (outDir) { await run(`document.querySelector('#m3RemovalRow').scrollIntoView({ block: 'center' });`); await wait(300); await shot('retrait.png'); }
    await run(`document.querySelector('#m3Expert').open = true;`);
    await wait(500);
    const groups = await run(`return [...document.querySelectorAll('#m3ExpertFields details.xgroup')].length;`);
    const nf = await run(`return document.querySelectorAll('#m3ExpertFields [data-xk]').length;`);
    check(groups === 11 && nf > 100, `réglages experts : ${groups} catégories, ${nf} réglages`);
    const ph = await run(`return document.querySelector('[data-xk="support_xy_distance"]').placeholder;`);
    check(/auto : 1$/.test(ph), `valeur automatique affichée (écart horizontal des supports « ${ph} »)`);
    await run(`const q = document.querySelector('#m3ExpertQ'); q.value = 'lissage'; q.dispatchEvent(new Event('input'));`);
    const found = await run(`return [...document.querySelectorAll('#m3ExpertFields [data-xk]')].map((e) => e.dataset.xk);`);
    check(found.includes('ironing_enabled') && found.length < 12, `recherche « lissage » : ${found.length} réglages (${found.slice(0, 3).join(', ')}…)`);
    await run(`const s = document.querySelector('[data-xk="ironing_enabled"]'); s.value = 'true'; s.dispatchEvent(new Event('change', { bubbles: true }));`);
    await run(`const q = document.querySelector('#m3ExpertQ'); q.value = ''; q.dispatchEvent(new Event('input'));`);
    await run(`const d = document.querySelector('#m3ExpertFields details[data-g="adhesion"]'); d.open = true;
      const i = d.querySelector('[data-xk="skirt_line_count"]'); i.value = '4'; i.dispatchEvent(new Event('change', { bubbles: true }));
      const a = document.querySelector('[data-j="adhesion"]'); a.value = 'skirt'; a.dispatchEvent(new Event('change', { bubbles: true }));`);
    await wait(300);
    const cnt = await run(`return document.querySelector('#m3ExpertCount').textContent;`);
    check(/2 réglages modifiés/.test(cnt), `compteur : ${cnt}`);

    // Pièce + filament expert, tranchage
    await run(`const c = document.querySelector('#m3CanvasOn'); if (c.checked) c.click();
      const sel = document.querySelectorAll('#m3Slots .slot select')[0]; sel.value = [...sel.options].find(o => o.text === ${JSON.stringify(filName)}).value; sel.dispatchEvent(new Event('change'));
      const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(stepStl())}], 'marche.stl')); const i = document.querySelector('#m3File'); i.files = dt.files; i.dispatchEvent(new Event('change'));`);
    await wait(1500);
    await run(`document.querySelector('#m3Orient') && null; document.querySelector('#m3Slice').click();`);
    let done = false;
    for (let i = 0; i < 240 && !done; i++) { await wait(500); done = await run(`return !!window.__m3._debug.sliced;`); }
    const r = await run(`const g = window.__m3._debug.sliced.gcode; let z = 0, type = '', supZ = [], skirt = 0, prev = null;
      for (const l of g.split('\\n')) {
        const m = /^G[01] .*Z([\\d.]+)/.exec(l); if (m) z = +m[1];
        if (l.startsWith(';TYPE:')) type = l.slice(6);
        const e = /^G1 X([\\d.]+) Y([\\d.]+) E/.exec(l);
        if (e && /SUPPORT/.test(type)) supZ.push(z);
        if (e && type === 'SKIRT' && prev) skirt += Math.hypot(+e[1] - prev[0], +e[2] - prev[1]);
        const xy = /^G[01] .*X([\\d.]+) Y([\\d.]+)/.exec(l); if (xy) prev = [+xy[1], +xy[2]];
      }
      const i0 = g.indexOf(';LAYER:0'), i1 = g.indexOf(';LAYER:1');
      return { supMin: Math.min(...supZ), n: supZ.length, skirt: Math.round(skirt), fan0: (g.slice(i0, i1).match(/M106 S(\\d+)/) || [])[1] };`);
    check(done && r.supMin >= 8.5, `G-code : supports à partir de ${r.supMin} mm (sur la marche), ${r.n} mouvements`);
    check(r.skirt > 3.5 * 2 * (46 + 26), `G-code : jupe de 4 tours (${r.skirt} mm)`);
    check(Math.abs(+r.fan0 - 153) <= 1, `G-code : ventilateur 1re couche du filament à 60 % (M106 S${r.fan0})`);
    await shot('expert_3d.png');
    await run(`document.querySelector('#m3ExpertFields details[data-g="support"]').open = true; document.querySelector('#m3Expert').scrollIntoView();`);
    await wait(300);
    await shot('expert_3d_panel.png');

    // Rechargement : réglages conservés
    wc.reload(); await wait(2500);
    const kept = await run(`const j = JSON.parse(localStorage.getItem('svg2print.3d.v1') || '{}').job || {};
      return { support: j.support, expert: j.expert, ui: document.querySelector('[data-j="support"]').value };`);
    check(kept.support === 'part' && kept.ui === 'part' && kept.expert && kept.expert.ironing_enabled === true && kept.expert.skirt_line_count === 4, 'réglages conservés après rechargement');
  } catch (e) { check(false, e.stack); }
  console.log(ok ? 'RÉSULTAT : OK' : 'RÉSULTAT : ÉCHEC');
  app.exit(ok ? 0 : 1);
});

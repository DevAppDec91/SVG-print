// Onglet Calibration : fiche filament + machine, test de température préparé dans Modèle 3D,
// tranché, résultat saisi, puis filament calibré repris au tranchage.
// Lancement : xvfb-run -a node_modules/electron/dist/electron --no-sandbox test/electron_calib.cjs [--shots=dossier]
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
app.commandLine.appendSwitch('use-angle', 'swiftshader');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
require('../electron/main.cjs');
const outDir = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  let ok = true;
  const check = (c, m) => { console.log(`${c ? 'OK ' : 'ÉCHEC'} ${m}`); if (!c) ok = false; };
  try {
    await wait(2500);
    const win = BrowserWindow.getAllWindows()[0];
    win.setSize(1300, 1000);
    const wc = win.webContents;
    wc.on('console-message', (_e, level, msg) => { if (level >= 2) console.log('[page]', msg); });
    const run = (js) => wc.executeJavaScript(`(async () => { ${js} })()`);
    const shot = async (n) => { if (outDir) fs.writeFileSync(path.join(outDir, n), (await wc.capturePage()).toPNG()); };
    await run(`localStorage.clear(); localStorage.setItem('svg2print.v1', JSON.stringify({ fil: {}, myPrinters: [
      { id: 'app:a', name: 'Centauri 1', model: 'cc', ip: '127.0.0.1' }] }));`);
    wc.reload(); await wait(2500);

    await run(`document.querySelector('.tabs [data-tab="calib"]').click();`);
    await run(`document.querySelector('#calNew').click();`);
    await run(`const n = document.querySelector('#calName'); n.value = 'eSUN PLA+ noir'; n.dispatchEvent(new Event('change'));
               const m = document.querySelector('#calMachine'); m.value = 'ip:127.0.0.1'; m.dispatchEvent(new Event('change'));`);
    await wait(200);
    const card = await run(`return { list: document.querySelectorAll('#calList li').length, mach: document.querySelector('#calMachine').value, ph: document.querySelector('[data-p="nozzle"]').placeholder, tests: document.querySelectorAll('.cal-test').length };`);
    console.log('   ', JSON.stringify(card));
    check(card.list === 1 && card.mach === 'ip:127.0.0.1' && card.ph === '220' && card.tests === 5, 'fiche créée : machine Centauri 1, défaut buse 220 °C, 5 tests');

    // Test de température → Modèle 3D
    await run(`document.querySelector('.cal-test[data-test="temp"]').click();`);
    await wait(200);
    await shot('calib_fiche.png');
    await run(`document.querySelector('#calPrepare').click();`);
    await wait(1500);
    const m3 = await run(`return { tab: !document.querySelector('#modelView').hidden, banner: !document.querySelector('#m3Calib').hidden, objs: window.__m3._debug.objects.length, host: document.querySelector('#printView [data-k="host"]')?.value };`);
    console.log('   ', JSON.stringify(m3));
    check(m3.tab && m3.banner && m3.objs === 1, 'test ouvert dans Modèle 3D (bandeau, 1 objet)');
    await run(`document.querySelector('#m3Slice').click();`);
    let done = false;
    for (let i = 0; i < 300 && !done; i++) { await wait(500); done = await run(`return !document.querySelector('#m3Send').disabled && !!window.__m3._debug.sliced;`); }
    const g = await run(`const s = window.__m3._debug.sliced.gcode; return { temps: [...s.matchAll(/^M10[49] S(\\d+) ; calibration/gm)].map(m => +m[1]), name: document.querySelector('#m3Log').innerText.split('\\n')[0] };`);
    console.log('   ', JSON.stringify(g.temps));
    check(done && g.temps.length === 9 && g.temps[0] === 230 && g.temps[8] === 190, 'tour de température tranchée : 230 → 190 °C');
    await shot('calib_test_m3.png');

    // Résultat : étage 4 (215 °C)
    await run(`document.querySelector('[data-calib-back]').click();`);
    await wait(300);
    const res = await run(`return { shown: !document.querySelector('#calResultBox').hidden, n: document.querySelectorAll('input[name="calBand"]').length };`);
    check(res.shown && res.n === 9, 'saisie du résultat : 9 étages proposés');
    await run(`document.querySelectorAll('input[name="calBand"]')[3].checked = true; document.querySelector('#calSave').click();`);
    await wait(300);
    const after = await run(`return { v: document.querySelector('[data-p="nozzle"]').value, hist: document.querySelector('#calHist').innerText, done: document.querySelector('.cal-test[data-test="temp"]').classList.contains('done') };`);
    console.log('   ', JSON.stringify(after));
    check(after.v === '215' && /215/.test(after.hist) && after.done, 'résultat enregistré : buse 215 °C, historique');
    // Saisie manuelle du débit
    await run(`const i = document.querySelector('[data-p="flowPct"]'); i.value = '96,5'; i.dispatchEvent(new Event('change', { bubbles: true }));`);
    await wait(200);
    await shot('calib_resultat.png');

    // Tranchage normal avec le filament calibré
    await run(`document.querySelector('.tabs [data-tab="model"]').click(); document.querySelector('[data-calib-end]').click();`);
    await wait(300);
    const cal = await run(`const id = JSON.parse(localStorage.getItem('svg2print.calib.v1'))[0].id; return id;`);
    const opt = await run(`const s = document.querySelector('#m3Slots select'); return s ? [...s.querySelectorAll('optgroup')].map(g => g.label) : [];`);
    check(opt.includes('Filaments calibrés'), `choix du filament : rubrique « Filaments calibrés » (${opt.join(', ')})`);
    await run(`const s = document.querySelector('#m3Slots select'); s.value = '${cal}'; s.dispatchEvent(new Event('change'));`);
    await wait(300);
    const info = await run(`return document.querySelector('#m3Slots .matpick-info').textContent;`);
    console.log('   ', info);
    check(/calibré/.test(info) && /215/.test(info), 'filament calibré choisi : réglages calibrés affichés');
    // Petit cube pour vérifier le G-code
    const stl = 'solid c\\n' + [[0,0,0],[10,0,0],[10,10,0]].map(() => '').join('') ;
    await run(`
      const tri = (a,b,c) => 'facet normal 0 0 0\\nouter loop\\nvertex '+a.join(' ')+'\\nvertex '+b.join(' ')+'\\nvertex '+c.join(' ')+'\\nendloop\\nendfacet\\n';
      const v = [[0,0,0],[15,0,0],[15,15,0],[0,15,0],[0,0,8],[15,0,8],[15,15,8],[0,15,8]];
      const f = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
      const txt = 'solid c\\n' + f.map(t => tri(v[t[0]], v[t[1]], v[t[2]])).join('') + 'endsolid c\\n';
      const dt = new DataTransfer(); dt.items.add(new File([txt], 'cube.stl'));
      const inp = document.querySelector('#m3File'); inp.files = dt.files; inp.dispatchEvent(new Event('change'));`);
    await wait(1500);
    await run(`document.querySelector('#m3Slice').click();`);
    done = false;
    for (let i = 0; i < 300 && !done; i++) { await wait(500); done = await run(`return !document.querySelector('#m3Send').disabled && !!window.__m3._debug.sliced && !/; calibration/.test(window.__m3._debug.sliced.gcode);`); }
    const g2 = await run(`const s = window.__m3._debug.sliced.gcode; return { m104: (s.match(/M104 S(\\d+)/) || [])[1], flow: (s.match(/material_flow|M221/) || [null])[0], t: (s.match(/^;SETTING.*material_print_temperature = (\\d+)/m) || [])[1], start: s.slice(0, 6000).match(/M10[49] S\\d+/g), all: [...new Set(s.match(/^M10[49] S\\d+/gm))] };`);
    console.log('   ', JSON.stringify(g2), await run(`return JSON.stringify(window.__m3._debug.st.slots[0]) + ' ' + window.__m3._debug.sliced.tools.map(t => t.fil.name + ' ' + t.fil.nozzle).join()`));
    check(done && (g2.all || []).includes('M104 S215') && (g2.start || []).includes('M109 S220'), 'tranchage normal : 1re couche 220 °C (+5), puis température calibrée 215 °C');
  } catch (e) { console.error(e); ok = false; }
  console.log(ok ? 'RÉSULTAT : OK' : 'RÉSULTAT : ÉCHEC');
  app.exit(ok ? 0 : 1);
});

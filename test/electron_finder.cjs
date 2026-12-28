// Recherche de fichiers dans l'application : les trois onglets, puis le parcours Android simulé (autorisation, lecture).
// Lancement : xvfb-run -a node_modules/electron/dist/electron --no-sandbox test/electron_finder.cjs [--shots=dossier]
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
app.commandLine.appendSwitch('use-angle', 'swiftshader');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'svg2home-'));
app.setPath('home', home);
app.setPath('userData', path.join(home, '.profil'));
const outDir = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const put = (p, data) => { const f = path.join(home, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
const tetra = 'solid m\n' + [[0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]].map((t) => `facet normal 0 0 0\nouter loop\n${t.map((i) => `vertex ${[[0, 0, 0], [30, 0, 0], [0, 30, 0], [0, 0, 30]][i].join(' ')}`).join('\n')}\nendloop\nendfacet`).join('\n') + '\nendsolid m\n';
put('Téléchargements/Caméra_support #2.stl', tetra);
put('Téléchargements/Caméra_support 10.stl', tetra);
put('Documents/Pièces/boîtier.stl', tetra);
put('Documents/logo atelier.svg', fs.readFileSync(path.join(__dirname, 'sample.svg')));
put('Images/croquis.png', fs.readFileSync(path.join(__dirname, '..', 'build', 'icon.png')));
require('../electron/main.cjs');

app.whenReady().then(async () => {
  let ok = true;
  const check = (c, m) => { console.log(`${c ? 'OK ' : 'ÉCHEC'} ${m}`); if (!c) ok = false; };
  try {
    await wait(2500);
    const win = BrowserWindow.getAllWindows()[0];
    const mk = (w) => (js) => w.webContents.executeJavaScript(`(async () => { ${js} })()`, true);
    const shot = async (w, n) => { if (outDir) fs.writeFileSync(path.join(outDir, n), (await w.webContents.capturePage()).toPNG()); };
    const run = mk(win);
    const rows = `[...document.querySelectorAll('#ffList b')].map((b) => b.textContent)`;
    const type = (t) => `const q = document.querySelector('#ffQ'); q.value = ${JSON.stringify(t)}; q.dispatchEvent(new Event('input')); await new Promise((r) => setTimeout(r, 250));`;

    await run(`document.querySelector('.tabs [data-tab="model"]').click(); document.querySelector('#m3Open').click();`);
    await wait(700);
    let r = await run(`return ${rows};`);
    check(r.length === 3 && r.every((n) => n.endsWith('.stl')), `Modèle 3D : ${r.join(', ')}`);
    r = await run(`${type('SUPPORT camera')} return ${rows};`);
    check(r.length === 2, `« SUPPORT camera » : ${r.join(', ')}`);
    await run(`document.querySelectorAll('#ffList button').forEach((b) => b.click());`);
    await wait(300);
    await shot(win, 'recherche.png');
    await run(`document.querySelector('#ffOpen').click();`);
    await wait(900);
    r = await run(`return { open: document.querySelector('#finderDlg').open, n: document.querySelectorAll('#m3Objects > li').length, warn: document.querySelector('#m3Warn').textContent };`);
    check(!r.open && r.n === 2, `deux fichiers ouverts d'un coup (${r.n} objets) ${r.warn}`);

    await run(`document.querySelector('.tabs [data-tab="print"]').click(); document.querySelector('#openBtn').click();`);
    await wait(700);
    await run(`document.querySelector('#ffList button').click();`);
    await wait(500);
    r = await run(`return document.querySelector('#fileName').textContent;`);
    check(r === 'logo atelier.svg', `Relief SVG : ${r}`);

    await run(`document.querySelector('.tabs [data-tab="vector"]').click();`);
    await wait(1500);
    await run(`document.querySelector('#vectorFrame').contentDocument.querySelector('label[for="file"]').click();`);
    await wait(700);
    await run(`document.querySelector('#ffList button').click();`);
    await wait(900);
    r = await run(`return document.querySelector('#vectorFrame').contentDocument.querySelector('#srcName').textContent;`);
    check(/^croquis\.png/.test(r), `Vectoriser : ${r}`);
    r = await run(`try { await electronAPI.readFound('/etc/hostname'); return 'lu'; } catch { return 'refusé'; }`);
    check(r === 'refusé', 'un fichier absent des résultats ne peut pas être lu');

    // Android simulé : extension native et pont Capacitor factices
    const pre = path.join(home, 'pre.cjs');
    fs.writeFileSync(pre, `let granted = false; const seen = []; window.__seen = seen;
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android',
        convertFileSrc: (p) => { seen.push(p); return 'data:text/plain;base64,${Buffer.from(tetra).toString('base64')}'; },
        Plugins: { PrinterNet: new Proxy({}, { get: () => async () => ({ printers: [] }) }), FileFinder: {
          access: async () => ({ granted }), requestAccess: async () => { granted = true; return { granted }; },
          scan: async ({ exts }) => ({ truncated: false, files: [{ path: '/storage/emulated/0/Download/Pièce #1 50%.' + exts[0], name: 'Pièce #1 50%.' + exts[0], folder: 'Download', size: 684, modified: Date.now() }] }) } } };`);
    const phone = new BrowserWindow({ width: 412, height: 860, webPreferences: { preload: pre, contextIsolation: false, sandbox: false } });
    await phone.loadFile(path.join(__dirname, '..', 'www', 'index.html'));
    await wait(1500);
    const prun = mk(phone);
    await prun(`document.querySelector('.tabs [data-tab="model"]').click(); document.querySelector('#m3Open').click();`);
    await wait(400);
    r = await prun(`return { ask: !document.querySelector('#ffAccess').hidden, n: ${rows}.length, add: document.querySelector('#ffAdd').hidden };`);
    check(r.ask && r.n === 0 && r.add, 'Android sans autorisation : demande affichée');
    await shot(phone, 'recherche_acces.png');
    await prun(`document.querySelector('#ffAllow').click();`);
    await wait(500);
    await shot(phone, 'recherche_tel.png');
    await prun(`document.querySelector('#ffList button').click(); document.querySelector('#ffOpen').click();`);
    await wait(900);
    r = await prun(`return { ask: !document.querySelector('#ffAccess').hidden, n: document.querySelectorAll('#m3Objects > li').length, p: window.__seen[0] };`);
    check(!r.ask && r.n === 1 && r.p === '/storage/emulated/0/Download/Pi%C3%A8ce%20%231%2050%25.stl', `Android autorisé : fichier ouvert (${r.p})`);
  } catch (e) { console.error(e); ok = false; }
  fs.rmSync(home, { recursive: true, force: true });
  console.log(ok ? 'RÉSULTAT : OK' : 'RÉSULTAT : ÉCHEC');
  app.exit(ok ? 0 : 1);
});

// Choix du modèle d'imprimante (toutes marques) : liste groupée, identifiants selon le protocole,
// tranchage et envoi PrusaLink (faux serveur), réglages gardés par modèle.
// Lancement : xvfb-run -a node_modules/electron/dist/electron --no-sandbox test/electron_catalog.cjs [--shots=dossier]
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
app.commandLine.appendSwitch('use-angle', 'swiftshader');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
require('../electron/main.cjs');
const outDir = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Faux PrusaLink (Digest maker / Secret12) sur 127.0.0.7:80
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
let put = null;
const prusa = http.createServer((req, res) => {
  const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => {
    const h = req.headers.authorization || '';
    const f = {}; for (const m of h.matchAll(/(\w+)=(?:"([^"]*)"|([^,\s]*))/g)) f[m[1]] = m[2] ?? m[3];
    const ok = f.username === 'maker' && f.response === md5(`${md5('maker:PL:Secret12')}:n1:${f.nc}:${f.cnonce}:${f.qop}:${md5(`${req.method}:${f.uri}`)}`);
    if (!ok) { res.writeHead(401, { 'WWW-Authenticate': 'Digest realm="PL", nonce="n1", qop="auth"' }); return res.end(); }
    if (req.url === '/api/v1/status') return res.end(JSON.stringify({ printer: { state: 'IDLE', temp_nozzle: 24, temp_bed: 23 } }));
    if (req.method === 'PUT') { put = { url: req.url, size: Buffer.concat(c).length, start: req.headers['print-after-upload'], body: Buffer.concat(c).toString('utf8') }; res.writeHead(201); return res.end(); }
    res.writeHead(404); res.end();
  });
}).listen(80, '127.0.0.7');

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
    const pick = (sel, v) => run(`const s = document.querySelector('${sel}'); s.value = '${v}'; s.dispatchEvent(new Event('change', { bubbles: true }));`);
    const setField = (sel, v) => run(`const i = document.querySelector('${sel}'); i.value = '${v}'; i.dispatchEvent(new Event('change', { bubbles: true }));`);
    await run(`localStorage.clear();`);
    wc.reload(); await wait(2500);

    // Liste groupée par marque, dans les deux onglets
    const groups = await run(`return [...document.querySelectorAll('#printerSeg optgroup')].map((g) => g.label + ':' + g.children.length);`);
    check(groups.length === 5, `Relief SVG : ${groups.join(', ')}`);
    check(await run(`return document.querySelectorAll('#m3PrinterSeg option').length === document.querySelectorAll('#printerSeg option').length;`), 'Modèle 3D : même liste');

    // Bambu Lab P1S : champs n° de série + code d'accès, port et carte mère masqués
    await run(`document.querySelector('.tabs [data-tab="svg"]')?.click();`);
    await pick('#printerSeg', 'p1s');
    const vis = await run(`const v = (s) => { const e = document.querySelector(s); return !!e && !e.closest('[hidden]') && !e.hidden; };
      return { bambu: v('#printView [data-proto-box="bambu"]'), prusa: v('#printView [data-proto-box="prusalink"]'), port: v('#portField'), mb: v('#mbField'),
        pill: document.querySelector('#pill').textContent, m3: document.querySelector('#m3PrinterSeg').value, line: document.querySelector('.proto-line').textContent };`);
    check(vis.bambu && !vis.prusa && !vis.port && !vis.mb, 'Bambu Lab : n° de série et code d’accès demandés, champs Elegoo/K1 masqués');
    check(/P1S · 256×256/.test(vis.pill) && vis.m3 === 'p1s', `modèle repris partout (${vis.pill})`);
    check(/MQTT \+ FTPS/.test(vis.line), `protocole indiqué : ${vis.line}`);
    await setField('[data-g="net"][data-k="host"]', '192.168.1.80');
    await setField('[data-g="net"][data-k="serial"]', '01P00A000000001');
    await setField('[data-g="net"][data-k="accessCode"]', '12345678');
    const m3code = await run(`return [...document.querySelectorAll('[data-g="net"][data-k="accessCode"]')].map((i) => i.value).join('|');`);
    check(m3code === '12345678|12345678', 'code d’accès recopié dans l’onglet Modèle 3D');
    await shot('catalog_bambu.png');

    // Prusa MK4S : identifiants PrusaLink, puis retour sur la P1S : identifiants gardés par modèle
    await pick('#printerSeg', 'mk4s');
    const pv = await run(`return { prusa: !document.querySelector('[data-proto-box="prusalink"]').hidden, bambu: !document.querySelector('[data-proto-box="bambu"]').hidden, host: document.querySelector('[data-g="net"][data-k="host"]').value };`);
    check(pv.prusa && !pv.bambu && pv.host === '', 'Prusa MK4S : identifiants PrusaLink, adresse propre au modèle');
    await setField('[data-g="net"][data-k="host"]', '127.0.0.7');
    await setField('[data-g="net"][data-k="user"]', 'maker');
    await setField('[data-g="net"][data-k="password"]', 'Secret12');
    await pick('#printerSeg', 'p1s');
    check(await run(`return document.querySelector('[data-g="net"][data-k="serial"]').value === '01P00A000000001' && document.querySelector('[data-g="net"][data-k="host"]').value === '192.168.1.80';`), 'retour à la P1S : adresse et identifiants retrouvés');
    await pick('#printerSeg', 'mk4s');

    // Test de connexion + tranchage + envoi PrusaLink depuis l'onglet Relief SVG
    const svg = fs.readFileSync(path.join(__dirname, 'sample.svg'), 'utf8');
    await run(`const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(svg)}], 'sample.svg', { type: 'image/svg+xml' }));
      const i = document.querySelector('#fileInput'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));`);
    await wait(1500);
    await run(`document.querySelector('#testBtn').click();`);
    await wait(2500);
    const conn = await run(`return document.querySelector('#connState').textContent;`);
    check(/Connectée — idle, buse 24/.test(conn), `PrusaLink : ${conn}`);
    await run(`document.querySelector('#sliceBtn').click(); for (let i = 0; i < 100 && document.querySelector('#saveBtn').disabled; i++) await new Promise((r) => setTimeout(r, 100));
      document.querySelector('#sendBtn').click();`);
    for (let i = 0; i < 40 && !put; i++) await wait(500);
    check(put && /^\/api\/v1\/files\/usb\/.+\.gcode$/.test(put.url) && put.start === '?1' && put.size > 10000, `G-code reçu par PrusaLink (${put && put.url}, ${put && put.size} octets)`);
    check(put && /START \(Prusa MK4S\) =====\nM17[\s\S]*G29/.test(put.body), 'G-code de démarrage Prusa (modèle, palpage du plateau)');
    console.log('   journal :', await run(`return [...document.querySelectorAll('#log li, .sj')].slice(0, 6).map((l) => l.textContent).join(' | ');`));
    await shot('catalog_prusa.png');

    // UltiMaker S5 (Modèle 3D) : bouton d'appairage, Elegoo : CANVAS seulement sur la Centauri
    await run(`document.querySelector('.tabs [data-tab="model"]').click();`);
    await pick('#m3PrinterSeg', 'ums5');
    const um = await run(`const b = document.querySelector('#modelView [data-proto-box="ultimaker"]') || document.querySelectorAll('[data-proto-box="ultimaker"]')[1];
      return { box: !b.hidden, state: b.querySelector('.um-state').textContent, canvas: !document.querySelector('#m3CanvasRow').hidden };`);
    check(um.box && /Pas encore appairée/.test(um.state) && !um.canvas, 'UltiMaker S5 : appairage proposé, pas de CANVAS');
    await shot('catalog_ultimaker.png');
    await pick('#m3PrinterSeg', 'cc');
    check(await run(`return !document.querySelector('#m3CanvasRow').hidden;`), 'Centauri Carbon : CANVAS proposé');

    // Rechargement : modèle et identifiants enregistrés
    wc.reload(); await wait(2500);
    const after = await run(`const st = JSON.parse(localStorage.getItem('svg2print.v1')); return { printer: st.printer, p1s: st.net.p1s, cred: st.credsByIp && st.credsByIp['127.0.0.7'] };`);
    check(after.printer === 'cc' && after.p1s.accessCode === '12345678' && after.cred && after.cred.password === 'Secret12', 'réglages enregistrés par modèle et identifiants par adresse');
  } catch (e) { check(false, e.stack); }
  prusa.close();
  console.log(ok ? 'RÉSULTAT : OK' : 'RÉSULTAT : ÉCHEC');
  app.exit(ok ? 0 : 1);
});

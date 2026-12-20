// Faux serveurs Creality OS, PrusaLink (Digest) et UltiMaker (appairage + Digest) : envoi et lancement sans imprimante.
// Lancement : node test/mock_protocols.mjs (ports 80 et 9999 sur 127.0.0.2 à 127.0.0.4)
import http from 'http';
import crypto from 'crypto';
import { WebSocketServer } from 'ws';
import { sendToPrinter, testPrinter, ultimakerPair } from '../src/net/printers.js';

let ok = true;
const check = (c, m) => { console.log(`${c ? 'OK ' : 'ÉCHEC'} ${m}`); if (!c) ok = false; };
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
const readBody = (req) => new Promise((r) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => r(Buffer.concat(c))); });
const gcode = ';FLAVOR\nG28\n' + 'G1 X10 Y10 E1\n'.repeat(20000);
const listen = (srv, port, host) => new Promise((r) => srv.listen(port, host, r));

// Vérification Digest côté serveur (RFC 2617, qop=auth)
function digestOk(req, user, pass, realm, nonce) {
  const h = req.headers.authorization || '';
  if (!/^Digest /.test(h)) return false;
  const f = {}; for (const m of h.matchAll(/(\w+)=(?:"([^"]*)"|([^,\s]*))/g)) f[m[1]] = m[2] ?? m[3];
  if (f.username !== user || f.nonce !== nonce || f.uri !== req.url) return false;
  const ha1 = md5(`${user}:${realm}:${pass}`), ha2 = md5(`${req.method}:${f.uri}`);
  return f.response === md5(`${ha1}:${nonce}:${f.nc}:${f.cnonce}:${f.qop}:${ha2}`);
}
function challenge(res, realm, nonce) {
  res.writeHead(401, { 'WWW-Authenticate': `Digest realm="${realm}", nonce="${nonce}", qop="auth", algorithm=MD5` });
  res.end('{"title":"Unauthorized"}');
}

// ---------------- Creality OS (127.0.0.2) ----------------
let creUp = null, creStart = null;
const creHttp = http.createServer(async (req, res) => {
  const body = await readBody(req);
  if (req.method === 'POST' && req.url.startsWith('/upload/')) {
    const ct = req.headers['content-type'];
    const fields = [...body.toString('latin1').matchAll(/; name="([^"]+)"/g)].map((m) => m[1]);
    creUp = { name: decodeURIComponent(req.url.slice(8)), size: body.length, fields, multipart: /multipart\/form-data/.test(ct) };
    return res.end('{"code":200}');
  }
  res.writeHead(404); res.end();
});
await listen(creHttp, 80, '127.0.0.2');
const creWs = new WebSocketServer({ host: '127.0.0.2', port: 9999 });
creWs.on('connection', (ws) => {
  ws.send(JSON.stringify({ model: 'K1C', state: 0, nozzleTemp: '24.1', bedTemp0: '22.0' }));
  ws.on('message', (m) => { const j = JSON.parse(String(m)); if (j.params && j.params.opGcodeFile) creStart = j.params.opGcodeFile; });
});

// ---------------- PrusaLink (127.0.0.3), utilisateur maker / mot de passe ----------------
const PR = { realm: 'Printer API', nonce: 'abc123' };
let prPut = null;
const prusa = http.createServer(async (req, res) => {
  const body = await readBody(req);
  if (!digestOk(req, 'maker', 'Secret12', PR.realm, PR.nonce)) return challenge(res, PR.realm, PR.nonce);
  if (req.url === '/api/v1/status') return res.end(JSON.stringify({ printer: { state: 'IDLE', temp_nozzle: 25, temp_bed: 24 } }));
  if (req.method === 'PUT' && req.url.startsWith('/api/v1/files/usb/')) {
    prPut = { name: decodeURIComponent(req.url.slice(18)), size: body.length, print: req.headers['print-after-upload'], overwrite: req.headers.overwrite };
    res.writeHead(201); return res.end();
  }
  res.writeHead(404); res.end();
});
await listen(prusa, 80, '127.0.0.3');

// ---------------- UltiMaker (127.0.0.4) ----------------
const UM = { id: 'f00dcafe', key: 'k3y5ecret', realm: 'Jedi-API', nonce: 'n0nce' };
let umJob = null, umChecks = 0;
const um = http.createServer(async (req, res) => {
  const body = await readBody(req);
  if (req.url === '/api/v1/auth/request' && req.method === 'POST') return res.end(JSON.stringify({ id: UM.id, key: UM.key }));
  if (req.url === `/api/v1/auth/check/${UM.id}`) return res.end(JSON.stringify({ message: ++umChecks < 2 ? 'unknown' : 'authorized' }));
  if (req.url === '/api/v1/printer/status') return res.end('"idle"');
  if (req.url === '/api/v1/printer/bed/temperature') return res.end('{"current":23,"target":0}');
  if (req.url === '/api/v1/printer/heads/0/extruders/0/hotend/temperature') return res.end('{"current":26,"target":0}');
  if (req.url === '/api/v1/auth/verify') return digestOk(req, UM.id, UM.key, UM.realm, UM.nonce) ? res.end('{"message":"ok"}') : challenge(res, UM.realm, UM.nonce);
  if (req.url === '/api/v1/print_job' && req.method === 'POST') {
    if (!digestOk(req, UM.id, UM.key, UM.realm, UM.nonce)) return challenge(res, UM.realm, UM.nonce);
    const s = body.toString('latin1');
    umJob = { jobname: (/name="jobname"\r\n\r\n([^\r]*)/.exec(s) || [])[1], hasFile: /name="file"; filename="([^"]+)"/.test(s), size: body.length };
    res.writeHead(201); return res.end('{"message":"Job started"}');
  }
  res.writeHead(404); res.end();
});
await listen(um, 80, '127.0.0.4');

const log = () => {};
try {
  // Creality OS
  const st = await testPrinter('k1max', { host: '127.0.0.2' }, log);
  check(st.state === 'standby' && st.model === 'K1C', `Creality OS : état lu par WebSocket 9999 (${st.state}, ${st.model})`);
  let r = await sendToPrinter('k1max', { host: '127.0.0.2', filename: 'essai.gcode', gcode, start: true, log });
  await new Promise((s) => setTimeout(s, 300));
  check(creUp && creUp.name === 'essai.gcode' && creUp.multipart && creUp.fields.join() === 'file', 'Creality OS : fichier envoyé en POST /upload/ (champ « file » seul)');
  check(r.started && creStart === 'printprt:/usr/data/printer_data/gcodes/essai.gcode', `Creality OS : lancement opGcodeFile (${creStart})`);
  creStart = null;
  await sendToPrinter('k2plus', { host: '127.0.0.2', filename: 'k2.gcode', gcode, start: true, log });
  await new Promise((s) => setTimeout(s, 300));
  check(creStart === 'printprt:/mnt/UDISK/printer_data/gcodes/k2.gcode', 'Creality OS : dossier de la K2 Plus');

  // PrusaLink
  await testPrinter('mk4s', { host: '127.0.0.3', user: 'maker', password: 'faux' }, log).then(() => check(false, 'PrusaLink : mauvais mot de passe refusé'), (e) => check(/mot de passe/.test(e.message), 'PrusaLink : mauvais mot de passe refusé clairement'));
  const ps = await testPrinter('mk4s', { host: '127.0.0.3', user: 'maker', password: 'Secret12' }, log);
  check(ps.state === 'idle' && ps.nozzle === 25, 'PrusaLink : état lu avec authentification Digest');
  r = await sendToPrinter('mk4s', { host: '127.0.0.3', creds: { user: 'maker', password: 'Secret12' }, filename: 'mk4.gcode', gcode, start: true, log });
  check(r.started && prPut && prPut.name === 'mk4.gcode' && prPut.size === gcode.length && prPut.print === '?1' && prPut.overwrite === '?1', 'PrusaLink : PUT sur la clé USB avec « Print-After-Upload »');

  // UltiMaker
  const pair = await ultimakerPair('127.0.0.4', 'SVG2Print', log);
  check(pair.umId === UM.id && pair.umKey === UM.key, 'UltiMaker : appairage accepté sur l’écran');
  const us = await testPrinter('ums5', { host: '127.0.0.4', ...pair }, log);
  check(us.state === 'idle' && us.paired && us.nozzle === 26, 'UltiMaker : état et appairage vérifiés (Digest)');
  await sendToPrinter('ums5', { host: '127.0.0.4', creds: {}, filename: 'um.gcode', gcode, start: true, log }).then(() => check(false, 'UltiMaker non appairée refusée'), (e) => check(/appair/.test(e.message), 'UltiMaker : envoi refusé tant qu’elle n’est pas appairée'));
  r = await sendToPrinter('ums5', { host: '127.0.0.4', creds: pair, filename: 'um.gcode', gcode, start: true, log });
  check(r.started && umJob && umJob.jobname === 'um' && umJob.hasFile && umJob.size > gcode.length, 'UltiMaker : travail envoyé et lancé (POST /api/v1/print_job, Digest)');

  // Bambu Lab sans identifiants : message clair
  await testPrinter('p1s', { host: '127.0.0.5' }, log).then(() => check(false, 'Bambu sans code'), (e) => check(/code d’accès/.test(e.message), 'Bambu Lab : code d’accès et n° de série demandés'));
} catch (e) { check(false, e.stack); }
creHttp.close(); creWs.close(); prusa.close(); um.close();
console.log(ok ? 'RÉSULTAT : OK' : 'RÉSULTAT : ÉCHEC');
process.exit(ok ? 0 : 1);

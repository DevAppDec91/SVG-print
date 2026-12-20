// Envoi et lancement d'impression pour les autres marques (sur le réseau local) :
//  - Creality OS (K1, K2, Hi, Ender-3 V3…) : envoi HTTP POST /upload/, lancement par WebSocket :9999 (opGcodeFile)
//  - PrusaLink (MK4, MK3.9, Core One, XL, MINI) : PUT /api/v1/files/usb/<nom> avec « Print-After-Upload »
//  - UltiMaker (S3/S5/S7, UM3, 2+ Connect) : appairage /api/v1/auth/request, puis POST /api/v1/print_job (Digest)
//  - Bambu Lab (mode LAN + développeur) : FTPS (990) + MQTT TLS (8883), faits par la partie native
import { http, buildMultipart, platform, throwIfCancelled, sleep } from './transport.js';
import { md5 } from './md5.js';
import { checkHost } from './host.js';

const enc = new TextEncoder();
const hex = (bytes) => md5(bytes);
const md5s = (str) => md5(enc.encode(str));

// ------------------------------------------------------------------ Authentification HTTP Digest (RFC 2617)
function parseChallenge(h) {
  const out = {};
  const s = String(h || '').replace(/^Digest\s+/i, '');
  for (const m of s.matchAll(/(\w+)=(?:"([^"]*)"|([^,\s]*))/g)) out[m[1].toLowerCase()] = m[2] ?? m[3];
  return out;
}
let ncCounter = 0;
function digestHeader(ch, user, pass, method, uri) {
  const nc = (++ncCounter).toString(16).padStart(8, '0');
  const cnonce = Math.random().toString(16).slice(2, 18);
  const ha1 = md5s(`${user}:${ch.realm}:${pass}`);
  const ha2 = md5s(`${method}:${uri}`);
  const qop = ch.qop ? (ch.qop.split(',').map((x) => x.trim()).includes('auth') ? 'auth' : ch.qop.split(',')[0].trim()) : '';
  const resp = qop ? md5s(`${ha1}:${ch.nonce}:${nc}:${cnonce}:${qop}:${ha2}`) : md5s(`${ha1}:${ch.nonce}:${ha2}`);
  return `Digest username="${user}", realm="${ch.realm}", nonce="${ch.nonce}", uri="${uri}", response="${resp}"`
    + (ch.opaque ? `, opaque="${ch.opaque}"` : '') + (ch.algorithm ? `, algorithm=${ch.algorithm}` : '')
    + (qop ? `, qop=${qop}, nc=${nc}, cnonce="${cnonce}"` : '');
}
/**
 * Requête authentifiée en Digest : un petit GET (probeUrl) obtient le défi, puis la vraie requête
 * part avec la bonne réponse (pas de second envoi d'un gros fichier).
 */
async function digestRequest(req, user, pass, probeUrl) {
  const probe = await http({ url: probeUrl || req.url, timeoutMs: 8000 });
  const wa = probe.headers && (probe.headers['www-authenticate'] || probe.headers['WWW-Authenticate']);
  if (probe.status !== 401 || !wa || !/digest/i.test(wa)) return http(req); // pas d'authentification demandée
  const ch = parseChallenge(wa);
  const u = new URL(req.url);
  const headers = { ...(req.headers || {}), Authorization: digestHeader(ch, user, pass, req.method || 'GET', u.pathname + u.search) };
  return http({ ...req, headers });
}

// ------------------------------------------------------------------ Creality OS (firmware d'origine)
/** Dossier des fichiers G-code selon le modèle (K2 et Hi rangent les fichiers ailleurs). */
const crealityDir = (model) => (/^(k2plus|hi)$/.test(model) ? '/mnt/UDISK/printer_data/gcodes' : '/usr/data/printer_data/gcodes');

function crealityWs(host, onMsg, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    let ws;
    try { ws = new WebSocket(`ws://${host}:9999`); } catch (e) { reject(e); return; }
    const t = setTimeout(() => { try { ws.close(); } catch { /* */ } reject(new Error('Pas de réponse de l’imprimante (WebSocket 9999)')); }, timeoutMs);
    ws.onerror = () => { clearTimeout(t); reject(new Error('Connexion impossible au port 9999 (Creality OS)')); };
    ws.onopen = () => resolve({ ws, done: () => { clearTimeout(t); try { ws.close(); } catch { /* */ } } });
    ws.onmessage = (ev) => {
      const txt = String(ev.data);
      if (txt.includes('heart_beat')) { try { ws.send('{"ModeCode":"heart_beat","msg":"ok"}'); } catch { /* */ } return; }
      try { onMsg && onMsg(JSON.parse(txt)); } catch { /* trame non JSON */ }
    };
  });
}
const CRE_STATE = { 0: 'standby', 1: 'printing', 2: 'complete', 3: 'error', 4: 'cancelled', 5: 'paused' };

export async function crealityStatus(host, log) {
  host = checkHost(host);
  const st = { state: 'inconnu' };
  const c = await crealityWs(host, (j) => {
    if (j.state != null) st.state = CRE_STATE[j.state] || String(j.state);
    if (j.nozzleTemp != null) st.nozzle = +j.nozzleTemp;
    if (j.bedTemp0 != null) st.bed = +j.bedTemp0;
    if (j.model) st.model = j.model;
  });
  c.ws.send(JSON.stringify({ method: 'get', params: { ReqPrinterPara: 1 } }));
  await new Promise((r) => setTimeout(r, 1500));
  c.done();
  log && log(`Creality OS : ${st.model || 'imprimante'} — ${st.state}`);
  return st;
}

export async function crealitySend({ host, model, filename, gcode, start, log, onProgress, signal }) {
  host = checkHost(host);
  const st = await crealityStatus(host, log).catch((e) => { throw new Error(`${e.message}. Vérifiez l’adresse et que l’imprimante est allumée.`); });
  if (start && (st.state === 'printing' || st.state === 'paused')) throw new Error("L'imprimante est déjà en cours d'impression.");
  throwIfCancelled(signal);
  const bytes = enc.encode(gcode);
  // Uniquement le champ « file » : le firmware refuse un envoi avec d'autres champs
  const { body, contentType } = buildMultipart({}, { field: 'file', name: filename, bytes, type: 'application/octet-stream' });
  log(`Envoi de ${filename} (${(bytes.length / 1024).toFixed(0)} Kio)…`);
  onProgress && onProgress(0.1);
  const r = await http({ url: `http://${host}/upload/${encodeURIComponent(filename)}`, method: 'POST', headers: { 'Content-Type': contentType }, body, timeoutMs: 300000, signal });
  if (r.status !== 200 && r.status !== 201) throw new Error(`Échec du téléversement (HTTP ${r.status}) : ${String(r.text).slice(0, 160)}`);
  onProgress && onProgress(0.95);
  log('Fichier reçu par l’imprimante.');
  if (!start) { onProgress && onProgress(1); return { started: false }; }
  throwIfCancelled(signal);
  await sleep(1500, signal); // le temps que le fichier soit enregistré
  const c = await crealityWs(host, null);
  c.ws.send(JSON.stringify({ method: 'set', params: { opGcodeFile: `printprt:${crealityDir(model)}/${filename}`, enableSelfTest: 0 } }));
  await sleep(1500, signal);
  c.done();
  onProgress && onProgress(1);
  return { started: true };
}

// ------------------------------------------------------------------ PrusaLink
function prusaAuth(creds) {
  if (creds.apiKey) return { headers: { 'X-Api-Key': creds.apiKey } };
  return { digest: [creds.user || 'maker', creds.password || ''] };
}
async function prusaReq(host, creds, req) {
  const a = prusaAuth(creds);
  if (a.headers) return http({ ...req, headers: { ...(req.headers || {}), ...a.headers } });
  return digestRequest(req, a.digest[0], a.digest[1], `http://${host}/api/v1/status`);
}
export async function prusaStatus(host, creds, log) {
  host = checkHost(host);
  const r = await prusaReq(host, creds, { url: `http://${host}/api/v1/status`, timeoutMs: 8000 });
  if (r.status === 401) throw new Error('PrusaLink refuse l’accès : vérifiez l’utilisateur et le mot de passe (Réglages › Réseau › PrusaLink sur l’imprimante).');
  if (r.status !== 200) throw new Error(`PrusaLink : HTTP ${r.status}`);
  const j = JSON.parse(r.text || '{}');
  const p = j.printer || {};
  const st = { state: String(p.state || 'inconnu').toLowerCase(), nozzle: p.temp_nozzle, bed: p.temp_bed };
  log && log(`PrusaLink : ${st.state}`);
  return st;
}
export async function prusaSend({ host, creds, filename, gcode, start, log, onProgress, signal }) {
  host = checkHost(host);
  const st = await prusaStatus(host, creds, log);
  if (start && /printing|paused|busy/.test(st.state)) throw new Error("L'imprimante est déjà en cours d'impression.");
  throwIfCancelled(signal);
  const bytes = enc.encode(gcode);
  log(`Envoi de ${filename} (${(bytes.length / 1024).toFixed(0)} Kio) sur la clé USB de l’imprimante…`);
  onProgress && onProgress(0.1);
  const r = await prusaReq(host, creds, {
    url: `http://${host}/api/v1/files/usb/${encodeURIComponent(filename)}`, method: 'PUT',
    headers: { 'Content-Type': 'text/x.gcode', Overwrite: '?1', 'Print-After-Upload': start ? '?1' : '?0' },
    body: bytes, timeoutMs: 600000, signal,
  });
  if (r.status === 401) throw new Error('PrusaLink refuse l’accès : vérifiez l’utilisateur et le mot de passe.');
  if (r.status === 409) throw new Error('PrusaLink : imprimante occupée ou fichier en cours d’utilisation.');
  if (r.status < 200 || r.status >= 300) throw new Error(`Échec du téléversement (HTTP ${r.status}) : ${String(r.text).slice(0, 160)}`);
  onProgress && onProgress(1);
  return { started: !!start };
}

// ------------------------------------------------------------------ UltiMaker
/** Appairage : la demande s'affiche sur l'écran de l'imprimante, à accepter. Renvoie { id, key } une fois acceptée. */
export async function ultimakerPair(host, user, log, signal) {
  host = checkHost(host);
  const body = `application=SVG2Print&user=${encodeURIComponent(user || 'SVG2Print')}`;
  const r = await http({ url: `http://${host}/api/v1/auth/request`, method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body, timeoutMs: 8000 });
  if (r.status !== 200) throw new Error(`UltiMaker : demande d’accès refusée (HTTP ${r.status}).`);
  const j = JSON.parse(r.text);
  log && log('Acceptez la demande « SVG2Print » sur l’écran de l’imprimante (2 minutes)…');
  for (let i = 0; i < 60; i++) {
    await sleep(2000, signal);
    const c = await http({ url: `http://${host}/api/v1/auth/check/${encodeURIComponent(j.id)}`, timeoutMs: 6000 });
    const m = String(JSON.parse(c.text || '{}').message || '');
    if (m === 'authorized') return { umId: j.id, umKey: j.key };
    if (m === 'unauthorized') throw new Error('Accès refusé sur l’écran de l’imprimante.');
  }
  throw new Error('Pas de réponse sur l’écran de l’imprimante : recommencez l’appairage.');
}
export async function ultimakerStatus(host, creds, log) {
  host = checkHost(host);
  const r = await http({ url: `http://${host}/api/v1/printer/status`, timeoutMs: 6000 });
  if (r.status !== 200) throw new Error(`UltiMaker : HTTP ${r.status}`);
  const st = { state: String(JSON.parse(r.text)).toLowerCase() };
  try {
    const h = await http({ url: `http://${host}/api/v1/printer/heads/0/extruders/0/hotend/temperature`, timeoutMs: 6000 });
    st.nozzle = JSON.parse(h.text).current;
    const b = await http({ url: `http://${host}/api/v1/printer/bed/temperature`, timeoutMs: 6000 });
    st.bed = JSON.parse(b.text).current;
  } catch { /* */ }
  if (creds && creds.umId) {
    const v = await digestRequest({ url: `http://${host}/api/v1/auth/verify`, timeoutMs: 6000 }, creds.umId, creds.umKey);
    st.paired = v.status === 200;
  }
  log && log(`UltiMaker : ${st.state}${creds?.umId ? (st.paired ? ' · appairée' : ' · appairage à refaire') : ' · pas encore appairée'}`);
  return st;
}
export async function ultimakerSend({ host, creds, filename, gcode, start, log, onProgress, signal }) {
  host = checkHost(host);
  if (!creds || !creds.umId) throw new Error('UltiMaker pas encore appairée : touchez « Appairer » puis acceptez sur l’écran de l’imprimante.');
  if (!start) throw new Error('UltiMaker : l’API ne permet que l’envoi avec lancement immédiat. Cochez « Lancer l’impression ».');
  const st = await ultimakerStatus(host, null, log);
  if (st.state !== 'idle') throw new Error(`L'imprimante n'est pas prête (${st.state}).`);
  throwIfCancelled(signal);
  const bytes = enc.encode(gcode);
  const { body, contentType } = buildMultipart({ jobname: filename.replace(/\.gcode$/i, '') }, { field: 'file', name: filename, bytes, type: 'application/octet-stream' });
  log(`Envoi de ${filename} (${(bytes.length / 1024).toFixed(0)} Kio)…`);
  onProgress && onProgress(0.1);
  const r = await digestRequest({ url: `http://${host}/api/v1/print_job`, method: 'POST', headers: { 'Content-Type': contentType }, body, timeoutMs: 600000, signal },
    creds.umId, creds.umKey, `http://${host}/api/v1/auth/verify`);
  if (r.status === 401 || r.status === 403) throw new Error('UltiMaker refuse l’accès : refaites l’appairage.');
  if (r.status < 200 || r.status >= 300) throw new Error(`Échec de l’envoi (HTTP ${r.status}) : ${String(r.text).slice(0, 160)}`);
  onProgress && onProgress(1);
  return { started: true };
}

// ------------------------------------------------------------------ Bambu Lab (partie native)
async function bambuNative(op, args) {
  const p = platform();
  if (p === 'android') return globalThis.Capacitor.Plugins.PrinterNet[op](args);
  if (p === 'windows' && globalThis.electronAPI && globalThis.electronAPI.bambu) return globalThis.electronAPI.bambu(op, args);
  throw new Error('Bambu Lab : envoi possible depuis l’application Android ou Windows seulement.');
}
function needBambu(creds) {
  if (!creds || !creds.serial || !creds.accessCode) throw new Error('Bambu Lab : saisissez le numéro de série et le code d’accès (écran de l’imprimante › Réseau, mode LAN + développeur).');
}
export async function bambuStatus(host, creds, log) {
  host = checkHost(host);
  needBambu(creds);
  const st = await bambuNative('bambuStatus', { host, serial: creds.serial, accessCode: creds.accessCode });
  log && log(`Bambu Lab : ${st.state}`);
  return st;
}
export async function bambuSend({ host, creds, filename, gcode, start, autoLevel, log, onProgress, signal }) {
  host = checkHost(host);
  needBambu(creds);
  const st = await bambuStatus(host, creds, log);
  if (start && /running|pause|prepare/i.test(st.state)) throw new Error("L'imprimante est déjà en cours d'impression.");
  const bytes = enc.encode(gcode);
  log(`Envoi FTPS de ${filename} (${(bytes.length / 1024).toFixed(0)} Kio)…`);
  // Le fichier passe à la partie native par blocs (pont Android/Electron)
  const CH = 512 * 1024;
  const p = platform();
  if (p === 'android') {
    const PN = globalThis.Capacitor.Plugins.PrinterNet;
    await PN.fileBegin({ name: filename });
    for (let off = 0; off < bytes.length; off += CH) {
      throwIfCancelled(signal);
      let s = '';
      const part = bytes.subarray(off, off + CH);
      for (let i = 0; i < part.length; i += 0x8000) s += String.fromCharCode.apply(null, part.subarray(i, i + 0x8000));
      await PN.fileAppend({ base64: btoa(s) });
      onProgress && onProgress(0.4 * Math.min(1, (off + CH) / bytes.length));
    }
    throwIfCancelled(signal);
    await PN.bambuSend({ host, serial: creds.serial, accessCode: creds.accessCode, name: filename, start: !!start, bedLevel: autoLevel !== false });
  } else {
    await bambuNative('bambuSend', { host, serial: creds.serial, accessCode: creds.accessCode, name: filename, bytes, start: !!start, bedLevel: autoLevel !== false });
  }
  onProgress && onProgress(1);
  return { started: !!start };
}
export { hex as _md5hex };

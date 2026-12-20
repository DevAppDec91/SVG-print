// Bambu Lab en réseau local (mode LAN + mode développeur), sans dépendance :
//  - MQTT 3.1.1 sur TLS (port 8883, utilisateur « bblp », mot de passe = code d'accès) : état et lancement ;
//  - FTPS implicite (port 990) : envoi du fichier, la connexion de données reprend la session TLS de contrôle.
// Le certificat des imprimantes est auto-signé : il n'est pas vérifié (réseau local uniquement).
const tls = require('tls');

const TLS_OPTS = { rejectUnauthorized: false, checkServerIdentity: () => undefined };

// ---------------------------------------------------------------- MQTT minimal
function varLen(n) {
  const out = [];
  do { let b = n % 128; n = Math.floor(n / 128); if (n > 0) b |= 0x80; out.push(b); } while (n > 0);
  return Buffer.from(out);
}
const str = (s) => { const b = Buffer.from(s, 'utf8'); const l = Buffer.alloc(2); l.writeUInt16BE(b.length); return Buffer.concat([l, b]); };
const packet = (type, body) => Buffer.concat([Buffer.from([type]), varLen(body.length), body]);

function mqttConnect({ host, serial, accessCode, port = 8883, timeoutMs = 10000 }) {
  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host, port, ...TLS_OPTS });
    let buf = Buffer.alloc(0);
    let connected = false;
    const listeners = new Set();
    const t = setTimeout(() => { sock.destroy(); reject(new Error('Bambu Lab : pas de réponse MQTT (port 8883). Mode LAN activé ?')); }, timeoutMs);
    sock.on('error', (e) => { clearTimeout(t); if (!connected) reject(new Error(`Bambu Lab : connexion impossible (${e.code || e.message})`)); });
    sock.on('secureConnect', () => {
      const vh = Buffer.concat([str('MQTT'), Buffer.from([4, 0xC2, 0, 60])]);
      const pl = Buffer.concat([str(`svg2print_${Math.random().toString(16).slice(2, 10)}`), str('bblp'), str(String(accessCode))]);
      sock.write(packet(0x10, Buffer.concat([vh, pl])));
    });
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      for (;;) {
        if (buf.length < 2) return;
        let mul = 1, len = 0, i = 1, b;
        do { if (i >= buf.length) return; b = buf[i++]; len += (b & 127) * mul; mul *= 128; } while (b & 128);
        if (buf.length < i + len) return;
        const d0 = buf[0], type = d0 >> 4, body = buf.subarray(i, i + len);
        buf = buf.subarray(i + len);
        if (type === 2) {
          clearTimeout(t);
          if (body[1] !== 0) { sock.destroy(); reject(new Error(body[1] === 4 || body[1] === 5 ? 'Bambu Lab : code d’accès refusé.' : `Bambu Lab : connexion refusée (code ${body[1]})`)); return; }
          connected = true;
          const sub = Buffer.concat([Buffer.from([0, 1]), str(`device/${serial}/report`), Buffer.from([0])]);
          sock.write(packet(0x82, sub));
          resolve(api);
        } else if (type === 3) {
          const tl = body.readUInt16BE(0);
          const qos = (d0 >> 1) & 3; // paquet QoS 1/2 : identifiant de 2 octets avant le contenu
          const payload = body.subarray(2 + tl + (qos ? 2 : 0)).toString('utf8');
          for (const l of listeners) { try { l(JSON.parse(payload)); } catch { /* */ } }
        }
      }
    });
    const ping = setInterval(() => { try { sock.write(Buffer.from([0xC0, 0])); } catch { /* */ } }, 30000);
    const api = {
      publish: (obj) => sock.write(packet(0x30, Buffer.concat([str(`device/${serial}/request`), Buffer.from(JSON.stringify(obj))]))),
      onMessage: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
      close: () => { clearInterval(ping); try { sock.write(Buffer.from([0xE0, 0])); sock.end(); } catch { /* */ } },
    };
  });
}

/** Attend un rapport complet (pushall) et le résume. */
async function status(args) {
  const m = await mqttConnect(args);
  try {
    const rep = await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Bambu Lab : pas de rapport d’état. Vérifiez le n° de série.')), 8000);
      m.onMessage((j) => { if (j.print && (j.print.gcode_state != null || j.print.nozzle_temper != null)) { clearTimeout(t); resolve(j.print); } });
      m.publish({ pushing: { sequence_id: '0', command: 'pushall' } });
    });
    return { state: String(rep.gcode_state || 'IDLE').toLowerCase(), nozzle: rep.nozzle_temper, bed: rep.bed_temper, progress: rep.mc_percent };
  } finally { m.close(); }
}

// ---------------------------------------------------------------- FTPS implicite
function ftpsUpload({ host, accessCode, name, bytes, port = 990, timeoutMs = 600000 }) {
  return new Promise((resolve, reject) => {
    const ctrl = tls.connect({ host, port, ...TLS_OPTS });
    let lines = '';
    const waiting = [];
    const fail = (e) => { try { ctrl.destroy(); } catch { /* */ } reject(e); };
    const t = setTimeout(() => fail(new Error('Bambu Lab : délai dépassé pendant l’envoi FTPS')), timeoutMs);
    ctrl.on('error', (e) => { clearTimeout(t); fail(new Error(`Bambu Lab : FTPS impossible (${e.code || e.message})`)); });
    ctrl.on('data', (d) => {
      lines += d.toString('latin1');
      let k;
      while ((k = lines.indexOf('\r\n')) >= 0) {
        const l = lines.slice(0, k); lines = lines.slice(k + 2);
        if (/^\d{3} /.test(l) && waiting.length) waiting.shift()(l);
      }
    });
    const reply = () => new Promise((r) => waiting.push(r));
    const cmd = async (c, okRe) => {
      const p = reply(); ctrl.write(`${c}\r\n`);
      const l = await p;
      if (okRe && !okRe.test(l)) throw new Error(`Bambu Lab : ${c.split(' ')[0] === 'PASS' ? 'code d’accès refusé' : `FTP « ${c.split(' ')[0]} » refusé`} (${l})`);
      return l;
    };
    ctrl.on('secureConnect', async () => {
      try {
        const hello = reply();
        await hello;
        await cmd('USER bblp', /^331|^230/);
        await cmd(`PASS ${accessCode}`, /^230/);
        await cmd('TYPE I', /^200/);
        await cmd('PBSZ 0', /^200/);
        await cmd('PROT P', /^200/);
        const pasv = await cmd('PASV', /^227/);
        const m = /\((\d+),(\d+),(\d+),(\d+),(\d+),(\d+)\)/.exec(pasv);
        const dport = +m[5] * 256 + +m[6];
        const stor = reply();
        ctrl.write(`STOR ${name}\r\n`);
        const data = tls.connect({ host, port: dport, ...TLS_OPTS, session: ctrl.getSession() });
        data.on('error', (e) => fail(new Error(`Bambu Lab : connexion de données refusée (${e.code || e.message})`)));
        data.on('secureConnect', () => { data.end(Buffer.from(bytes)); });
        const l1 = await stor;
        if (!/^1\d\d/.test(l1)) throw new Error(`Bambu Lab : envoi refusé (${l1})`);
        const done = await reply();
        if (!/^226/.test(done)) throw new Error(`Bambu Lab : envoi incomplet (${done})`);
        clearTimeout(t);
        ctrl.write('QUIT\r\n'); ctrl.end();
        resolve();
      } catch (e) { clearTimeout(t); fail(e); }
    });
  });
}

async function send({ host, serial, accessCode, name, bytes, start }) {
  await ftpsUpload({ host, accessCode, name, bytes });
  if (!start) return { started: false };
  const m = await mqttConnect({ host, serial, accessCode });
  try {
    m.publish({ print: { sequence_id: '0', command: 'gcode_file', param: `/sdcard/${name}` } });
    await new Promise((r) => setTimeout(r, 800));
  } finally { m.close(); }
  return { started: true };
}

module.exports = { status, send, ftpsUpload, mqttConnect };

// Faux Bambu Lab (MQTT TLS 8883 + FTPS implicite 990) pour tester la partie Windows (electron/bambu.cjs).
// Lancement : node test/mock_bambu.cjs
const tls = require('tls');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const bambu = require('../electron/bambu.cjs');

let ok = true;
const check = (c, m) => { console.log(`${c ? 'OK ' : 'ÉCHEC'} ${m}`); if (!c) ok = false; };
const HOST = '127.0.0.6', SERIAL = '01P00A123456789', CODE = '12345678';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bambu-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem'), '-days', '2', '-subj', '/CN=BBL'], { stdio: 'ignore' });
const cred = { key: fs.readFileSync(path.join(dir, 'k.pem')), cert: fs.readFileSync(path.join(dir, 'c.pem')), ticketKeys: crypto.randomBytes(48) };

// ---------------- MQTT
const str = (s) => { const b = Buffer.from(s); const l = Buffer.alloc(2); l.writeUInt16BE(b.length); return Buffer.concat([l, b]); };
const pkt = (t, body) => { const n = body.length; const len = n < 128 ? Buffer.from([n]) : Buffer.from([(n % 128) | 128, Math.floor(n / 128)]); return Buffer.concat([Buffer.from([t]), len, body]); };
let started = null, badLogin = 0;
const mqtt = tls.createServer(cred, (s) => {
  let buf = Buffer.alloc(0);
  s.on('error', () => {});
  s.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 2) {
      let mul = 1, len = 0, i = 1, b;
      do { b = buf[i++]; len += (b & 127) * mul; mul *= 128; } while (b & 128);
      if (buf.length < i + len) return;
      const type = buf[0] >> 4, body = buf.subarray(i, i + len); buf = buf.subarray(i + len);
      if (type === 1) {
        let o = 10; const rd = () => { const l = body.readUInt16BE(o); const v = body.subarray(o + 2, o + 2 + l).toString(); o += 2 + l; return v; };
        rd(); const user = rd(), pass = rd();
        const good = user === 'bblp' && pass === CODE;
        if (!good) badLogin++;
        s.write(Buffer.from([0x20, 2, 0, good ? 0 : 5]));
      } else if (type === 8) s.write(Buffer.from([0x90, 3, body[0], body[1], 0]));
      else if (type === 3) {
        const tl = body.readUInt16BE(0); const topic = body.subarray(2, 2 + tl).toString(); const j = JSON.parse(body.subarray(2 + tl).toString());
        if (topic !== `device/${SERIAL}/request`) continue;
        if (j.pushing) s.write(pkt(0x30, Buffer.concat([str(`device/${SERIAL}/report`), Buffer.from(JSON.stringify({ print: { gcode_state: 'IDLE', nozzle_temper: 27.5, bed_temper: 25, mc_percent: 0 } }))])));
        if (j.print && j.print.command === 'gcode_file') started = j.print.param;
      }
    }
  });
});

// ---------------- FTPS implicite
let got = null, reused = null;
const ftp = tls.createServer(cred, (s) => {
  s.on('error', () => {});
  s.write('220 Bambu FTP\r\n');
  let user = '', authed = false, dataSrv = null, dataBuf = [], dataSock = null;
  let lb = '';
  s.on('data', (d) => {
    lb += d.toString();
    let k;
    while ((k = lb.indexOf('\r\n')) >= 0) {
      const line = lb.slice(0, k); lb = lb.slice(k + 2);
      const [c, ...rest] = line.split(' '); const arg = rest.join(' ');
      if (c === 'USER') { user = arg; s.write('331 pass\r\n'); }
      else if (c === 'PASS') { authed = user === 'bblp' && arg === CODE; s.write(authed ? '230 ok\r\n' : '530 no\r\n'); }
      else if (!authed) s.write('530 login\r\n');
      else if (c === 'TYPE' || c === 'PBSZ' || c === 'PROT') s.write('200 ok\r\n');
      else if (c === 'PASV') {
        dataSrv = tls.createServer(cred, (ds) => {
          dataSock = ds; reused = ds.isSessionReused();
          ds.on('data', (x) => dataBuf.push(x));
          ds.on('end', () => { got = { name: s._stor, bytes: Buffer.concat(dataBuf) }; s.write('226 done\r\n'); dataSrv.close(); });
        }).listen(0, HOST, () => { const p = dataSrv.address().port; s.write(`227 Entering Passive Mode (127,0,0,6,${p >> 8},${p & 255})\r\n`); });
      } else if (c === 'STOR') { s._stor = arg; s.write('150 open\r\n'); }
      else if (c === 'QUIT') { s.write('221 bye\r\n'); s.end(); }
      else s.write('502 ?\r\n');
    }
  });
  void dataSock;
});

(async () => {
  await new Promise((r) => mqtt.listen(8883, HOST, r));
  await new Promise((r) => ftp.listen(990, HOST, r));
  try {
    await bambu.status({ host: HOST, serial: SERIAL, accessCode: 'mauvais' }).then(() => check(false, 'code faux'), (e) => check(/code d’accès refusé/.test(e.message) && badLogin === 1, 'MQTT : mauvais code d’accès refusé clairement'));
    const st = await bambu.status({ host: HOST, serial: SERIAL, accessCode: CODE });
    check(st.state === 'idle' && st.nozzle === 27.5, `MQTT TLS : état lu après « pushall » (${st.state}, buse ${st.nozzle} °C)`);
    const bytes = Buffer.from(';test\nG28\n' + 'G1 X1 Y1 E0.1\n'.repeat(50000));
    const r = await bambu.send({ host: HOST, serial: SERIAL, accessCode: CODE, name: 'svg2print.gcode', bytes, start: true });
    check(got && got.name === 'svg2print.gcode' && got.bytes.equals(bytes), `FTPS implicite : ${(bytes.length / 1024).toFixed(0)} Kio reçus à l’identique`);
    check(reused === true, 'FTPS : la connexion de données reprend la session TLS (exigé par les Bambu)');
    await new Promise((x) => setTimeout(x, 300));
    check(r.started && started === '/sdcard/svg2print.gcode', `MQTT : lancement « gcode_file » (${started})`);
  } catch (e) { check(false, e.stack); }
  mqtt.close(); ftp.close();
  console.log(ok ? 'RÉSULTAT : OK' : 'RÉSULTAT : ÉCHEC');
  process.exit(ok ? 0 : 1);
})();

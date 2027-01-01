// Jointure biseautée (« scarf seam » de Bambu Studio / OrcaSlicer) pour les boucles fermées.
// Au lieu de finir net là où elle a commencé (boursouflure), la boucle démarre en biseau : la buse part presque au
// niveau de la couche du dessous et monte sur quelques millimètres en augmentant le débit ; à la fin du tour, elle
// repasse sur ce biseau à pleine hauteur avec un débit qui décroît d'autant. La matière totale reste celle d'une ligne.
export const SCARF = { length: 10, startHeight: 0.1, steps: 10, minLoop: 4 };

/**
 * pts : boucle [[x, y]…], dernier point = premier. Renvoie null si elle est trop courte, sinon
 * { start : hauteur de départ (fraction de couche), segs : [{ x, y, len, src, zf, k }] } où src = segment d'origine,
 * zf = hauteur en fin de segment (fraction de couche), k = débit relatif.
 */
export function scarfLoop(pts, o = SCARF) {
  const n = pts.length - 1;
  const L = [];
  let total = 0;
  for (let i = 0; i < n; i++) { L.push(Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])); total += L[i]; }
  if (n < 2 || total < o.minLoop) return null;
  const len = Math.min(o.length, total * 0.4);
  const h = (s) => o.startHeight + (1 - o.startHeight) * Math.min(1, s / len);
  const segs = [];
  const walk = (until, over) => {
    let s = 0;
    for (let i = 0; i < n && s < until - 1e-6; i++) {
      if (L[i] < 1e-9) continue;
      const end = Math.min(until, s + L[i]);
      let a = s;
      while (a < end - 1e-6) {
        // Dans le biseau, la hauteur et le débit changent au moins « steps » fois ; au-delà, segment d'origine
        let b = a < len - 1e-6 ? Math.min(end, len, (Math.floor((a / len) * o.steps + 1e-6) + 1) * (len / o.steps)) : end;
        if (end - b < 1e-3) b = end;
        const t = (b - s) / L[i];
        const mid = (h(a) + h(b)) / 2;
        segs.push({ x: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, y: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t, len: b - a, src: i, zf: over ? 1 : h(b), k: over ? 1 - mid : mid });
        a = b;
      }
      s += L[i];
    }
  };
  walk(total, false);
  walk(len, true);
  return { start: o.startHeight, segs };
}

const N = (l, c) => { const m = new RegExp(`\\b${c}(-?[\\d.]+)`).exec(l); return m ? +m[1] : null; };
const f = (v, d) => String(+v.toFixed(d));

/**
 * Applique la jointure biseautée aux parois externes d'un G-code CuraEngine (extrusion relative).
 * La 1re couche, les boucles ouvertes et les lignes qui montent déjà (mode vase) ne sont pas modifiées.
 */
export function scarfOuterWalls(lines) {
  const out = [];
  let x = 0, y = 0, z = 0, layer = -1, type = '', below = null, layerZ = null, count = 0;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.startsWith(';LAYER:')) { layer = parseInt(l.slice(7), 10); below = layerZ; layerZ = null; out.push(l); continue; }
    if (l.startsWith(';TYPE:')) { type = l.slice(6).trim(); out.push(l); continue; }
    const c0 = l.charCodeAt(0);
    if (c0 !== 71 || !/^G[01] /.test(l)) { out.push(l); continue; }
    const X = N(l, 'X'), Y = N(l, 'Y'), Z = N(l, 'Z'), E = N(l, 'E');
    if (type === 'WALL-OUTER' && layer > 0 && below != null && l[1] === '1' && E > 0 && Z == null && (X != null || Y != null)) {
      // Boucle : suite de lignes extrudées, jusqu'au prochain déplacement
      const pts = [[x, y]], seg = [];
      let j = i, px = x, py = y;
      for (; j < lines.length; j++) {
        const q = lines[j];
        if (!q.startsWith('G1 ')) break;
        const e = N(q, 'E'), qx = N(q, 'X'), qy = N(q, 'Y');
        if (!(e > 0) || N(q, 'Z') != null || (qx == null && qy == null)) break;
        px = qx ?? px; py = qy ?? py;
        pts.push([px, py]);
        seg.push({ e, f: N(q, 'F') });
      }
      if (layerZ == null) layerZ = z;
      const h = z - below;
      const closed = Math.hypot(px - x, py - y) < 0.05;
      if (closed) pts[pts.length - 1] = [x, y];
      const sc = closed && h > 0.03 && h < 0.5 ? scarfLoop(pts) : null;
      if (sc) {
        const lens = seg.map((_, k) => Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]));
        out.push(`G1 Z${f(below + h * sc.start, 3)} F1200`);
        let lastF = null, lastZ = sc.start;
        let feed = null;
        const feeds = seg.map((s) => (feed = s.f ?? feed));
        for (const s of sc.segs) {
          const e = (seg[s.src].e * s.len * s.k) / lens[s.src];
          const fd = feeds[s.src];
          out.push(`G1${fd != null && fd !== lastF ? ` F${fd}` : ''} X${f(s.x, 3)} Y${f(s.y, 3)}${s.zf !== lastZ ? ` Z${f(below + h * s.zf, 3)}` : ''} E${f(e, 5)}`);
          if (fd != null) lastF = fd;
          lastZ = s.zf;
        }
        const last = sc.segs[sc.segs.length - 1];
        x = last.x; y = last.y;
        if (feed != null && feed !== lastF) out.push(`G1 F${feed}`); // vitesse attendue par la suite du fichier
        count++;
      } else {
        for (let k = i; k < j; k++) out.push(lines[k]);
        x = px; y = py;
      }
      i = j - 1;
      continue;
    }
    if (X != null) x = X;
    if (Y != null) y = Y;
    if (Z != null) z = Z;
    if (E > 0 && layerZ == null && layer >= 0 && (X != null || Y != null)) layerZ = z;
    out.push(l);
  }
  return { lines: out, count };
}

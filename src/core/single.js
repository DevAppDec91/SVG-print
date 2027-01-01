// Trait à passage unique : chaque ligne du dessin est parcourue une seule fois par la buse, sans contour ni hachures.
const TOL = 0.06; // extrémités confondues (mm)
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const length = (p) => { let l = 0; for (let i = 1; i < p.length; i++) l += dist(p[i], p[i - 1]); return l; };

/** Relie bout à bout les lignes qui se touchent, au plus droit : moins d'arrêts de la buse. lines : [{ pts, closed }]. */
export function chainLines(lines) {
  const out = [], open = [];
  for (const l of lines) {
    const pts = l.pts.filter((p, i) => !i || dist(p, l.pts[i - 1]) > 1e-4);
    if (l.closed && pts.length > 2 && dist(pts[0], pts[pts.length - 1]) > 1e-4) pts.push(pts[0]);
    if (pts.length < 2) continue;
    if (length(pts) > 1 && dist(pts[0], pts[pts.length - 1]) < TOL) { pts[pts.length - 1] = pts[0]; out.push({ pts, closed: true }); } else open.push({ pts, used: false });
  }
  const grid = new Map();
  const key = (i, j) => `${i},${j}`;
  const cell = (p) => [Math.round(p[0] / 0.1), Math.round(p[1] / 0.1)];
  open.forEach((o) => [0, 1].forEach((end) => {
    const [i, j] = cell(end ? o.pts[o.pts.length - 1] : o.pts[0]);
    const k = key(i, j);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push({ o, end });
  }));
  const extend = (pts) => {
    for (;;) {
      const a = pts[pts.length - 1], b = pts[pts.length - 2];
      if (pts.length > 2 && dist(a, pts[0]) < TOL) return;
      const [ci, cj] = cell(a);
      let best = null, score = -Infinity;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const c of grid.get(key(ci + i, cj + j)) || []) {
        if (c.o.used) continue;
        const p = c.end ? c.o.pts.slice().reverse() : c.o.pts;
        if (dist(p[0], a) > TOL) continue;
        const cos = ((a[0] - b[0]) * (p[1][0] - p[0][0]) + (a[1] - b[1]) * (p[1][1] - p[0][1])) / (dist(a, b) * dist(p[1], p[0]) || 1);
        if (cos < -0.95) continue; // demi-tour : ligne en double, traitée par singlePass
        if (cos > score) { score = cos; best = { o: c.o, p }; }
      }
      if (!best) return;
      best.o.used = true;
      for (let i = 1; i < best.p.length; i++) pts.push(best.p[i]);
    }
  };
  for (const o of open) {
    if (o.used) continue;
    o.used = true;
    const pts = o.pts.slice();
    extend(pts); pts.reverse(); extend(pts);
    const closed = pts.length > 3 && dist(pts[0], pts[pts.length - 1]) < TOL;
    if (closed) pts[pts.length - 1] = pts[0];
    out.push({ pts, closed });
  }
  return out;
}

/**
 * Évite de passer deux fois au même endroit : doublons supprimés, débit réduit aux croisements, extrémités
 * arrêtées au bord de la ligne qu'elles rejoignent. w : largeur de ligne. Renvoie [{ pts: [[x, y, débit]…], closed }].
 */
export function singlePass(lines, w) {
  const chains = chainLines(lines).map((c) => ({ ...c, len: length(c.pts) })).sort((a, b) => b.len - a.len);
  const grid = new Map();
  const reach = 0.45 * w, far = 3 * w, STEP = Math.min(0.1, w / 4);
  const near = (x, y, id, s, L, closed) => {
    const ci = Math.floor(x / w), cj = Math.floor(y / w);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const g = grid.get(i * 100003 + j);
      if (g) for (const q of g) {
        if ((q[0] - x) ** 2 + (q[1] - y) ** 2 > reach * reach) continue;
        if (q[2] !== id) return true;
        const d = Math.abs(s - q[3]);
        if (d > far && (!closed || L - d > far)) return true;
      }
    }
    return false;
  };
  const out = [];
  chains.forEach((c, id) => {
    // Petits morceaux : { a, b, len, on (déjà couvert) }
    const bits = [];
    let s = 0;
    for (let i = 1; i < c.pts.length; i++) {
      const A = c.pts[i - 1], B = c.pts[i], d = dist(A, B), n = Math.max(1, Math.ceil(d / STEP));
      for (let k = 0; k < n; k++) {
        const at = (t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
        const a = at(k / n), b = at((k + 1) / n), m = at((k + 0.5) / n), sm = s + (d * (k + 0.5)) / n;
        const on = near(m[0], m[1], id, sm, c.len, c.closed);
        bits.push({ a, b, len: d / n, on, seg: i });
        if (!on) {
          const key = Math.floor(m[0] / w) * 100003 + Math.floor(m[1] / w);
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key).push([m[0], m[1], id, sm]);
        }
      }
      s += d;
    }
    if (!bits.length) return;
    let closed = c.closed, list = bits;
    const group = (l) => { const r = []; for (const b of l) { const g = r[r.length - 1]; if (g && g.on === b.on) { g.bits.push(b); g.len += b.len; } else r.push({ on: b.on, bits: [b], len: b.len }); } return r; };
    if (closed) { // départ sur une partie libre, pour ne pas couper un passage couvert en deux
      const k = bits.findIndex((b, i) => !b.on && bits[(i || bits.length) - 1].on);
      if (k > 0) list = bits.slice(k).concat(bits.slice(0, k));
    }
    const runs = group(list);
    const drop = (r, i) => r.on && (r.len >= 2.5 * w || (!closed && (i === 0 || i === runs.length - 1)));
    if (closed && runs.some((r) => r.on && r.len >= 2.5 * w)) closed = false;
    let cur = null;
    const flush = () => { if (cur && length(cur) >= w * 0.8) out.push({ pts: cur, closed }); cur = null; };
    runs.forEach((r, i) => {
      if (drop(r, i)) { flush(); return; }
      const k = r.on ? 0.3 : 1;
      for (const b of r.bits) {
        if (!cur) cur = [[...b.a, 1]];
        const e = cur[cur.length - 1];
        if (cur.length > 1 && cur.seg === b.seg && e[2] === k) cur[cur.length - 1] = [...b.b, k]; else cur.push([...b.b, k]);
        cur.seg = b.seg;
      }
    });
    flush();
  });
  return out;
}

/** Trajets d'une couche : au plus proche, lignes ouvertes dans les deux sens, boucles commencées au point le plus proche. */
export function singleMoves(strokes, start) {
  const rest = strokes.slice(), moves = [];
  let cur = start && Number.isFinite(start[0]) ? start : [0, 0];
  while (rest.length) {
    let bi = 0, bd = Infinity, at = 0;
    rest.forEach((s, i) => {
      const p = s.pts, n = p.length - 1;
      for (let k = 0; k <= n; k += s.closed ? 1 : n) { const d = (p[k][0] - cur[0]) ** 2 + (p[k][1] - cur[1]) ** 2; if (d < bd) { bd = d; bi = i; at = k; } }
    });
    const s = rest.splice(bi, 1)[0];
    let pts = s.pts;
    if (s.closed) { const core = pts.slice(1), i = (at + core.length - 1) % core.length; pts = [core[i], ...core.slice(i + 1), ...core.slice(0, i + 1)]; }
    else if (at) pts = pts.slice().reverse().map((p, i, r) => [p[0], p[1], i ? r[i - 1][2] : 1]);
    moves.push({ type: 'outer', pts, closed: s.closed });
    cur = pts[pts.length - 1];
  }
  return { moves, end: cur, lost: 0 };
}

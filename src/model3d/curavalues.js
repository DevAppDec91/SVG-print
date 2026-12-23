// Recalcul des réglages dérivés de Cura (comme le fait l'interface de Cura avant d'appeler CuraEngine).
// CuraEngine ne lit que les valeurs « finales » : par ex. l'écart entre les lignes de remplissage
// (infill_line_distance) et non la densité (infill_sparse_density). Sans ce recalcul, densités de
// remplissage, de supports et d'interface, épaisseurs d'interface, etc. restaient aux valeurs par défaut.
// Les formules (sous-ensemble de Python) viennent des définitions de CuraEngine (cura-formulas.js).
import { CURA_FORMULAS } from './cura-formulas.js';

// ------------------------------------------------------------------ Analyse des formules
function tokenize(src) {
  const t = [];
  const re = /\s*(?:(\d+\.\d*(?:e[-+]?\d+)?|\.\d+(?:e[-+]?\d+)?|\d+(?:e[-+]?\d+)?)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")|([A-Za-z_][\w]*(?:\.[A-Za-z_]\w*)*)|(\*\*|\/\/|==|!=|<=|>=|[-+*/%<>(),\[\]]))/gy;
  let m;
  re.lastIndex = 0;
  while (re.lastIndex < src.length) {
    const start = re.lastIndex;
    if (/^\s*$/.test(src.slice(start))) break;
    m = re.exec(src);
    if (!m) throw new Error(`formule illisible : ${src.slice(start, start + 20)}`);
    if (m[1] !== undefined) t.push({ k: 'num', v: parseFloat(m[1]), int: !/[.e]/i.test(m[1]) });
    else if (m[2] !== undefined) t.push({ k: 'str', v: m[2].slice(1, -1) });
    else if (m[3] !== undefined) t.push({ k: 'id', v: m[3] });
    else t.push({ k: 'op', v: m[4] });
  }
  return t;
}

const truthy = (v) => (Array.isArray(v) ? v.length > 0 : !!v);
const eq = (a, b) => (typeof a === 'number' && typeof b === 'boolean') || (typeof b === 'number' && typeof a === 'boolean') ? +a === +b : a === b;
const pyRound = (x, n = 0) => {
  const f = 10 ** n;
  const y = x * f;
  const r = Math.round(y);
  // arrondi « au pair » comme Python pour les demis exacts
  return (Math.abs(y % 1) === 0.5 ? 2 * Math.round(y / 2) : r) / f;
};

/** Compile une formule en fonction (ctx) => valeur. ctx : { get(nom), fn: { … } } */
function compile(src) {
  const T = tokenize(src);
  let i = 0;
  const peek = () => T[i];
  const isOp = (v) => T[i] && T[i].k === 'op' && T[i].v === v;
  const isId = (v) => T[i] && T[i].k === 'id' && T[i].v === v;
  const expect = (v) => { if (!isOp(v)) throw new Error(`« ${v} » attendu dans ${src}`); i++; };

  function ternary() {
    const a = or();
    if (isId('if')) {
      i++;
      const c = or();
      if (!isId('else')) throw new Error(`« else » attendu dans ${src}`);
      i++;
      const b = ternary();
      return (x) => (truthy(c(x)) ? a(x) : b(x));
    }
    return a;
  }
  function or() {
    let a = and();
    while (isId('or')) { i++; const l = a, r = and(); a = (x) => { const v = l(x); return truthy(v) ? v : r(x); }; }
    return a;
  }
  function and() {
    let a = not();
    while (isId('and')) { i++; const l = a, r = not(); a = (x) => { const v = l(x); return truthy(v) ? r(x) : v; }; }
    return a;
  }
  function not() {
    if (isId('not')) { i++; const a = not(); return (x) => !truthy(a(x)); }
    return cmp();
  }
  function cmp() {
    let a = add();
    for (;;) {
      const t = peek();
      if (t && t.k === 'op' && ['==', '!=', '<', '>', '<=', '>='].includes(t.v)) {
        i++;
        const l = a, r = add(), op = t.v;
        a = (x) => {
          const u = l(x), v = r(x);
          switch (op) { case '==': return eq(u, v); case '!=': return !eq(u, v); case '<': return u < v; case '>': return u > v; case '<=': return u <= v; default: return u >= v; }
        };
      } else if (isId('in') || (isId('not') && T[i + 1] && T[i + 1].k === 'id' && T[i + 1].v === 'in')) {
        const neg = isId('not'); i += neg ? 2 : 1;
        const l = a, r = add();
        a = (x) => { const c = r(x); const v = l(x); const has = Array.isArray(c) ? c.some((e) => eq(e, v)) : String(c).includes(v); return neg ? !has : has; };
      } else return a;
    }
  }
  function add() {
    let a = mul();
    while (isOp('+') || isOp('-')) {
      const op = T[i++].v; const l = a, r = mul();
      a = op === '+' ? (x) => { const u = l(x), v = r(x); return Array.isArray(u) ? u.concat(v) : u + v; } : (x) => l(x) - r(x);
    }
    return a;
  }
  function mul() {
    let a = unary();
    while (isOp('*') || isOp('/') || isOp('//') || isOp('%')) {
      const op = T[i++].v; const l = a, r = unary();
      a = op === '*' ? (x) => l(x) * r(x) : op === '/' ? (x) => l(x) / r(x) : op === '//' ? (x) => Math.floor(l(x) / r(x)) : (x) => { const u = l(x), v = r(x); return ((u % v) + v) % v; };
    }
    return a;
  }
  function unary() {
    if (isOp('-')) { i++; const a = unary(); return (x) => -a(x); }
    if (isOp('+')) { i++; return unary(); }
    return power();
  }
  function power() {
    const a = call();
    if (isOp('**')) { i++; const b = unary(); return (x) => a(x) ** b(x); }
    return a;
  }
  function call() {
    const t = T[i++];
    if (!t) throw new Error(`formule incomplète : ${src}`);
    let a;
    if (t.k === 'num') { const v = t.v; a = () => v; }
    else if (t.k === 'str') { const v = t.v; a = () => v; }
    else if (t.k === 'op' && t.v === '(') {
      a = ternary();
      if (isOp(',')) { // tuple Python : ('none', 'skirt')
        const items = [a];
        while (isOp(',')) { i++; if (isOp(')')) break; items.push(ternary()); }
        a = (x) => items.map((f) => f(x));
      }
      expect(')');
    }
    else if (t.k === 'op' && t.v === '[') {
      const items = [];
      if (!isOp(']')) { items.push(ternary()); while (isOp(',')) { i++; if (isOp(']')) break; items.push(ternary()); } }
      expect(']');
      a = (x) => items.map((f) => f(x));
    } else if (t.k === 'id') {
      const name = t.v;
      if (isOp('(')) {
        i++;
        const params = [];
        if (!isOp(')')) { params.push(ternary()); while (isOp(',')) { i++; params.push(ternary()); } }
        expect(')');
        a = (x) => {
          const f = x.fn[name];
          if (!f) throw new Error(`fonction inconnue ${name}`);
          return f(...params.map((p) => p(x)));
        };
      } else if (name === 'True') a = () => true;
      else if (name === 'False') a = () => false;
      else if (name === 'None') a = () => null;
      else if (name === 'math.pi') a = () => Math.PI;
      else if (name in BUILTIN_VALUES) a = () => BUILTIN_VALUES[name];
      else a = (x) => x.get(name);
    } else throw new Error(`symbole inattendu « ${t.v} » dans ${src}`);
    while (isOp('[')) { i++; const idx = ternary(); expect(']'); const base = a; a = (x) => base(x)[idx(x)]; }
    return a;
  }
  const f = ternary();
  if (i < T.length) throw new Error(`fin inattendue dans ${src}`);
  return f;
}
// Fonctions passées comme valeurs (ex. map(abs, …))
const BUILTIN_VALUES = { abs: Math.abs };

const cache = new Map();
function compiled(src) {
  let f = cache.get(src);
  if (!f) { f = compile(src); cache.set(src, f); }
  return f;
}

// ------------------------------------------------------------------ Valeurs
function coerce(type, v) {
  if (v == null) return v;
  if (type === 'bool') return v === true || v === 'true' || v === 'True' || v === 1 || v === '1';
  if (type === 'int' || type === 'extruder' || type === 'optional_extruder') { const n = typeof v === 'string' ? parseFloat(v) : +v; return Number.isFinite(n) ? Math.trunc(n) : v; }
  if (type === 'float') { const n = typeof v === 'string' ? parseFloat(v) : +v; return Number.isFinite(n) ? n : v; }
  return v;
}

/**
 * Calcule tous les réglages comme Cura : valeurs saisies d'abord, sinon formule, sinon valeur par défaut.
 * global : réglages communs saisis ; tools : réglages saisis par extrudeur.
 * Renvoie { global, tools } ne contenant que ce qu'il faut envoyer à CuraEngine (différent de la valeur par défaut
 * pour le global, différent du global pour un extrudeur) ; errors : formules ignorées.
 */
export function resolveCura(global, tools, F = CURA_FORMULAS) {
  const n = Math.max(1, tools.length);
  const G = {}; // valeurs globales calculées
  const E = tools.map(() => ({})); // valeurs par extrudeur calculées
  const busy = new Set();
  const errors = [];

  const fn = (ctx) => ({
    extruderValue: (nr, key) => ext(Math.min(n - 1, Math.max(0, +nr || 0)), key),
    extruderValues: (key) => Array.from({ length: n }, (_, k) => ext(k, key)),
    resolveOrValue: (key) => glob(key),
    defaultExtruderPosition: () => 0,
    valueFromContainer: (key) => (ctx === -1 ? glob(key) : ext(ctx, key)),
    max: (...a) => (a.length === 1 && Array.isArray(a[0]) ? Math.max(...a[0]) : Math.max(...a)),
    min: (...a) => (a.length === 1 && Array.isArray(a[0]) ? Math.min(...a[0]) : Math.min(...a)),
    sum: (a) => a.reduce((s, v) => s + +v, 0),
    len: (a) => a.length,
    any: (a) => a.some(truthy),
    all: (a) => a.every(truthy),
    map: (f, a) => a.map(f),
    abs: Math.abs,
    round: pyRound,
    int: (v) => Math.trunc(+v),
    float: (v) => +v,
    str: (v) => String(v),
    bool: truthy,
    'math.ceil': Math.ceil, 'math.floor': Math.floor, 'math.tan': Math.tan, 'math.radians': (d) => d * Math.PI / 180,
    'math.sqrt': Math.sqrt, 'math.sin': Math.sin, 'math.cos': Math.cos, 'math.atan': Math.atan, 'math.log': Math.log,
  });
  const fnG = fn(-1);
  const fnE = Array.from({ length: n }, (_, k) => fn(k));

  function evalIn(ctx, key, expr) {
    const id = `${ctx}:${key}`;
    if (busy.has(id)) throw new Error(`boucle sur ${key}`);
    busy.add(id);
    try {
      return compiled(expr)({ get: (k) => (ctx === -1 ? glob(k) : ext(ctx, k)), fn: ctx === -1 ? fnG : fnE[ctx] });
    } finally { busy.delete(id); }
  }
  function compute(ctx, key, preferResolve) {
    const d = F[key];
    if (!d) return undefined;
    const [type, def, value, resolve] = d;
    try {
      if (preferResolve && resolve) return coerce(type, evalIn(ctx, key, resolve));
      if (value) return coerce(type, evalIn(ctx, key, value));
    } catch (e) { errors.push(`${key} : ${e.message}`); }
    return def;
  }
  function glob(key) {
    if (key in G) return G[key];
    let v;
    if (key in global) v = coerce(F[key]?.[0], global[key]);
    else v = compute(-1, key, true);
    G[key] = v;
    return v;
  }
  function ext(k, key) {
    if (!tools.length) return glob(key);
    if (key in E[k]) return E[k][key];
    const F4 = F[key] && F[key][4];
    let v;
    if (key in tools[k]) v = coerce(F[key]?.[0], tools[k][key]);
    // Réglage global « résolu » à partir des extrudeurs (max des températures de plateau…) : valeur propre à l'extrudeur
    else if (F4 && !(key in global) && F[key][3]) v = compute(k, key, false);
    else if (key in global || F4) v = glob(key); // saisi en global, ou réglage seulement global
    else v = compute(k, key, false);
    E[k][key] = v;
    return v;
  }

  const keys = new Set([...Object.keys(F), ...Object.keys(global), ...tools.flatMap((t) => Object.keys(t))]);
  const outG = {}, outT = tools.map(() => ({}));
  const same = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-9 : a === b);
  const sendable = (v) => v != null && typeof v !== 'object' && !(typeof v === 'number' && !Number.isFinite(v)) && !/\s/.test(String(v));
  for (const key of keys) {
    const t = F[key] ? F[key][0] : null;
    if (t === 'polygon' || t === 'polygons' || t === '[int]' || t === 'str') { if (key in global) outG[key] = global[key]; continue; }
    const gv = glob(key);
    if (key in global || (F[key] && !same(gv, F[key][1]))) { if (sendable(gv)) outG[key] = gv; }
    tools.forEach((_, k) => {
      const ev = ext(k, key);
      if ((key in tools[k] || !same(ev, gv)) && sendable(ev)) outT[k][key] = ev;
    });
  }
  return { global: outG, tools: outT, errors };
}

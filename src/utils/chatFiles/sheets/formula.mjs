/**
 * The Sheets formula engine: Excel syntax, Excel results. A plain module (no DOM), tested in
 * test/formula.test.mjs.
 *
 *   parse('=SUM(A1:B3)*2')                -> AST
 *   evaluate(ast, ctx)                    -> number | string | boolean | ErrorValue | array
 *   shiftRefs(f, {axis, at, count, sheet})  for inserting/deleting rows and columns
 *   translate(f, dr, dc)                  for copy/fill: relative references move, $absolute do not
 *   formatValue(v, numFmt)                number formats: 0.00, #,##0, 0%, $, dates, times...
 *
 * About 100 functions are implemented here with Excel's exact rules for ranges, blanks and text
 * (SUMIFS, XLOOKUP, TEXT, dates...). Any other Excel function name is answered by formula.js
 * (window.formulajs, MIT), which covers several hundred more.
 */

export class ErrorValue { constructor(code) { this.error = code; } toString() { return this.error; } }
export const ERR = { DIV0: new ErrorValue('#DIV/0!'), VALUE: new ErrorValue('#VALUE!'), REF: new ErrorValue('#REF!'), NAME: new ErrorValue('#NAME?'), NA: new ErrorValue('#N/A'), NUM: new ErrorValue('#NUM!'), CYCLE: new ErrorValue('#CYCLE!'), NULL: new ErrorValue('#NULL!') };
export const isErr = (v) => v instanceof ErrorValue;

// ------------------------------------------------------------------ addresses
export function colToIdx(s) { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; }
export function idxToCol(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
export const addr = (r, c) => idxToCol(c) + (r + 1);
export function parseAddr(a) { const m = String(a).trim().match(/^\$?([A-Za-z]{1,3})\$?(\d+)$/); return m ? { r: +m[2] - 1, c: colToIdx(m[1]) } : null; }
export function parseRange(s) {
  const [a, b] = String(s).split(':');
  const p = parseAddr(a); const q = b ? parseAddr(b) : p;
  if (!p || !q) return null;
  return { r1: Math.min(p.r, q.r), c1: Math.min(p.c, q.c), r2: Math.max(p.r, q.r), c2: Math.max(p.c, q.c) };
}
export const rangeStr = (g) => (g.r1 === g.r2 && g.c1 === g.c2 ? addr(g.r1, g.c1) : addr(g.r1, g.c1) + ':' + addr(g.r2, g.c2));

// ------------------------------------------------------------------ tokenizer
const RE_REF = /^(?:(?:'((?:[^']|'')+)'|([A-Za-z_][\w.]*))!)?(\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?|\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}|\$?\d+:\$?\d+)(?![\w(])/;
export function tokenize(src) {
  const s = String(src); const out = []; let i = 0;
  while (i < s.length) {
    const rest = s.slice(i); let m;
    if (/^\s/.test(rest)) { i++; continue; }
    if ((m = rest.match(/^"((?:[^"]|"")*)"/))) { out.push({ t: 'str', v: m[1].replace(/""/g, '"') }); i += m[0].length; continue; }
    if ((m = rest.match(/^#(DIV\/0!|VALUE!|REF!|NAME\?|N\/A|NUM!|NULL!)/))) { out.push({ t: 'err', v: '#' + m[1] }); i += m[0].length; continue; }
    if ((m = rest.match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i))) { out.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue; }
    if ((m = rest.match(RE_REF))) { out.push({ t: 'ref', sheet: m[1] ? m[1].replace(/''/g, "'") : m[2] || null, v: m[3].toUpperCase(), raw: m[0] }); i += m[0].length; continue; }
    if ((m = rest.match(/^(TRUE|FALSE)(?![\w(])/i))) { out.push({ t: 'bool', v: m[1].toUpperCase() === 'TRUE' }); i += m[0].length; continue; }
    if ((m = rest.match(/^([A-Za-z_][\w.]*)\s*\(/))) { out.push({ t: 'fn', v: m[1].toUpperCase() }); i += m[0].length; continue; }
    if ((m = rest.match(/^[A-Za-z_][\w.]*/))) { out.push({ t: 'name', v: m[0] }); i += m[0].length; continue; }
    if ((m = rest.match(/^(<>|<=|>=|[-+*/^&=<>%(),;:{}])/))) { out.push({ t: 'op', v: m[1] }); i += m[0].length; continue; }
    throw new Error('Unexpected "' + s[i] + '"');
  }
  return out;
}

// ------------------------------------------------------------------ parser (precedence climbing)
export function parse(formula) {
  const src = String(formula).replace(/^=/, '');
  const toks = tokenize(src); let p = 0;
  const peek = () => toks[p]; const next = () => toks[p++];
  const isOp = (v) => peek() && peek().t === 'op' && peek().v === v;
  const PREC = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 5 };
  function primary() {
    const t = next();
    if (!t) throw new Error('The formula ends too early.');
    if (t.t === 'num') return { k: 'n', v: t.v };
    if (t.t === 'str') return { k: 's', v: t.v };
    if (t.t === 'bool') return { k: 'b', v: t.v };
    if (t.t === 'err') return { k: 'e', v: t.v };
    if (t.t === 'ref') return { k: 'ref', sheet: t.sheet, v: t.v };
    if (t.t === 'name') return { k: 'name', v: t.v };
    if (t.t === 'fn') {
      const args = [];
      if (isOp(')')) { next(); return { k: 'fn', name: t.v, args }; }
      for (;;) {
        if (isOp(',') || isOp(';')) { args.push({ k: 'blank' }); next(); continue; }
        if (isOp(')')) { args.push({ k: 'blank' }); next(); break; }
        args.push(expr(0));
        if (isOp(',') || isOp(';')) { next(); if (isOp(')')) { args.push({ k: 'blank' }); next(); break; } continue; }
        if (isOp(')')) { next(); break; }
        throw new Error('Expected "," or ")" in ' + t.v + '(');
      }
      return { k: 'fn', name: t.v, args };
    }
    if (t.t === 'op' && t.v === '(') { const e = expr(0); if (!isOp(')')) throw new Error('Missing ")".'); next(); return e; }
    if (t.t === 'op' && t.v === '-') return { k: 'neg', a: unary() };
    if (t.t === 'op' && t.v === '+') return unary();
    if (t.t === 'op' && t.v === '{') {
      const rows = [[]];
      while (!isOp('}')) { const v = primary(); rows[rows.length - 1].push(v); if (isOp(',')) next(); else if (isOp(';')) { next(); rows.push([]); } }
      next(); return { k: 'arr', rows };
    }
    throw new Error('Unexpected "' + (t.v ?? t.t) + '".');
  }
  function unary() { let e = primary(); while (isOp('%')) { next(); e = { k: 'pct', a: e }; } return e; }
  function expr(minPrec) {
    let left = unary();
    for (;;) {
      const t = peek();
      if (!t || t.t !== 'op' || !PREC[t.v] || PREC[t.v] < minPrec) break;
      next();
      // Left-associative: the right side only takes tighter operators. (^ is left-associative in Excel too.)
      const right = expr(PREC[t.v] + 1);
      left = { k: 'op', op: t.v, a: left, b: right };
    }
    return left;
  }
  const ast = expr(0);
  if (p < toks.length) throw new Error('Unexpected "' + (toks[p].v ?? toks[p].t) + '".');
  return ast;
}

// ------------------------------------------------------------------ values
const isBlank = (v) => v === null || v === undefined || v === '';
export function toNum(v) {
  if (isErr(v)) return v;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (isBlank(v)) return 0;
  const s = String(v).trim().replace(/,/g, '');
  if (/^[-+]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?%?$/i.test(s)) return s.endsWith('%') ? parseFloat(s) / 100 : parseFloat(s);
  const d = parseDate(s); if (d !== null) return d;
  return ERR.VALUE;
}
const toStr = (v) => (isBlank(v) ? '' : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : typeof v === 'number' ? fmtGeneral(v) : String(v));
const toBool = (v) => (typeof v === 'boolean' ? v : typeof v === 'number' ? v !== 0 : isBlank(v) ? false : /^true$/i.test(String(v)) ? true : /^false$/i.test(String(v)) ? false : ERR.VALUE);
export function fmtGeneral(n) {
  if (!Number.isFinite(n)) return '#NUM!';
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return String(n);
  const a = Math.abs(n);
  if (a !== 0 && (a < 1e-9 || a >= 1e15)) return n.toExponential(5).replace(/\.?0+e/, 'E').replace('e', 'E');
  return String(parseFloat(n.toPrecision(10)));
}
const flat = (v) => (Array.isArray(v) ? v.flat(Infinity) : [v]);

// Dates: Excel serial numbers (1900 date system; day 0 = 1899-12-30, so 1 = 1900-01-01).
const EPOCH = Date.UTC(1899, 11, 30);
export const dateToSerial = (y, m, d) => (Date.UTC(y, m - 1, d) - EPOCH) / 864e5;
export function serialToDate(s) { return new Date(EPOCH + Math.round(s * 864e5)); }
export function parseDate(s) {
  let m = String(s).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) return dateToSerial(+m[1], +m[2], +m[3]) + ((+m[4] || 0) * 3600 + (+m[5] || 0) * 60 + (+m[6] || 0)) / 86400;
  m = String(s).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return dateToSerial(+m[3], +m[1], +m[2]);
  m = String(s).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (m) return ((+m[1]) * 3600 + (+m[2]) * 60 + (+m[3] || 0)) / 86400;
  return null;
}

// ------------------------------------------------------------------ criteria (SUMIF, COUNTIF...)
function criterion(c) {
  if (typeof c === 'number' || typeof c === 'boolean') return (v) => v === c || (typeof c === 'number' && toNum(v) === c && !isBlank(v));
  const s = toStr(c);
  const m = s.match(/^(<>|<=|>=|=|<|>)?(.*)$/);
  const op = m[1] || '='; const rhs = m[2];
  const num = rhs !== '' && !isErr(toNum(rhs)) && /^[-+.\d%e]/i.test(rhs) ? toNum(rhs) : null;
  const wild = /[*?]/.test(rhs) ? new RegExp('^' + rhs.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/~\*/g, '\u0001').replace(/\*/g, '.*').replace(/\?/g, '.').replace(/\u0001/g, '\\*') + '$', 'i') : null;
  return (v) => {
    if (num !== null && typeof v === 'number') { return { '=': v === num, '<>': v !== num, '<': v < num, '>': v > num, '<=': v <= num, '>=': v >= num }[op]; }
    if (num !== null && op !== '=' && op !== '<>') return false;
    const vs = toStr(v).toLowerCase(); const r = rhs.toLowerCase();
    if (op === '=') return wild ? wild.test(vs) : rhs === '' ? isBlank(v) : vs === r;
    if (op === '<>') return wild ? !wild.test(vs) : rhs === '' ? !isBlank(v) : vs !== r;
    return { '<': vs < r, '>': vs > r, '<=': vs <= r, '>=': vs >= r }[op];
  };
}
function ifs(argsPairs) { // [[range, crit], ...] -> boolean mask
  const n = flat(argsPairs[0][0]).length;
  const mask = new Array(n).fill(true);
  for (const [rng, c] of argsPairs) { const f = criterion(c); const vals = flat(rng); for (let i = 0; i < n; i++) if (mask[i] && !f(vals[i])) mask[i] = false; }
  return mask;
}
const nums = (args) => args.flatMap((a) => (Array.isArray(a) ? flat(a).filter((v) => typeof v === 'number') : [toNum(a)]));
const firstErr = (arr) => arr.find(isErr);

// ------------------------------------------------------------------ functions
const F = {
  SUM: (...a) => { const v = nums(a); return firstErr(v) || v.reduce((x, y) => x + y, 0); },
  PRODUCT: (...a) => { const v = nums(a); return firstErr(v) || v.reduce((x, y) => x * y, 1); },
  AVERAGE: (...a) => { const v = nums(a); return firstErr(v) || (v.length ? v.reduce((x, y) => x + y, 0) / v.length : ERR.DIV0); },
  MIN: (...a) => { const v = nums(a); return firstErr(v) || (v.length ? Math.min(...v) : 0); },
  MAX: (...a) => { const v = nums(a); return firstErr(v) || (v.length ? Math.max(...v) : 0); },
  COUNT: (...a) => a.flatMap(flat).filter((v) => typeof v === 'number').length,
  COUNTA: (...a) => a.flatMap(flat).filter((v) => !isBlank(v)).length,
  COUNTBLANK: (r) => flat(r).filter(isBlank).length,
  MEDIAN: (...a) => { const v = nums(a).sort((x, y) => x - y); if (!v.length) return ERR.NUM; const h = Math.floor(v.length / 2); return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2; },
  MODE: (...a) => { const c = new Map(); for (const v of nums(a)) c.set(v, (c.get(v) || 0) + 1); let best = ERR.NA, n = 1; for (const [v, k] of c) if (k > n) { best = v; n = k; } return best; },
  STDEV: (...a) => { const v = nums(a); if (v.length < 2) return ERR.DIV0; const m = v.reduce((x, y) => x + y, 0) / v.length; return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1)); },
  STDEVP: (...a) => { const v = nums(a); if (!v.length) return ERR.DIV0; const m = v.reduce((x, y) => x + y, 0) / v.length; return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length); },
  VAR: (...a) => { const s = F.STDEV(...a); return isErr(s) ? s : s * s; },
  LARGE: (r, k) => { const v = nums([r]).sort((x, y) => y - x); return v[toNum(k) - 1] ?? ERR.NUM; },
  SMALL: (r, k) => { const v = nums([r]).sort((x, y) => x - y); return v[toNum(k) - 1] ?? ERR.NUM; },
  RANK: (x, r, ord) => { const v = nums([r]); const n = toNum(x); if (!v.includes(n)) return ERR.NA; return (toNum(ord) ? v.filter((y) => y < n) : v.filter((y) => y > n)).length + 1; },
  SUMPRODUCT: (...a) => { const arrs = a.map(flat); const n = arrs[0].length; if (arrs.some((x) => x.length !== n)) return ERR.VALUE; let s = 0; for (let i = 0; i < n; i++) s += arrs.reduce((p, x) => p * (typeof x[i] === 'number' ? x[i] : 0), 1); return s; },
  SUMIF: (r, c, sr) => { const m = ifs([[r, c]]); const vals = flat(sr ?? r); return m.reduce((s, ok, i) => s + (ok && typeof vals[i] === 'number' ? vals[i] : 0), 0); },
  SUMIFS: (sr, ...p) => { const pairs = []; for (let i = 0; i < p.length; i += 2) pairs.push([p[i], p[i + 1]]); const m = ifs(pairs); const v = flat(sr); return m.reduce((s, ok, i) => s + (ok && typeof v[i] === 'number' ? v[i] : 0), 0); },
  COUNTIF: (r, c) => ifs([[r, c]]).filter(Boolean).length,
  COUNTIFS: (...p) => { const pairs = []; for (let i = 0; i < p.length; i += 2) pairs.push([p[i], p[i + 1]]); return ifs(pairs).filter(Boolean).length; },
  AVERAGEIF: (r, c, ar) => { const m = ifs([[r, c]]); const v = flat(ar ?? r); const x = v.filter((y, i) => m[i] && typeof y === 'number'); return x.length ? x.reduce((s, y) => s + y, 0) / x.length : ERR.DIV0; },
  AVERAGEIFS: (ar, ...p) => { const pairs = []; for (let i = 0; i < p.length; i += 2) pairs.push([p[i], p[i + 1]]); const m = ifs(pairs); const v = flat(ar); const x = v.filter((y, i) => m[i] && typeof y === 'number'); return x.length ? x.reduce((s, y) => s + y, 0) / x.length : ERR.DIV0; },
  MAXIFS: (r, ...p) => { const pairs = []; for (let i = 0; i < p.length; i += 2) pairs.push([p[i], p[i + 1]]); const m = ifs(pairs); const v = flat(r).filter((y, i) => m[i] && typeof y === 'number'); return v.length ? Math.max(...v) : 0; },
  MINIFS: (r, ...p) => { const pairs = []; for (let i = 0; i < p.length; i += 2) pairs.push([p[i], p[i + 1]]); const m = ifs(pairs); const v = flat(r).filter((y, i) => m[i] && typeof y === 'number'); return v.length ? Math.min(...v) : 0; },
  ROUND: (x, d = 0) => { const n = toNum(x), k = 10 ** toNum(d); return isErr(n) ? n : Math.sign(n) * Math.round(Math.abs(n) * k + 1e-9) / k; },
  ROUNDUP: (x, d = 0) => { const n = toNum(x), k = 10 ** toNum(d); return Math.sign(n) * Math.ceil(Math.abs(n) * k - 1e-9) / k; },
  ROUNDDOWN: (x, d = 0) => { const n = toNum(x), k = 10 ** toNum(d); return Math.sign(n) * Math.floor(Math.abs(n) * k + 1e-9) / k; },
  INT: (x) => Math.floor(toNum(x)), ABS: (x) => Math.abs(toNum(x)), SIGN: (x) => Math.sign(toNum(x)),
  MOD: (a, b) => { const n = toNum(a), d = toNum(b); if (d === 0) return ERR.DIV0; return n - d * Math.floor(n / d); },
  POWER: (a, b) => toNum(a) ** toNum(b), SQRT: (x) => (toNum(x) < 0 ? ERR.NUM : Math.sqrt(toNum(x))), EXP: (x) => Math.exp(toNum(x)),
  LN: (x) => (toNum(x) <= 0 ? ERR.NUM : Math.log(toNum(x))), LOG10: (x) => Math.log10(toNum(x)), LOG: (x, b = 10) => Math.log(toNum(x)) / Math.log(toNum(b)), PI: () => Math.PI,
  CEILING: (x, s = 1) => Math.ceil(toNum(x) / toNum(s)) * toNum(s), FLOOR: (x, s = 1) => Math.floor(toNum(x) / toNum(s)) * toNum(s),
  RAND: () => Math.random(), RANDBETWEEN: (a, b) => Math.floor(Math.random() * (toNum(b) - toNum(a) + 1)) + toNum(a),
  IF: (c, a = true, b = false) => { const t = toBool(c); return isErr(t) ? t : t ? a : b; },
  IFS: (...p) => { for (let i = 0; i < p.length; i += 2) { const t = toBool(p[i]); if (isErr(t)) return t; if (t) return p[i + 1]; } return ERR.NA; },
  IFERROR: (v, alt) => (isErr(v) ? alt : v), IFNA: (v, alt) => (isErr(v) && v.error === '#N/A' ? alt : v),
  AND: (...a) => a.flatMap(flat).filter((v) => !isBlank(v)).every((v) => toBool(v) === true),
  OR: (...a) => a.flatMap(flat).filter((v) => !isBlank(v)).some((v) => toBool(v) === true),
  XOR: (...a) => a.flatMap(flat).filter((v) => toBool(v) === true).length % 2 === 1, NOT: (v) => !toBool(v), TRUE: () => true, FALSE: () => false,
  SWITCH: (v, ...p) => { for (let i = 0; i + 1 < p.length; i += 2) if (toStr(p[i]) === toStr(v)) return p[i + 1]; return p.length % 2 ? p[p.length - 1] : ERR.NA; },
  CHOOSE: (i, ...o) => o[toNum(i) - 1] ?? ERR.VALUE,
  ISBLANK: (v) => isBlank(v), ISNUMBER: (v) => typeof v === 'number', ISTEXT: (v) => typeof v === 'string' && v !== '', ISERROR: (v) => isErr(v), ISNA: (v) => isErr(v) && v.error === '#N/A', ISLOGICAL: (v) => typeof v === 'boolean',
  ISEVEN: (v) => Math.floor(toNum(v)) % 2 === 0, ISODD: (v) => Math.abs(Math.floor(toNum(v))) % 2 === 1, N: (v) => (typeof v === 'number' ? v : typeof v === 'boolean' ? +v : 0), NA: () => ERR.NA,
  CONCAT: (...a) => a.flatMap(flat).map(toStr).join(''), CONCATENATE: (...a) => a.map(toStr).join(''),
  TEXTJOIN: (d, skip, ...a) => a.flatMap(flat).filter((v) => !(toBool(skip) && isBlank(v))).map(toStr).join(toStr(d)),
  LEFT: (s, n = 1) => toStr(s).slice(0, toNum(n)), RIGHT: (s, n = 1) => { const t = toStr(s); return toNum(n) ? t.slice(-toNum(n)) : ''; }, MID: (s, a, n) => toStr(s).substr(toNum(a) - 1, toNum(n)),
  LEN: (s) => toStr(s).length, UPPER: (s) => toStr(s).toUpperCase(), LOWER: (s) => toStr(s).toLowerCase(), PROPER: (s) => toStr(s).toLowerCase().replace(/(^|[^a-z'])([a-z])/g, (m, a, b) => a + b.toUpperCase()),
  TRIM: (s) => toStr(s).trim().replace(/\s+/g, ' '), CLEAN: (s) => toStr(s).replace(/[\x00-\x1f]/g, ''), REPT: (s, n) => toStr(s).repeat(Math.max(0, toNum(n))),
  SUBSTITUTE: (s, o, n, k) => { const t = toStr(s), a = toStr(o), b = toStr(n); if (!a) return t; if (k === undefined) return t.split(a).join(b); let i = -1; for (let j = 0; j < toNum(k); j++) { i = t.indexOf(a, i + 1); if (i < 0) return t; } return t.slice(0, i) + b + t.slice(i + a.length); },
  REPLACE: (s, a, n, r) => { const t = toStr(s); return t.slice(0, toNum(a) - 1) + toStr(r) + t.slice(toNum(a) - 1 + toNum(n)); },
  FIND: (f, s, start = 1) => { const i = toStr(s).indexOf(toStr(f), toNum(start) - 1); return i < 0 ? ERR.VALUE : i + 1; },
  SEARCH: (f, s, start = 1) => { const i = toStr(s).toLowerCase().indexOf(toStr(f).toLowerCase(), toNum(start) - 1); return i < 0 ? ERR.VALUE : i + 1; },
  EXACT: (a, b) => toStr(a) === toStr(b), VALUE: (s) => toNum(s), T: (v) => (typeof v === 'string' ? v : ''), CHAR: (n) => String.fromCharCode(toNum(n)), CODE: (s) => toStr(s).charCodeAt(0) || ERR.VALUE,
  TEXT: (v, f) => formatValue(v, toStr(f)), FIXED: (v, d = 2) => formatValue(toNum(v), '#,##0' + (toNum(d) > 0 ? '.' + '0'.repeat(toNum(d)) : '')), DOLLAR: (v, d = 2) => formatValue(toNum(v), '$#,##0.' + '0'.repeat(toNum(d))),
  TODAY: () => { const d = new Date(); return dateToSerial(d.getFullYear(), d.getMonth() + 1, d.getDate()); },
  NOW: () => { const d = new Date(); return dateToSerial(d.getFullYear(), d.getMonth() + 1, d.getDate()) + (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400; },
  DATE: (y, m, d) => dateToSerial(toNum(y), toNum(m), toNum(d)), TIME: (h, m, s) => (toNum(h) * 3600 + toNum(m) * 60 + toNum(s)) / 86400,
  YEAR: (s) => serialToDate(toNum(s)).getUTCFullYear(), MONTH: (s) => serialToDate(toNum(s)).getUTCMonth() + 1, DAY: (s) => serialToDate(toNum(s)).getUTCDate(),
  HOUR: (s) => Math.floor((toNum(s) % 1) * 24 + 1e-9), MINUTE: (s) => Math.floor(((toNum(s) % 1) * 1440 + 1e-9) % 60), SECOND: (s) => Math.round((toNum(s) % 1) * 86400) % 60,
  WEEKDAY: (s, t = 1) => { const w = serialToDate(toNum(s)).getUTCDay(); return toNum(t) === 2 ? ((w + 6) % 7) + 1 : toNum(t) === 3 ? (w + 6) % 7 : w + 1; },
  EDATE: (s, m) => { const d = serialToDate(toNum(s)); return dateToSerial(d.getUTCFullYear(), d.getUTCMonth() + 1 + toNum(m), d.getUTCDate()); },
  EOMONTH: (s, m) => { const d = serialToDate(toNum(s)); return dateToSerial(d.getUTCFullYear(), d.getUTCMonth() + 2 + toNum(m), 0); },
  DATEDIF: (a, b, u) => { const x = serialToDate(toNum(a)), y = serialToDate(toNum(b)); const U = toStr(u).toUpperCase(); if (U === 'D') return Math.round(toNum(b) - toNum(a)); let months = (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + y.getUTCMonth() - x.getUTCMonth(); if (y.getUTCDate() < x.getUTCDate()) months--; return U === 'M' ? months : U === 'Y' ? Math.floor(months / 12) : ERR.NUM; },
  DAYS: (e, s) => toNum(e) - toNum(s), DATEVALUE: (s) => parseDate(toStr(s)) ?? ERR.VALUE,
  NETWORKDAYS: (a, b) => { let n = 0; for (let d = Math.ceil(toNum(a)); d <= toNum(b); d++) { const w = serialToDate(d).getUTCDay(); if (w !== 0 && w !== 6) n++; } return n; },
  PMT: (rate, n, pv, fv = 0, type = 0) => { const r = toNum(rate), N = toNum(n), P = toNum(pv), V = toNum(fv); if (r === 0) return -(P + V) / N; const x = (1 + r) ** N; return -(r * (P * x + V)) / ((1 + r * toNum(type)) * (x - 1)); },
  FV: (rate, n, pmt, pv = 0, type = 0) => { const r = toNum(rate), N = toNum(n), M = toNum(pmt), P = toNum(pv); if (r === 0) return -(P + M * N); const x = (1 + r) ** N; return -(P * x + M * (1 + r * toNum(type)) * (x - 1) / r); },
  PV: (rate, n, pmt, fv = 0, type = 0) => { const r = toNum(rate), N = toNum(n), M = toNum(pmt), V = toNum(fv); if (r === 0) return -(V + M * N); const x = (1 + r) ** N; return -(V + M * (1 + r * toNum(type)) * (x - 1) / r) / x; },
  NPV: (rate, ...v) => nums(v).reduce((s, x, i) => s + x / (1 + toNum(rate)) ** (i + 1), 0),
  ROWS: (r) => (Array.isArray(r) ? r.length : 1), COLUMNS: (r) => (Array.isArray(r) ? (r[0] || []).length : 1),
  INDEX: (r, row, col) => { const m = Array.isArray(r) ? r : [[r]]; const i = toNum(row || 1) - 1, j = toNum(col || 1) - 1; if (m.length === 1 && col === undefined) return m[0][i] ?? ERR.REF; return (m[i] || [])[j] ?? ERR.REF; },
  MATCH: (v, r, type = 1) => { const a = flat(r); const t = toNum(type); if (t === 0) { const f = criterion(typeof v === 'string' ? '=' + v : v); const i = a.findIndex((x) => f(x)); return i < 0 ? ERR.NA : i + 1; } let best = -1; for (let i = 0; i < a.length; i++) { if (t === 1 ? cmp(a[i], v) <= 0 : cmp(a[i], v) >= 0) best = i; else break; } return best < 0 ? ERR.NA : best + 1; },
  VLOOKUP: (v, r, col, approx = true) => { const m = Array.isArray(r) ? r : [[r]]; const c = toNum(col) - 1; if (c < 0 || c >= (m[0] || []).length) return ERR.REF; if (toBool(approx) === false) { const f = criterion(typeof v === 'string' ? '=' + v : v); const row = m.find((x) => f(x[0])); return row ? row[c] : ERR.NA; } let best = null; for (const row of m) { if (cmp(row[0], v) <= 0) best = row; else break; } return best ? best[c] : ERR.NA; },
  HLOOKUP: (v, r, row, approx = true) => { const m = Array.isArray(r) ? r : [[r]]; const t = m[0].map((_, i) => m.map((x) => x[i])); return F.VLOOKUP(v, t, row, approx); },
  XLOOKUP: (v, look, ret, notFound) => { const a = flat(look); const b = Array.isArray(ret) ? ret : [[ret]]; const i = a.findIndex((x) => toStr(x).toLowerCase() === toStr(v).toLowerCase() || (typeof v === 'number' && x === v)); if (i < 0) return notFound !== undefined ? notFound : ERR.NA; return b.length === a.length ? b[i][0] : b[0][i]; },
  TRANSPOSE: (r) => (Array.isArray(r) ? r[0].map((_, i) => r.map((x) => x[i])) : r),
  UNIQUE: (r) => { const seen = new Set(); const out = []; for (const v of flat(r)) { const k = toStr(v); if (!seen.has(k)) { seen.add(k); out.push([v]); } } return out; },
  SORT: (r, idx = 1, order = 1) => { const m = (Array.isArray(r) ? r : [[r]]).map((x) => [...x]); const i = toNum(idx) - 1; m.sort((a, b) => cmp(a[i], b[i]) * (toNum(order) < 0 ? -1 : 1)); return m; },
  FILTER: (r, include, empty) => { const m = Array.isArray(r) ? r : [[r]]; const inc = flat(include); const out = m.filter((_, i) => toBool(inc[i]) === true); return out.length ? out : empty !== undefined ? empty : ERR.NA; },
  SEQUENCE: (rows, cols = 1, start = 1, step = 1) => { const out = []; let v = toNum(start); for (let i = 0; i < toNum(rows); i++) { const row = []; for (let j = 0; j < toNum(cols); j++) { row.push(v); v += toNum(step); } out.push(row); } return out; },
};
function cmp(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'number') return -1; if (typeof b === 'number') return 1;
  return toStr(a).toLowerCase().localeCompare(toStr(b).toLowerCase());
}
// Functions whose arguments are ranges by nature (the rest get a single value from a 1x1 range).
const RANGE_ARGS = new Set(['SUM', 'PRODUCT', 'AVERAGE', 'MIN', 'MAX', 'COUNT', 'COUNTA', 'COUNTBLANK', 'MEDIAN', 'MODE', 'STDEV', 'STDEVP', 'VAR', 'LARGE', 'SMALL', 'RANK', 'SUMPRODUCT', 'SUMIF', 'SUMIFS',
  'COUNTIF', 'COUNTIFS', 'AVERAGEIF', 'AVERAGEIFS', 'MAXIFS', 'MINIFS', 'AND', 'OR', 'XOR', 'CONCAT', 'TEXTJOIN', 'ROWS', 'COLUMNS', 'INDEX', 'MATCH', 'VLOOKUP', 'HLOOKUP', 'XLOOKUP', 'TRANSPOSE', 'UNIQUE', 'SORT', 'FILTER', 'NPV']);
export const FUNCTION_NAMES = () => [...new Set([...Object.keys(F), ...Object.keys((globalThis.formulajs) || {})])].sort();

// ------------------------------------------------------------------ evaluator
/** ctx: { sheet, cell(sheet, r, c) -> value, maxRow(sheet), maxCol(sheet), hasSheet(name) } */
export function evaluate(ast, ctx) {
  switch (ast.k) {
    case 'n': case 's': case 'b': return ast.v;
    case 'e': return new ErrorValue(ast.v);
    case 'blank': return null;
    case 'arr': return ast.rows.map((r) => r.map((x) => evaluate(x, ctx)));
    case 'name': { const v = ctx.name ? ctx.name(ast.v) : undefined; return v === undefined ? ERR.NAME : v; }
    case 'ref': return refValue(ast, ctx, false);
    case 'neg': { const v = scalar(evaluate(ast.a, ctx)); const n = toNum(v); return isErr(n) ? n : -n; }
    case 'pct': { const n = toNum(scalar(evaluate(ast.a, ctx))); return isErr(n) ? n : n / 100; }
    case 'op': {
      const a = scalar(evaluate(ast.a, ctx)), b = scalar(evaluate(ast.b, ctx));
      if (isErr(a)) return a; if (isErr(b)) return b;
      if (ast.op === '&') return toStr(a) + toStr(b);
      if (['=', '<>', '<', '>', '<=', '>='].includes(ast.op)) {
        const c = (typeof a === 'string' || typeof b === 'string') && !(isBlank(a) || isBlank(b)) ? toStr(a).toLowerCase().localeCompare(toStr(b).toLowerCase()) : (isBlank(a) && typeof b === 'string' ? ('' === b.toLowerCase() ? 0 : -1) : isBlank(b) && typeof a === 'string' ? (a === '' ? 0 : 1) : toNum(a) - toNum(b));
        return { '=': c === 0, '<>': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[ast.op];
      }
      const x = toNum(a), y = toNum(b); if (isErr(x)) return x; if (isErr(y)) return y;
      if (ast.op === '+') return x + y; if (ast.op === '-') return x - y; if (ast.op === '*') return x * y;
      if (ast.op === '/') return y === 0 ? ERR.DIV0 : x / y; if (ast.op === '^') return x ** y;
      return ERR.VALUE;
    }
    case 'fn': {
      const name = ast.name.replace(/^_XLFN\./, '');
      if (name === 'IF') { const c = scalar(evaluate(ast.args[0] || { k: 'blank' }, ctx)); const t = toBool(c); if (isErr(t)) return t; return t ? (ast.args[1] ? evaluate(ast.args[1], ctx) : true) : (ast.args[2] ? evaluate(ast.args[2], ctx) : false); }
      if (name === 'IFERROR') { const v = evaluate(ast.args[0], ctx); return isErr(v) ? evaluate(ast.args[1] || { k: 's', v: '' }, ctx) : v; }
      if (name === 'ROW' || name === 'COLUMN') { const a = ast.args[0]; if (a && a.k === 'ref') { const g = parseRange(a.v); return name === 'ROW' ? g.r1 + 1 : g.c1 + 1; } return name === 'ROW' ? ctx.row + 1 : ctx.col + 1; }
      const takesRange = RANGE_ARGS.has(name);
      const args = ast.args.map((a) => (a.k === 'ref' ? refValue(a, ctx, true) : evaluate(a, ctx)));
      const vals = takesRange ? args : args.map(scalar);
      if (!takesRange && vals.some(isErr) && !['IFERROR', 'IFNA', 'ISERROR', 'ISNA', 'IF'].includes(name)) return vals.find(isErr);
      try {
        if (F[name]) { const r = F[name](...vals); return typeof r === 'number' && !Number.isFinite(r) ? ERR.NUM : r; }
        const fj = globalThis.formulajs && globalThis.formulajs[name];
        if (fj) { const r = fj(...vals.map((v) => (isErr(v) ? new Error(v.error) : v))); if (r instanceof Error) return new ErrorValue(r.message && r.message.startsWith('#') ? r.message : '#VALUE!'); return r; }
      } catch { return ERR.VALUE; }
      return ERR.NAME;
    }
    default: return ERR.VALUE;
  }
}
const scalar = (v) => (Array.isArray(v) ? (v.length === 1 && v[0].length === 1 ? v[0][0] : v[0] ? v[0][0] : null) : v);
function refValue(ast, ctx, asRange) {
  const sheet = ast.sheet || ctx.sheet;
  if (ast.sheet && ctx.hasSheet && !ctx.hasSheet(sheet)) return ERR.REF;
  let g;
  if (/^\$?[A-Z]{1,3}:\$?[A-Z]{1,3}$/.test(ast.v)) { const [a, b] = ast.v.replace(/\$/g, '').split(':'); g = { r1: 0, r2: ctx.maxRow(sheet), c1: colToIdx(a), c2: colToIdx(b) }; }
  else if (/^\$?\d+:\$?\d+$/.test(ast.v)) { const [a, b] = ast.v.replace(/\$/g, '').split(':'); g = { r1: +a - 1, r2: +b - 1, c1: 0, c2: ctx.maxCol(sheet) }; }
  else g = parseRange(ast.v.replace(/\$/g, ''));
  if (!g) return ERR.REF;
  if (g.r1 === g.r2 && g.c1 === g.c2 && !asRange) return ctx.cell(sheet, g.r1, g.c1);
  const out = [];
  for (let r = g.r1; r <= g.r2; r++) { const row = []; for (let c = g.c1; c <= g.c2; c++) row.push(ctx.cell(sheet, r, c)); out.push(row); }
  return out;
}

/** References used by a formula (for the coloured outlines while editing). */
export function references(formula) {
  try { return tokenize(String(formula).replace(/^=/, '')).filter((t) => t.t === 'ref').map((t) => ({ sheet: t.sheet, ref: t.v })); } catch { return []; }
}

// ------------------------------------------------------------------ moving references
function mapRefs(formula, fn) {
  const src = String(formula);
  if (!src.startsWith('=')) return src;
  let out = '='; let i = 1;
  const s = src.slice(1);
  let j = 0; let inStr = false;
  while (j < s.length) {
    if (s[j] === '"') { inStr = !inStr; out += s[j++]; continue; }
    if (!inStr) {
      const prev = s[j - 1];
      if (!prev || !/[\w.$]/.test(prev)) {
        const m = s.slice(j).match(RE_REF);
        if (m && !/^[A-Za-z_][\w.]*\s*\(/.test(s.slice(j))) { out += fn(m); j += m[0].length; continue; }
      }
    }
    out += s[j++];
  }
  return out + (i ? '' : '');
}
function cellPart(part, dr, dc, rule) {
  const m = part.match(/^(\$?)([A-Z]{1,3})(\$?)(\d+)$/i);
  if (!m) return part;
  let c = colToIdx(m[2]), r = +m[4] - 1;
  const res = rule(r, c, !!m[1], !!m[3]);
  if (!res) return '#REF!';
  return m[1] + idxToCol(res.c) + m[3] + (res.r + 1);
}
/** Copy/fill: relative parts move by (dr, dc); $absolute parts stay. */
export function translate(formula, dr, dc) {
  return mapRefs(formula, (m) => {
    const sheet = m[0].slice(0, m[0].length - m[3].length);
    const parts = m[3].split(':').map((p) => cellPart(p, dr, dc, (r, c, absC, absR) => { const nr = absR ? r : r + dr, nc = absC ? c : c + dc; return nr < 0 || nc < 0 ? null : { r: nr, c: nc }; }));
    return parts.includes('#REF!') ? '#REF!' : sheet + parts.join(':');
  });
}
/** Insert (count > 0) or delete (count < 0) rows or columns at `at` on `sheet`: every reference moves, absolute or not, like Excel. */
export function shiftRefs(formula, { axis, at, count, sheet, current }) {
  return mapRefs(formula, (m) => {
    const refSheet = m[1] ? m[1].replace(/''/g, "'") : m[2] || current;
    if (refSheet !== sheet) return m[0];
    const prefix = m[0].slice(0, m[0].length - m[3].length);
    const parts = m[3].split(':');
    const out = parts.map((p, idx) => cellPart(p, 0, 0, (r, c) => {
      let v = axis === 'row' ? r : c;
      if (count > 0) { if (v >= at) v += count; } else { const end = at - count - 1; if (v >= at && v <= end) { if (parts.length === 2) v = idx === 0 ? at : at - 1; else return null; } else if (v > end) v += count; }
      if (v < 0) return null;
      return axis === 'row' ? { r: v, c } : { r, c: v };
    }));
    return out.includes('#REF!') ? '#REF!' : prefix + out.join(':');
  });
}

// ------------------------------------------------------------------ number formats
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function formatValue(v, fmt) {
  if (isErr(v)) return v.error;
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (Array.isArray(v)) return formatValue(scalar(v), fmt);
  const f = String(fmt || 'General');
  if (typeof v !== 'number') { if (f.includes('@') && f !== '@') return f.replace('@', v); return String(v); }
  if (f === 'General' || f === '') return fmtGeneral(v);
  if (f === '@') return fmtGeneral(v);
  const sections = f.split(';');
  let sec = sections[0];
  let n = v;
  if (v < 0 && sections[1]) { sec = sections[1]; n = -v; } else if (v === 0 && sections[2]) sec = sections[2];
  if (/[ymdhs]/i.test(sec.replace(/"[^"]*"|\[[^\]]*\]/g, '')) && !/^[#0,.%E+-]*$/.test(sec)) return formatDate(n, sec);
  const lit = (s) => s.replace(/"([^"]*)"/g, '$1').replace(/\\(.)/g, '$1').replace(/\[[^\]]*\]/g, '').replace(/_./g, ' ');
  const m = sec.match(/^([^#0?.,%E]*)([#0?,]*)(\.([0#?]*))?(E[+-]0+)?(%?)([^#0?]*)$/i);
  if (!m) return fmtGeneral(v);
  const [, pre, intPart, , dec = '', exp, pct, post] = m;
  if (pct) n *= 100;
  const decimals = dec.length;
  let body;
  if (exp) body = n.toExponential(decimals).replace('e', 'E').replace(/E([+-])(\d)$/, 'E$10$2');
  else {
    const fixed = Math.abs(n).toFixed(decimals);
    let [i, d] = fixed.split('.');
    if (intPart.includes(',')) i = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const minInt = (intPart.replace(/,/g, '').match(/0/g) || []).length;
    if (i === '0' && minInt === 0 && decimals) i = '';
    i = i.padStart(minInt, '0');
    if (d && /#/.test(dec)) d = d.replace(/0+$/, '').padEnd((dec.match(/0/g) || []).length, '0');
    body = i + (d ? '.' + d : '');
  }
  const neg = n < 0 && !sections[1] && !exp ? '-' : '';
  return neg + lit(pre) + body + (pct ? '%' : '') + lit(post);
}
function formatDate(serial, f) {
  const d = serialToDate(serial);
  const Y = d.getUTCFullYear(), M = d.getUTCMonth(), D = d.getUTCDate(), W = d.getUTCDay();
  const secs = Math.round((serial % 1) * 86400); let h = Math.floor(secs / 3600) % 24; const mi = Math.floor(secs / 60) % 60, s = secs % 60;
  const ampm = /AM\/PM|A\/P/i.test(f);
  const pm = h >= 12; if (ampm) { h = h % 12 || 12; }
  const pad = (x, n = 2) => String(x).padStart(n, '0');
  let out = ''; let i = 0; const src = f.replace(/\[[^\]]*\]/g, '');
  let lastWasHour = false;
  while (i < src.length) {
    const rest = src.slice(i); let m;
    if ((m = rest.match(/^"([^"]*)"/))) { out += m[1]; i += m[0].length; continue; }
    if ((m = rest.match(/^\\(.)/))) { out += m[1]; i += 2; continue; }
    if ((m = rest.match(/^(AM\/PM|A\/P)/i))) { out += m[0].length === 5 ? (pm ? 'PM' : 'AM') : (pm ? 'P' : 'A'); i += m[0].length; continue; }
    if ((m = rest.match(/^y{3,4}/i))) { out += Y; i += m[0].length; continue; }
    if ((m = rest.match(/^y{1,2}/i))) { out += pad(Y % 100); i += m[0].length; continue; }
    if ((m = rest.match(/^m+/i))) {
      const len = m[0].length;
      const isMinute = lastWasHour || /^m{1,2}\s*:?\s*s/i.test(rest) || (len <= 2 && /:\s*$/.test(out));
      if (isMinute && len <= 2) out += len === 2 ? pad(mi) : mi;
      else out += len === 1 ? M + 1 : len === 2 ? pad(M + 1) : len === 3 ? MONTHS[M].slice(0, 3) : len === 5 ? MONTHS[M][0] : MONTHS[M];
      i += len; lastWasHour = false; continue;
    }
    if ((m = rest.match(/^d+/i))) { const len = m[0].length; out += len === 1 ? D : len === 2 ? pad(D) : len === 3 ? DAYS[W].slice(0, 3) : DAYS[W]; i += len; continue; }
    if ((m = rest.match(/^h+/i))) { out += m[0].length >= 2 ? pad(h) : h; i += m[0].length; lastWasHour = true; continue; }
    if ((m = rest.match(/^s+/i))) { out += m[0].length >= 2 ? pad(s) : s; i += m[0].length; continue; }
    out += src[i]; if (src[i] !== ':') lastWasHour = false; i++;
  }
  return out;
}

/** What a typed entry is: a formula, a number (with %), a date, a boolean or text. */
export function parseInput(text) {
  const s = String(text);
  if (s.startsWith('=') && s.length > 1) return { f: s };
  if (s === '') return { v: null };
  if (s.startsWith("'")) return { v: s.slice(1) };
  const t = s.trim();
  if (/^[-+]?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(t)) return { v: parseFloat(t.replace(/,/g, '')) };
  if (/^[-+]?(\d+\.?\d*|\.\d+)e[+-]?\d+$/i.test(t)) return { v: parseFloat(t) };
  if (/^[-+]?(\d+\.?\d*|\.\d+)%$/.test(t)) return { v: parseFloat(t) / 100, fmt: '0%' };
  const cur = t.match(/^([$€£¥])\s?([-+]?[\d,]+(\.\d+)?)$/);
  if (cur) return { v: parseFloat(cur[2].replace(/,/g, '')), fmt: cur[1] + '#,##0.00' };
  if (/^(true|false)$/i.test(t)) return { v: /^true$/i.test(t) };
  const d = parseDate(t);
  if (d !== null) return { v: d, fmt: /:/.test(t) && !/-|\//.test(t) ? 'hh:mm' : /:/.test(t) ? 'yyyy-mm-dd hh:mm' : 'yyyy-mm-dd' };
  return { v: s };
}

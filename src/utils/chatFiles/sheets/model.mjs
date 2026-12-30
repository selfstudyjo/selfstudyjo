/**
 * The Sheets workbook: sheets of cells (value, formula, style, note), column widths, row heights,
 * merges, frozen panes, filters, conditional formats, charts and pictures, with undo/redo and
 * lazy recalculation (a formula is evaluated when something reads it, cached until the next
 * change, and a cycle is reported as #CYCLE! instead of hanging). A plain module, tested in node.
 */
import { parse, evaluate, translate, shiftRefs, ERR, isErr, parseInput, formatValue, colToIdx, idxToCol } from './formula.mjs';

export const DEFAULT_W = 88, DEFAULT_H = 22;
const key = (r, c) => r * 20000 + c;
export const rc = (k) => [Math.floor(k / 20000), k % 20000];

export class Sheet {
  constructor(name) {
    this.name = name; this.cells = new Map(); this.colW = new Map(); this.rowH = new Map(); this.merges = []; this.freeze = { r: 0, c: 0 };
    this.hiddenRows = new Set(); this.hiddenCols = new Set(); this.filter = null; this.cf = []; this.charts = []; this.images = []; this.tabColor = ''; this.showGrid = true;
  }
  get(r, c) { return this.cells.get(key(r, c)); }
  w(c) { return this.hiddenCols.has(c) ? 0 : this.colW.get(c) ?? DEFAULT_W; }
  h(r) { return this.hiddenRows.has(r) ? 0 : this.rowH.get(r) ?? DEFAULT_H; }
  used() {
    let mr = -1, mc = -1;
    for (const [k, cell] of this.cells) { if (cell.v === null && !cell.f && !cell.s) continue; const [r, c] = rc(k); if (r > mr) mr = r; if (c > mc) mc = c; }
    return { r: mr, c: mc };
  }
  mergeAt(r, c) { return this.merges.find((m) => r >= m.r1 && r <= m.r2 && c >= m.c1 && c <= m.c2) || null; }
  toJSON() {
    return { name: this.name, cells: [...this.cells].map(([k, v]) => [k, v]), colW: [...this.colW], rowH: [...this.rowH], merges: this.merges, freeze: this.freeze,
      hiddenRows: [...this.hiddenRows], hiddenCols: [...this.hiddenCols], filter: this.filter, cf: this.cf, charts: this.charts, images: this.images, tabColor: this.tabColor, showGrid: this.showGrid };
  }
  static fromJSON(j) {
    const s = new Sheet(j.name);
    s.cells = new Map(j.cells || []); s.colW = new Map(j.colW || []); s.rowH = new Map(j.rowH || []); s.merges = j.merges || []; s.freeze = j.freeze || { r: 0, c: 0 };
    s.hiddenRows = new Set(j.hiddenRows || []); s.hiddenCols = new Set(j.hiddenCols || []); s.filter = j.filter || null; s.cf = j.cf || []; s.charts = j.charts || []; s.images = j.images || [];
    s.tabColor = j.tabColor || ''; s.showGrid = j.showGrid !== false;
    return s;
  }
}

export class Workbook {
  constructor() { this.sheets = [new Sheet('Sheet1')]; this.active = 0; this.undoStack = []; this.redoStack = []; this.cache = new Map(); this.asts = new Map(); this.evaluating = new Set(); this.listeners = []; this.tx = null; }
  get sheet() { return this.sheets[this.active]; }
  sheetByName(n) { return this.sheets.find((s) => s.name.toLowerCase() === String(n).toLowerCase()) || null; }
  onChange(fn) { this.listeners.push(fn); }
  emit(what) { for (const fn of this.listeners) fn(what); }
  invalidate() { this.cache.clear(); }

  // ---------------------------------------------------------------- values
  ast(f) { let a = this.asts.get(f); if (a === undefined) { try { a = parse(f); } catch (e) { a = { error: e.message }; } this.asts.set(f, a); } return a; }
  value(sheet, r, c) {
    const s = typeof sheet === 'string' ? this.sheetByName(sheet) : sheet;
    if (!s) return ERR.REF;
    const cell = s.get(r, c);
    if (!cell) return null;
    if (!cell.f) return cell.v ?? null;
    const ck = s.name + '!' + key(r, c);
    if (this.cache.has(ck)) return this.cache.get(ck);
    if (this.evaluating.has(ck)) return ERR.CYCLE;
    this.evaluating.add(ck);
    let v;
    try {
      const a = this.ast(cell.f);
      if (a.error) v = ERR.NAME;
      else {
        v = evaluate(a, {
          sheet: s.name, row: r, col: c, cell: (sn, rr, cc) => this.value(sn, rr, cc), hasSheet: (n) => !!this.sheetByName(n),
          maxRow: (sn) => Math.max(0, (this.sheetByName(sn) || s).used().r), maxCol: (sn) => Math.max(0, (this.sheetByName(sn) || s).used().c),
        });
        if (Array.isArray(v)) v = v.length && v[0].length ? v[0][0] : null; // dynamic arrays: the top-left value
      }
    } finally { this.evaluating.delete(ck); }
    this.cache.set(ck, v);
    return v;
  }
  display(sheet, r, c, showFormulas = false) {
    const cell = sheet.get(r, c);
    if (!cell) return '';
    if (showFormulas && cell.f) return cell.f;
    const v = this.value(sheet, r, c);
    return formatValue(v, cell.s && cell.s.numFmt);
  }
  /** The text of a cell as the user typed it (for the formula bar). */
  input(sheet, r, c) {
    const cell = sheet.get(r, c);
    if (!cell) return '';
    if (cell.f) return cell.f;
    if (cell.v === null || cell.v === undefined) return '';
    if (typeof cell.v === 'number' && cell.s && /[ymdhs]/i.test(cell.s.numFmt || '') && !/^[#0,.%E+-]*$/.test(cell.s.numFmt)) return formatValue(cell.v, cell.s.numFmt);
    if (typeof cell.v === 'boolean') return cell.v ? 'TRUE' : 'FALSE';
    return String(cell.v);
  }

  // ---------------------------------------------------------------- edits (all undoable)
  begin(label) { if (!this.tx) this.tx = { label, sheet: this.active, cells: new Map(), snap: null }; }
  commit() {
    const tx = this.tx; this.tx = null;
    if (!tx || (!tx.cells.size && !tx.snap)) return;
    this.undoStack.push(tx); if (this.undoStack.length > 300) this.undoStack.shift(); this.redoStack = [];
    this.invalidate(); this.emit('change');
  }
  _record(s, k) { const tx = this.tx; if (!tx || tx.snap) return; const id = s.name + '!' + k; if (!tx.cells.has(id)) { const old = s.cells.get(k); tx.cells.set(id, { sheet: s.name, k, before: old ? JSON.parse(JSON.stringify(old)) : undefined }); } }
  /** A structural change: keep a snapshot of the whole sheet. */
  snapshot(label) { this.begin(label); if (!this.tx.snap) this.tx.snap = { index: this.active, before: JSON.stringify(this.toJSON()) }; }
  setCell(s, r, c, patch) {
    const auto = !this.tx; if (auto) this.begin('Edit');
    const k = key(r, c);
    this._record(s, k);
    const cur = s.cells.get(k) || { v: null };
    const next = { ...cur, ...patch };
    if (patch.s !== undefined) next.s = patch.s ? { ...(cur.s || {}), ...patch.s } : undefined;
    for (const p of Object.keys(next.s || {})) if (next.s[p] === null || next.s[p] === undefined) delete next.s[p];
    if (next.s && !Object.keys(next.s).length) delete next.s;
    if ('f' in patch && !patch.f) delete next.f;
    if ((next.v === null || next.v === undefined || next.v === '') && !next.f && !next.s && !next.note) s.cells.delete(k); else s.cells.set(k, next);
    if (auto) this.commit();
  }
  /** Typed text into a cell: formula, number, date, % ... */
  enter(s, r, c, text) {
    const p = parseInput(text);
    const cur = s.get(r, c);
    const patch = p.f ? { f: p.f, v: null } : { v: p.v, f: undefined };
    if (p.fmt && !(cur && cur.s && cur.s.numFmt)) patch.s = { numFmt: p.fmt };
    this.setCell(s, r, c, patch);
  }
  styleRange(s, g, style) { this.begin('Format'); for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) this.setCell(s, r, c, { s: style }); this.commit(); }
  clear(s, g, what = 'all') {
    this.begin('Clear');
    for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) {
      const cell = s.get(r, c); if (!cell) continue;
      if (what === 'all') this.setCell(s, r, c, { v: null, f: undefined, s: null, note: undefined });
      else if (what === 'contents') this.setCell(s, r, c, { v: null, f: undefined });
      else if (what === 'formats') this.setCell(s, r, c, { s: null });
      else if (what === 'notes') this.setCell(s, r, c, { note: undefined });
    }
    this.commit();
  }
  undo() { const tx = this.undoStack.pop(); if (!tx) return false; this.redoStack.push(this._apply(tx, 'before')); this.invalidate(); this.emit('change'); return true; }
  redo() { const tx = this.redoStack.pop(); if (!tx) return false; this.undoStack.push(this._apply(tx, 'before')); this.invalidate(); this.emit('change'); return true; }
  _apply(tx, field) {
    if (tx.snap) { const now = JSON.stringify(this.toJSON()); this.loadJSON(JSON.parse(tx.snap.before), true); return { ...tx, snap: { ...tx.snap, before: now } }; }
    const inverse = { ...tx, cells: new Map() };
    for (const [id, ch] of tx.cells) {
      const s = this.sheetByName(ch.sheet); if (!s) continue;
      const cur = s.cells.get(ch.k);
      inverse.cells.set(id, { sheet: ch.sheet, k: ch.k, before: cur ? JSON.parse(JSON.stringify(cur)) : undefined });
      if (ch[field] === undefined) s.cells.delete(ch.k); else s.cells.set(ch.k, ch[field]);
    }
    return inverse;
  }

  // ---------------------------------------------------------------- structure
  insertRows(at, count = 1) { this._shift('row', at, count); }
  deleteRows(at, count = 1) { this._shift('row', at, -count); }
  insertCols(at, count = 1) { this._shift('col', at, count); }
  deleteCols(at, count = 1) { this._shift('col', at, -count); }
  _shift(axis, at, count) {
    const s = this.sheet;
    this.snapshot(count > 0 ? 'Insert' : 'Delete');
    const moved = new Map();
    for (const [k, cell] of s.cells) {
      const [r, c] = rc(k); const v = axis === 'row' ? r : c;
      if (count < 0 && v >= at && v < at - count) continue;
      const nv = v >= at ? v + count : v;
      moved.set(axis === 'row' ? key(nv, c) : key(r, nv), cell);
    }
    s.cells = moved;
    const sizes = axis === 'row' ? s.rowH : s.colW;
    const ns = new Map(); for (const [i, w] of sizes) { if (count < 0 && i >= at && i < at - count) continue; ns.set(i >= at ? i + count : i, w); }
    if (axis === 'row') s.rowH = ns; else s.colW = ns;
    s.merges = s.merges.map((m) => { const a = axis === 'row' ? 'r' : 'c'; const m2 = { ...m }; if (m2[a + '1'] >= at) m2[a + '1'] = Math.max(at, m2[a + '1'] + count); if (m2[a + '2'] >= at) m2[a + '2'] += count; return m2; }).filter((m) => m.r2 >= m.r1 && m.c2 >= m.c1 && (m.r2 > m.r1 || m.c2 > m.c1));
    // Every formula in the workbook that points at this sheet follows the move.
    for (const sh of this.sheets) for (const cell of sh.cells.values()) if (cell.f) cell.f = shiftRefs(cell.f, { axis, at, count, sheet: s.name, current: sh.name });
    this.commit();
  }
  addSheet(name, index = this.sheets.length) {
    let n = name || 'Sheet' + (this.sheets.length + 1); let i = 2; while (this.sheetByName(n)) n = (name || 'Sheet') + (name ? ' (' + i++ + ')' : this.sheets.length + i++);
    this.snapshot('Add sheet');
    const s = new Sheet(n); this.sheets.splice(index, 0, s); this.active = index; this.commit(); return s;
  }
  renameSheet(i, name) {
    const old = this.sheets[i].name; if (!name || this.sheetByName(name) && this.sheetByName(name) !== this.sheets[i]) throw new Error('A sheet named "' + name + '" already exists.');
    this.snapshot('Rename sheet'); this.sheets[i].name = name;
    const q = (n) => (/^[A-Za-z_]\w*$/.test(n) ? n : "'" + n.replace(/'/g, "''") + "'");
    const re = new RegExp("(^|[^\\w'])(" + old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "|'" + old.replace(/'/g, "''").replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "')!", 'g');
    for (const sh of this.sheets) for (const cell of sh.cells.values()) if (cell.f) cell.f = cell.f.replace(re, (m, pre) => pre + q(name) + '!');
    this.commit();
  }
  deleteSheet(i) { if (this.sheets.length < 2) throw new Error('A workbook needs at least one sheet.'); this.snapshot('Delete sheet'); this.sheets.splice(i, 1); this.active = Math.min(this.active, this.sheets.length - 1); this.commit(); }
  duplicateSheet(i) { this.snapshot('Duplicate sheet'); const copy = Sheet.fromJSON(JSON.parse(JSON.stringify(this.sheets[i].toJSON()))); let n = copy.name + ' (2)'; let k = 3; while (this.sheetByName(n)) n = copy.name + ' (' + k++ + ')'; copy.name = n; this.sheets.splice(i + 1, 0, copy); this.active = i + 1; this.commit(); }
  moveSheet(i, j) { this.snapshot('Move sheet'); const [s] = this.sheets.splice(i, 1); this.sheets.splice(j, 0, s); this.active = j; this.commit(); }

  /** Copy a block of cells to (r, c), translating formulas like Excel's paste. */
  pasteCells(dst, r0, c0, block, { valuesOnly = false, formatsOnly = false, from } = {}) {
    this.begin('Paste');
    block.forEach((row, i) => row.forEach((cell, j) => {
      if (!cell) { if (!formatsOnly) this.setCell(dst, r0 + i, c0 + j, { v: null, f: undefined }); return; }
      if (formatsOnly) { this.setCell(dst, r0 + i, c0 + j, { s: cell.s || null }); return; }
      if (valuesOnly) { this.setCell(dst, r0 + i, c0 + j, { v: cell.value ?? cell.v ?? null, f: undefined, s: cell.s || null }); return; }
      const f = cell.f && from ? translate(cell.f, r0 + i - (from.r + i), c0 + j - (from.c + j)) : cell.f;
      this.setCell(dst, r0 + i, c0 + j, { v: cell.f ? null : cell.v ?? null, f: f || undefined, s: cell.s || null, note: cell.note });
    }));
    this.commit();
  }
  block(s, g, withValues = false) {
    const out = [];
    for (let r = g.r1; r <= g.r2; r++) { const row = []; for (let c = g.c1; c <= g.c2; c++) { const cell = s.get(r, c); row.push(cell ? { ...cell, value: withValues ? this.value(s, r, c) : undefined } : null); } out.push(row); }
    return out;
  }
  sortRange(s, g, col, desc = false, hasHeader = false) {
    this.begin('Sort');
    const start = hasHeader ? g.r1 + 1 : g.r1;
    const rows = []; for (let r = start; r <= g.r2; r++) rows.push({ r, cells: Array.from({ length: g.c2 - g.c1 + 1 }, (_, j) => s.get(r, g.c1 + j)), key: this.value(s, r, col) });
    const cmp = (a, b) => { const x = a.key, y = b.key; if (x === null && y === null) return 0; if (x === null) return 1; if (y === null) return -1; if (typeof x === 'number' && typeof y === 'number') return x - y; if (typeof x === 'number') return -1; if (typeof y === 'number') return 1; return String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' }); };
    rows.sort((a, b) => (desc ? -cmp(a, b) : cmp(a, b)));
    rows.forEach((row, i) => row.cells.forEach((cell, j) => {
      const nr = start + i;
      const f = cell && cell.f ? translate(cell.f, nr - row.r, 0) : undefined;
      this.setCell(s, nr, g.c1 + j, cell ? { v: cell.f ? null : cell.v ?? null, f, s: cell.s || null, note: cell.note } : { v: null, f: undefined, s: null });
    }));
    this.commit();
  }
  removeDuplicates(s, g, hasHeader = true) {
    const start = hasHeader ? g.r1 + 1 : g.r1; const seen = new Set(); const keep = [];
    for (let r = start; r <= g.r2; r++) { const k = []; for (let c = g.c1; c <= g.c2; c++) k.push(String(this.value(s, r, c) ?? '')); const id = k.join('\u0001'); if (!seen.has(id)) { seen.add(id); keep.push(r); } }
    const removed = g.r2 - start + 1 - keep.length;
    if (!removed) return 0;
    this.begin('Remove duplicates');
    const rows = keep.map((r) => Array.from({ length: g.c2 - g.c1 + 1 }, (_, j) => s.get(r, g.c1 + j)));
    for (let r = start; r <= g.r2; r++) { const row = rows[r - start]; for (let c = g.c1; c <= g.c2; c++) this.setCell(s, r, c, row ? (row[c - g.c1] ? { ...row[c - g.c1] } : { v: null, f: undefined, s: null }) : { v: null, f: undefined, s: null }); }
    this.commit();
    return removed;
  }
  /** The used data region around a cell (for Ctrl+A, charts, sorting, "format as table"). */
  region(s, r, c) {
    const filled = (rr, cc) => { const cell = s.get(rr, cc); return cell && (cell.f || (cell.v !== null && cell.v !== '')); };
    let g = { r1: r, c1: c, r2: r, c2: c }; let grew = true;
    while (grew) {
      grew = false;
      const tryEdge = (cond, fn) => { if (cond) { fn(); grew = true; } };
      tryEdge(g.r1 > 0 && [...Array(g.c2 - g.c1 + 3)].some((_, j) => filled(g.r1 - 1, g.c1 - 1 + j)), () => g.r1--);
      tryEdge([...Array(g.c2 - g.c1 + 3)].some((_, j) => filled(g.r2 + 1, g.c1 - 1 + j)), () => g.r2++);
      tryEdge(g.c1 > 0 && [...Array(g.r2 - g.r1 + 3)].some((_, i) => filled(g.r1 - 1 + i, g.c1 - 1)), () => g.c1--);
      tryEdge([...Array(g.r2 - g.r1 + 3)].some((_, i) => filled(g.r1 - 1 + i, g.c2 + 1)), () => g.c2++);
      if (g.r2 - g.r1 > 100000) break;
    }
    return g;
  }
  toJSON() { return { sheets: this.sheets.map((s) => s.toJSON()), active: this.active }; }
  loadJSON(j, keepHistory = false) { const old = this.sheets; this.sheets = (j.sheets || []).map((sj, i) => { const fresh = Sheet.fromJSON(sj); return old && old[i] ? Object.assign(old[i], fresh) : fresh; }); if (!this.sheets.length) this.sheets = [new Sheet('Sheet1')]; this.active = Math.min(j.active || 0, this.sheets.length - 1); if (!keepHistory) { this.undoStack = []; this.redoStack = []; } this.invalidate(); this.emit('load'); }
}

/** Fill a series the way Excel's fill handle does. src: the selected block; returns values for n more steps. */
export function fillSeries(values, n) {
  const nums = values.every((v) => typeof v === 'number');
  if (nums && values.length >= 2) { const step = (values[values.length - 1] - values[0]) / (values.length - 1); return Array.from({ length: n }, (_, i) => values[values.length - 1] + step * (i + 1)); }
  if (nums && values.length === 1) return Array.from({ length: n }, () => values[0]);
  const m = values.length && typeof values[values.length - 1] === 'string' ? values[values.length - 1].match(/^(.*?)(\d+)(\D*)$/) : null;
  if (m && values.every((v) => typeof v === 'string' && /\d+\D*$/.test(v))) { const base = +m[2]; const pad = m[2].length; return Array.from({ length: n }, (_, i) => m[1] + String(base + i + 1).padStart(pad, '0') + m[3]); }
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  for (const list of [MONTHS, DAYS, MONTHS.map((x) => x.slice(0, 3)), DAYS.map((x) => x.slice(0, 3))]) {
    const last = String(values[values.length - 1] ?? ''); const i = list.findIndex((x) => x.toLowerCase() === last.toLowerCase());
    if (i >= 0) return Array.from({ length: n }, (_, k) => list[(i + k + 1) % list.length]);
  }
  return Array.from({ length: n }, (_, i) => values[i % values.length]);
}
export { colToIdx, idxToCol, isErr };

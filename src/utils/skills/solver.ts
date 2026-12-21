/**
 * src/utils/skills/solver.ts - worked problems written out on the board, offline.
 *
 * Two kinds, each solved exactly and written ONE LINE PER STEP with the reason beside it,
 * the way a teacher works a problem on the board:
 *   - a linear equation in one variable:  2x + 3 = 11,  3(x - 2) = 2x + 5,  0.5y - 4 = 1
 *   - arithmetic:  12 * (3 + 4) - 6 / 2,  (8 - 3)^2
 * Anything else returns null and the model writes the working instead. Plain; never throws.
 */

type Item = Record<string, unknown>;
export interface ProblemSpec { title: string; steps: Array<{ say: string; items: Item[] }>; answer: string }

/* ------------------------------ tokens ------------------------------ */
type Tok = { t: 'num'; v: number } | { t: 'var'; v: string } | { t: 'op'; v: string };

function tokens(src: string): Tok[] | null {
    const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/−|–/g, '-').replace(/\s+/g, '');
    const out: Tok[] = [];
    for (let i = 0; i < s.length;) {
        const c = s[i];
        const num = /^\d+(\.\d+)?/.exec(s.slice(i));
        if (num) { out.push({ t: 'num', v: parseFloat(num[0]) }); i += num[0].length; continue; }
        if (/[a-z]/i.test(c)) { out.push({ t: 'var', v: c.toLowerCase() }); i++; continue; }
        if ('+-*/()^'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
        return null;
    }
    // Implicit multiplication: 2x, 3(…), )(, x(
    const full: Tok[] = [];
    for (const tk of out) {
        const prev = full[full.length - 1];
        const prevEnds = prev && (prev.t === 'num' || prev.t === 'var' || (prev.t === 'op' && prev.v === ')'));
        const starts = tk.t === 'num' || tk.t === 'var' || (tk.t === 'op' && tk.v === '(');
        if (prevEnds && starts && !(prev.t === 'num' && tk.t === 'num')) full.push({ t: 'op', v: '*' });
        full.push(tk);
    }
    return full;
}

/* -------------------- linear expressions: a*x + b -------------------- */
interface Lin { a: number; b: number }
function linParse(toks: Tok[], variable: string): Lin | null {
    let i = 0;
    const peek = () => toks[i];
    const eat = (v: string) => { if (peek()?.t === 'op' && (peek() as { v: string }).v === v) { i++; return true; } return false; };
    function primary(): Lin | null {
        const tk = peek();
        if (!tk) return null;
        if (tk.t === 'num') { i++; return { a: 0, b: tk.v }; }
        if (tk.t === 'var') { i++; return tk.v === variable ? { a: 1, b: 0 } : null; }
        if (eat('(')) { const e = expr(); if (!e || !eat(')')) return null; return e; }
        if (eat('-')) { const p = primary(); return p ? { a: -p.a, b: -p.b } : null; }
        if (eat('+')) return primary();
        return null;
    }
    function term(): Lin | null {
        let left = primary();
        while (left) {
            if (eat('*')) { const r = primary(); if (!r) return null; if (left.a && r.a) return null; left = { a: left.a * r.b + r.a * left.b, b: left.b * r.b }; }
            else if (eat('/')) { const r = primary(); if (!r || r.a || r.b === 0) return null; left = { a: left.a / r.b, b: left.b / r.b }; }
            else break;
        }
        return left;
    }
    function expr(): Lin | null {
        let left = term();
        while (left) {
            if (eat('+')) { const r = term(); if (!r) return null; left = { a: left.a + r.a, b: left.b + r.b }; }
            else if (eat('-')) { const r = term(); if (!r) return null; left = { a: left.a - r.a, b: left.b - r.b }; }
            else break;
        }
        return left;
    }
    const e = expr();
    return e && i === toks.length ? e : null;
}

const fmt = (n: number) => { const r = Math.round(n * 1e6) / 1e6; return Number.isInteger(r) ? String(r) : String(r); };
function linText(l: Lin, v: string): string {
    const parts: string[] = [];
    if (l.a) parts.push(l.a === 1 ? v : l.a === -1 ? `-${v}` : `${fmt(l.a)}${v}`);
    if (l.b || !parts.length) parts.push(parts.length ? (l.b < 0 ? `- ${fmt(-l.b)}` : `+ ${fmt(l.b)}`) : fmt(l.b));
    return parts.join(' ');
}

/** The equation in the text, if any: "solve 2x + 3 = 11" -> "2x + 3 = 11". */
function findEquation(text: string): string | null {
    const m = /([0-9a-z().\s+\-*/×÷−–^]+)=([0-9a-z().\s+\-*/×÷−–^]+)/i.exec(text.replace(/[?؟。]/g, ' '));
    if (!m) return null;
    const pick = (side: string, fromEnd: boolean) => {
        const words = side.trim().split(/\s+/);
        // Drop leading/trailing plain words ("solve", "find x if", "please").
        const keep = words.filter(w => !/^[a-z]{2,}$/i.test(w));
        return (fromEnd ? keep : keep).join(' ');
    };
    const l = pick(m[1], true), r = pick(m[2], false);
    return l && r ? `${l} = ${r}` : null;
}

/** Solve a linear equation, written as board steps. */
export function solveLinear(text: string): ProblemSpec | null {
    const eq = findEquation(text);
    if (!eq) return null;
    const [ls, rs] = eq.split('=');
    const lt = tokens(ls), rt = tokens(rs);
    if (!lt || !rt) return null;
    const vars = [...new Set([...lt, ...rt].filter(t => t.t === 'var').map(t => (t as { v: string }).v))];
    if (vars.length !== 1) return null;
    const v = vars[0];
    const L = linParse(lt, v), R = linParse(rt, v);
    if (!L || !R) return null;
    const a = L.a - R.a, b = R.b - L.b;
    if (a === 0) return null;
    const x = b / a;
    const lines: Array<{ text: string; why: string }> = [
        { text: `${ls.trim()} = ${rs.trim()}`, why: 'Write the equation.' },
    ];
    const simplified = `${linText(L, v)} = ${linText(R, v)}`;
    if (simplified.replace(/\s/g, '') !== eq.replace(/\s/g, '')) lines.push({ text: simplified, why: 'Expand the brackets and collect like terms on each side.' });
    if (R.a) lines.push({ text: `${linText({ a: L.a - R.a, b: L.b }, v)} = ${fmt(R.b)}`, why: `Subtract ${fmt(R.a)}${v} from both sides so ${v} is only on the left.` });
    if (L.b) lines.push({ text: `${linText({ a, b: 0 }, v)} = ${fmt(b)}`, why: `${L.b > 0 ? 'Subtract' : 'Add'} ${fmt(Math.abs(L.b))} ${L.b > 0 ? 'from' : 'to'} both sides.` });
    if (a !== 1) lines.push({ text: `${v} = ${fmt(b)} / ${fmt(a)}`, why: `Divide both sides by ${fmt(a)}.` });
    lines.push({ text: `${v} = ${fmt(x)}`, why: `So ${v} equals ${fmt(x)}.` });
    const check = `${fmt(L.a * x + L.b)} = ${fmt(R.a * x + R.b)}  ✓`;
    return board(`Solving ${eq}`, lines, `Check: put ${v} = ${fmt(x)} back in -> ${check}`, `${v} = ${fmt(x)}`);
}

/* ------------------------------ arithmetic ------------------------------ */
function evalTokens(toks: Tok[]): number | null {
    let i = 0;
    const peek = () => toks[i];
    const eat = (v: string) => { if (peek()?.t === 'op' && (peek() as { v: string }).v === v) { i++; return true; } return false; };
    function primary(): number | null {
        const tk = peek();
        if (!tk) return null;
        if (tk.t === 'num') { i++; return tk.v; }
        if (eat('(')) { const e = expr(); if (e === null || !eat(')')) return null; return e; }
        if (eat('-')) { const p = power(); return p === null ? null : -p; }
        return null;
    }
    function power(): number | null { const b = primary(); if (b === null) return null; if (eat('^')) { const e = power(); return e === null ? null : Math.pow(b, e); } return b; }
    function term(): number | null {
        let l = power();
        while (l !== null) { if (eat('*')) { const r = power(); if (r === null) return null; l *= r; } else if (eat('/')) { const r = power(); if (!r) return null; l /= r; } else break; }
        return l;
    }
    function expr(): number | null {
        let l = term();
        while (l !== null) { if (eat('+')) { const r = term(); if (r === null) return null; l += r; } else if (eat('-')) { const r = term(); if (r === null) return null; l -= r; } else break; }
        return l;
    }
    const v = expr();
    return v !== null && i === toks.length && Number.isFinite(v) ? v : null;
}

/** Work an arithmetic expression: innermost brackets first, then ^, then × ÷, then + −. */
export function solveArithmetic(text: string): ProblemSpec | null {
    const m = /(?:calculate|compute|evaluate|work out|what is|solve|احسب|计算)?\s*([0-9().\s+\-*/×÷−–^]{5,})/i.exec(text);
    if (!m) return null;
    // Only a REQUEST to calculate: a cue word, or a message that is mostly the expression.
    // A date (2026-12-21) or a phone number inside a sentence is not a sum to work out.
    const cue = /(calculate|compute|evaluate|work out|what is|solve|how much is|احسب|كم يساوي|计算|等于多少)/i.test(text);
    if (!cue && m[1].replace(/\s/g, '').length < text.replace(/\s/g, '').length * 0.7) return null;
    let expr = m[1].trim().replace(/×/g, '*').replace(/÷/g, '/').replace(/−|–/g, '-');
    if (!/[+\-*/^]/.test(expr.replace(/^-/, '')) || !/\d/.test(expr)) return null;
    const first = tokens(expr);
    if (!first || first.some(t => t.t === 'var') || evalTokens(first) === null) return null;
    const lines: Array<{ text: string; why: string }> = [{ text: pretty(expr), why: 'Write the expression.' }];
    for (let guard = 0; guard < 12; guard++) {
        const inner = /\(([^()]+)\)/.exec(expr);
        let next: string | null = null, why = '';
        if (inner) {
            const v = evalTokens(tokens(inner[1]) || []);
            if (v === null) return null;
            next = expr.replace(inner[0], fmt(v)); why = `Brackets first: ${pretty(inner[1])} = ${fmt(v)}.`;
        } else {
            const pw = /(-?\d+(?:\.\d+)?)\^(-?\d+(?:\.\d+)?)/.exec(expr);
            const md = /(-?\d+(?:\.\d+)?)\s*([*/])\s*(-?\d+(?:\.\d+)?)/.exec(expr);
            const as = /(-?\d+(?:\.\d+)?)\s*([+-])\s*(\d+(?:\.\d+)?)/.exec(expr);
            const hit = pw ? { m: pw, v: Math.pow(+pw[1], +pw[2]), w: 'Powers next' }
                : md ? { m: md, v: md[2] === '*' ? +md[1] * +md[3] : +md[1] / +md[3], w: md[2] === '*' ? 'Multiply' : 'Divide' }
                : as ? { m: as, v: as[2] === '+' ? +as[1] + +as[3] : +as[1] - +as[3], w: as[2] === '+' ? 'Add' : 'Subtract' } : null;
            if (!hit) break;
            next = expr.replace(hit.m[0], fmt(hit.v)); why = `${hit.w}: ${pretty(hit.m[0])} = ${fmt(hit.v)}.`;
        }
        if (next === null || next === expr) break;
        expr = next;
        lines.push({ text: pretty(expr), why });
        if (/^-?\d+(\.\d+)?$/.test(expr.trim())) break;
    }
    const value = evalTokens(tokens(m[1].replace(/×/g, '*').replace(/÷/g, '/')) || []);
    if (value === null) return null;
    return board(`Working out ${pretty(m[1].trim())}`, lines, 'Order of operations: brackets, powers, × and ÷, then + and −.', fmt(value));
}

const pretty = (s: string) => s.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/\s+/g, ' ').replace(/\(\s/g, '(').replace(/\s\)/g, ')').trim();

/** Lay the working out on the board: one hand-written line per step, the reason beside it. */
function board(title: string, lines: Array<{ text: string; why: string }>, note: string, answer: string): ProblemSpec {
    const steps: ProblemSpec['steps'] = [{ say: lines[0].why + ' ' + lines[0].text, items: [{ shape: 'title', label: title, x: 0, y: 30, color: 'blue' }] }];
    const gap = Math.min(96, Math.floor(600 / Math.max(1, lines.length)));
    lines.forEach((ln, i) => {
        const y = 140 + i * gap;
        const last = i === lines.length - 1;
        steps.push({ say: ln.why, items: [
            // The answer's box FIRST, so the answer is written on top of it rather than hidden under it.
            ...(last ? [{ shape: 'box', x: 120, y: y - 12, w: 520, h: gap - 8, color: 'green' }] : []),
            { shape: 'formula', label: ln.text, x: 140, y, w: 760, size: Math.min(44, gap - 30), color: last ? 'green' : i === 0 ? 'blue' : 'purple' },
            { shape: 'text', label: ln.why, x: 940, y: y + 10, w: 620, size: 22, color: 'grey' },
        ] });
    });
    steps.push({ say: note, items: [{ shape: 'note', label: note, x: 140, y: Math.min(780, 160 + lines.length * gap), w: 900, h: 90, color: 'orange' }] });
    return { title, steps, answer };
}

/** A worked problem for this text, if the solver can do it. */
export function solveProblem(text: string): ProblemSpec | null {
    try { return solveLinear(text) || solveArithmetic(text); } catch { return null; }
}

/**
 * WHEN each thing in a scene appears: the voice decides, never a clock.
 *
 * A scene is drawn from one number, `k` = how much of its sentence has been SPOKEN
 * (useReader.progress, or the reading time when the voice is off). Everything that
 * enters the picture has a MARK: the point in the sentence where it is named. So an
 * item is written while its own words are heard, the last one finishes with the last
 * word, and nothing on screen is left without narration.
 *
 * Plain module, checked by `npm run check:lessoncontent`.
 */
export const clamp = (v: number) => Math.max(0, Math.min(1, v));
export const smooth = (t: number) => { const u = clamp(t); return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; };

const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0e00-\u0e7f]/g;
/** Roughly how long a sentence takes to say. Only used when nobody is speaking it. */
export function spokenSeconds(s: string): number {
    const wide = (s.match(CJK) || []).length;
    return Math.max(3.2, wide / 4.5 + (s.length - wide) / 14 + 0.7);
}

/** One spoken sentence built from its pieces, and where each piece starts in it (0..1). */
export function compose(pieces: string[], join = ' '): { caption: string; marks: number[] } {
    let caption = ''; const at: number[] = [];
    for (const p of pieces) { if (caption) caption += join; at.push(caption.length); caption += p; }
    return { caption, marks: at.map((n) => n / Math.max(1, caption.length)) };
}

/** Where each label is said, in the order of the labels. Every place a label (or a word of it,
 *  in any ending) occurs is a candidate and the best increasing choice wins, so one common word
 *  that comes back later cannot push all the labels after it to the end. A label that is never
 *  said is placed evenly between its neighbours. */
export function marksIn(caption: string, labels: string[]): number[] {
    const low = caption.toLowerCase(), n = labels.length;
    const starts: number[] = []; { const re = /[\p{L}\p{N}]+/gu; let m: RegExpExecArray | null; while ((m = re.exec(low))) starts.push(m.index); }
    const options = labels.map((l) => {
        const whole = l.toLowerCase().trim(), at = new Map<number, number>();
        if (whole) for (let i = low.indexOf(whole); i >= 0; i = low.indexOf(whole, i + 1)) at.set(i, 4 + whole.length / 20);
        const words = whole.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3);
        for (const w of words) { const stem = w.length > 6 ? w.slice(0, w.length - 2) : w.length > 4 ? w.slice(0, w.length - 1) : w; for (const s of starts) if (low.startsWith(stem, s)) at.set(s, Math.max(at.get(s) || 0, 1 + w.length / 20)); }
        return [...at].sort((a, b) => a[0] - b[0]);
    });
    // best[i][j]: labels up to i, the last said one at option j
    type Cell = { sum: number; prev: Cell | null; i: number; at: number };
    let cells: Cell[] = [];
    options.forEach((list, i) => {
        const fresh = list.map(([at, score]) => {
            let best: Cell | null = null;
            for (const c of cells) if (c.at < at && (!best || c.sum > best.sum)) best = c;
            return { sum: score - at / Math.max(1, low.length) / 10 + (best?.sum || 0), prev: best, i, at };
        });
        cells = cells.concat(fresh);
    });
    const out: number[] = labels.map(() => -1);
    for (let c: Cell | null = cells.reduce<Cell | null>((a, b) => (!a || b.sum > a.sum ? b : a), null); c; c = c.prev) out[c.i] = c.at / Math.max(1, low.length);
    for (let i = 0; i < n; i += 1) {
        if (out[i]! >= 0) continue;
        let j = i; while (j < n && out[j]! < 0) j += 1;
        const a = i ? out[i - 1]! : 0, b = j < n ? out[j]! : 0.9, first = i === 0 ? 0 : 1;
        for (let m = i; m < j; m += 1) out[m] = a + ((b - a) * (m - i + first)) / (j - i + first);
        i = j - 1;
    }
    return out;
}

/** Where each thing is first named, in any order; one that is not named comes in early, in turn. */
export function whenNamed(caption: string, names: string[]): number[] {
    const low = caption.toLowerCase();
    return names.map((n, i) => {
        const at = [n.toLowerCase(), ...n.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2)].map((w) => low.indexOf(w)).find((x) => x >= 0);
        return Math.min(0.85, at === undefined ? (i / Math.max(1, names.length)) * 0.5 : at / Math.max(1, low.length));
    });
}

/** 0..1 progress of item `i`: from its own mark until the next one (or the last word). */
export function during(k: number, marks: number[], i: number): number {
    const a = marks[i] ?? 0, b = marks[i + 1] ?? 1;
    return clamp((k - a) / Math.max(0.001, b - a));
}
/** How far item `i` has entered: quick, at the moment it is named. */
export function enter(k: number, marks: number[], i: number, span = 0.035): number {
    return smooth((k - (marks[i] ?? 0) + 0.008) / span);
}
/** How visible item `i` is: full while it is spoken, faint once the voice is on another one, and
 *  full again when the sentence is over and nothing is being said. */
export function focus(k: number, marks: number[], i: number): number {
    return k >= 1 || i >= current(k, marks) ? 1 : 1 - 0.7 * enter(k, marks, i + 1);
}
/** The item being spoken now. */
export function current(k: number, marks: number[]): number {
    let at = 0; marks.forEach((m, i) => { if (k >= m) at = i; }); return at;
}

/** Turns the voice's position into the `k` of a drawing whose n items come at i/n of `span`. */
export function warp(k: number, marks: number[], span: number): number {
    const n = marks.length;
    if (!n) return k;
    const i = current(k, marks);
    if (k < marks[0]!) return 0;
    const inside = during(k, marks, i);
    if (i === n - 1) return span * ((n - 1) / n) + inside * (1 - span * ((n - 1) / n));
    return (span * (i + inside)) / n;
}

/** Long text as sentences that are comfortable to hear: nothing is cut off, it is divided. */
export function portions(sentences: string[], max = 230): string[] {
    const out: string[] = []; let cur = '';
    const push = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
    for (const s of sentences) {
        if (s.length > max) {
            push();
            let rest = s;
            while (rest.length > max) {
                const head = rest.slice(0, max);
                let at = Math.max(head.lastIndexOf(', '), head.lastIndexOf('; '), head.lastIndexOf(': '), head.lastIndexOf('、'), head.lastIndexOf('，'), head.lastIndexOf('، '));
                if (at < max * 0.35) at = head.lastIndexOf(' ');
                if (at < max * 0.35) at = max - 1;
                out.push(rest.slice(0, at + 1).trim()); rest = rest.slice(at + 1).trim();
            }
            cur = rest; continue;
        }
        if (cur && cur.length + s.length + 1 > max) push();
        cur = cur ? `${cur} ${s}` : s;
    }
    push();
    return out;
}

/** A sentence as the short phrases a slide shows: divided where a speaker breathes. */
export function phrases(s: string, max = 58): string[] {
    // no lookbehind here: it is a parse error on Safari before 16.4
    const raw = s.replace(/([,;:.!?])(\s+)|([،؛，、；：。！？؟])/g, (m) => `${m.trim()}\u0001`)
        .replace(/\s+(?=(?:because|so that|which|when|while|before|after|then|instead|without|unless|until|but)\s)/gi, '\u0001')
        .split('\u0001').map((x) => x.trim()).filter(Boolean);
    const out: string[] = [];
    for (const p of raw) {
        const last = out[out.length - 1];
        if (last && (last.length < 14 || p.length < 14) && last.length + p.length < max) { out[out.length - 1] = `${last} ${p}`; continue; }
        out.push(p);
    }
    // still too long for one line of a slide: halve it at a space
    return out.flatMap((p) => { const r: string[] = []; let q = p; while (q.length > max * 1.7) { const at = q.lastIndexOf(' ', Math.floor(max * 1.3)); if (at < max * 0.5) break; r.push(q.slice(0, at)); q = q.slice(at + 1); } r.push(q); return r; });
}

/** The exact place of consecutive pieces of a sentence (phrases() of it). */
export function placed(caption: string, parts: string[]): number[] {
    let from = 0;
    return parts.map((p) => { const at = caption.indexOf(p.slice(0, 12), from); if (at >= 0) from = at + 1; return (at >= 0 ? at : from) / Math.max(1, caption.length); });
}

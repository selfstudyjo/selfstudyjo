/**
 * WHERE THE VOICE IS IN ITS TEXT, and where to start it again.
 *
 * Everything here speaks one unit: a character position in the passage that is read.
 * Three sources give it, each as exact as the engine allows:
 *
 *   - a server clip: the audio clock, laid on the text at its PAUSES. A clip is silent
 *     where the text has a full stop or a comma, so each silence found in the samples pins
 *     one place in the sentence (`timeline`). Spreading the letters evenly over the clip,
 *     as before, put an item up to two seconds away from its own words.
 *   - a device voice that reports its words: the word it reported.
 *   - a device voice that reports nothing (Chrome's Google voices): it is given one sentence
 *     at a time (`spokenPieces`), so every sentence start is a real event, and between two of
 *     them the position follows the weight of the letters (`weigh`).
 *
 * Plain module, checked by `npm run check:lessoncontent`.
 */
const WIDE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const FULL = '.!?。！？؟।';
const HALF = ',;:،؛，、；：';

/** Is there a pause after the character at `i`? 2 a full stop, 1 a comma, 0 no. */
function pauseAt(text: string, i: number): 0 | 1 | 2 {
    const c = text[i]!, next = text[i + 1];
    const kind = FULL.includes(c) ? 2 : HALF.includes(c) ? 1 : 0;
    if (!kind || next === undefined) return 0;
    if (c === '.' && /(?:^|[\s(])(?:\p{L}|e\.g|i\.e|etc|vs|mr|mrs|dr|no|fig)$/iu.test(text.slice(Math.max(0, i - 5), i))) return 0;
    // "3.5", "main.py" and "10:30" are read straight through
    return /\s/.test(next) || /[。！？，、；：]/.test(c) ? kind : 0;
}

/** How long each character takes to say, added up: [0, w(0), w(0)+w(1), ...]. */
export function weigh(text: string): number[] {
    const out = [0];
    let sum = 0;
    for (let i = 0; i < text.length; i += 1) {
        const c = text[i]!, p = pauseAt(text, i);
        sum += p === 2 ? 7 : p === 1 ? 4 : /\s/.test(c) ? 0.6 : WIDE.test(c) ? 3 : /\d/.test(c) ? 2.6 : /[\p{Lu}]/u.test(c) && /[\p{Lu}]/u.test(text[i + 1] || text[i - 1] || '') ? 2.6 : /[\p{L}\p{M}]/u.test(c) ? 1 : 0.8;
        out.push(sum);
    }
    return out;
}

/** The character at weight `w` of a weighed text (fractional). */
export function atWeight(weights: number[], w: number): number {
    const n = weights.length - 1;
    if (w <= 0) return 0;
    if (w >= weights[n]!) return n;
    let a = 0, b = n;
    while (b - a > 1) { const m = (a + b) >> 1; if (weights[m]! <= w) a = m; else b = m; }
    return a + (w - weights[a]!) / Math.max(1e-6, weights[b]! - weights[a]!);
}

/** The start of the word that holds position `at`: a voice cannot begin inside a word. */
export function wordStart(text: string, at: number): number {
    let i = Math.max(0, Math.min(text.length, Math.floor(at)));
    if (i >= text.length) return text.length;
    if (WIDE.test(text[i]!)) return i;
    while (i > 0 && !/\s/.test(text[i - 1]!) && !WIDE.test(text[i - 1]!)) i -= 1;
    return i;
}
/** The end of the word that starts at or holds `at`. */
export function wordEnd(text: string, at: number): number {
    let i = Math.max(0, Math.floor(at));
    if (WIDE.test(text[i] || '')) return i + 1;
    while (i < text.length && !/\s/.test(text[i]!)) i += 1;
    return i;
}

/** A passage as its sentences, from character `from`: each is spoken by itself, so its start is known. */
export function spokenPieces(text: string, from = 0): Array<{ at: number; text: string }> {
    const out: Array<{ at: number; text: string }> = [];
    let a = from;
    const push = (b: number) => { const s = text.slice(a, b), lead = s.length - s.trimStart().length; if (/[\p{L}\p{N}]/u.test(s)) out.push({ at: a + lead, text: s.trim() }); a = b; };
    for (let i = from; i < text.length; i += 1) if (pauseAt(text, i) === 2 && i + 1 - a >= 12) push(i + 1);
    push(text.length);
    return out;
}

/* ---------------------------------------------------------------- *
 * A clip and its text
 * ---------------------------------------------------------------- */
/** The silent places of a clip as fractions of it; `first` and `last` are where the voice starts and stops. */
export interface Quiet { first: number; last: number; gaps: Array<{ from: number; to: number }> }

export function quietPlaces(samples: ArrayLike<number>, sampleRate: number): Quiet {
    const step = Math.max(1, Math.round(sampleRate * 0.01)), n = Math.floor(samples.length / step);
    const loud = new Float32Array(n);
    let top = 0;
    for (let i = 0; i < n; i += 1) {
        let s = 0;
        for (let j = i * step; j < (i + 1) * step; j += 2) { const v = samples[j]!; s += v * v; }
        loud[i] = Math.sqrt((2 * s) / step); if (loud[i]! > top) top = loud[i]!;
    }
    const floor = top * 0.045;
    let a = 0, b = n - 1;
    while (a < n && loud[a]! <= floor) a += 1;
    while (b > a && loud[b]! <= floor) b -= 1;
    if (a >= b) return { first: 0, last: 1, gaps: [] };
    const gaps: Quiet['gaps'] = [];
    for (let i = a; i <= b; i += 1) {
        if (loud[i]! > floor) continue;
        let j = i; while (j <= b && loud[j]! <= floor) j += 1;
        if (j - i >= 9) gaps.push({ from: i / n, to: j / n });      // 90 ms: shorter ones are inside a word
        i = j;
    }
    return { first: a / n, last: (b + 1) / n, gaps };
}

export interface Timeline { toChar(time: number): number; toTime(char: number): number }

/** Lays a clip on its text: silences on punctuation, in order, each where it best fits. */
export function timeline(text: string, quiet: Quiet): Timeline {
    const w = weigh(text), all = Math.max(1e-6, w[text.length]!), span = Math.max(1e-6, quiet.last - quiet.first);
    const breaks: Array<{ at: number; next: number; kind: number }> = [];
    for (let i = 0; i < text.length - 1; i += 1) { const kind = pauseAt(text, i); if (kind) { let next = i + 1; while (next < text.length && /\s/.test(text[next]!)) next += 1; breaks.push({ at: i + 1, next, kind }); } }
    const gaps = quiet.gaps, m = breaks.length, n = gaps.length;
    const want = (c: number) => quiet.first + (w[c]! / all) * span;
    // the cheapest pairing in order: a pause may be missing, and a voice may stop where nothing is written
    const cost = Array.from({ length: m + 1 }, () => new Float64Array(n + 1)), from = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1));
    for (let i = 0; i <= m; i += 1) for (let j = 0; j <= n; j += 1) {
        if (!i && !j) continue;
        const skipB = i ? cost[i - 1]![j]! + (breaks[i - 1]!.kind === 2 ? 0.3 : 0.12) : Infinity;
        const skipG = j ? cost[i]![j - 1]! + Math.min(0.3, (gaps[j - 1]!.to - gaps[j - 1]!.from) * 5) : Infinity;
        const pair = i && j ? cost[i - 1]![j - 1]! + Math.abs(want(breaks[i - 1]!.next) - gaps[j - 1]!.to) : Infinity;
        const best = Math.min(skipB, skipG, pair);
        cost[i]![j] = best; from[i]![j] = best === pair ? 0 : best === skipB ? 1 : 2;
    }
    const pins: Array<{ c: number; t: number }> = [];
    for (let i = m, j = n; i > 0 || j > 0;) {
        const f = from[i]![j]!;
        if (f === 0) { i -= 1; j -= 1; pins.push({ c: breaks[i]!.next, t: gaps[j]!.to }, { c: breaks[i]!.at, t: gaps[j]!.from }); }
        else if (f === 1) i -= 1; else j -= 1;
    }
    pins.push({ c: 0, t: quiet.first }); pins.reverse(); pins.push({ c: text.length, t: quiet.last });
    const find = (key: 'c' | 't', v: number) => { let i = 0; while (i < pins.length - 2 && pins[i + 1]![key] <= v) i += 1; return [pins[i]!, pins[i + 1]!] as const; };
    return {
        toChar(time) {
            if (time <= quiet.first) return 0;
            if (time >= quiet.last) return text.length;
            const [a, b] = find('t', time), u = (time - a.t) / Math.max(1e-6, b.t - a.t);
            return Math.min(b.c, atWeight(w, w[a.c]! + (w[b.c]! - w[a.c]!) * u));
        },
        toTime(char) {
            if (char <= 0) return 0;
            const c = Math.min(text.length, char), [a, b] = find('c', c), i = Math.floor(c), here = w[i]! + (c - i) * ((w[i + 1] ?? w[i]!) - w[i]!);
            return a.t + (b.t - a.t) * Math.max(0, Math.min(1, (here - w[a.c]!) / Math.max(1e-6, w[b.c]! - w[a.c]!)));
        },
    };
}

/* ---------------------------------------------------------------- *
 * What is read and what is shown are not letter for letter the same
 * ---------------------------------------------------------------- */
/** Turns a position in the spoken text into one in the shown text (a quote or a dash is not read). */
export function follow(spoken: string, shown: string): (at: number) => number {
    if (spoken === shown) return (at) => at;
    const split = (s: string) => { const out: Array<{ w: string; at: number }> = []; const re = /[\p{L}\p{N}\p{M}]+/gu; let m: RegExpExecArray | null; while ((m = re.exec(s))) out.push({ w: m[0].toLowerCase(), at: m.index }); return out; };
    const a = split(spoken), b = split(shown), pins: Array<[number, number]> = [[0, 0]];
    for (let i = 0, j = 0; i < a.length && j < b.length;) {
        if (a[i]!.w === b[j]!.w) { pins.push([a[i]!.at, b[j]!.at]); i += 1; j += 1; continue; }
        let hop = 0;
        for (let d = 1; d < 8 && !hop; d += 1) { if (b[j + d]?.w === a[i]!.w) hop = d; else if (a[i + d]?.w === b[j]!.w) hop = -d; }
        if (hop > 0) j += hop; else if (hop < 0) i -= hop; else { i += 1; j += 1; }
    }
    pins.push([Math.max(spoken.length, pins[pins.length - 1]![0] + 1), shown.length]);
    return (at) => {
        let i = 0; while (i < pins.length - 2 && pins[i + 1]![0] <= at) i += 1;
        const [x, y] = pins[i]!, [x2, y2] = pins[i + 1]!;
        return Math.min(shown.length, y + (y2 - y) * Math.max(0, Math.min(1, (at - x) / Math.max(1, x2 - x))));
    };
}

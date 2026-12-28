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

/** Where each label is first said in a sentence. One that is never said is placed evenly
 *  between its neighbours, so the order is always the order on screen. */
export function marksIn(caption: string, labels: string[]): number[] {
    const low = caption.toLowerCase(), n = labels.length;
    const out: number[] = []; let from = 0;
    for (const l of labels) {
        const words = [l.toLowerCase().trim(), ...l.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3)];
        let at = -1;
        for (const w of words) { if (!w) continue; at = low.indexOf(w, from); if (at >= 0) break; }
        if (at >= 0) from = at + 1;
        out.push(at < 0 ? -1 : at / Math.max(1, low.length));
    }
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
export function enter(k: number, marks: number[], i: number, span = 0.07): number {
    return smooth((k - (marks[i] ?? 0) + 0.005) / span);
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

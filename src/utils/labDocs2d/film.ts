/**
 * LESSON FILMS: a storyboard an author writes inside a lesson, drawn and narrated.
 *
 * A lesson's write-up may carry one fence with the info string `animation`. Each
 * line is a scene: what to draw, then `||`, then the sentence that is spoken.
 *
 *     flow Customer > DeskMate > Claude || The email goes to our program first.
 *     gate Request ? Deny rule ? Hook ? Ask ? Run ! 2 || The hook stops this call.
 *
 * ExplainStory plays it: the caption IS the passage being read aloud, so picture
 * and voice cannot drift apart. The scenes are data, so a new lesson needs no new
 * code. Plain module; `npm run check:lessoncontent` parses and draws every kind.
 *
 *   chat    user: text ; claude: text ; tool: text       bubbles, one after another
 *   flow    A > B > C                                     boxes with a moving packet
 *   loop    A > B > C > D @ centre                        a cycle that keeps turning
 *   stack   System 10, History 60, Reply 10 / 100 @ name  a container that fills up
 *   tokens  The| cat| sat                                 pieces that appear in turn
 *   gate    Start ? Check ? Check ? End ! n               checks; stops at number n
 *   compare Title: a, b, c / Title: a, b                  two cards
 *   bars    Name 20, Name 10 @ unit                       bars that grow
 *   code    line ¦ line                                   an editor, typed in
 *   term    line ¦ line                                   a terminal, typed in
 *   tree    Root > leaf, leaf, leaf                       delegation, reports coming back
 *   events  a, b, c                                       a timeline with a play head
 *   points  a ; b ; c                                     a checklist
 *   big     401 @ Fix the key                             one large word and a note
 */
import { Gfx, W, H, ease, withAlpha, fit, type Frame } from './explainers';
import type { Story, StoryBeat } from './story';
import { current, during, enter, focus, marksIn, spokenSeconds, warp } from './timing';

export const FILM_KINDS = ['chat', 'flow', 'loop', 'stack', 'tokens', 'gate', 'compare', 'bars', 'code', 'term', 'tree', 'events', 'points', 'big'] as const;
export type FilmKind = typeof FILM_KINDS[number];
export interface FilmScene { kind: FilmKind; args: string; say: string }

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const part = (k: number, i: number, n: number, span = 0.8) => ease(clamp((k / span - i / n) * n));
const cut = (s: string, sep: string) => s.split(sep).map(x => x.trim()).filter(Boolean);
const MONO = 'ui-monospace, "Cascadia Code", Consolas, monospace';

export function parseFilm(text: string): FilmScene[] {
    const out: FilmScene[] = [];
    for (const raw of String(text || '').split('\n')) {
        const at = raw.indexOf('||');
        if (at < 0) continue;
        const left = raw.slice(0, at).trim();
        const say = raw.slice(at + 2).trim();
        const kind = left.split(/\s+/)[0] as FilmKind;
        if (!say || !FILM_KINDS.includes(kind)) continue;
        out.push({ kind, args: left.slice(kind.length).trim(), say });
    }
    return out;
}

/** Text broken into lines that fit `width` at `size` px. */
function wrap(g: Gfx, text: string, width: number, size: number, weight = 600, mono = false): string[] {
    g.ctx.font = `${weight} ${size}px ${mono ? MONO : 'system-ui, -apple-system, "Segoe UI", sans-serif'}`;
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (g.ctx.measureText(next).width > width && line) { lines.push(line); line = word; } else line = next;
    }
    if (line) lines.push(line);
    return lines;
}

function box(g: Gfx, label: string, x: number, y: number, w: number, h: number, color: string, on: number, size = 18) {
    g.shadow(on > 0.5);
    g.rr(x - w / 2, y - h / 2, w, h, 14);
    g.fillStroke(g.c.bg2, '', 0);                 // solid, so a line behind it never crosses the words
    g.fillStroke(on > 0.05 ? withAlpha(color, 0.12 + 0.2 * on) : g.c.body, on > 0.05 ? color : g.c.bodyEdge, 2 + on);
    g.shadow(false);
    const lines = wrap(g, label, w - 18, size, 700).slice(0, 3);
    lines.forEach((l, i) => g.text(fit(l, 26), x, y + (i - (lines.length - 1) / 2) * (size + 5), { size, weight: 700 }));
}
const hue = (g: Gfx, i: number) => [g.c.a1, g.c.a3, g.c.a2, g.c.good][i % 4]!;

/** `said(i)`: how far the i-th named thing has entered, for the kinds whose items are not in one row;
 *  `seen(i)`: how visible it still is - an item the voice has left is faint. */
type Draw = (g: Gfx, a: string, k: number, t: number, said?: (i: number) => number, seen?: (i: number) => number) => void;

/** Exported for the check: each kind draws without throwing. */
export const DRAW: Record<FilmKind, Draw> = {
    chat(g, a, k, t, _said, seen) {
        const rows = cut(a, ';').map(r => { const m = r.match(/^(\w+)\s*:\s*(.*)$/); return { who: (m?.[1] || 'user').toLowerCase(), text: m?.[2] || r }; }).slice(0, 5);
        // Fewer messages, larger words: a two-line chat must be readable on a phone.
        const fs = rows.length <= 2 ? 25 : rows.length === 3 ? 22 : 19, lh = fs + 7, room = 640;
        const isTool = (who: string) => who === 'tool' || who === 'code';
        const heights = rows.map(r => 22 + wrap(g, r.text, room - 44, fs, 600, isTool(r.who)).slice(0, 3).length * lh);
        let y = 80 + Math.max(0, (330 - heights.reduce((s, h) => s + h + 14, 0)) / 2);
        rows.forEach((r, i) => {
            const p = part(k, i, rows.length), mine = r.who === 'user', tool = isTool(r.who);
            const lines = wrap(g, r.text, room - 44, fs, 600, tool).slice(0, 3);
            const w = Math.min(room, Math.max(...lines.map(l => { g.ctx.font = `600 ${fs}px ${tool ? MONO : 'system-ui'}`; return g.ctx.measureText(l).width; })) + 44);
            const x = mine ? W - 90 - w : 90;
            g.alpha(p * (seen?.(i) ?? 1), () => {
                g.rr(x, y + (1 - p) * 16, w, heights[i]!, 14);
                g.fillStroke(tool ? g.c.screen : withAlpha(mine ? g.c.a1 : g.c.a3, 0.2), tool ? g.c.bodyEdge : mine ? g.c.a1 : g.c.a3, 1.8);
                lines.forEach((l, j) => g.text(l, x + 20, y + 11 + lh / 2 + j * lh, { size: fs, align: 'left', mono: tool, color: tool ? '#e2e8f0' : undefined }));
                g.text(r.who === 'user' ? 'User' : r.who === 'claude' ? 'Claude' : r.who === 'code' ? 'Your code' : 'Tool', mine ? W - 54 : 52, y + 20, { size: 13, weight: 800, color: g.c.soft });
            });
            if (p > 0.2 && p < 1) g.glow(x + w / 2, y + heights[i]! / 2, 60 + 6 * Math.sin(t * 5), mine ? g.c.a1 : g.c.a3, 0.25);
            y += heights[i]! + 14;
        });
    },
    flow(g, a, k, t) {
        const n = cut(a, '>').slice(0, 7), gap = (W - 60) / n.length, w = Math.min(190, gap - 30), y = 230;
        const at = clamp(k / 0.85) * (n.length - 1);
        n.forEach((label, i) => {
            const x = 30 + gap * (i + 0.5), on = clamp(1 - Math.abs(at - i)) || 0;
            if (i) g.arrow(x - gap + w / 2 + 4, y, x - w / 2 - 6, y, i <= at + 0.01 ? hue(g, i) : g.c.line, 1, i <= at + 1 ? t : undefined, 3);
            box(g, label, x, y, w, 96, hue(g, i), i <= at + 0.3 ? 0.4 + 0.6 * on : 0, n.length > 4 ? 16 : 19);
        });
        const px = 30 + gap * (at + 0.5);
        g.glow(px, y + 74, 26, g.c.a1, 0.8);
        g.ctx.fillStyle = g.c.a1; g.ctx.beginPath(); g.ctx.arc(px, y + 74, 9, 0, 7); g.ctx.fill();
    },
    loop(g, a, k) {
        const [ring, centre] = [a.split('@')[0]!, a.split('@')[1]?.trim() || ''];
        const n = cut(ring, '>').slice(0, 6), R = 138, cx = W / 2, cy = 236;
        const at = (k * n.length) % n.length;      // it stands on a step while that step is explained
        g.ctx.strokeStyle = g.c.line; g.ctx.lineWidth = 4; g.ctx.beginPath(); g.ctx.ellipse(cx, cy, R * 2.1, R, 0, 0, 7); g.ctx.stroke();
        const pos = (i: number) => { const u = (i / n.length) * Math.PI * 2 - Math.PI / 2; return [cx + Math.cos(u) * R * 2.1, cy + Math.sin(u) * R] as const; };
        for (let j = 0; j < 14; j += 1) { const [x, y] = pos(at - j * 0.05); g.ctx.globalAlpha = 1 - j / 14; g.ctx.fillStyle = g.c.a2; g.ctx.beginPath(); g.ctx.arc(x, y, 10 - j * 0.5, 0, 7); g.ctx.fill(); }
        g.ctx.globalAlpha = 1;
        n.forEach((label, i) => { const [x, y] = pos(i); const d = Math.min(Math.abs(at - i), n.length - Math.abs(at - i)); box(g, label, x, y, 178, 62, hue(g, i), 0.25 + 0.75 * clamp(1 - d), 17); });
        if (centre) wrap(g, centre, 300, 20).slice(0, 3).forEach((l, i, all) => g.text(l, cx, cy + (i - (all.length - 1) / 2) * 26, { size: 20, weight: 800, color: g.c.soft }));
    },
    stack(g, a, k) {
        const [body, name] = [a.split('@')[0]!, a.split('@')[1]?.trim() || ''];
        const [items, cap] = [body.split('/')[0]!, Number(body.split('/')[1]) || 100];
        const rows = cut(items, ',').map(r => { const m = r.match(/^(.*?)\s+([\d.]+)$/); return { label: m?.[1] || r, v: Number(m?.[2]) || 10 }; }).slice(0, 7);
        const x0 = 70, w = W - 140, y = 200, h = 92;
        g.text(name, W / 2, 110, { size: 22, weight: 800 });
        g.rr(x0 - 6, y - 6, w + 12, h + 12, 16); g.fillStroke(g.c.body, g.c.bodyEdge, 3);
        let used = 0;
        rows.forEach((r, i) => {
            const p = part(k, i, rows.length), full = (r.v / cap) * w, seg = full * p, x = x0 + (used / cap) * w;
            const over = used + r.v > cap;
            g.rr(x, y, Math.max(0, Math.min(seg, x0 + w + 40 - x)), h, 8); g.fillStroke(withAlpha(over ? g.c.bad : hue(g, i), 0.75), '', 0);
            if (p > 0.4) {
                const up = i % 2 === 0, ly = up ? y - 32 : y + h + 34;
                g.line(x + full / 2, up ? y - 18 : y + h + 4, x + full / 2, up ? y : y + h + 18, g.c.soft, 2);
                g.text(fit(r.label, 22), Math.min(W - 90, Math.max(90, x + full / 2)), ly, { size: 16, weight: 700, color: over ? g.c.bad : undefined });
            }
            used += r.v;
        });
        const pct = Math.round(Math.min(1.2, rows.reduce((s, r, i) => s + r.v * part(k, i, rows.length), 0) / cap) * 100);
        if (rows.reduce((s, r) => s + r.v, 0) !== cap) g.text(`${pct}% used`, W / 2, 380, { size: 24, weight: 800, color: pct > 100 ? g.c.bad : g.c.good });
    },
    tokens(g, a, k, t) {
        const n = a.split('|').filter(x => x !== '').slice(0, 24);
        const shown = Math.ceil(clamp(k / 0.8) * n.length);
        g.ctx.font = '700 26px system-ui';
        const widths = n.map(x => Math.max(30, g.ctx.measureText(x.trim() || '_').width + 26));
        const rows: number[][] = [[]]; let sum = 0;
        widths.forEach((w, i) => { if (sum + w > W - 140) { rows.push([]); sum = 0; } rows[rows.length - 1]!.push(i); sum += w + 8; });
        rows.forEach((row, r) => {
            let x = W / 2 - row.reduce((s, i) => s + widths[i]! + 8, 0) / 2; const y = 230 + (r - (rows.length - 1) / 2) * 74;
            for (const i of row) {
                if (i < shown) {
                    const last = i === shown - 1;
                    g.rr(x, y - 26, widths[i]!, 52, 10); g.fillStroke(withAlpha(hue(g, i), last ? 0.5 : 0.22), hue(g, i), last ? 3 : 1.5);
                    g.text(n[i]!.trim(), x + widths[i]! / 2, y, { size: 26, weight: 700 });
                } else if (i === shown) { g.alpha(0.4 + 0.4 * Math.sin(t * 6), () => { g.rr(x, y - 26, widths[i]!, 52, 10); g.fillStroke('transparent', g.c.soft, 2); }); }
                x += widths[i]! + 8;
            }
        });
        g.text(`${shown} token${shown === 1 ? '' : 's'}`, W / 2, 380, { size: 20, weight: 700, color: g.c.soft });
    },
    gate(g, a, k, t) {
        const [body, stop] = [a.split('!')[0]!, Number(a.split('!')[1]) || 0];
        const n = cut(body, '?').slice(0, 6), gap = (W - 50) / n.length, y = 236;
        const end = stop ? Math.min(stop, n.length - 1) : n.length - 1, at = clamp(k / 0.8) * end;
        n.forEach((label, i) => {
            const x = 25 + gap * (i + 0.5), edge = i === 0 || i === n.length - 1, passed = at >= i - 0.02, bad = stop === i && passed;
            if (i) g.arrow(x - gap + 58, y, x - 62, y, passed && !bad ? g.c.good : g.c.line, 1, passed ? t : undefined, 3);
            if (edge) box(g, label, x, y, Math.min(150, gap - 24), 74, bad ? g.c.bad : i ? g.c.good : g.c.a1, passed ? 1 : 0, 17);
            else {
                const c = bad ? g.c.bad : passed ? g.c.good : g.c.bodyEdge;
                g.ctx.beginPath(); g.ctx.moveTo(x, y - 62); g.ctx.lineTo(x + 58, y); g.ctx.lineTo(x, y + 62); g.ctx.lineTo(x - 58, y); g.ctx.closePath();
                g.fillStroke(withAlpha(passed ? c : g.c.body, passed ? 0.25 : 1), c, 3);
                g.text(bad ? '✕' : passed ? '✓' : '?', x, y, { size: 30, weight: 800, color: passed ? c : g.c.soft });
                wrap(g, label, gap - 10, 16, 700).slice(0, 2).forEach((l, j) => g.text(l, x, y + 86 + j * 21, { size: 16, weight: 700, color: bad ? g.c.bad : undefined }));
            }
        });
        const px = 25 + gap * (at + 0.5);
        g.glow(px, y - 88, 26, stop && at >= end - 0.02 ? g.c.bad : g.c.a1, 0.8);
        g.ctx.fillStyle = stop && at >= end - 0.02 ? g.c.bad : g.c.a1; g.ctx.beginPath(); g.ctx.arc(px, y - 88, 10, 0, 7); g.ctx.fill();
    },
    compare(g, a, k, _t, said, seen) {
        let item = 0;
        const cards = cut(a, '/').slice(0, 3).map(c => ({ title: c.split(':')[0]!.trim(), rows: cut(c.slice(c.indexOf(':') + 1), ',').slice(0, 5) }));
        const w = (W - 80 - 24 * (cards.length - 1)) / cards.length;
        const most = Math.max(...cards.map(c => c.rows.length)), fs = (most <= 2 ? 25 : most === 3 ? 23 : 20) - (cards.length > 2 ? 3 : 0);
        const step = Math.min(84, 246 / most), top = 148 + step / 2 + (246 - most * step) / 2;
        cards.forEach((c, i) => {
            const own = item; item += 1 + c.rows.length;
            const p = said ? said(own) : part(k, i, cards.length, 0.6), x = 40 + i * (w + 24), col = hue(g, i);
            g.alpha(p, () => {
                g.rr(x, 84 + (1 - p) * 20, w, 320, 16); g.fillStroke(withAlpha(col, 0.1), col, 2.5);
                g.rr(x, 84 + (1 - p) * 20, w, 54, 16); g.fillStroke(withAlpha(col, 0.35), '', 0);
                g.text(fit(c.title, 26), x + w / 2, 112 + (1 - p) * 20, { size: 21, weight: 800 });
            });
            c.rows.forEach((r, j) => {
                const q = said ? said(own + 1 + j) : clamp((k - 0.15 - (i * c.rows.length + j) * (0.6 / (cards.length * 5))) * 9);
                g.alpha(q * (seen?.(own + 1 + j) ?? 1), () => { g.ctx.fillStyle = col; g.ctx.beginPath(); g.ctx.arc(x + 24, top + j * step, 6, 0, 7); g.ctx.fill();
                    wrap(g, r, w - 62, fs).slice(0, most <= 2 ? 3 : 2).forEach((l, m, all) => g.text(l, x + 42, top + j * step + (m - (all.length - 1) / 2) * (fs + 3), { size: fs, align: 'left' })); });
            });
        });
    },
    bars(g, a, k) {
        const [body, unit] = [a.split('@')[0]!, a.split('@')[1]?.trim() || ''];
        const rows = cut(body, ',').map(r => { const m = r.match(/^(.*?)\s+([\d.]+)$/); return { label: m?.[1] || r, v: Number(m?.[2]) || 0 }; }).slice(0, 6);
        const top = Math.max(...rows.map(r => r.v), 0.0001), h = Math.min(58, 290 / rows.length - 14);
        g.text(unit, W / 2, 88, { size: 18, weight: 700, color: g.c.soft });
        rows.forEach((r, i) => {
            const y = 122 + i * (h + 16), p = part(k, i, rows.length, 0.75), full = W - 390;
            g.text(fit(r.label, 24), 236, y + h / 2, { size: 19, weight: 700, align: 'right' });
            g.rr(256, y, full, h, 8); g.fillStroke(g.c.body, '', 0);
            g.rr(256, y, Math.max(6, (r.v / top) * full * p), h, 8); g.fillStroke(hue(g, i), '', 0);
            if (p > 0.5) g.text(String(r.v), 270 + Math.max(6, (r.v / top) * full * p), y + h / 2, { size: 19, weight: 800, align: 'left' });
        });
    },
    code(g, a, k, t) { screen(g, a, k, t, false); },
    term(g, a, k, t) { screen(g, a, k, t, true); },
    tree(g, a, k, t, said) {
        const root = a.split('>')[0]!.trim(), leaves = cut(a.slice(a.indexOf('>') + 1), ',').slice(0, 4);
        const gap = (W - 60) / leaves.length, reports = /coordinator|session|agent/i.test(root), all = !said || said(leaves.length - 1) >= 1, back = reports && k > 0.55 && all;
        leaves.forEach((l, i) => {
            const x = 30 + gap * (i + 0.5), p = said ? said(i) : part(k, i, leaves.length, 0.4);
            if (back) g.arrow(x, 300, W / 2 + (x - W / 2) * 0.35, 166, g.c.good, ease(clamp((k - 0.55 - i * 0.06) * 4)), t, 3);
            else g.arrow(W / 2 + (x - W / 2) * 0.35, 166, x, 300, g.c.a1, p, t, 3);
            box(g, l, x, 340, Math.min(220, gap - 26), 74, hue(g, i + 1), p, 17);
        });
        box(g, root, W / 2, 128, 270, 72, g.c.a1, 1, 21);
        if (reports) g.text(back ? 'short reports come back' : 'each one gets a full task', W / 2, 238, { size: 17, weight: 700, color: g.c.soft });
    },
    events(g, a, k) {
        const n = cut(a, ',').slice(0, 8), x0 = 70, w = W - 140, y = 236, at = clamp(k / 0.85) * (n.length - 1);
        g.line(x0, y, x0 + w, y, g.c.line, 5); g.line(x0, y, x0 + (w * at) / Math.max(1, n.length - 1), y, g.c.a1, 5);
        n.forEach((label, i) => {
            const x = x0 + (w * i) / Math.max(1, n.length - 1), on = at >= i - 0.02, up = i % 2 === 0;
            g.ctx.fillStyle = on ? hue(g, i) : g.c.bodyEdge; g.ctx.beginPath(); g.ctx.arc(x, y, on ? 13 : 8, 0, 7); g.ctx.fill();
            g.alpha(on ? 1 : 0.35, () => { g.line(x, y + (up ? -16 : 16), x, y + (up ? -46 : 46), g.c.soft, 2);
                wrap(g, label.replace(/_/g, '_ '), 170, 16, 700).slice(0, 3).forEach((l, j) => g.text(l.replace(/_ /g, '_'), Math.min(W - 86, Math.max(86, x)), y + (up ? -64 - j * 20 : 64 + j * 20), { size: 16, weight: 700 })); });
        });
    },
    points(g, a, k, _t, _said, seen) {
        // Numbered cards that arrive one by one and fill the picture.
        const n = cut(a, ';').slice(0, 6), cols = n.length <= 3 ? n.length : n.length === 4 ? 2 : 3, rows = Math.ceil(n.length / cols);
        const w = Math.min(420, (W - 80 - 24 * (cols - 1)) / cols), h = rows === 1 ? 190 : 140, y0 = 72 + (350 - rows * h - (rows - 1) * 22) / 2;
        n.forEach((r, i) => {
            const row = Math.floor(i / cols), inRow = Math.min(cols, n.length - row * cols), p = part(k, i, n.length), c = hue(g, i);
            const x = W / 2 + ((i % cols) - (inRow - 1) / 2) * (w + 24), y = y0 + row * (h + 22) + h / 2 + (1 - p) * 18;
            g.alpha(p * (seen?.(i) ?? 1), () => {
                g.rr(x - w / 2, y - h / 2, w, h, 16); g.fillStroke(withAlpha(c, 0.13), c, 2.5);
                g.ctx.fillStyle = c; g.ctx.beginPath(); g.ctx.arc(x, y - h / 2 + 32, 19, 0, 7); g.ctx.fill();
                g.text(String(i + 1), x, y - h / 2 + 33, { size: 20, weight: 800, color: g.c.bg2 });
                const fs = rows === 1 ? 24 : 21;
                wrap(g, r, w - 28, fs, 700).slice(0, 3).forEach((l, j, all) => g.text(l, x, y + 22 + (j - (all.length - 1) / 2) * (fs + 4), { size: fs, weight: 700 }));
            });
        });
    },
    big(g, a, k, t) {
        const [word, note] = [a.split('@')[0]!.trim(), a.split('@')[1]?.trim() || ''], p = ease(clamp(k * 5));
        g.glow(W / 2, 214, 210 + 10 * Math.sin(t * 2), g.c.a1, 0.3 * p);
        const size = word.length > 18 ? 46 : word.length > 10 ? 66 : 96;
        g.at(W / 2, 210, 0.8 + 0.2 * p, () => g.text(word, 0, 0, { size, weight: 800, color: g.c.a1 }));
        g.alpha(ease(clamp(k * 3 - 0.6)), () => wrap(g, note, 700, 24).slice(0, 2).forEach((l, i) => g.text(l, W / 2, 316 + i * 32, { size: 24, weight: 700 })));
    },
};

function screen(g: Gfx, a: string, k: number, t: number, term: boolean) {
    const lines = a.split('¦').map(x => x.replace(/^ /, '').replace(/\s+$/, '')).slice(0, 11);
    // As large as the longest line and the height allow.
    const size = Math.max(15, Math.min(28, (W - 180) / (Math.max(...lines.map(l => l.length), 1) * 0.602), 290 / lines.length - 8)), lh = size + 9;
    const h = Math.max(150, lines.length * lh + 64), y = 70 + (350 - h) / 2;
    g.shadow(true); g.rr(60, y, W - 120, h, 14); g.fillStroke('#0f172a', g.c.bodyEdge, 2); g.shadow(false);
    ['#f87171', '#fbbf24', '#34d399'].forEach((c, i) => { g.ctx.fillStyle = c; g.ctx.beginPath(); g.ctx.arc(84 + i * 20, y + 20, 6, 0, 7); g.ctx.fill(); });
    const total = lines.reduce((s, l) => s + l.length + 1, 0);
    let left = Math.floor(clamp(k / 0.75) * total);
    lines.forEach((l, i) => {
        if (left < 0) return;
        const s = l.slice(0, left), ly = y + 54 + i * lh, typed = left <= l.length;
        const color = term ? (/^\$ /.test(l) ? '#e2e8f0' : /denied|error|✕|blocked/i.test(l) ? '#fca5a5' : '#86efac') : /^\s*#/.test(l) ? '#94a3b8' : '#e2e8f0';
        g.text(s, 84, ly, { size, weight: 600, align: 'left', mono: true, color });
        if (typed && Math.sin(t * 7) > 0) { g.ctx.font = `600 ${size}px ${MONO}`; g.ctx.fillStyle = '#e2e8f0'; g.ctx.fillRect(86 + g.ctx.measureText(s).width, ly - size / 2, 9, size); }
        left -= l.length + 1;
    });
}

/** What each kind reveals one by one: its labels, looked for in the narration. */
function labelsOf(s: FilmScene): string[] {
    const a = s.args, bare = (x: string) => x.replace(/\s+[\d.]+$/, '');
    switch (s.kind) {
        case 'flow': return cut(a, '>').slice(0, 7);
        case 'gate': return cut(a.split('!')[0]!, '?').slice(0, 6);
        case 'events': return cut(a, ',').slice(0, 8);
        case 'points': return cut(a, ';').slice(0, 6);
        case 'chat': return cut(a, ';').slice(0, 5).map((x) => x.replace(/^\w+\s*:\s*/, ''));
        case 'stack': return cut(a.split('@')[0]!.split('/')[0]!, ',').slice(0, 7).map(bare);
        case 'bars': return cut(a.split('@')[0]!, ',').slice(0, 6).map(bare);
        case 'loop': return cut(a.split('@')[0]!, '>').slice(0, 6);
        case 'compare': return cut(a, '/').slice(0, 3).flatMap((c) => [c.split(':')[0]!.trim(), ...cut(c.slice(c.indexOf(':') + 1), ',').slice(0, 5)]);
        case 'tree': return cut(a.slice(a.indexOf('>') + 1), ',').slice(0, 4);
        default: return [];
    }
}
/** The voice's position turned into the drawing's own progress, so an item arrives when it is named
 *  and the drawing is complete with the last word - not at three quarters of the sentence. */
function paced(s: FilmScene, k: number, marks: number[]): number {
    const n = marks.length;
    if (s.kind === 'code' || s.kind === 'term') return k * 0.78;
    if (n < 2 || s.kind === 'compare' || s.kind === 'tree') return k;
    if (s.kind === 'loop') { const i = current(k, marks); return k >= 0.999 ? 1 : (i + Math.max(0, during(k, marks, i) * 1.6 - 0.6)) / n; }
    if (s.kind === 'flow' || s.kind === 'events' || s.kind === 'gate') {      // a pointer that travels: it is AT item i when i is said
        const last = s.kind === 'gate' ? Math.min(Number(s.args.split('!')[1]) || n - 1, n - 1) : n - 1, i = Math.min(last, current(k, marks));
        const at = i >= last ? last : i + Math.max(0, during(k, marks, i) * 1.6 - 0.6);
        return k >= 0.999 ? 1 : (at / Math.max(1, last)) * (s.kind === 'gate' ? 0.8 : 0.85);
    }
    return warp(k, marks, s.kind === 'bars' ? 0.75 : 0.8);
}

/** The film as the Story ExplainStory plays. Null when nothing parses. */
export function buildFilm(title: string, text: string): Story | null {
    const scenes = parseFilm(text);
    if (!scenes.length) return null;
    const beats: StoryBeat[] = scenes.map(s => ({ caption: s.say, dur: spokenSeconds(s.say) }));
    const marks = scenes.map((s) => marksIn(s.say, labelsOf(s)));
    return {
        beats, objects: [], tool: null,
        draw(g: Gfx, f: Frame) {
            const s = scenes[f.beat];
            if (!s) return;
            g.rr(24, 18, W - 48, 34, 10); g.fillStroke(withAlpha(g.c.a1, 0.12), withAlpha(g.c.a1, 0.4), 1.5);
            g.text(fit(title, 80), W / 2, 36, { size: 16, weight: 800 });
            g.ctx.fillStyle = g.c.a1; g.ctx.fillRect(24, H - 8, (W - 48) * ((f.beat + clamp(f.k)) / scenes.length), 4);
            const m = marks[f.beat]!;
            DRAW[s.kind](g, s.args, clamp(paced(s, clamp(f.k), m)), f.t, m.length ? (i) => enter(clamp(f.k), m, i) : undefined, m.length > 1 ? (i) => focus(clamp(f.k), m, i) : undefined);
        },
    };
}

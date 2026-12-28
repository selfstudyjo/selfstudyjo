/**
 * THE SLIDES a lesson is taught on: one idea each, in words the narrator is saying.
 *
 * Everything on a slide is a PHRASE of the spoken sentence and enters when it is heard
 * (timing.ts), so there is never text nobody reads out and never a word nobody sees. The
 * picture beside it is what the sentence is about: a model from the Self-Study Roblox
 * library, a teaching object (eduObjects.ts), a line icon. The layout follows the meaning:
 *
 *   title     a section opens          define    "X is ...": the term and its meaning
 *   phrases   the plain sentence       contrast  "... but / unlike / instead of ...": two sides
 *   flow      three or more things     number    a figure worth remembering
 *   cards     a short list             board     a longer one, written by hand
 *   timeline  steps in order           table     a table, row by row
 *   note      a warning or a tip       recap     the end, everything ticked
 */
import { Gfx, H, ease, withAlpha } from './explainers';
import { drawObject, type EduObject } from './eduObjects';
import { artReady, drawIcon, drawModel, iconFor } from './art';
import type { Kit } from './codeStage';
import { clamp, current, during, enter, focus } from './timing';

export type SlideKind = 'title' | 'phrases' | 'flow' | 'contrast' | 'define' | 'number' | 'cards' | 'board' | 'timeline' | 'table' | 'note' | 'recap';
export interface Slide {
    kind: SlideKind;
    /** The words on screen and where each is said. */
    parts: string[]; marks: number[];
    head?: string; term?: string; figure?: string; split?: number;
    model?: string; objects: EduObject[]; objectMarks: number[]; icons: string[];
    /** table: its header and the rows of this page; parts already shown on an earlier page. */
    columns?: string[]; rows?: string[][]; before?: number; numbered?: boolean; first?: number;
    /** Varies the arrangement, so two scenes in a row never look the same. */
    look: number;
}

const tint = (g: Gfx, i: number) => [g.c.a1, g.c.a3, g.c.good, g.c.a2][i % 4]!;

const RTL = /[\u0590-\u08ff]/;

export function drawSlide(kit: Kit, g: Gfx, s: Slide, k: number, t: number, vw: number, tone: string) {
    const { label, words2 } = kit, narrow = vw < 620, { ctx } = g;
    const x0 = narrow ? 16 : 34, w0 = vw - x0 * 2;
    // the heading of the section, above whatever is taught under it (the board writes its own)
    const above = s.head && s.kind !== 'board' && s.kind !== 'title' ? 40 : 0, y0 = 60 + above, h0 = H - y0 - 20;
    const now = current(k, s.marks);
    // chosen once the shelf has arrived (it is downloaded after the first press)
    if (artReady() && s.icons.length !== s.parts.length) s.icons = s.parts.map((p) => iconFor(p));

    /** The subject of the slide, standing on a lit floor. */
    function art(x: number, y: number, size: number, i = 0) {
        const p = ease(clamp(k * 9)), o = s.objects[i], color = o?.color || tone;
        g.glow(x, y, size * 0.72, color, 0.26);
        ctx.save(); ctx.strokeStyle = withAlpha(color, 0.5); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y + size * 0.42, size * 0.46, size * 0.11, 0, 0, 7); ctx.stroke(); ctx.restore();
        g.alpha(p, () => {
            if (s.model && i === 0 && drawModel(g, s.model, x, y + (1 - p) * 20, size, t)) return;
            if (o) { g.at(x, y + (1 - p) * 20, size / 165, () => drawObject(g, o, t, 1)); return; }
            if (!drawIcon(g, s.icons.find(Boolean) || 'book-open', x, y, size * 0.6, color)) g.at(x, y, size / 130, () => g.doc(color, 4));
        });
    }
    /** What the sentence names besides its subject: small, tagged, each when it is said. */
    function extras(x: number, y: number, w: number, from: number) {
        const list = s.objects.slice(from, from + 3); if (!list.length) return;
        list.forEach((o, j) => { const i = j + from, p = enter(k, s.objectMarks, i), cx = x + (w / list.length) * (j + 0.5), seen = focus(k, s.objectMarks, i);
            if (p > 0) g.alpha(p * seen, () => { g.at(cx, y + (1 - p) * 12, 0.44 + 0.08 * p, () => drawObject(g, o, t, 0)); g.tag(o.name, cx, y + 42); }); });
    }
    /** An icon in a disc; its number, or a dot, when there is no icon for the phrase. */
    function bullet(i: number, x: number, y: number, r: number, on: boolean, done: boolean) {
        const c = tint(g, i);
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); g.fillStroke(on ? c : withAlpha(c, 0.22), c, 2);
        const ink = on ? '#ffffff' : g.c.ink;
        if (s.numbered) g.text(String((s.first || 0) + i + 1), x, y + 1, { size: r, weight: 800, color: ink });
        else if (!drawIcon(g, s.icons[i] || '', x, y, r * 1.15, ink)) { if (done) g.at(x, y, r / 26, () => { ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-2, 7); ctx.lineTo(9, -6); ctx.strokeStyle = ink; ctx.lineWidth = 4; ctx.stroke(); }); else { ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(x, y, r * 0.28, 0, 7); ctx.fill(); } }
    }
    /** Phrases one under another, sized so that all of them fit. */
    function column(x: number, y: number, w: number, h: number, from = 0, to = s.parts.length) {
        const list = s.parts.slice(from, to); if (!list.length) return;
        let size = narrow ? 20 : 27, wrapped: string[][] = [], tall = 0;
        for (; size >= 13; size -= 1) { wrapped = list.map((p) => words2(g, p, w - 62, size, 6, 650)); tall = wrapped.reduce((n, l) => n + l.length * (size + 5) + 20, 0); if (tall <= h) break; }
        let cy = y + Math.max(0, (h - tall) / 2);
        list.forEach((p, j) => {
            const i = j + from, a = enter(k, s.marks, i), rowH = wrapped[j]!.length * (size + 5) + 12, on = i === now && k < 1;
            if (a > 0) g.alpha(a * focus(k, s.marks, i), () => {
                const dx = (1 - a) * 22;
                if (on) { g.rr(x, cy, w, rowH, 12); g.fillStroke(withAlpha(tint(g, i), 0.16), withAlpha(tint(g, i), 0.55), 1.5); ctx.fillStyle = tint(g, i); ctx.fillRect(x + 14, cy + rowH - 3, (w - 28) * during(k, s.marks, i), 3); }
                const rtl = RTL.test(p);
                bullet(i, rtl ? x + w - 26 - dx : x + 26 + dx, cy + rowH / 2, 17, on, k >= (s.marks[i + 1] ?? 1));
                label(g, p, rtl ? x + 8 - dx : x + 54 + dx, cy + 6 + (size + 5) / 2, w - 62, size, 6, { weight: 650 });
            });
            cy += rowH + 8;
        });
    }
    function panel(x: number, y: number, w: number, h: number, c: string, a = 0.1) { g.shadow(true); g.rr(x, y, w, h, 16); g.fillStroke(g.c.bg2, '', 0); g.shadow(false); g.rr(x, y, w, h, 16); g.fillStroke(withAlpha(c, a), withAlpha(c, 0.6), 2); }

    /** Picture beside the words (above them on a phone); the side alternates. */
    function split2(draw: (x: number, y: number, w: number, h: number) => void, artW = 250) {
        const more = s.model ? s.objects.length > 0 : s.objects.length > 1, from = s.model ? 0 : 1;
        if (narrow) { const size = 128; art(vw / 2, y0 + 62, size); if (more) extras(x0, y0 + 164, w0, from); draw(x0, y0 + (more ? 214 : 138), w0, h0 - (more ? 214 : 138)); return; }
        const right = s.look % 2 === 1, ax = right ? vw - x0 - artW / 2 : x0 + artW / 2;
        art(ax, y0 + (more ? 118 : h0 / 2 - 8), more ? 190 : 225); if (more) extras(ax - artW / 2, y0 + 268, artW, from);
        draw(right ? x0 : x0 + artW + 22, y0, w0 - artW - 22, h0);
    }

    if (above) { label(g, s.head!, x0 + 14, 78, w0 - 28, narrow ? 19 : 23, 1, { weight: 800 }); ctx.fillStyle = tone; g.rr(RTL.test(s.head!) ? x0 + w0 - 6 : x0, 66, 6, 25, 3); ctx.fill(); }
    switch (s.kind) {
        case 'title': {
            const size = narrow ? 30 : 42, cx = vw / 2;
            const lines = words2(g, s.parts[0] || '', w0 - (narrow ? 10 : 330), size, 4, 800);
            if (!narrow) { art(x0 + 130, y0 + h0 / 2, 250); }
            else art(cx, y0 + 90, 170);
            const tx = narrow ? cx : x0 + 300 + (w0 - 300) / 2, ty = narrow ? y0 + 235 : y0 + h0 / 2, p = ease(clamp(k * 6));
            g.alpha(p, () => { lines.forEach((l, i) => label(g, l, tx - (narrow ? w0 : w0 - 300) / 2, ty + (i - (lines.length - 1) / 2) * (size + 8), narrow ? w0 : w0 - 300, size, 1, { weight: 800, center: true })); });
            const by = ty + (lines.length / 2) * (size + 8) + 10, bw = (narrow ? w0 * 0.6 : 320) * clamp(k * 1.05);
            ctx.fillStyle = tone; g.rr(tx - bw / 2, by, bw, 6, 3); ctx.fill();
            break;
        }
        case 'flow': {
            const list = s.objects.slice(0, narrow ? 3 : 4), n = list.length, gap = w0 / n, y = y0 + (narrow ? 82 : 96), sc = narrow ? 0.68 : 0.86;
            list.forEach((o, i) => { const cx = x0 + gap * (i + 0.5), p = enter(k, s.objectMarks, i), on = current(k, s.objectMarks) === i;
                if (i) g.arrow(cx - gap + 66 * sc + 8, y, cx - 66 * sc - 8, y, g.c.a1, p, t, 4);
                if (p > 0) g.alpha(p * focus(k, s.objectMarks, i), () => { if (on) g.glow(cx, y, 100, o.color, 0.35); g.at(cx, y + (1 - p) * 24, sc * (on ? 1.06 : 0.96), () => drawObject(g, o, t, on ? 1 : 0)); g.tag(o.name, cx, y + 80 * sc + 14); }); });
            const top = y + 80 * sc + 40; column(x0, top, w0, y0 + h0 - top);
            break;
        }
        case 'contrast': {
            const at = s.split || 1, half = narrow ? w0 : (w0 - 30) / 2, hh = narrow ? (h0 - 12) / 2 : h0;
            const b = narrow ? { x: x0, y: y0 + hh + 12 } : { x: x0 + half + 30, y: y0 };
            panel(x0, y0, half, hh, g.c.a1); column(x0 + 12, y0 + 12, half - 24, hh - 24, 0, at);
            const p = enter(k, s.marks, at);
            if (p > 0) g.alpha(p, () => { panel(b.x, b.y, half, hh, g.c.a2); });
            column(b.x + 12, b.y + 12, half - 24, hh - 24, at);
            if (p > 0 && !narrow) g.at(x0 + half + 15, y0 + hh / 2, 0.6 + 0.4 * p, () => { ctx.beginPath(); ctx.arc(0, 0, 25, 0, 7); g.fillStroke(g.c.bg2, tone, 3); if (!drawIcon(g, 'arrow-left-right', 0, 0, 27, tone)) g.text('⇄', 0, 1, { size: 24, weight: 800 }); });
            break;
        }
        case 'define': split2((x, y, w, h) => {
            const p = ease(clamp(k * 8)), size = narrow ? 25 : 32, lines = words2(g, s.term || '', w - 40, size, 2, 800), hh = lines.length * (size + 5) + 22;
            g.alpha(p, () => { g.rr(x, y + 6, w, hh, 14); g.fillStroke(withAlpha(tone, 0.2), tone, 2.5); label(g, s.term || '', x + 20, y + 6 + 11 + (size + 5) / 2, w - 40, size, 2, { weight: 800 }); });
            column(x, y + hh + 14, w, h - hh - 14);
        }); break;
        case 'number': {
            const m = (s.figure || '').match(/^(\D*)([\d.,]+)(.*)$/s), v = m ? Number(m[2]!.replace(/,/g, '')) : NaN, p = ease(clamp((k - (s.objectMarks[0] ?? 0)) / 0.18 + 0.05)), dec = m?.[2]!.match(/\.(\d+)$/)?.[1]!.length || 0;
            const shown = m && Number.isFinite(v) ? `${m[1]}${(v * p).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: m[2]!.includes(',') })}${m[3]}` : s.figure || '';
            const cw = narrow ? w0 : 300, ch = narrow ? 140 : h0, cx = x0 + cw / 2, cy = y0 + ch / 2;
            g.glow(cx, cy, 150, tone, 0.35); ctx.save(); ctx.lineWidth = 12; ctx.strokeStyle = withAlpha(tone, 0.2); ctx.beginPath(); ctx.arc(cx, cy, narrow ? 64 : 118, 0, 7); ctx.stroke(); ctx.strokeStyle = tone; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(cx, cy, narrow ? 64 : 118, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p * (/%/.test(s.figure || '') ? Math.min(1, v / 100) : 1)); ctx.stroke(); ctx.restore();
            g.text(shown, cx, cy + 2, { size: Math.min(narrow ? 34 : 58, (narrow ? 210 : 360) / Math.max(2, shown.length)), weight: 800 });
            column(narrow ? x0 : x0 + 322, narrow ? y0 + 150 : y0, narrow ? w0 : w0 - 322, narrow ? h0 - 150 : h0);
            break;
        }
        case 'note': split2((x, y, w, h) => { panel(x, y + 4, w, h - 8, '#f59e0b', 0.12); if (!drawIcon(g, 'alert', x + 36, y + 38, 34, '#f59e0b')) g.text('!', x + 36, y + 38, { size: 30, weight: 800, color: '#f59e0b' }); column(x + 12, y + 62, w - 24, h - 80); }, 220); break;
        case 'cards': {
            const n = s.parts.length, cols = narrow ? 1 : n <= 3 ? n : 2, rows = Math.ceil(n / cols), gap = 14, cw = (w0 - gap * (cols - 1)) / cols, top = y0, ch = (y0 + h0 - top - gap * (rows - 1)) / rows;
            s.parts.forEach((p, i) => { const a = enter(k, s.marks, i); if (a <= 0) return;
                const last = i === n - 1 && n % cols && cols > 1, x = last ? x0 + (w0 - cw) / 2 : x0 + (i % cols) * (cw + gap), y = top + Math.floor(i / cols) * (ch + gap) + (1 - a) * 22, on = i === now && k < 1, c = tint(g, i);
                g.alpha(a * focus(k, s.marks, i), () => { panel(x, y, cw, ch, c, on ? 0.24 : 0.1); if (on) { ctx.fillStyle = c; ctx.fillRect(x + 16, y + ch - 5, (cw - 32) * during(k, s.marks, i), 4); }
                    const wide = narrow || rows > 1;
                    if (wide) { const rtl = RTL.test(p); bullet(i, rtl ? x + cw - 36 : x + 36, y + ch / 2, Math.min(23, ch / 2 - 6), on, false); let size = narrow ? 18 : 21; while (size > 13 && words2(g, p, cw - 84, size, 9, 650).length * (size + 5) > ch - 14) size -= 1; const l = words2(g, p, cw - 84, size, 9, 650).length; label(g, p, rtl ? x + 14 : x + 70, y + ch / 2 - ((l - 1) * (size + 5)) / 2, cw - 84, size, 9, { weight: 650 }); }
                    else { bullet(i, x + cw / 2, y + 66, 38, on, false); let size = 23; while (size > 14 && words2(g, p, cw - 30, size, 12, 650).length * (size + 5) > ch - 140) size -= 1; const l = words2(g, p, cw - 30, size, 12, 650).length; label(g, p, x + 15, y + 124 + (ch - 134 - l * (size + 5)) / 2 + size / 2, cw - 30, size, 12, { weight: 650, center: true }); } }); });
            break;
        }
        case 'timeline': {
            const n = s.parts.length, top = y0 + 2, rowH = (y0 + h0 - top) / n, lx = x0 + 28;
            const reach = top + rowH * (now + 0.5) + (now < n - 1 ? rowH * during(k, s.marks, now) : 0);
            g.line(lx, top + rowH / 2, lx, top + rowH * (n - 0.5), g.c.line, 5); g.line(lx, top + rowH / 2, lx, Math.min(reach, top + rowH * (n - 0.5)), tone, 5);
            s.parts.forEach((p, i) => { const a = enter(k, s.marks, i), y = top + rowH * (i + 0.5), on = i === now && k < 1;
                ctx.beginPath(); ctx.arc(lx, y, 8, 0, 7); g.fillStroke(g.c.bg2, g.c.line, 2); if (a <= 0) return;
                g.alpha(a * focus(k, s.marks, i), () => { bullet(i, lx, y, Math.min(21, rowH / 2 - 3), on, true); const x = lx + 38 + (1 - a) * 24, w = x0 + w0 - lx - 42; let size = narrow ? 19 : 24; while (size > 12.5 && words2(g, p, w - 26, size, 8, 650).length * (size + 5) > rowH - 12) size -= 1;
                    const l = words2(g, p, w - 26, size, 8, 650).length, hh = Math.min(rowH - 6, l * (size + 5) + 14); g.rr(x, y - hh / 2, w, hh, 11); g.fillStroke(on ? withAlpha(tint(g, i), 0.2) : withAlpha(g.c.soft, 0.08), on ? tint(g, i) : '', 1.8); label(g, p, x + 13, y - ((l - 1) * (size + 5)) / 2, w - 26, size, 8, { weight: 650 }); }); });
            break;
        }
        case 'board': {
            g.shadow(true); g.rr(x0, y0, w0, h0, 12); g.fillStroke('#fdfdfb', '#9aa6bd', 6); g.shadow(false);
            const n = s.parts.length, top = y0 + (s.head ? 56 : 18), h = y0 + h0 - top - 12;
            if (s.head) { label(g, s.head, x0 + 26, y0 + 32, w0 - 52, narrow ? 18 : 22, 1, { weight: 800, color: '#1e3a8a' }); ctx.fillStyle = '#93c5fd'; ctx.fillRect(x0 + 26, y0 + 48, (w0 - 52) * ease(clamp(k * 8)), 3); }
            let size = narrow ? 18 : 22, lines: string[][] = [];
            for (; size >= 12; size -= 1) { lines = s.parts.map((p) => words2(g, p, w0 - 96, size, 8, 600)); if (lines.reduce((a, l) => a + l.length * (size + 5) + 14, 0) <= h) break; }
            let y = top + 8;
            s.parts.forEach((_, i) => { ctx.save(); ctx.globalAlpha = focus(k, s.marks, i); const p = during(k, s.marks, i), l = lines[i]!, all = l.join('').length; let left = k >= (s.marks[i] ?? 0) ? Math.ceil(all * clamp(p * 1.06)) : 0;
                const col = ['#dc2626', '#059669', '#2563eb', '#d97706'][i % 4]!, rt = RTL.test(l[0] || ''), bx = rt ? x0 + w0 - 40 : x0 + 40;
                if (left > 0) { ctx.beginPath(); ctx.arc(bx, y + size / 2, 13, 0, 7); g.fillStroke(col, '', 0); if (s.numbered) g.text(String((s.first || 0) + i + 1), bx, y + size / 2 + 1, { size: 14, weight: 800, color: '#fff' }); else drawIcon(g, s.icons[i] || 'check', bx, y + size / 2, 16, '#ffffff'); }
                l.forEach((line) => { const rtl = rt, show = line.slice(0, Math.max(0, left)); left -= line.length;
                    if (show) { ctx.direction = rtl ? 'rtl' : 'ltr'; g.text(show, rtl ? x0 + w0 - 64 : x0 + 64, y + size / 2, { size, weight: 600, align: rtl ? 'right' : 'left', color: '#1f2937' }); ctx.direction = 'ltr';
                        if (i === now && k < 1 && left <= 0 && left > -line.length) { const tw = ctx.measureText(show).width; g.at((rtl ? x0 + w0 - 64 - tw : x0 + 64 + tw) + 5, y + size * 0.6, 1, () => { g.rr(-3, -34, 9, 30, 3); g.fillStroke(col, '', 0); ctx.beginPath(); ctx.moveTo(-3, -5); ctx.lineTo(6, -5); ctx.lineTo(1.5, 3); ctx.closePath(); ctx.fillStyle = '#1f2937'; ctx.fill(); }, 0.5); } }
                    y += size + 5; });
                ctx.restore(); y += 14; });
            break;
        }
        case 'table': {
            const cols = s.columns?.length || s.rows?.[0]?.length || 1, rows = s.rows || [], cw = w0 / cols, top = y0, hh = 38, rh = Math.min(76, (y0 + h0 - top - hh) / Math.max(1, rows.length));
            g.shadow(true); g.rr(x0, top, w0, hh + rh * rows.length, 10); g.fillStroke(g.dark ? '#162033' : '#ffffff', g.c.bodyEdge, 1.5); g.shadow(false);
            g.rr(x0, top, w0, hh, 10); g.fillStroke(tone, '', 0);
            (s.columns || []).forEach((c, i) => label(g, c, x0 + i * cw + 12, top + hh / 2, cw - 18, narrow ? 14 : 17, 1, { weight: 800, color: '#ffffff' }));
            rows.forEach((r, i) => { const a = enter(k, s.marks, i); if (a <= 0) return; const y = top + hh + i * rh, on = i === now && k < 1, d = during(k, s.marks, i);
                g.alpha(a * focus(k, s.marks, i), () => { if (on) { ctx.fillStyle = withAlpha(tint(g, i), 0.2); ctx.fillRect(x0, y, w0, rh); ctx.fillStyle = tint(g, i); ctx.fillRect(x0, y, 5, rh); } g.line(x0, y + rh, x0 + w0, y + rh, g.c.line, 1);
                    r.slice(0, cols).forEach((c, j) => { if (on && d < (j / cols) * 0.8) return; let size = narrow ? 14 : 17; while (size > 10.5 && words2(g, c, cw - 20, size, 6, 600).length * (size + 4) > rh - 8) size -= 0.5; const l = Math.min(6, words2(g, c, cw - 20, size, 6, 600).length); label(g, c, x0 + j * cw + 12, y + rh / 2 - ((l - 1) * (size + 5)) / 2, cw - 20, size, 6, { weight: j ? 550 : 750 }); }); }); });
            break;
        }
        case 'recap': {
            const n = s.parts.length, per = n, rh = Math.min(58, h0 / per), cw = narrow ? w0 : w0 - 260;
            if (!narrow) { g.glow(x0 + w0 - 120, y0 + h0 / 2, 150, g.c.good, 0.3); if (!drawIcon(g, 'graduation-cap', x0 + w0 - 120, y0 + h0 / 2, 150, g.c.good)) g.at(x0 + w0 - 120, y0 + h0 / 2, 3, () => g.check(g.c.good)); }
            s.parts.forEach((p, i) => { const a = enter(k, s.marks, i, 0.04), x = x0, y = y0 + (h0 - per * rh) / 2 + i * rh + rh / 2;
                if (a > 0) g.alpha(a, () => { g.at(x + 20, y, 0.6 + 0.2 * a, () => g.check(g.c.good)); label(g, p, x + 46, y, cw - 60, Math.min(narrow ? 17 : 22, rh * 0.55), 1, { weight: 700 }); }); });
            break;
        }
        default: split2((x, y, w, h) => column(x, y, w, h));
    }
}

/**
 * A document as A4 pages, drawn on canvas (so Arabic is shaped and Chinese has a font, exactly as
 * on screen) and wrapped by interviewReport/pdfWriter with a text layer for searching.
 */
import { A4_H, A4_W, buildPdf, type PdfPage, type PdfTextItem } from '@/utils/interviewReport/pdfWriter';
import { inlineSpans, type InlineSpan } from '@/utils/aichatMarkdown';
import { isRtl, plainInline, type DocBlock } from './model';

const SCALE = 2, M = 52, FOOT = 46;
const FONT = '"Segoe UI", "Noto Sans", "Noto Sans Arabic", "Microsoft YaHei", "PingFang SC", Arial, sans-serif', MONO = 'Consolas, "SFMono-Regular", Menlo, monospace';
const INK = '#1f2937', MUTED = '#64748b', ACCENT = '#1f4e79';
type Word = { text: string; bold: boolean; code: boolean; w: number };

export interface DrawnPage { canvas: HTMLCanvasElement; text: PdfTextItem[] }

export function drawPages(blocks: DocBlock[], maxPages = 200): DrawnPage[] {
    const wideTable = blocks.some(b => b.kind === 'table' && b.head.length > 7);
    const PW = wideTable ? A4_H : A4_W, PH = wideTable ? A4_W : A4_H, CW = PW - 2 * M;
    const pages: DrawnPage[] = []; let g!: CanvasRenderingContext2D, page!: DrawnPage, y = 0, full = false;
    const add = () => {
        if (pages.length >= maxPages) { full = true; return; }
        const canvas = document.createElement('canvas'); canvas.width = Math.round(PW * SCALE); canvas.height = Math.round(PH * SCALE);
        g = canvas.getContext('2d')!; g.setTransform(SCALE, 0, 0, SCALE, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, PW, PH); g.textBaseline = 'alphabetic';
        page = { canvas, text: [] }; pages.push(page); y = M;
    };
    add();
    const room = (h: number) => { if (y + h > PH - FOOT && y > M + 1) add(); };
    const font = (size: number, bold = false, code = false) => { g.font = `${bold ? '700 ' : ''}${code ? size * 0.92 : size}px ${code ? MONO : FONT}`; };
    /** Wrapped lines of styled words. A word wider than the line (a URL, Chinese text) is cut by letters. */
    const wrap = (spans: InlineSpan[], width: number, size: number, bold: boolean): Word[][] => {
        const lines: Word[][] = [[]]; let used = 0;
        const put = (text: string, b: boolean, c: boolean) => {
            font(size, b, c); let w = g.measureText(text).width;
            if (used + w > width && used > 0 && text.trim()) { lines.push([]); used = 0; text = text.trimStart(); w = g.measureText(text).width; }
            while (w > width && text.length > 1) {
                let n = text.length; while (n > 1 && g.measureText(text.slice(0, n)).width > width - used) n = Math.floor(n * 0.9);
                const part = text.slice(0, n); lines[lines.length - 1]!.push({ text: part, bold: b, code: c, w: g.measureText(part).width }); lines.push([]); used = 0; text = text.slice(n); w = g.measureText(text).width;
            }
            if (!used && !text.trim()) return;
            lines[lines.length - 1]!.push({ text, bold: b, code: c, w }); used += w;
        };
        for (const s of spans) for (const t of s.text.split(/(\s+)|(?<!^)(?=[\u3000-\u9fff\uac00-\ud7af])/u).filter(Boolean)) put(t, bold || s.kind === 'strong', s.kind === 'code');
        return lines.filter((l, i) => l.length || i === 0);
    };
    const line = (words: Word[], left: number, width: number, base: number, size: number, colour: string, rtl: boolean) => {
        const total = words.reduce((n, w) => n + w.w, 0), text = words.map(w => w.text).join('');
        g.fillStyle = colour;
        if (rtl) { g.direction = 'rtl'; g.textAlign = 'right'; font(size, words.every(w => w.bold)); g.fillText(text, left + width, base); g.direction = 'ltr'; g.textAlign = 'left'; } else {
            let at = left;
            for (const w of words) {
                font(size, w.bold, w.code);
                if (w.code && w.text.trim()) { g.fillStyle = '#eef1f5'; g.fillRect(at - 1, base - size * 0.92, w.w + 2, size * 1.25); g.fillStyle = colour; }
                g.fillText(w.text, at, base); at += w.w;
            }
        }
        page.text.push({ x: rtl ? left + width - total : left, y: base, size, width: Math.max(1, total), text });
    };
    const flow = (text: string, o: { left?: number; width?: number; size?: number; bold?: boolean; colour?: string; gap?: number; before?: (top: number, h: number, rtl: boolean) => void } = {}) => {
        const size = o.size || 11, left = o.left ?? M, width = o.width ?? CW, rtl = isRtl(plainInline(text)), lh = size * 1.5;
        const spans: InlineSpan[] = rtl ? [{ kind: 'text', text: plainInline(text) }] : inlineSpans(text);
        const pad = left - M, x0 = rtl ? M : left, lines = wrap(spans, width, size, !!o.bold);
        lines.forEach((l, i) => { room(lh); if (full) return; o.before?.(y, lh, rtl); if (i === 0 || o.before) { /* a mark or an edge belongs to each line */ } line(l, x0, rtl ? CW - pad : width, y + size * 1.12, size, o.colour || INK, rtl); y += lh; });
        y += o.gap ?? 6;
    };
    blocks.forEach((b, i) => {
        if (full) return;
        if (b.kind === 'heading') {
            const lv = b.level || 2, title = i === 0 && lv === 1, size = title ? 24 : lv <= 1 ? 19 : lv === 2 ? 16 : 13;
            if (y > M) y += size * 0.6;
            room(size * 4);      // a heading is never left alone at the foot of a page
            flow(b.text, { size, bold: true, colour: ACCENT, gap: title ? 4 : 5 });
            if (title) { g.fillStyle = ACCENT; g.fillRect(M, y, CW, 2); y += 16; }
        } else if (b.kind === 'paragraph') flow(b.text, { gap: 8 });
        else if (b.kind === 'quote') { flow(b.text, { left: M + 14, width: CW - 14, colour: '#475569', gap: 8, before: (t, h, rtl) => { g.fillStyle = '#7fa3c9'; g.fillRect(rtl ? M + CW - 3 : M, t, 3, h + 1); } }); }
        else if (b.kind === 'list' || b.kind === 'ordered') {
            b.items.forEach((t, n) => {
                const mark = b.kind === 'ordered' ? `${b.start + n}.` : '•'; let first = true;
                flow(t, { left: M + 20, width: CW - 20, gap: 3, before: (top, _h, rtl) => { if (!first) return; first = false; font(11, b.kind === 'ordered'); g.fillStyle = ACCENT; const w = g.measureText(mark).width; g.fillText(mark, rtl ? M + CW - 4 - w : M + 4, top + 12.3); } });
            });
            y += 5;
        } else if (b.kind === 'code') {
            const size = 9, lh = 13.5; font(size, false, true); const max = Math.max(20, Math.floor((CW - 20) / g.measureText('0').width));
            const rows = b.text.replace(/\t/g, '    ').split('\n').flatMap(l => (l.length <= max ? [l] : l.match(new RegExp(`.{1,${max}}`, 'gu')) || ['']));
            y += 2;
            rows.forEach((l, n) => { room(lh); if (full) return; g.fillStyle = '#f3f5f8'; g.fillRect(M, y, CW, lh + 0.6); g.fillStyle = INK; font(size, false, true); g.fillText(l, M + 10, y + 9.8); if (l.trim()) page.text.push({ x: M + 10, y: y + 9.8, size, width: Math.max(1, g.measureText(l).width), text: l }); y += lh; if (n === rows.length - 1) y += 10; });
        } else {
            const cols = Math.max(1, b.head.length), size = cols > 7 ? 8.5 : cols > 5 ? 9 : 10, lh = size * 1.4, rtl = isRtl(b.head.join(' '));
            font(size); const want = b.head.map((h, c) => Math.max(28, ...[h, ...b.rows.slice(0, 80).map(r => r[c] || '')].map(t => Math.min(CW * 0.5, g.measureText(plainInline(t)).width + 14))));
            const sum = want.reduce((a, c) => a + c, 0), W = want.map(w => (w / sum) * CW);
            const left = (c: number) => { const before = W.slice(0, c).reduce((a, w) => a + w, 0); return rtl ? M + CW - before - W[c]! : M + before; };
            const row = (r: string[], head: boolean, odd: boolean) => {
                const cells = W.map((w, c) => wrap([{ kind: 'text', text: plainInline(r[c] || '') }], w - 10, size, head)), h = Math.min(PH - M - FOOT - 30, Math.max(...cells.map(l => l.length)) * lh + 8);
                if (!head && y + h > PH - FOOT) { add(); if (full) return; row(b.head, true, false); }
                if (head) room(h + lh * 2);
                if (full) return;
                if (head || odd) { g.fillStyle = head ? ACCENT : '#f3f6fa'; g.fillRect(M, y, CW, h); }
                g.strokeStyle = '#cbd5e1'; g.lineWidth = 0.6; W.forEach((w, c) => g.strokeRect(left(c), y, w, h));
                cells.forEach((ls, c) => ls.slice(0, Math.floor((h - 6) / lh)).forEach((l, n) => {
                    const t = l.map(q => q.text).join(''), num = !head && /^[-+]?[\d.,]+%?$/.test(t.trim()), wide = l.reduce((a, q) => a + q.w, 0);
                    const r2 = isRtl(t); line(l, num ? left(c) + W[c]! - 5 - wide : left(c) + 5, W[c]! - 10, y + 4 + size * 1.05 + n * lh, size, head ? '#ffffff' : INK, r2);
                }));
                y += h;
            };
            y += 3; row(b.head, true, false); b.rows.forEach((r, n) => { if (!full) row(r, false, n % 2 === 1); }); y += 12;
        }
    });
    pages.forEach((p, i) => { const c = p.canvas.getContext('2d')!; c.fillStyle = MUTED; c.font = `9px ${FONT}`; c.textAlign = 'center'; c.fillText(`${i + 1} / ${pages.length}`, PW / 2, PH - 22); c.textAlign = 'left'; });
    return pages;
}

export async function buildDocPdf(blocks: DocBlock[], title: string, lang: string): Promise<Uint8Array> {
    const pages: PdfPage[] = [];
    for (const p of drawPages(blocks)) {
        const blob = await new Promise<Blob | null>(r => p.canvas.toBlob(r, 'image/jpeg', 0.9));
        if (!blob) throw new Error('page');
        pages.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), pxW: p.canvas.width, pxH: p.canvas.height, text: p.text });
        p.canvas.width = p.canvas.height = 0;      // a long document must not hold every page in memory
    }
    return buildPdf(pages, { title, lang });
}

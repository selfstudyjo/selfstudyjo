/** PowerPoint, through pptxgenjs (MIT), downloaded only when slides are asked for. */
import { isRtl, plainInline, type Slide } from './model';
import { inlineSpans } from '@/utils/aichatMarkdown';

export async function buildPptx(slides: Slide[], title: string): Promise<Uint8Array> {
    const { default: Pptx } = await import('pptxgenjs');
    const p = new Pptx(); p.layout = 'LAYOUT_WIDE'; p.title = title;
    const FACE = 'Calibri', INK = '1F2937', ACCENT = '1F4E79';
    slides.forEach((s, i) => {
        const slide = p.addSlide(), rtl = isRtl(s.title + s.blocks.map(b => ('text' in b ? b.text : '')).join('')), align = rtl ? 'right' as const : 'left' as const;
        const cover = i === 0 && slides.length > 1 && s.blocks.every(b => b.kind === 'paragraph' || b.kind === 'quote' || b.kind === 'heading');
        if (cover) {
            slide.background = { color: ACCENT };
            slide.addText(plainInline(s.title), { x: 0.9, y: 2.3, w: 11.5, h: 1.6, fontSize: 44, bold: true, color: 'FFFFFF', fontFace: FACE, align, rtlMode: rtl, valign: 'bottom', fit: 'shrink' });
            const sub = s.blocks.map(b => ('text' in b ? plainInline(b.text) : '')).filter(Boolean).join('\n');
            if (sub) slide.addText(sub, { x: 0.9, y: 4.1, w: 11.5, h: 1.4, fontSize: 20, color: 'D6E4F2', fontFace: FACE, align, rtlMode: rtl, valign: 'top' });
            return;
        }
        slide.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.16, fill: { color: ACCENT } });
        slide.addText(plainInline(s.title), { x: 0.6, y: 0.4, w: 12.1, h: 0.9, fontSize: 30, bold: true, color: ACCENT, fontFace: FACE, align, rtlMode: rtl, valign: 'middle', fit: 'shrink' });
        const text = s.blocks.filter(b => b.kind !== 'table' && b.kind !== 'code'), rich = s.blocks.filter(b => b.kind === 'table' || b.kind === 'code');
        const lines = text.flatMap(b => (b.kind === 'list' || b.kind === 'ordered' ? b.items.map(t => ({ t, mark: b.kind === 'ordered' ? 'n' : 'b' })) : 'text' in b ? [{ t: b.text, mark: b.kind === 'heading' ? 'h' : '' }] : []));
        const letters = lines.reduce((n, l) => n + l.t.length + 40, 0), size = letters > 1100 ? 14 : letters > 700 ? 17 : letters > 420 ? 20 : 24, top = 1.5, H = rich.length && lines.length ? 2.4 : 5.4;
        if (lines.length) slide.addText(lines.flatMap(l => {
            const spans = inlineSpans(l.t);
            return spans.map((q, n) => ({ text: q.text, options: { bold: q.kind === 'strong' || l.mark === 'h', fontFace: q.kind === 'code' ? 'Consolas' : FACE, color: INK, fontSize: size,
                ...(n === 0 && (l.mark === 'b' || l.mark === 'n') ? { bullet: l.mark === 'n' ? { type: 'number' as const } : true } : {}), ...(n === spans.length - 1 ? { breakLine: true } : {}), align, rtlMode: rtl, paraSpaceAfter: 8 } }));
        }), { x: 0.6, y: top, w: 12.1, h: H, valign: 'top', fit: 'shrink' });
        let y = lines.length ? top + H + 0.1 : top;
        for (const b of rich) {
            if (b.kind === 'table') { const n = b.head.length > 5 ? 12 : 15;
                slide.addTable([b.head.map(t => ({ text: plainInline(t), options: { bold: true, color: 'FFFFFF', fill: { color: ACCENT } } })), ...b.rows.slice(0, 12).map((r, k) => r.map(t => ({ text: plainInline(t), options: { fill: { color: k % 2 ? 'F3F6FA' : 'FFFFFF' } } })))], { x: 0.6, y, w: 12.1, fontSize: n, fontFace: FACE, color: INK, border: { type: 'solid', pt: 0.75, color: 'C9D1DC' }, align });
                y += 0.4 * (Math.min(12, b.rows.length) + 1) + 0.2;
            } else if (b.kind === 'code') { const h = Math.min(6.9 - y, 0.3 * b.text.split('\n').length + 0.3); if (h > 0.4) slide.addText(b.text, { x: 0.6, y, w: 12.1, h, fontFace: 'Consolas', fontSize: 14, color: INK, fill: { color: 'F3F5F8' }, valign: 'top', fit: 'shrink' }); y += h + 0.2; }
        }
        slide.addText(`${i + 1}`, { x: 12.2, y: 6.95, w: 0.7, h: 0.35, fontSize: 11, color: '64748B', align: 'right', fontFace: FACE });
    });
    return new Uint8Array(await p.write({ outputType: 'arraybuffer' }) as ArrayBuffer);
}

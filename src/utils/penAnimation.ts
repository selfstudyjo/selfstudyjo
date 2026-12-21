/**
 * src/utils/penAnimation.ts - the assistant WRITING on the board, stroke by stroke.
 *
 * A shape is not dropped onto the sheet whole: it is traced. A line grows from its start,
 * a box is drawn round its four sides, a circle round its edge, a curve along its points,
 * and text is written a letter at a time - with the pen's tip reported for every moment,
 * so a pen can be drawn exactly where the ink is appearing.
 *
 * Plain: no Vue, no DOM, no clock. Everything is a pure function of (element, t in 0..1),
 * which is what makes it checkable (check:assistant) and seekable.
 */
import type { SceneElement } from '@/components/draw/drawEngine';

type Pt = [number, number];

/** The outline a shape is traced along, as points; null for shapes that are not traced. */
function outline(el: SceneElement): Pt[] | null {
    const d = el.data || {};
    const x = d.x ?? 0, y = d.y ?? 0, w = d.w ?? 0, h = d.h ?? 0;
    switch (el.kind) {
        case 'line': case 'arrow': return [[x, y], [x + w, y + h]];
        case 'rect': case 'sticky': return [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
        case 'diamond': return [[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2], [x + w / 2, y]];
        case 'ellipse': {
            const pts: Pt[] = [];
            for (let k = 0; k <= 48; k++) {
                const a = -Math.PI / 2 + (k / 48) * Math.PI * 2;
                pts.push([x + w / 2 + (w / 2) * Math.cos(a), y + h / 2 + (h / 2) * Math.sin(a)]);
            }
            return pts;
        }
        case 'pen': case 'marker': case 'highlighter': case 'polygon': {
            const p = d.points || [];
            const pts: Pt[] = [];
            for (let i = 0; i + 1 < p.length; i += 2) pts.push([p[i], p[i + 1]]);
            if (el.kind === 'polygon' && pts.length) pts.push(pts[0]);
            return pts.length >= 2 ? pts : null;
        }
        default: return null;
    }
}

function length(pts: Pt[]): number {
    let s = 0;
    for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return s;
}

/** The first `t` of a polyline, by length, plus the point where it stops. */
function slice(pts: Pt[], t: number): { pts: Pt[]; tip: Pt } {
    const total = length(pts);
    if (t >= 1 || total === 0) return { pts, tip: pts[pts.length - 1] };
    let want = Math.max(0, t) * total;
    const out: Pt[] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
        const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        if (want <= seg) {
            const f = seg ? want / seg : 0;
            const tip: Pt = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
            out.push(tip);
            return { pts: out, tip };
        }
        want -= seg;
        out.push(pts[i]);
    }
    return { pts: out, tip: out[out.length - 1] };
}

const isText = (el: SceneElement) => el.kind === 'text';

/** How long the pen takes over this element, in ms: by length for strokes, by letters for text. */
export function durationOf(el: SceneElement): number {
    if (isText(el)) return Math.min(2600, 140 + String(el.data?.text || '').length * 38);
    const o = outline(el);
    if (!o) return 250;
    return Math.min(1600, Math.max(260, length(o) * 0.9));
}

/** Where the pen tip is at `t`. */
export function tipAt(el: SceneElement, t: number): { x: number; y: number } {
    const d = el.data || {};
    if (isText(el)) {
        const text = String(d.text || '');
        const size = d.fontSize || 24;
        const lines = text.split('\n');
        const shown = Math.ceil(text.length * Math.min(1, Math.max(0, t)));
        // Which line the pen is on, and how far along it.
        let left = shown, row = 0;
        while (row < lines.length - 1 && left > lines[row].length) { left -= lines[row].length + 1; row++; }
        const lineWidth = lines[row].length * size * 0.55;
        const start = d.align === 'center' ? (d.x ?? 0) - lineWidth / 2 : d.align === 'right' ? (d.x ?? 0) - lineWidth : (d.x ?? 0);
        return { x: start + left * size * 0.55, y: (d.y ?? 0) + row * size * 1.3 + size * 0.85 };
    }
    const o = outline(el);
    if (!o) return { x: (d.x ?? 0) + (d.w ?? 0) / 2, y: (d.y ?? 0) + (d.h ?? 0) / 2 };
    const { tip } = slice(o, t);
    return { x: tip[0], y: tip[1] };
}

/**
 * The element as it looks `t` of the way through being drawn. At t >= 1 it is the element
 * itself (fill, arrowhead and all); before that a stroke is the traced part of its outline,
 * and text is the letters written so far.
 */
export function partialElement(el: SceneElement, t: number): SceneElement | null {
    if (t >= 1) return el;
    if (t <= 0) return null;
    const d = el.data || {};
    if (isText(el)) {
        const text = String(d.text || '');
        return { ...el, data: { ...d, text: text.slice(0, Math.ceil(text.length * t)) } };
    }
    if (el.kind === 'line' || el.kind === 'arrow') {
        return { ...el, kind: 'line', data: { ...d, w: (d.w ?? 0) * t, h: (d.h ?? 0) * t } };
    }
    const o = outline(el);
    if (!o) return t > 0.5 ? el : null;
    const { pts } = slice(o, t);
    return { ...el, kind: 'pen', data: { points: pts.flat(), stroke: d.stroke, width: d.width || 3, opacity: d.opacity } };
}

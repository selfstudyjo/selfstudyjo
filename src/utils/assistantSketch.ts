/**
 * src/utils/assistantSketch.ts - a drawing the assistant makes, as data.
 *
 * The model never writes canvas coordinates for strokes: it returns a small
 * SKETCH - boxes, circles, arrows between them, labels, and charts - laid out on
 * a 1600 x 900 sheet, in STEPS, each with one spoken caption. This module turns
 * that into the same `SceneElement`s the Drawing Papers canvas draws, so the
 * quick-draw modal can play it step by step and a student can keep drawing on
 * it, save it to their papers and share it.
 *
 * Plain: no Vue, no DOM. Everything a model sends is clamped, coloured from a
 * fixed palette (a model cannot measure contrast) and capped, and an unknown
 * shape is dropped rather than guessed. Never throws.
 */
import type { SceneElement } from '@/components/draw/drawEngine';

export const SKETCH_W = 1600;
export const SKETCH_H = 900;
const MAX_STEPS = 10;
const MAX_ITEMS = 60;

/** Ink colours readable on the white sheet (all >= 4.5:1 on #fff). */
const COLOURS: Record<string, string> = {
    blue: '#1d4ed8', red: '#b91c1c', green: '#047857', orange: '#c2410c',
    purple: '#6d28d9', teal: '#0f766e', pink: '#be185d', grey: '#374151', black: '#111827',
};
const FILLS: Record<string, string> = {
    blue: '#dbeafe', red: '#fee2e2', green: '#d1fae5', orange: '#ffedd5',
    purple: '#ede9fe', teal: '#ccfbf1', pink: '#fce7f3', grey: '#f3f4f6', black: '#e5e7eb',
};
const SERIES = ['blue', 'orange', 'green', 'purple', 'teal', 'pink', 'red', 'grey'];

export interface SketchStep { say: string; elements: SceneElement[] }
/** `chart`: every drawable item was a chart - shown as a graph, not on the explanation board. */
export interface Sketch { title: string; steps: SketchStep[]; chart?: boolean }

type Raw = Record<string, unknown>;
const num = (v: unknown, lo: number, hi: number, d: number) => {
    const n = typeof v === 'number' ? v : parseFloat(String(v));
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const str = (v: unknown, max = 120) => (typeof v === 'string' ? v : v == null ? '' : String(v)).trim().slice(0, max);
const colour = (v: unknown) => COLOURS[str(v).toLowerCase()] ? str(v).toLowerCase() : 'blue';

let seq = 0;
function id(): string {
    const c = (globalThis as { crypto?: Crypto }).crypto;
    if (c?.randomUUID) return c.randomUUID();
    seq += 1;
    return `00000000-0000-4000-8000-${(Date.now() + seq).toString(16).padStart(12, '0').slice(-12)}`;
}

/** Shapes keep their centre so arrows can join them by name. */
interface Anchor { x: number; y: number; w: number; h: number }

/** A hand-written look for formulas: the board should read like a teacher writing. */
const HAND = "'Segoe Print', 'Bradley Hand', 'Comic Sans MS', 'Chalkboard SE', cursive";

function text(x: number, y: number, w: number, value: string, z: number, opts: { size?: number; colour?: string; bold?: boolean; align?: 'left' | 'center' | 'right'; font?: string } = {}): SceneElement {
    const align = opts.align || 'center';
    // The canvas anchors aligned text at x, so a centred label is drawn from its middle.
    const ax = align === 'center' ? x + w / 2 : align === 'right' ? x + w : x;
    return { element_id: id(), kind: 'text', z, data: {
        x: ax, y, w, h: (opts.size || 26) * 1.4, text: value, fontSize: opts.size || 26,
        stroke: opts.colour || COLOURS.black, bold: !!opts.bold, align,
        ...(opts.font ? { fontFamily: opts.font } : {}),
    } } as SceneElement;
}

function shape(item: Raw, z: number, anchors: Map<string, Anchor>): SceneElement[] {
    const kind = str(item.shape || item.kind).toLowerCase();
    const c = colour(item.color || item.colour);
    const label = str(item.label || item.text, 160);
    const x = num(item.x, 0, SKETCH_W - 40, 100);
    const y = num(item.y, 0, SKETCH_H - 40, 100);
    const out: SceneElement[] = [];
    if (['box', 'rect', 'rectangle', 'circle', 'ellipse', 'diamond', 'note', 'sticky'].includes(kind)) {
        // A circle may be a small dot (a centre, a point on a graph); a box needs room for its label.
        const w = num(item.w, kind === 'circle' ? 8 : 60, 900, kind === 'circle' ? 200 : 260);
        const h = num(item.h, kind === 'circle' ? 8 : 40, 700, kind === 'circle' ? w : 120);
        const k = kind === 'circle' || kind === 'ellipse' ? 'ellipse'
            : kind === 'diamond' ? 'diamond' : kind === 'note' || kind === 'sticky' ? 'sticky' : 'rect';
        out.push({ element_id: id(), kind: k, z, data: {
            x, y, w, h, stroke: COLOURS[c], fill: FILLS[c], width: 3,
            ...(k === 'sticky' ? { text: label, fontSize: 24 } : {}),
        } } as SceneElement);
        if (label && k !== 'sticky') out.push(text(x + 8, y + h / 2 - 20, w - 16, label, z + 0.01, { size: 26, colour: COLOURS[c], bold: true }));
        const name = str(item.id || item.name || label, 60);
        if (name) anchors.set(name.toLowerCase(), { x, y, w, h });
        return out;
    }
    if (kind === 'formula' || kind === 'equation') {
        // Written large in a hand-written face, as a teacher writes it on the board.
        out.push(text(x, y, num(item.w, 120, SKETCH_W, 760), label, z, { size: num(item.size, 24, 72, 44), colour: COLOURS[c === 'blue' ? 'red' : c], bold: true, align: 'left', font: HAND }));
        return out;
    }
    if (kind === 'wave') {
        const w = num(item.w, 100, SKETCH_W, 600), h = num(item.h, 20, 400, 120), pts: number[] = [];
        for (let k = 0; k <= 80; k++) pts.push(x + (w * k) / 80, y + Math.sin((k / 80) * Math.PI * 4) * (h / 2));
        out.push({ element_id: id(), kind: 'pen', z, data: { points: pts, stroke: COLOURS[c], width: 4 } } as SceneElement);
        return out;
    }
    if (kind === 'text' || kind === 'label' || kind === 'title') {
        const size = num(item.size, 16, 64, kind === 'title' ? 44 : 26);
        out.push(text(x, y, num(item.w, 80, SKETCH_W, kind === 'title' ? SKETCH_W - 2 * x : 600), label, z, {
            size, colour: COLOURS[c === 'blue' && kind !== 'title' ? 'black' : c], bold: kind === 'title',
            align: item.align === 'left' || item.align === 'right' ? item.align : (kind === 'title' ? 'center' : 'left'),
        }));
        return out;
    }
    if (kind === 'arrow' || kind === 'line') {
        const from = anchors.get(str(item.from, 60).toLowerCase());
        const to = anchors.get(str(item.to, 60).toLowerCase());
        let pts: number[];
        if (from && to) pts = edgePoints(from, to);
        else pts = [x, y, num(item.x2, 0, SKETCH_W, x + 200), num(item.y2, 0, SKETCH_H, y)];
        out.push({ element_id: id(), kind: kind === 'arrow' ? 'arrow' : 'line', z, data: {
            x: pts[0], y: pts[1], w: pts[2] - pts[0], h: pts[3] - pts[1], stroke: COLOURS[c === 'blue' ? 'grey' : c], width: 4, arrowEnd: kind === 'arrow',
        } } as SceneElement);
        if (label) {
            const mx = (pts[0] + pts[2]) / 2, my = (pts[1] + pts[3]) / 2;
            out.push(text(mx - 110, my - 44, 220, label, z + 0.01, { size: 20, colour: COLOURS.grey }));
        }
        return out;
    }
    if (kind === 'chart') return chart(item, z);
    return out;
}

/** From the edge of one box to the edge of the other, so the arrowhead is visible. */
function edgePoints(a: Anchor, b: Anchor): number[] {
    const ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2;
    const clip = (box: Anchor, cx: number, cy: number, dx: number, dy: number) => {
        const sx = dx ? (box.w / 2) / Math.abs(dx) : Infinity;
        const sy = dy ? (box.h / 2) / Math.abs(dy) : Infinity;
        const s = Math.min(sx, sy);
        return [cx + dx * s, cy + dy * s];
    };
    const dx = bx - ax, dy = by - ay;
    const [x1, y1] = clip(a, ax, ay, dx, dy);
    const [x2, y2] = clip(b, bx, by, -dx, -dy);
    return [x1, y1, x2, y2];
}

/**
 * A chart drawn from shapes: bar, line or pie, inside the item's box, with
 * axis, labels and values. Values are what the model sent - the caption must
 * say where the numbers come from; nothing here invents data.
 */
export function chart(item: Raw, z: number): SceneElement[] {
    const type = ['bar', 'line', 'pie'].includes(str(item.type)) ? str(item.type) : 'bar';
    const labels = Array.isArray(item.labels) ? item.labels.slice(0, 12).map(l => str(l, 24)) : [];
    const values = Array.isArray(item.values) ? item.values.slice(0, 12).map(v => num(v, -1e9, 1e9, 0)) : [];
    const n = Math.min(labels.length || values.length, values.length);
    if (!n) return [];
    const x = num(item.x, 0, SKETCH_W - 300, 200), y = num(item.y, 0, SKETCH_H - 200, 150);
    const w = num(item.w, 300, SKETCH_W - x, 900), h = num(item.h, 200, SKETCH_H - y, 560);
    const out: SceneElement[] = [];
    const title = str(item.title || item.label, 80);
    if (title) out.push(text(x, y - 52, w, title, z, { size: 30, bold: true }));

    if (type === 'pie') {
        const total = values.slice(0, n).reduce((s, v) => s + Math.max(0, v), 0) || 1;
        const r = Math.min(w * 0.35, h / 2 - 10), cx = x + r + 10, cy = y + h / 2;
        let a0 = -Math.PI / 2;
        values.slice(0, n).forEach((v, i) => {
            const a1 = a0 + (Math.max(0, v) / total) * Math.PI * 2;
            const pts = [cx, cy];
            for (let k = 0; k <= 24; k++) { const a = a0 + (a1 - a0) * (k / 24); pts.push(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
            const c = SERIES[i % SERIES.length];
            out.push({ element_id: id(), kind: 'polygon', z: z + i * 0.01, data: { points: pts, stroke: '#ffffff', fill: COLOURS[c], width: 2 } } as SceneElement);
            const ly = y + 20 + i * 38;
            out.push({ element_id: id(), kind: 'rect', z: z + 0.5, data: { x: x + 2 * r + 50, y: ly, w: 24, h: 24, stroke: COLOURS[c], fill: COLOURS[c], width: 1 } } as SceneElement);
            out.push(text(x + 2 * r + 84, ly - 6, w - 2 * r - 90, `${labels[i] || ''}: ${fmt(v)} (${Math.round((Math.max(0, v) / total) * 100)}%)`, z + 0.5, { size: 22, align: 'left' }));
            a0 = a1;
        });
        return out;
    }

    const max = Math.max(...values.slice(0, n), 0), min = Math.min(...values.slice(0, n), 0);
    const span = max - min || 1;
    const baseY = y + h - 40, top = y + 10;
    const yOf = (v: number) => baseY - ((v - min) / span) * (baseY - top);
    // Axes.
    out.push({ element_id: id(), kind: 'line', z, data: { x: x + 60, y: top, w: 0, h: baseY - top, stroke: COLOURS.grey, width: 2 } } as SceneElement);
    out.push({ element_id: id(), kind: 'line', z, data: { x: x + 60, y: yOf(0), w: w - 60, h: 0, stroke: COLOURS.grey, width: 2 } } as SceneElement);
    const slot = (w - 80) / n;
    const pts: number[] = [];
    values.slice(0, n).forEach((v, i) => {
        const cx = x + 70 + slot * i + slot / 2;
        if (type === 'bar') {
            const bw = Math.min(90, slot * 0.6);
            const y0 = yOf(Math.max(0, v)), y1 = yOf(Math.min(0, v));
            out.push({ element_id: id(), kind: 'rect', z: z + 0.1, data: { x: cx - bw / 2, y: y0, w: bw, h: Math.max(2, y1 - y0), stroke: COLOURS.blue, fill: FILLS.blue, width: 3 } } as SceneElement);
        } else {
            pts.push(cx, yOf(v));
            out.push({ element_id: id(), kind: 'ellipse', z: z + 0.2, data: { x: cx - 7, y: yOf(v) - 7, w: 14, h: 14, stroke: COLOURS.blue, fill: COLOURS.blue, width: 2 } } as SceneElement);
        }
        out.push(text(cx - slot / 2, yOf(v) - 36, slot, fmt(v), z + 0.3, { size: 20, colour: COLOURS.blue }));
        out.push(text(cx - slot / 2, baseY + 8, slot, labels[i] || '', z + 0.3, { size: 20, colour: COLOURS.grey }));
    });
    if (type === 'line' && pts.length >= 4) {
        out.push({ element_id: id(), kind: 'pen', z: z + 0.15, data: { points: pts, stroke: COLOURS.blue, width: 4 } } as SceneElement);
    }
    return out;
}

function fmt(v: number): string {
    return Math.abs(v) >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : String(Math.round(v * 100) / 100);
}

/** The model's `sketch`, or null. Steps without a drawable item are kept only if they speak. */
export function normaliseSketch(raw: unknown): Sketch | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Raw;
    const rawSteps = Array.isArray(r.steps) ? r.steps : Array.isArray(r.items) ? [{ say: r.say, items: r.items }] : [];
    const anchors = new Map<string, Anchor>();
    const steps: SketchStep[] = [];
    let z = 1, total = 0, charts = 0;
    for (const s of rawSteps.slice(0, MAX_STEPS)) {
        if (!s || typeof s !== 'object') continue;
        const step = s as Raw;
        const items = Array.isArray(step.items) ? step.items : step.shape ? [step] : [];
        const elements: SceneElement[] = [];
        for (const item of items) {
            if (total >= MAX_ITEMS || !item || typeof item !== 'object') continue;
            const made = shape(item as Raw, z, anchors);
            z += 1;
            if (made.length) { elements.push(...made); total += 1; if (str((item as Raw).shape || (item as Raw).kind).toLowerCase() === 'chart') charts += 1; }
        }
        const say = str(step.say, 400);
        if (elements.length || say) steps.push({ say, elements });
    }
    if (!steps.some(s => s.elements.length)) return null;
    return { title: str(r.title, 120) || 'Sketch', steps, chart: total > 0 && charts === total };
}

/** "draw", "sketch", "diagram", "chart", "graph", "visualize", "illustrate" - in the main languages. */
const DRAW_RE = /\b(draw|sketch|diagram|illustrate|visuali[sz]e|chart|graph|plot|whiteboard|canvas)\b|ارسم|رسم|مخطط|رسم بياني|画|图表|示意图/i;
export const wantsDrawing = (q: string): boolean => DRAW_RE.test(q || '');

/** "my results", "my scores", "how am I doing" with a chart word: a graph of the reader's own record. */
const RESULTS_RE = /\b(results?|scores?|grades?|marks?|progress|performance|how am i doing)\b|نتائجي|نتائج|درجاتي|成绩|分数/i;
const CHART_RE = /\b(chart|graph|plot|visuali[sz]e|show)\b|رسم بياني|مخطط|图表|图/i;
export const wantsResultsChart = (q: string): boolean => RESULTS_RE.test(q || '') && CHART_RE.test(q || '');

/** A graph of best scores, one bar per quiz or exam. Real numbers only; null when there are none. */
export function resultsSketch(rows: Array<{ title: string; score: number; passed: boolean }>, kind: string): Sketch | null {
    const list = rows.filter(r => Number.isFinite(r.score)).slice(0, 12);
    if (!list.length) return null;
    const avg = Math.round(list.reduce((s, r) => s + r.score, 0) / list.length);
    const passed = list.filter(r => r.passed).length;
    return normaliseSketch({ title: `Your ${kind} results`, steps: [{
        say: `Your best score in each ${kind.replace(/s$/, '')}: ${passed} of ${list.length} passed, average ${avg}%.`,
        items: [{ shape: 'chart', type: 'bar', title: `Best score per ${kind.replace(/s$/, '')} (%)`,
                  labels: list.map(r => r.title.slice(0, 22)), values: list.map(r => Math.round(r.score)) }],
    }] });
}

/** What the model is told about drawing. Short: it rides on every full prompt. */
export function sketchPrompt(): string {
    return `DRAWING (a whiteboard you can draw on): when the reader asks you to draw, sketch,
diagram, chart, graph or visualise something - or a picture would clearly explain it
better than words - add "sketch" to your JSON. The sheet is 1600 wide x 900 high.
  "sketch": {"title": "...", "steps": [
     {"say": "<one spoken sentence for this step>", "items": [
        {"shape": "box|circle|diamond|note", "id": "short name", "label": "...", "x": 100, "y": 120, "w": 260, "h": 120, "color": "blue"},
        {"shape": "arrow", "from": "<id>", "to": "<id>", "label": "optional"},
        {"shape": "text|title", "label": "...", "x": 100, "y": 40},
        {"shape": "formula", "label": "r = C / (2π)", "x": 820, "y": 200},
        {"shape": "line", "x": 100, "y": 300, "x2": 400, "y2": 300, "label": "r"},
        {"shape": "chart", "type": "bar|line|pie", "title": "...", "labels": ["A","B"], "values": [3,5], "x": 200, "y": 150, "w": 900, "h": 560}
     ]}]}
  Colours: blue, red, green, orange, purple, teal, pink, grey. 2-6 steps, each adding a
  few items, building the picture as you explain. For math, physics and science WRITE the
  formulas ("formula" items), draw the figure on the left half, and work a numeric example. Keep shapes inside the sheet and
  apart from each other. Chart values must be real (from the reader, the record or
  well-known facts) - never invent statistics; say where the numbers come from.
  Draw CONCEPTS (flows, architectures, relationships). Never draw a picture of a
  tool or its screen: for a tool, the real playground is the answer.

CHOOSING THE MEDIUM - pick what fits the question, at most TWO per reply, never all of them:
  * a concept, architecture or flow  -> "sketch" (the explanation board, drawn step by step)
  * numbers, results, comparisons    -> "sketch" with ONLY a chart item (shown as a graph)
  * a topic with several parts       -> "lesson" (a slideshow the reader can step through)
  * doing it in a tool               -> "drive" in the real playground (only when they asked to be shown)
  Keep "say" short when you add a visual: the visual carries the detail.`;
}

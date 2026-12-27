/**
 * The concept illustrations behind "Definitions and explanation", as NARRATED
 * 2D explainers rather than 3D boxes.
 *
 * Each scene is a short storyboard: a handful of BEATS, every one with a
 * caption that says what is happening ("The request travels to the server"),
 * drawn with recognisable objects - a laptop with a page on its screen, a
 * server rack whose LEDs blink while it works, a database cylinder whose rows
 * light up as a query scans them, an envelope that carries "GET /" one way and
 * "200 OK" back. The motion only ever shows the thing the caption describes,
 * so a student can follow it step by step, pause it, or jump to a step.
 *
 * Plain module: no Vue, no DOM beyond the CanvasRenderingContext2D it is
 * handed, so `check:labdocs` can read the beat lists in node. Captions are
 * English content (like the rest of the glossary) and are rendered by the
 * component as text nodes, never as markup.
 */
import type { SceneKind } from '@/utils/labDocs';

export interface ExplainPalette {
    ink: string; muted: string; accent: string; accent2: string; accent3: string;
    surface: string; good: string; bad: string;
}

/** Logical drawing size; the canvas is scaled to fit. */
export const W = 960;
export const H = 440;

export interface Beat { caption: string; dur: number }

export interface Frame {
    /** Seconds since the scene started (drives idle motion: LEDs, spinning gears). */
    t: number;
    /** Current beat index. */
    beat: number;
    /** 0..1 progress through the current beat. */
    k: number;
}

export interface Explainer { beats: Beat[]; draw(g: Gfx, f: Frame): void }

type Builder = (labels: string[]) => Explainer;

// ---------------------------------------------------------------------------
// Drawing kit
// ---------------------------------------------------------------------------

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** Progress of a sub-window [a,b] of the beat, eased. */
const win = (k: number, a: number, b: number) => ease(clamp((k - a) / (b - a)));

function luminance(color: string): number {
    const m = color.match(/#([0-9a-f]{6})/i);
    let r = 200, g = 200, b = 200;
    if (m) { r = parseInt(m[1].slice(0, 2), 16); g = parseInt(m[1].slice(2, 4), 16); b = parseInt(m[1].slice(4, 6), 16); }
    else {
        const n = color.match(/(\d+(\.\d+)?)/g);
        if (n && n.length >= 3) [r, g, b] = n.slice(0, 3).map(Number);
    }
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export class Gfx {
    readonly dark: boolean;
    readonly c: {
        bg1: string; bg2: string; ink: string; soft: string; line: string;
        body: string; bodyEdge: string; screen: string; a1: string; a2: string; a3: string;
        good: string; bad: string; paper: string;
    };
    constructor(readonly ctx: CanvasRenderingContext2D, p: ExplainPalette) {
        // The stage paints its own background, so the illustration has a known
        // ground in every galaxy: deep navy under light ink, soft paper under dark.
        this.dark = luminance(p.ink) > 0.5;
        this.c = this.dark
            ? { bg1: '#141a2e', bg2: '#0b1020', ink: '#eef2ff', soft: '#a5b0cc', line: 'rgba(165,176,204,0.35)',
                body: '#2a3352', bodyEdge: '#4a5680', screen: '#0d1326', a1: p.accent, a2: p.accent2, a3: p.accent3,
                good: '#34d399', bad: '#f87171', paper: '#f8fafc' }
            : { bg1: '#ffffff', bg2: '#eef2f9', ink: '#1e293b', soft: '#5b6680', line: 'rgba(71,85,105,0.3)',
                body: '#dfe5f0', bodyEdge: '#9aa6bd', screen: '#1e293b', a1: p.accent, a2: p.accent2, a3: p.accent3,
                good: '#059669', bad: '#dc2626', paper: '#ffffff' };
    }

    background() {
        const { ctx, c } = this;
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, c.bg1); g.addColorStop(1, c.bg2);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        // faint dotted grid: a workbench, not empty space
        ctx.fillStyle = c.line;
        for (let x = 24; x < W; x += 32) for (let y = 24; y < H; y += 32) ctx.fillRect(x, y, 1.4, 1.4);
    }

    rr(x: number, y: number, w: number, h: number, r: number) {
        const { ctx } = this;
        r = Math.max(0, Math.min(r, w / 2, h / 2));   // a negative radius throws and stops the player
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    fillStroke(fill: string, stroke = this.c.bodyEdge, lw = 2) {
        const { ctx } = this;
        ctx.fillStyle = fill; ctx.fill();
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    }

    shadow(on: boolean) {
        const { ctx } = this;
        ctx.shadowColor = on ? (this.dark ? 'rgba(0,0,0,0.55)' : 'rgba(30,41,59,0.18)') : 'transparent';
        ctx.shadowBlur = on ? 14 : 0;
        ctx.shadowOffsetY = on ? 5 : 0;
    }

    alpha<T>(a: number, fn: () => T): T {
        const { ctx } = this;
        ctx.save(); ctx.globalAlpha *= clamp(a); const r = fn(); ctx.restore(); return r;
    }

    at(x: number, y: number, s: number, fn: () => void, rot = 0) {
        const { ctx } = this;
        ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(s, s); fn(); ctx.restore();
    }

    text(str: string, x: number, y: number, opts: { size?: number; color?: string; weight?: number; align?: CanvasTextAlign; mono?: boolean } = {}) {
        const { ctx } = this;
        ctx.font = `${opts.weight ?? 600} ${opts.size ?? 15}px ${opts.mono ? 'ui-monospace, "Cascadia Code", Consolas, monospace' : 'system-ui, -apple-system, "Segoe UI", sans-serif'}`;
        ctx.fillStyle = opts.color ?? this.c.ink;
        ctx.textAlign = opts.align ?? 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(str, x, y);
    }

    /** A name tag under a device. */
    tag(str: string, x: number, y: number, color?: string) {
        if (!str) return;
        const { ctx } = this;
        ctx.font = '700 14px system-ui, -apple-system, "Segoe UI", sans-serif';
        const w = Math.min(190, ctx.measureText(str).width + 22);
        this.rr(x - w / 2, y - 13, w, 26, 13);
        this.fillStroke(this.dark ? 'rgba(13,19,38,0.85)' : 'rgba(255,255,255,0.92)', color ?? this.c.bodyEdge, 1.5);
        this.text(fit(str, 22), x, y + 1, { size: 14, weight: 700, color: color ?? this.c.ink });
    }

    glow(x: number, y: number, r: number, color: string, a = 0.5) {
        const { ctx } = this;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, withAlpha(color, a)); g.addColorStop(1, withAlpha(color, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }

    /** Arrow from a to b; `k` reveals it (0..1), `flow` animates dashes along it. */
    arrow(ax: number, ay: number, bx: number, by: number, color: string, k = 1, flow?: number, lw = 3) {
        const { ctx } = this;
        if (k <= 0) return;
        const ex = lerp(ax, bx, k), ey = lerp(ay, by, k);
        ctx.save();
        ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round';
        if (flow !== undefined) { ctx.setLineDash([10, 9]); ctx.lineDashOffset = -flow * 40; }
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.setLineDash([]);
        const ang = Math.atan2(by - ay, bx - ax);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - 13 * Math.cos(ang - 0.42), ey - 13 * Math.sin(ang - 0.42));
        ctx.lineTo(ex - 13 * Math.cos(ang + 0.42), ey - 13 * Math.sin(ang + 0.42));
        ctx.closePath(); ctx.fill();
        ctx.restore();
    }

    line(ax: number, ay: number, bx: number, by: number, color = this.c.line, lw = 2, dash?: number[]) {
        const { ctx } = this;
        ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; if (dash) ctx.setLineDash(dash);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.restore();
    }

    // ---- objects -----------------------------------------------------------
    // Every object is drawn around (0,0) at unit scale; place it with at().

    laptop(screen?: (g: Gfx) => void) {
        const { c } = this;
        this.shadow(true);
        this.rr(-62, -78, 124, 82, 8); this.fillStroke(c.body);
        this.shadow(false);
        this.rr(-55, -71, 110, 68, 4); this.fillStroke(c.screen, '');
        if (screen) { this.ctx.save(); this.rr(-55, -71, 110, 68, 4); this.ctx.clip(); screen(this); this.ctx.restore(); }
        this.ctx.beginPath();
        this.ctx.moveTo(-76, 4); this.ctx.lineTo(76, 4); this.ctx.lineTo(68, 16); this.ctx.lineTo(-68, 16); this.ctx.closePath();
        this.fillStroke(c.body);
        this.rr(-14, 6, 28, 4, 2); this.fillStroke(c.bodyEdge, '');
    }

    /** A rack of three units; `busy` 0..1 makes the activity LEDs blink faster. */
    server(t: number, busy = 0.2, color?: string) {
        const { c } = this;
        this.shadow(true);
        this.rr(-46, -92, 92, 124, 8); this.fillStroke(c.body);
        this.shadow(false);
        for (let i = 0; i < 3; i += 1) {
            const y = -84 + i * 38;
            this.rr(-38, y, 76, 30, 5); this.fillStroke(this.dark ? '#1b2340' : '#f4f7fc');
            for (let v = 0; v < 4; v += 1) { this.rr(-30 + v * 8, y + 9, 4, 12, 1); this.fillStroke(c.bodyEdge, ''); }
            const blink = Math.sin(t * (3 + busy * 14) + i * 1.7) > (0.4 - busy);
            this.ctx.fillStyle = blink ? (color ?? c.good) : (this.dark ? '#334155' : '#cbd5e1');
            this.ctx.beginPath(); this.ctx.arc(26, y + 15, 4, 0, Math.PI * 2); this.ctx.fill();
            this.ctx.fillStyle = c.a1;
            this.ctx.beginPath(); this.ctx.arc(14, y + 15, 3, 0, Math.PI * 2); this.ctx.fill();
        }
    }

    database(color: string, fill = 1) {
        const { ctx, c } = this;
        const w = 70, h = 96;
        this.shadow(true);
        ctx.beginPath();
        ctx.ellipse(0, -h / 2, w, 18, 0, Math.PI, 0);
        ctx.lineTo(w, h / 2); ctx.ellipse(0, h / 2, w, 18, 0, 0, Math.PI); ctx.closePath();
        this.fillStroke(color, c.bodyEdge);
        this.shadow(false);
        for (let i = 1; i <= 2; i += 1) {
            ctx.beginPath(); ctx.ellipse(0, -h / 2 + (h * i) / 3, w, 18, 0, 0, Math.PI);
            ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; ctx.stroke();
        }
        ctx.beginPath(); ctx.ellipse(0, -h / 2, w, 18, 0, 0, Math.PI * 2);
        this.fillStroke(shade(color, 0.18), c.bodyEdge);
        if (fill < 1) {
            ctx.beginPath(); ctx.ellipse(0, -h / 2, w * 0.7, 11, 0, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fill();
        }
    }

    /** A page with a folded corner and text lines. */
    doc(color: string, lines = 4, title?: string) {
        const { ctx, c } = this;
        this.shadow(true);
        ctx.beginPath();
        ctx.moveTo(-30, -40); ctx.lineTo(16, -40); ctx.lineTo(30, -26); ctx.lineTo(30, 40); ctx.lineTo(-30, 40); ctx.closePath();
        this.fillStroke(c.paper, c.bodyEdge);
        this.shadow(false);
        ctx.beginPath(); ctx.moveTo(16, -40); ctx.lineTo(16, -26); ctx.lineTo(30, -26); ctx.closePath();
        this.fillStroke(shade(c.paper, 0.12), c.bodyEdge, 1.5);
        this.rr(-22, -30, 30, 7, 3); this.fillStroke(color, '');
        for (let i = 0; i < lines; i += 1) { this.rr(-22, -14 + i * 11, i % 2 ? 34 : 44, 5, 2.5); this.fillStroke('#cbd5e1', ''); }
        if (title) this.text(title, 0, 52, { size: 12, color: c.soft });
    }

    /** An envelope with a short label on it - a request, a response, a message. */
    envelope(color: string, label = '') {
        const { ctx } = this;
        this.shadow(true);
        this.rr(-34, -22, 68, 44, 6); this.fillStroke('#ffffff', color, 2.5);
        this.shadow(false);
        ctx.beginPath(); ctx.moveTo(-32, -20); ctx.lineTo(0, 4); ctx.lineTo(32, -20);
        ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
        if (label) {
            ctx.font = '700 12px ui-monospace, Consolas, monospace';
            const w = ctx.measureText(label).width + 12;
            this.rr(-w / 2, 12, w, 18, 5); this.fillStroke(color, '');
            this.text(label, 0, 21.5, { size: 12, color: '#ffffff', mono: true, weight: 700 });
        }
    }

    container(color: string, name = '') {
        const { ctx } = this;
        this.shadow(true);
        this.rr(-60, -32, 120, 64, 4); this.fillStroke(color, shade(color, 0.3), 2);
        this.shadow(false);
        ctx.strokeStyle = shade(color, 0.25); ctx.lineWidth = 2;
        for (let x = -48; x <= 48; x += 12) { ctx.beginPath(); ctx.moveTo(x, -26); ctx.lineTo(x, 26); ctx.stroke(); }
        if (name) {
            this.rr(-44, -12, 88, 24, 5); this.fillStroke('rgba(255,255,255,0.92)', '');
            this.text(fit(name, 12), 0, 0.5, { size: 12, color: '#1e293b', weight: 700 });
        }
    }

    cloud(color: string) {
        const { ctx } = this;
        this.shadow(true);
        ctx.beginPath();
        ctx.arc(-50, 10, 34, Math.PI * 0.5, Math.PI * 1.5);
        ctx.arc(-14, -22, 42, Math.PI, Math.PI * 1.85);
        ctx.arc(36, -10, 34, Math.PI * 1.3, Math.PI * 0.1);
        ctx.arc(52, 22, 22, Math.PI * 1.6, Math.PI * 0.5);
        ctx.closePath();
        this.fillStroke(color, shade(color, 0.25), 2);
        this.shadow(false);
    }

    person(color: string) {
        const { ctx } = this;
        this.shadow(true);
        ctx.beginPath(); ctx.arc(0, -30, 16, 0, Math.PI * 2); this.fillStroke(color, shade(color, 0.3));
        ctx.beginPath(); ctx.moveTo(-28, 26); ctx.quadraticCurveTo(-28, -6, 0, -8); ctx.quadraticCurveTo(28, -6, 28, 26); ctx.closePath();
        this.fillStroke(color, shade(color, 0.3));
        this.shadow(false);
    }

    gear(color: string, angle: number, teeth = 8) {
        const { ctx } = this;
        ctx.save(); ctx.rotate(angle);
        ctx.beginPath();
        for (let i = 0; i < teeth * 2; i += 1) {
            const r = i % 2 ? 18 : 24;
            const a = (i / (teeth * 2)) * Math.PI * 2;
            ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath(); this.fillStroke(color, shade(color, 0.3), 1.5);
        ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fillStyle = this.c.bg1; ctx.fill();
        ctx.restore();
    }

    lock(color: string, open = 0) {
        const { ctx } = this;
        ctx.beginPath();
        ctx.arc(0, -14 - open * 12, 16, Math.PI, 0);
        ctx.lineTo(16, -2 - open * 12);
        ctx.moveTo(-16, -14 - open * 12); ctx.lineTo(-16, -2);
        ctx.strokeStyle = shade(color, 0.2); ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke();
        this.shadow(true);
        this.rr(-24, -4, 48, 38, 7); this.fillStroke(color, shade(color, 0.3));
        this.shadow(false);
        ctx.beginPath(); ctx.arc(0, 12, 5, 0, Math.PI * 2); ctx.fillStyle = this.c.screen; ctx.fill();
        ctx.fillRect(-2, 12, 4, 11);
    }

    shield(color: string) {
        const { ctx } = this;
        this.shadow(true);
        ctx.beginPath();
        ctx.moveTo(0, -42); ctx.quadraticCurveTo(22, -30, 38, -30); ctx.quadraticCurveTo(40, 22, 0, 44);
        ctx.quadraticCurveTo(-40, 22, -38, -30); ctx.quadraticCurveTo(-22, -30, 0, -42); ctx.closePath();
        this.fillStroke(color, shade(color, 0.3), 2);
        this.shadow(false);
    }

    key(color: string) {
        const { ctx } = this;
        ctx.beginPath(); ctx.arc(-20, 0, 13, 0, Math.PI * 2); ctx.lineWidth = 6; ctx.strokeStyle = color; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(28, 0); ctx.moveTo(18, 0); ctx.lineTo(18, 10); ctx.moveTo(26, 0); ctx.lineTo(26, 8); ctx.stroke();
    }

    check(color: string) {
        const { ctx } = this;
        ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
        ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-2, 7); ctx.lineTo(9, -6);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.stroke();
    }

    cross(color: string) {
        const { ctx } = this;
        ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
        ctx.beginPath(); ctx.moveTo(-7, -7); ctx.lineTo(7, 7); ctx.moveTo(7, -7); ctx.lineTo(-7, 7);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.stroke();
    }

    router(color: string, t: number) {
        const { ctx } = this;
        this.shadow(true);
        ctx.beginPath(); ctx.ellipse(0, 10, 44, 14, 0, 0, Math.PI); ctx.lineTo(-44, -6);
        ctx.ellipse(0, -6, 44, 14, 0, Math.PI, 0, true); ctx.closePath();
        this.fillStroke(shade(color, 0.12), shade(color, 0.35));
        this.shadow(false);
        ctx.beginPath(); ctx.ellipse(0, -6, 44, 14, 0, 0, Math.PI * 2); this.fillStroke(color, shade(color, 0.35));
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
        for (const [dx, dy] of [[1, 0], [-1, 0]]) {
            ctx.beginPath(); ctx.moveTo(dx * 8, -6 + dy); ctx.lineTo(dx * 28, -6); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(dx * 28, -6); ctx.lineTo(dx * 22, -10); ctx.moveTo(dx * 28, -6); ctx.lineTo(dx * 22, -2); ctx.stroke();
        }
        ctx.fillStyle = Math.sin(t * 6) > 0 ? this.c.good : 'rgba(255,255,255,0.4)';
        ctx.beginPath(); ctx.arc(30, 10, 3, 0, Math.PI * 2); ctx.fill();
    }

    folder(color: string, open = 0) {
        const { ctx } = this;
        this.shadow(true);
        ctx.beginPath();
        ctx.moveTo(-30, -20); ctx.lineTo(-10, -20); ctx.lineTo(-4, -14); ctx.lineTo(30, -14); ctx.lineTo(30, 20); ctx.lineTo(-30, 20); ctx.closePath();
        this.fillStroke(shade(color, 0.15), shade(color, 0.35));
        this.shadow(false);
        ctx.beginPath();
        ctx.moveTo(-30, -6 + open * 4); ctx.lineTo(30, -6 - open * 4); ctx.lineTo(30, 20); ctx.lineTo(-30, 20); ctx.closePath();
        this.fillStroke(color, shade(color, 0.35));
    }

    car(color: string) {
        const { ctx } = this;
        this.shadow(true);
        ctx.beginPath();
        ctx.moveTo(-70, 10); ctx.lineTo(-62, -8); ctx.lineTo(-30, -14); ctx.lineTo(-14, -34); ctx.lineTo(30, -34);
        ctx.lineTo(48, -14); ctx.lineTo(68, -10); ctx.lineTo(72, 10); ctx.closePath();
        this.fillStroke(color, shade(color, 0.35), 2);
        this.shadow(false);
        ctx.beginPath(); ctx.moveTo(-24, -14); ctx.lineTo(-10, -29); ctx.lineTo(8, -29); ctx.lineTo(8, -14); ctx.closePath();
        ctx.moveTo(14, -14); ctx.lineTo(14, -29); ctx.lineTo(28, -29); ctx.lineTo(40, -14); ctx.closePath();
        ctx.fillStyle = 'rgba(186,230,253,0.9)'; ctx.fill();
        for (const x of [-42, 44]) {
            ctx.beginPath(); ctx.arc(x, 12, 14, 0, Math.PI * 2); ctx.fillStyle = '#1f2937'; ctx.fill();
            ctx.beginPath(); ctx.arc(x, 12, 6, 0, Math.PI * 2); ctx.fillStyle = '#9ca3af'; ctx.fill();
        }
        // roof sensor
        this.rr(-6, -42, 14, 8, 3); this.fillStroke('#334155', '');
    }

    /** A small neural network diagram; `activity` lights the connections. */
    network(color: string, t: number, activity: number) {
        const { ctx } = this;
        const layers = [3, 4, 4, 2];
        const pos = layers.map((n, li) => Array.from({ length: n }, (_, i) => [-75 + li * 50, (i - (n - 1) / 2) * 30]));
        for (let li = 0; li < layers.length - 1; li += 1) {
            for (const [ax, ay] of pos[li]) for (const [bx, by] of pos[li + 1]) {
                const w = 0.5 + 0.5 * Math.sin(ax * 0.07 + by * 0.11 + t * 3);
                ctx.strokeStyle = withAlpha(color, 0.15 + activity * w * 0.7);
                ctx.lineWidth = 1 + activity * w * 2;
                ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
            }
        }
        pos.flat().forEach(([x, y], i) => {
            ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2);
            const on = activity * (0.5 + 0.5 * Math.sin(t * 4 + i));
            ctx.fillStyle = on > 0.5 ? color : this.c.body; ctx.fill();
            ctx.strokeStyle = shade(color, 0.3); ctx.lineWidth = 2; ctx.stroke();
        });
    }
}

// ---------------------------------------------------------------------------
// Colour helpers
// ---------------------------------------------------------------------------

function parse(color: string): [number, number, number] {
    const m = color.match(/#([0-9a-f]{3,8})/i);
    if (m) {
        let h = m[1];
        if (h.length === 3) h = h.split('').map(ch => ch + ch).join('');
        return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    const n = color.match(/(\d+(\.\d+)?)/g);
    return n && n.length >= 3 ? [Number(n[0]), Number(n[1]), Number(n[2])] : [102, 126, 234];
}
export function withAlpha(color: string, a: number) { const [r, g, b] = parse(color); return `rgba(${r},${g},${b},${clamp(a)})`; }
/** Darken (amount > 0) a colour. */
export function shade(color: string, amount: number) {
    const [r, g, b] = parse(color);
    const f = 1 - amount;
    return `rgb(${Math.round(r * f)},${Math.round(g * f)},${Math.round(b * f)})`;
}
export function fit(s: string, max: number) { return s.length > max ? `${s.slice(0, max - 1)}…` : s; }

const nameOr = (labels: string[], i: number, fallback: string) => (labels[i] && labels[i].trim()) || fallback;
/** Position along a path a->b, lifted in an arc. */
const along = (ax: number, ay: number, bx: number, by: number, k: number, lift = 0): [number, number] =>
    [lerp(ax, bx, k), lerp(ay, by, k) - Math.sin(k * Math.PI) * lift];

// ---------------------------------------------------------------------------
// The eighteen scenes
// ---------------------------------------------------------------------------

const SCENES: Record<SceneKind, Builder> = {
    'client-server': (L) => {
        const client = nameOr(L, 0, 'Client');
        const middle = L.length >= 3 ? L[1] : '';
        const server = nameOr(L, L.length >= 3 ? 2 : 1, 'Server');
        return {
            beats: [
                { caption: `1. ${client} builds a request: a method (GET), a path and headers.`, dur: 3 },
                { caption: `2. The request travels across the network${middle ? ` through ${middle}` : ''} to ${server}.`, dur: 3 },
                { caption: `3. ${server} handles it: it runs code and reads the data it needs.`, dur: 3 },
                { caption: `4. ${server} sends a response (status 200 OK plus a body) and ${client} shows the result.`, dur: 3.4 },
            ],
            draw(g, { t, beat, k }) {
                const cx = 160, sx = 800, y = 285;
                if (middle) {
                    g.at(480, y + 10, 1, () => g.router(g.c.a3, t));
                    g.tag(middle, 480, y + 60);
                }
                g.line(cx + 80, y, sx - 60, y, g.c.line, 2, [6, 8]);
                const pageLines = beat >= 3 ? win(k, 0.5, 1) : 0;
                g.at(cx, y + 30, 1.25, () => g.laptop((gg) => {
                    gg.rr(-55, -71, 110, 12, 0); gg.fillStroke(gg.c.a1, '');
                    gg.text(beat === 0 ? 'GET /orders' : '', 0, -40, { size: 9, mono: true, color: '#e2e8f0' });
                    for (let i = 0; i < 4; i += 1) gg.alpha(pageLines, () => { gg.rr(-46, -52 + i * 12, i ? 70 : 50, 6, 3); gg.fillStroke(i ? '#94a3b8' : gg.c.a2, ''); });
                }));
                g.tag(client, cx, y + 70);
                const busy = beat === 2 ? 1 : 0.15;
                g.at(sx, y + 20, 1.15, () => g.server(t, busy));
                if (beat === 2) g.at(sx + 70, y - 70, 1, () => g.gear(g.c.a2, t * 3));
                g.tag(server, sx, y + 70);
                if (beat === 0) {
                    const p = win(k, 0.1, 0.7);
                    g.alpha(p, () => g.at(cx + 110, y - 40, 0.6 + 0.4 * p, () => g.envelope(g.c.a1, 'GET /')));
                } else if (beat === 1) {
                    const [x, yy] = along(cx + 110, y - 40, sx - 100, y - 40, ease(k), 40);
                    g.at(x, yy, 1, () => g.envelope(g.c.a1, 'GET /'));
                } else if (beat === 2) {
                    g.glow(sx, y - 20, 110, g.c.a2, 0.25 + 0.15 * Math.sin(t * 6));
                    g.text('reading data…', sx, y - 110, { size: 13, color: g.c.soft });
                } else {
                    const [x, yy] = along(sx - 100, y - 40, cx + 110, y - 40, win(k, 0, 0.6), 40);
                    g.alpha(1 - win(k, 0.6, 0.8), () => g.at(x, yy, 1, () => g.envelope(g.c.good, '200 OK')));
                    if (k > 0.75) g.at(cx + 90, y - 80, 0.8, () => g.check(g.c.good));
                }
            },
        };
    },

    layers: (L) => {
        const names = L.length ? L : ['Application', 'Transport', 'Network', 'Link'];
        const n = names.length;
        return {
            beats: [
                { caption: `1. Data starts at the top layer, ${names[0]}.`, dur: 2.6 },
                { caption: '2. On the way down, every layer wraps the data with its own header.', dur: 3.6 },
                { caption: `3. The bottom layer, ${names[n - 1]}, puts it on the wire.`, dur: 2.6 },
                { caption: '4. The receiver unwraps it in reverse, layer by layer, back to the data.', dur: 3.6 },
            ],
            draw(g, { beat, k }) {
                const top = 70, gap = Math.min(70, 300 / n), lx = 120, rx = 600, w = 240;
                const cols = [g.c.a1, g.c.a2, g.c.a3, g.c.good, '#f59e0b', '#8b5cf6'];
                for (const x0 of [lx, rx]) names.forEach((name, i) => {
                    g.rr(x0, top + i * gap, w, gap - 12, 10);
                    g.fillStroke(withAlpha(cols[i % cols.length], 0.18), cols[i % cols.length], 2);
                    g.text(fit(name, 22), x0 + w / 2, top + i * gap + (gap - 12) / 2, { size: 15, weight: 700 });
                });
                g.text('Sender', lx + w / 2, 40, { size: 14, color: g.c.soft });
                g.text('Receiver', rx + w / 2, 40, { size: 14, color: g.c.soft });
                const wire = top + n * gap + 10;
                g.line(lx + w / 2, wire, rx + w / 2, wire, g.c.soft, 3);
                // the packet: data plus one header band per layer passed
                let x = lx + w + 40, level = 0, wrapped = 0;
                if (beat === 0) { level = 0; wrapped = 0; }
                else if (beat === 1) { level = k * (n - 1); wrapped = Math.floor(level + 0.001) + 1; }
                else if (beat === 2) { level = n - 1; wrapped = n; x = lerp(lx + w + 40, rx - 70, ease(k)); }
                else { level = (n - 1) * (1 - k); wrapped = Math.max(1, Math.ceil(level + 0.001)); x = rx - 70; }
                const y = top + level * gap + (gap - 12) / 2;
                const pw = 36 + wrapped * 12;
                g.rr(x - pw / 2, y - 16, pw, 32, 6); g.fillStroke(g.c.paper, g.c.bodyEdge);
                for (let i = 0; i < wrapped; i += 1) { g.rr(x - pw / 2 + 3 + i * 12, y - 13, 9, 26, 3); g.fillStroke(cols[(n - 1 - i + n) % n % cols.length] ?? g.c.a1, ''); }
                g.text('data', x + pw / 2 - 18, y, { size: 11, mono: true, color: '#1e293b' });
            },
        };
    },

    pipeline: (L) => {
        const names = (L.length >= 2 ? L : [...L, ...['Extract', 'Transform', 'Load'].slice(L.length)]).slice(0, 5);
        const n = names.length;
        return {
            beats: [
                ...names.map((name, i) => ({ caption: `${i + 1}. ${name}: the item ${i === 0 ? 'enters the pipeline' : i === n - 1 ? 'reaches its final stage' : 'is processed and passed on'}.`, dur: 2.4 })),
                { caption: `${n + 1}. Every item flows through the same stages automatically: the output is ready.`, dur: 2.8 },
            ],
            draw(g, { t, beat, k }) {
                const xs = names.map((_, i) => 110 + (i * 740) / Math.max(1, n - 1));
                const y = 220;
                // conveyor
                g.rr(60, y + 52, 840, 16, 8); g.fillStroke(g.c.body);
                for (let x = 70 + ((t * 40) % 30); x < 890; x += 30) g.line(x, y + 54, x - 8, y + 66, g.c.bodyEdge, 2);
                const cols = [g.c.a1, g.c.a2, g.c.a3, g.c.good, '#f59e0b'];
                names.forEach((name, i) => {
                    const active = beat === i || beat === n;
                    if (active) g.glow(xs[i], y, 80, cols[i], 0.3);
                    g.at(xs[i], y - 10, 1, () => {
                        g.rr(-48, -46, 96, 86, 12); g.fillStroke(active ? withAlpha(cols[i], 0.25) : g.c.body, cols[i], 2.5);
                        g.at(0, -6, 1, () => g.gear(cols[i], active ? t * 2.5 : 0));
                    });
                    g.tag(name, xs[i], y + 100, active ? cols[i] : undefined);
                    if (i < n - 1) g.arrow(xs[i] + 56, y - 10, xs[i + 1] - 56, y - 10, g.c.soft, 1, active ? t : undefined, 2.5);
                });
                const stageAt = Math.min(beat, n - 1);
                const pos = beat < n ? lerp(xs[Math.max(0, stageAt - 1)], xs[stageAt], beat === 0 ? 1 : ease(k)) : lerp(xs[n - 1], 920, ease(k));
                const col = cols[stageAt];
                g.at(pos, y + 28, 0.55, () => g.doc(col, 2 + Math.min(stageAt, 3)));
                if (beat === n && k > 0.6) g.at(880, y - 90, 1, () => g.check(g.c.good));
            },
        };
    },

    cluster: (L) => {
        const control = nameOr(L, 0, 'Control plane');
        const workers = L.slice(1).length ? L.slice(1, 5) : ['Node 1', 'Node 2', 'Node 3'];
        const n = Math.max(2, workers.length);
        return {
            beats: [
                { caption: `1. You tell ${control} the desired state, for example "run 3 copies".`, dur: 3 },
                { caption: `2. ${control} schedules the work onto the workers.`, dur: 3.2 },
                { caption: '3. A worker fails: its work stops and the control plane notices.', dur: 2.8 },
                { caption: '4. The work is rescheduled on a healthy worker, so the desired state is restored.', dur: 3.2 },
            ],
            draw(g, { t, beat, k }) {
                const cx = 480, cy = 110;
                const xs = Array.from({ length: n }, (_, i) => 150 + (i * 660) / (n - 1));
                const wy = 330, failed = 0;
                xs.forEach((x, i) => g.line(cx, cy + 40, x, wy - 60, i === failed && beat >= 2 ? withAlpha(g.c.bad, 0.5) : g.c.line, 2, [5, 6]));
                g.at(cx, cy + 20, 0.85, () => g.server(t, 0.4, g.c.a1));
                g.text('♛', cx, cy - 70, { size: 24, color: g.c.a1 });
                g.tag(control, cx + 120, cy - 10, g.c.a1);
                if (beat === 0) g.alpha(win(k, 0.1, 0.5), () => g.at(cx - 170, cy, 0.8, () => g.doc(g.c.a1, 3, 'replicas: 3')));
                xs.forEach((x, i) => {
                    const dead = i === failed && beat >= 2;
                    g.at(x, wy, 0.75, () => g.alpha(dead ? 0.35 : 1, () => g.server(t, 0.3)));
                    g.tag(workers[i] ?? `Node ${i + 1}`, x, wy + 50, dead ? g.c.bad : undefined);
                    if (dead) g.at(x + 40, wy - 70, 0.9, () => g.cross(g.c.bad));
                });
                // pods: 3 small containers
                const target = [0, 1, n - 1];
                for (let p = 0; p < 3; p += 1) {
                    let node = target[p];
                    if (beat >= 3 && node === failed) node = 1;
                    const wx = xs[node] + (p === 2 && node === 1 ? 30 : 0) - (node === 1 && p === 1 && beat >= 3 ? 30 : 0);
                    let x = wx, y = wy - 78;
                    if (beat === 0) continue;
                    if (beat === 1) { const kk = win(k, p * 0.2, 0.5 + p * 0.2); [x, y] = along(cx, cy + 50, wx, wy - 78, kk, 30); if (kk <= 0) continue; }
                    if (beat === 3 && target[p] === failed) { const kk = win(k, 0.1, 0.7); [x, y] = along(xs[failed], wy - 78, wx, wy - 78, kk, 60); }
                    const dim = beat === 2 && target[p] === failed;
                    g.alpha(dim ? 0.3 : 1, () => g.at(x, y, 0.32, () => g.container(g.c.a2, 'app')));
                }
                if (beat === 3 && k > 0.75) g.at(cx + 120, cy + 50, 0.9, () => g.check(g.c.good));
            },
        };
    },

    database: (L) => {
        const db = nameOr(L, 0, 'Database');
        const table = nameOr(L, 1, 'orders');
        const cols = L.slice(2, 5).length ? L.slice(2, 5) : ['id', 'customer', 'total'];
        return {
            beats: [
                { caption: `1. An application sends a query to ${db}: SELECT … FROM ${table} WHERE …`, dur: 3 },
                { caption: `2. The engine scans the rows of ${table} and tests each one against the condition.`, dur: 3.6 },
                { caption: '3. Only the matching rows are kept.', dur: 2.6 },
                { caption: '4. The matching rows come back to the application as a result set.', dur: 3 },
            ],
            draw(g, { beat, k }) {
                g.at(150, 230, 1, () => g.database(g.c.a1));
                g.tag(db, 150, 320, g.c.a1);
                // query doc
                if (beat === 0) {
                    const [x, y] = along(150, 60, 150, 150, win(k, 0.2, 0.9), 0);
                    g.at(x, y - 20, 1, () => { g.rr(-110, -20, 220, 40, 8); g.fillStroke(g.c.screen, g.c.a1); g.text(`SELECT * FROM ${fit(table, 10)}`, 0, 1, { size: 13, mono: true, color: '#e2e8f0' }); });
                }
                // table
                const tx = 330, ty = 70, cw = 150, rh = 36, rows = 6;
                const matches = [1, 3, 4];
                g.text(table, tx + (cw * cols.length) / 2, ty - 18, { size: 15, weight: 700 });
                cols.forEach((c, i) => { g.rr(tx + i * cw, ty, cw - 4, rh - 4, 5); g.fillStroke(g.c.a1, ''); g.text(fit(c, 14), tx + i * cw + cw / 2 - 2, ty + rh / 2 - 2, { size: 13, color: '#fff', weight: 700 }); });
                const scan = beat === 1 ? k * rows : beat > 1 ? rows : -1;
                for (let r = 0; r < rows; r += 1) {
                    const y = ty + (r + 1) * rh;
                    const isMatch = matches.includes(r);
                    const scanned = r < scan;
                    const keep = beat >= 2 ? isMatch : true;
                    g.alpha(keep ? 1 : 0.25, () => cols.forEach((_, i) => {
                        g.rr(tx + i * cw, y, cw - 4, rh - 4, 5);
                        const hl = scanned && isMatch;
                        g.fillStroke(hl ? withAlpha(g.c.good, 0.28) : g.c.body, hl ? g.c.good : g.c.bodyEdge, 1.2);
                        g.text(i === 0 ? String(101 + r) : i === cols.length - 1 ? `${(r + 2) * 17}.00` : ['Ana', 'Omar', 'Li', 'Sara', 'Yusuf', 'Mia'][r], tx + i * cw + cw / 2 - 2, y + rh / 2 - 2, { size: 13, color: g.c.ink, weight: 500 });
                    }));
                    if (beat === 1 && Math.floor(scan) === r) g.arrow(tx - 40, y + rh / 2 - 2, tx - 8, y + rh / 2 - 2, g.c.a2, 1, undefined, 3);
                }
                if (beat === 3) {
                    const [x, y] = along(tx + 200, 330, 150, 140, ease(k), 60);
                    g.at(x, y, 0.9, () => { g.rr(-60, -24, 120, 48, 8); g.fillStroke(withAlpha(g.c.good, 0.9), ''); g.text('3 rows', 0, 0, { size: 15, color: '#fff', weight: 700 }); });
                }
            },
        };
    },

    storage: (L) => {
        const bucket = nameOr(L, 0, 'Bucket');
        const objs = L.slice(1, 4).length ? L.slice(1, 4) : ['report.pdf', 'photo.jpg', 'data.csv'];
        return {
            beats: [
                { caption: `1. Files are uploaded into ${bucket} as objects.`, dur: 3.4 },
                { caption: '2. Each object is stored under a unique key (its path) together with metadata.', dur: 3 },
                { caption: '3. Anyone with permission reads an object back by its key.', dur: 3 },
            ],
            draw(g, { beat, k }) {
                const bx = 560, by = 250;
                // bucket shape
                const { ctx } = g;
                g.shadow(true);
                ctx.beginPath(); ctx.moveTo(bx - 130, by - 90); ctx.lineTo(bx + 130, by - 90); ctx.lineTo(bx + 100, by + 90); ctx.lineTo(bx - 100, by + 90); ctx.closePath();
                g.fillStroke(withAlpha(g.c.a1, 0.85), shade(g.c.a1, 0.3), 2.5);
                g.shadow(false);
                ctx.beginPath(); ctx.ellipse(bx, by - 90, 130, 18, 0, 0, Math.PI * 2); g.fillStroke(shade(g.c.a1, 0.25), shade(g.c.a1, 0.4));
                g.tag(bucket, bx, by + 120, g.c.a1);
                objs.forEach((name, i) => {
                    const sx = 120, sy = 110 + i * 100;
                    const kk = beat === 0 ? win(k, i * 0.25, 0.4 + i * 0.25) : 1;
                    const slot: [number, number] = [bx - 60 + i * 60, by + 10];
                    const [x, y] = kk >= 1 ? slot : along(sx, sy, slot[0], slot[1], kk, 80);
                    const scale = lerp(0.8, 0.55, kk);
                    if (kk < 1) g.text(name, sx, sy + 56, { size: 12, color: g.c.soft });
                    g.at(x, y, scale, () => g.doc([g.c.a2, g.c.a3, g.c.good][i % 3], 3));
                    if (beat >= 1) {
                        const a = beat === 1 ? win(k, i * 0.2, 0.4 + i * 0.2) : 1;
                        g.alpha(a, () => { g.rr(760, 120 + i * 50, 180, 34, 6); g.fillStroke(g.c.body); g.text(`uploads/${fit(name, 12)}`, 850, 137 + i * 50, { size: 12, mono: true }); });
                        g.alpha(a * 0.6, () => g.line(x + 20, y - 10, 760, 137 + i * 50, g.c.soft, 1.5, [4, 5]));
                    }
                });
                if (beat >= 1) g.text('key  →  object', 850, 92, { size: 13, color: g.c.soft });
                if (beat === 2) {
                    g.at(130, 230, 1, () => g.person(g.c.a3));
                    g.text('GET uploads/' + fit(objs[0], 10), 130, 300, { size: 12, mono: true, color: g.c.soft });
                    const [x, y] = along(bx - 60, by + 10, 200, 210, ease(k), 50);
                    g.at(x, y, 0.55, () => g.doc(g.c.a2, 3));
                }
            },
        };
    },

    containers: (L) => {
        const host = nameOr(L, 0, 'Host');
        const apps = L.slice(1, 4).length ? L.slice(1, 4) : ['web', 'api', 'db'];
        return {
            beats: [
                { caption: '1. An image packages an application with everything it needs (code, libraries, settings).', dur: 3.2 },
                { caption: `2. The container engine on ${host} starts containers from images.`, dur: 3.2 },
                { caption: '3. Each container is isolated from the others, but all share the host\'s kernel.', dur: 3 },
                { caption: '4. Need more capacity? Start more copies of the same image in seconds.', dur: 3 },
            ],
            draw(g, { beat, k }) {
                const base = 360;
                g.rr(140, base - 10, 680, 50, 10); g.fillStroke(g.c.body); g.text(`${fit(host, 20)} — operating system kernel`, 480, base + 15, { size: 14, weight: 700 });
                g.rr(160, base - 60, 640, 40, 10); g.fillStroke(withAlpha(g.c.a3, 0.25), g.c.a3); g.text('Container engine', 480, base - 40, { size: 13, weight: 700 });
                if (beat === 3 || beat === 2) g.alpha(beat === 2 ? 0.35 + 0.25 * Math.sin(k * 12) : 0, () => { g.rr(140, base - 10, 680, 50, 10); g.fillStroke(withAlpha(g.c.a2, 0.4), g.c.a2, 3); });
                // image
                g.at(90, 140, 1, () => {
                    for (let i = 0; i < 3; i += 1) { g.rr(-50, -40 + i * 26, 100, 22, 5); g.fillStroke([g.c.a1, g.c.a2, g.c.good][i], ''); }
                    g.text('app', 0, -29, { size: 11, color: '#fff' }); g.text('libs', 0, -3, { size: 11, color: '#fff' }); g.text('base', 0, 23, { size: 11, color: '#fff' });
                });
                g.text('Image', 90, 200, { size: 13, color: g.c.soft });
                const count = beat === 3 ? apps.length + Math.round(win(k, 0.1, 0.8) * 2) : apps.length;
                for (let i = 0; i < count; i += 1) {
                    const x = 250 + i * (500 / Math.max(1, count - 1 || 1));
                    const shown = beat === 0 ? 0 : beat === 1 ? win(k, i * 0.25, 0.3 + i * 0.25) : 1;
                    if (shown <= 0) continue;
                    const [px, py] = along(90, 140, x, base - 120, shown, 60);
                    const name = apps[i % apps.length];
                    g.at(px, py, 0.75, () => g.container([g.c.a1, g.c.a2, g.c.good][i % 3], name));
                    if (beat === 2) { g.ctx.save(); g.ctx.setLineDash([5, 5]); g.rr(px - 54, py - 34, 108, 68, 8); g.ctx.strokeStyle = g.c.soft; g.ctx.lineWidth = 2; g.ctx.stroke(); g.ctx.restore(); g.line(px, py + 26, px, base - 60, g.c.a2, 2, [3, 4]); }
                }
            },
        };
    },

    network: (L) => {
        const names = L.length >= 2 ? L.slice(0, 5) : ['Laptop', 'Router A', 'Router B', 'Server'];
        const n = names.length;
        return {
            beats: [
                { caption: '1. Devices are joined by links; each has an address.', dur: 2.6 },
                { caption: `2. A packet leaves ${names[0]} addressed to ${names[n - 1]}.`, dur: 2.6 },
                { caption: '3. Each router looks up the destination in its table and forwards it one hop closer.', dur: 3.8 },
                { caption: `4. The packet arrives at ${names[n - 1]}.`, dur: 2.4 },
            ],
            draw(g, { t, beat, k }) {
                const pts = names.map((_, i) => [110 + (i * 740) / (n - 1), 230 + (i % 2 ? -70 : 50)]);
                for (let i = 0; i < n - 1; i += 1) g.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], g.c.soft, 3);
                names.forEach((name, i) => {
                    const [x, y] = pts[i];
                    if (i === 0) g.at(x, y + 20, 0.8, () => g.laptop());
                    else if (i === n - 1) g.at(x, y + 30, 0.7, () => g.server(t, beat === 3 ? 1 : 0.2));
                    else { g.at(x, y, 1, () => g.router(g.c.a3, t)); }
                    g.tag(name, x, y + 70);
                    g.text(i === 0 ? '10.0.0.5' : i === n - 1 ? '203.0.113.9' : `hop ${i}`, x, y - 60, { size: 12, mono: true, color: g.c.soft });
                });
                let pos: [number, number] | null = null;
                if (beat === 1) pos = along(pts[0][0], pts[0][1], pts[1][0], pts[1][1], ease(k) * 0.4, 0);
                if (beat === 2) {
                    const seg = Math.min(n - 2, Math.floor(k * (n - 1)));
                    const kk = ease(clamp(k * (n - 1) - seg));
                    pos = along(pts[seg][0], pts[seg][1], pts[seg + 1][0], pts[seg + 1][1], kk, 0);
                    const r = pts[Math.min(n - 2, seg + 1)];
                    if (seg + 1 < n - 1) g.alpha(1, () => { g.rr(r[0] - 70, r[1] - 120, 140, 40, 6); g.fillStroke(g.c.screen, g.c.a3); g.text('203.0.113.0/24 → next', r[0], r[1] - 100, { size: 11, mono: true, color: '#e2e8f0' }); });
                }
                if (beat === 3) pos = [pts[n - 1][0], pts[n - 1][1] - 10];
                if (pos) g.at(pos[0], pos[1] - 24, 0.55, () => g.envelope(g.c.a1, 'IP'));
                if (beat === 3 && k > 0.4) g.at(pts[n - 1][0] + 60, pts[n - 1][1] - 50, 0.9, () => g.check(g.c.good));
            },
        };
    },

    tree: (L) => {
        const root = nameOr(L, 0, '/');
        const kids = L.slice(1, 5).length ? L.slice(1, 5) : ['home', 'etc', 'var'];
        return {
            beats: [
                { caption: `1. Everything starts at one root: ${root}.`, dur: 2.4 },
                { caption: '2. Folders contain files and further folders, branching out level by level.', dur: 3.4 },
                { caption: `3. A path names the route from the root to one file: ${root.replace(/\/$/, '')}/${kids[0]}/notes.txt`, dur: 3.6 },
            ],
            draw(g, { beat, k }) {
                const rx = 480, ry = 80;
                g.at(rx, ry, 1.1, () => g.folder(g.c.a1, 0.4));
                g.tag(root, rx, ry + 42, g.c.a1);
                const xs = kids.map((_, i) => 160 + (i * 640) / Math.max(1, kids.length - 1));
                kids.forEach((name, i) => {
                    const a = beat === 0 ? 0 : beat === 1 ? win(k, i * 0.15, 0.4 + i * 0.15) : 1;
                    const onPath = beat === 2 && i === 0;
                    g.alpha(a, () => {
                        g.line(rx, ry + 56, xs[i], 200, onPath ? g.c.a2 : g.c.soft, onPath ? 4 : 2);
                        g.at(xs[i], 220, 0.9, () => g.folder(onPath ? g.c.a2 : g.c.a3));
                        g.tag(name, xs[i], 256, onPath ? g.c.a2 : undefined);
                        for (let f = 0; f < 2; f += 1) {
                            const fx = xs[i] - 40 + f * 80, fy = 350;
                            const fa = beat === 1 ? win(k, 0.5 + i * 0.1, 0.8 + i * 0.1) : 1;
                            const fOn = onPath && f === 0;
                            g.alpha(fa, () => {
                                g.line(xs[i], 272, fx, fy - 40, fOn ? g.c.a2 : g.c.line, fOn ? 4 : 2);
                                g.at(fx, fy, 0.5, () => g.doc(fOn ? g.c.a2 : g.c.soft, 3));
                                g.text(i === 0 && f === 0 ? 'notes.txt' : f ? 'b.log' : 'a.conf', fx, fy + 34, { size: 11, color: fOn ? g.c.a2 : g.c.soft, mono: true });
                            });
                        }
                    });
                });
                if (beat === 2) g.glow(xs[0] - 40, 350, 60, g.c.a2, 0.3 + 0.2 * Math.sin(k * 14));
            },
        };
    },

    branches: (L) => {
        const main = nameOr(L, 0, 'main');
        const feat = nameOr(L, 1, 'feature');
        return {
            beats: [
                { caption: `1. ${main} is a line of commits; each commit is a saved snapshot.`, dur: 2.8 },
                { caption: `2. A new branch, ${feat}, starts from the latest commit.`, dur: 2.6 },
                { caption: `3. Work is committed on ${feat} without touching ${main}.`, dur: 3.2 },
                { caption: `4. ${feat} is merged back: ${main} now contains both lines of work.`, dur: 3.2 },
            ],
            draw(g, { beat, k }) {
                const y1 = 280, y2 = 150;
                const mx = [120, 240, 360];
                const fx = [480, 600, 720];
                const mainN = beat === 0 ? Math.max(1, Math.ceil(win(k, 0, 0.8) * 3)) : 3;
                g.line(100, y1, 860, y1, withAlpha(g.c.a1, 0.25), 6);
                g.text(main, 60, y1, { size: 15, weight: 700, color: g.c.a1 });
                for (let i = 1; i < mainN; i += 1) g.line(mx[i - 1], y1, mx[i], y1, g.c.a1, 5);
                mx.slice(0, mainN).forEach((x, i) => { g.ctx.beginPath(); g.ctx.arc(x, y1, 16, 0, Math.PI * 2); g.fillStroke(g.c.a1, shade(g.c.a1, 0.3), 3); g.text(['a1f', 'b27', 'c9e'][i], x, y1 + 34, { size: 12, mono: true, color: g.c.soft }); });
                if (beat >= 1) {
                    const a = beat === 1 ? ease(k) : 1;
                    g.ctx.save(); g.ctx.strokeStyle = g.c.a2; g.ctx.lineWidth = 5; g.ctx.beginPath();
                    g.ctx.moveTo(mx[2], y1); g.ctx.bezierCurveTo(mx[2] + 60, y1, mx[2] + 40, y2, lerp(mx[2], fx[0], a), lerp(y1, y2, a)); g.ctx.stroke(); g.ctx.restore();
                    g.alpha(a, () => g.tag(feat, fx[0] - 40, y2 - 50, g.c.a2));
                }
                if (beat >= 2) {
                    const fn = beat === 2 ? Math.max(1, Math.ceil(win(k, 0, 0.9) * 3)) : 3;
                    for (let i = 1; i < fn; i += 1) g.line(fx[i - 1], y2, fx[i], y2, g.c.a2, 5);
                    fx.slice(0, fn).forEach((x, i) => { g.ctx.beginPath(); g.ctx.arc(x, y2, 16, 0, Math.PI * 2); g.fillStroke(g.c.a2, shade(g.c.a2, 0.3), 3); g.text(['d04', 'e51', 'f8a'][i], x, y2 - 30, { size: 12, mono: true, color: g.c.soft }); });
                }
                if (beat === 3) {
                    const a = ease(k);
                    g.ctx.save(); g.ctx.strokeStyle = g.c.a2; g.ctx.lineWidth = 5; g.ctx.setLineDash([2, 0]); g.ctx.beginPath();
                    g.ctx.moveTo(fx[2], y2); g.ctx.bezierCurveTo(fx[2] + 60, y2, 780, y1, lerp(fx[2], 820, a), lerp(y2, y1, a)); g.ctx.stroke(); g.ctx.restore();
                    g.line(mx[2], y1, lerp(mx[2], 820, a), y1, g.c.a1, 5);
                    if (k > 0.8) { g.ctx.beginPath(); g.ctx.arc(820, y1, 20, 0, Math.PI * 2); g.fillStroke(g.c.good, shade(g.c.good, 0.3), 3); g.text('merge', 820, y1 + 38, { size: 12, mono: true, color: g.c.good }); }
                }
            },
        };
    },

    cloud: (L) => {
        const provider = nameOr(L, 0, 'Cloud');
        const svcs = L.slice(1, 5).length ? L.slice(1, 5) : ['Compute', 'Storage', 'Database'];
        return {
            beats: [
                { caption: `1. You ask ${provider} for resources through its console, CLI or API.`, dur: 3 },
                { caption: `2. ${provider} provisions them in a region within minutes: ${svcs.join(', ')}.`, dur: 3.6 },
                { caption: '3. You pay only for what runs, and scale up or down as demand changes.', dur: 3.4 },
            ],
            draw(g, { t, beat, k }) {
                g.at(560, 170, 2.1, () => g.cloud(withAlpha(g.c.a1, 0.85)));
                g.text(fit(provider, 22), 560, 70, { size: 17, weight: 800, color: '#ffffff' });
                g.at(110, 280, 1, () => g.person(g.c.a3));
                g.at(110, 200, 0.6, () => g.laptop());
                if (beat === 0) { const [x, y] = along(170, 230, 420, 190, ease(k), 50); g.at(x, y, 0.7, () => g.envelope(g.c.a3, 'create')); }
                svcs.forEach((name, i) => {
                    const a = beat === 0 ? 0 : beat === 1 ? win(k, i * 0.2, 0.35 + i * 0.2) : 1;
                    const x = 430 + (i % 2) * 150 + (i >= 2 ? 60 : 0), y = 140 + Math.floor(i / 2) * 90;
                    g.alpha(a, () => g.at(x, y, 0.6 + 0.1 * a, () => {
                        if (i % 3 === 0) g.server(t, 0.5);
                        else if (i % 3 === 1) g.database(g.c.a2);
                        else { g.rr(-40, -40, 80, 80, 10); g.fillStroke(g.c.good); g.gear('#fff', t); }
                    }));
                    g.alpha(a, () => g.text(fit(name, 14), x, y + 72, { size: 13, weight: 700, color: g.dark ? '#fff' : '#1e293b' }));
                });
                if (beat === 2) {
                    const load = 0.5 + 0.45 * Math.sin(k * Math.PI * 2);
                    g.rr(160, 380, 640, 22, 11); g.fillStroke(g.c.body);
                    g.rr(160, 380, 640 * load, 22, 11); g.fillStroke(g.c.good, '');
                    g.text(`usage ${Math.round(load * 100)}%  •  instances: ${1 + Math.round(load * 4)}`, 480, 418, { size: 13, color: g.c.soft });
                }
            },
        };
    },

    stream: (L) => {
        const topic = nameOr(L, 1, 'Topic');
        const prod = nameOr(L, 0, 'Producer');
        const cons = nameOr(L, 2, 'Consumer');
        return {
            beats: [
                { caption: `1. ${prod} writes events into ${topic}.`, dur: 3 },
                { caption: '2. Events are appended in order to partitions; nothing is overwritten.', dur: 3.4 },
                { caption: `3. ${cons} reads at its own pace and remembers its position (the offset).`, dur: 3.4 },
            ],
            draw(g, { t, beat, k }) {
                g.at(110, 220, 0.85, () => g.server(t, 0.6, g.c.a3));
                g.tag(prod, 110, 300);
                g.at(850, 220, 0.85, () => g.laptop());
                g.tag(cons, 850, 290);
                g.text(topic, 480, 70, { size: 16, weight: 800 });
                const parts = 3, px = 260, pw = 440;
                for (let p = 0; p < parts; p += 1) {
                    const y = 110 + p * 80;
                    g.rr(px, y, pw, 54, 10); g.fillStroke(g.c.body);
                    g.text(`partition ${p}`, px - 50, y + 27, { size: 11, color: g.c.soft });
                    const filled = beat === 0 ? Math.floor(win(k, 0, 1) * 4) : 4 + (beat === 1 ? Math.floor(k * 4) : 4);
                    for (let s = 0; s < Math.min(9, filled - (p === 1 ? 1 : 0)); s += 1) {
                        g.rr(px + 10 + s * 47, y + 8, 40, 38, 6); g.fillStroke([g.c.a1, g.c.a2, g.c.good][p], '');
                        g.text(String(s), px + 30 + s * 47, y + 27, { size: 13, color: '#fff', weight: 700, mono: true });
                    }
                    if (beat === 2) {
                        const off = Math.floor(k * 6) + p;
                        const ox = px + 30 + Math.min(8, off) * 47;
                        g.arrow(ox, y + 72, ox, y + 50, g.c.a3, 1, undefined, 3);
                        if (p === 0) g.text(`offset ${Math.min(8, off)}`, ox, y + 84, { size: 12, mono: true, color: g.c.a3 });
                    }
                }
                if (beat < 2) { const kk = (t * 0.8) % 1; const [x, y] = along(170, 200, px + 40, 140 + Math.floor(t) % 3 * 80, kk, 20); g.at(x, y, 0.4, () => g.envelope(g.c.a1)); }
                else { const kk = (t * 0.7) % 1; const [x, y] = along(px + pw, 170, 790, 200, kk, 20); g.at(x, y, 0.4, () => g.envelope(g.c.a3)); }
            },
        };
    },

    security: (L) => {
        const user = nameOr(L, 0, 'User');
        const guard = nameOr(L, 1, 'Identity');
        const resource = nameOr(L, L.length >= 3 ? 2 : 1, 'Resource');
        return {
            beats: [
                { caption: `1. ${user} presents credentials: a password, a key or a token.`, dur: 2.8 },
                { caption: `2. Authentication: ${guard} verifies WHO is asking.`, dur: 3 },
                { caption: '3. Authorization: the policy decides WHAT this identity may do.', dur: 3 },
                { caption: `4. Allowed requests reach ${resource}; anything else is blocked and logged.`, dur: 3.4 },
            ],
            draw(g, { t, beat, k }) {
                g.ctx.translate(0, 60);
                g.at(120, 240, 1.1, () => g.person(g.c.a3));
                g.tag(user, 120, 300);
                g.at(470, 220, 1.6, () => g.shield(beat >= 1 ? g.c.a1 : g.c.body));
                g.tag(guard, 470, 310, g.c.a1);
                g.at(820, 230, 1, () => g.server(t, beat === 3 ? 0.8 : 0.1));
                g.tag(resource, 820, 300);
                if (beat === 0) { const [x, y] = along(160, 200, 400, 200, ease(k), 30); g.at(x, y, 1, () => g.key(g.c.a2)); }
                if (beat === 1) {
                    g.at(470, 205, 1, () => g.key(g.c.a2));
                    if (k > 0.6) g.at(530, 150, 0.9, () => g.check(g.c.good));
                    g.text(k > 0.6 ? 'identity verified' : 'checking…', 470, 120, { size: 13, color: g.c.soft });
                }
                if (beat === 2) {
                    g.rr(560, 70, 230, 92, 8); g.fillStroke(g.c.screen, g.c.a1);
                    ['allow: read  orders', 'allow: write orders', 'deny:  delete *'].forEach((l, i) => g.alpha(win(k, i * 0.25, 0.3 + i * 0.25), () => g.text(l, 675, 95 + i * 22, { size: 12, mono: true, color: i === 2 ? '#fca5a5' : '#bbf7d0' })));
                }
                if (beat === 3) {
                    const [x, y] = along(520, 200, 760, 200, win(k, 0, 0.5), 20);
                    g.at(x, y, 0.6, () => g.envelope(g.c.good, 'read'));
                    if (k > 0.5) { g.at(470, 70, 0.6, () => g.envelope(g.c.bad, 'delete')); g.at(520, 60, 0.7, () => g.cross(g.c.bad)); }
                    g.at(470, 205, 0.9, () => g.lock(g.c.a2, k > 0.2 ? 1 : 0));
                }
            },
        };
    },

    ai: (L) => {
        const data = nameOr(L, 0, 'Training data');
        const model = nameOr(L, 1, 'Model');
        const out = nameOr(L, 2, 'Prediction');
        return {
            beats: [
                { caption: `1. ${data}: many labelled examples are collected.`, dur: 2.8 },
                { caption: `2. Training: ${model} adjusts its weights again and again until its errors shrink.`, dur: 3.8 },
                { caption: `3. Inference: given new input, ${model} produces ${out}.`, dur: 3.2 },
            ],
            draw(g, { t, beat, k }) {
                for (let i = 0; i < 4; i += 1) g.at(100 + (i % 2) * 40, 150 + i * 45, 0.6, () => g.doc([g.c.a1, g.c.a2, g.c.a3, g.c.good][i], 2));
                g.tag(data, 120, 360);
                g.at(480, 220, 1.6, () => g.network(g.c.a1, t, beat === 0 ? 0.1 : beat === 1 ? 0.5 + 0.5 * Math.sin(t * 2) : 1));
                g.tag(model, 480, 360, g.c.a1);
                if (beat === 0) { const kk = (t * 0.9) % 1; const [x, y] = along(170, 220, 340, 220, kk, 30); g.at(x, y, 0.45, () => g.doc(g.c.a2, 2)); }
                if (beat === 1) {
                    const err = 1 - ease(k) * 0.85;
                    g.rr(640, 120, 260, 140, 10); g.fillStroke(g.c.body);
                    g.text('error', 670, 135, { size: 12, color: g.c.soft });
                    g.ctx.beginPath(); g.ctx.moveTo(660, 150);
                    for (let x = 0; x <= k * 220; x += 4) g.ctx.lineTo(660 + x, 150 + 90 * (1 - Math.exp(-x / 60)));
                    g.ctx.strokeStyle = g.c.a2; g.ctx.lineWidth = 3; g.ctx.stroke();
                    g.text(`loss ${err.toFixed(2)}`, 770, 280, { size: 13, mono: true });
                }
                if (beat === 2) {
                    g.at(300, 110, 0.6, () => g.doc(g.c.a3, 3, 'new input'));
                    g.arrow(330, 130, 400, 180, g.c.soft, win(k, 0, 0.3));
                    g.alpha(win(k, 0.4, 0.7), () => { g.rr(690, 180, 200, 70, 12); g.fillStroke(withAlpha(g.c.good, 0.9), ''); g.text(fit(out, 16), 790, 205, { size: 15, color: '#fff', weight: 800 }); g.text('confidence 94%', 790, 230, { size: 12, color: '#fff' }); });
                    g.arrow(580, 220, 680, 215, g.c.good, win(k, 0.3, 0.6));
                }
            },
        };
    },

    vehicle: (L) => {
        const sense = nameOr(L, 0, 'Sensors');
        const perceive = nameOr(L, 1, 'Perception');
        const plan = nameOr(L, 2, 'Planning');
        const control = nameOr(L, 3, 'Control');
        return {
            beats: [
                { caption: `1. ${sense}: cameras and LiDAR observe the road many times a second.`, dur: 3 },
                { caption: `2. ${perceive}: lanes, other cars and traffic lights are detected.`, dur: 3.2 },
                { caption: `3. ${plan}: a safe path is chosen - here, slow down for the car ahead.`, dur: 3 },
                { caption: `4. ${control}: steering, throttle and brake follow the plan.`, dur: 3 },
            ],
            draw(g, { t, beat, k }) {
                // road in perspective
                const { ctx } = g;
                ctx.beginPath(); ctx.moveTo(380, 40); ctx.lineTo(580, 40); ctx.lineTo(900, 430); ctx.lineTo(60, 430); ctx.closePath();
                ctx.fillStyle = g.dark ? '#1f2937' : '#cbd5e1'; ctx.fill();
                const dash = (t * (beat === 3 ? 0.6 : 1.2)) % 1;
                for (let i = 0; i < 6; i += 1) {
                    const p = ((i + dash) / 6);
                    const y = 40 + p * p * 390, w = 4 + p * 10, h = 8 + p * 30;
                    ctx.fillStyle = '#facc15'; ctx.fillRect(480 - w / 2, y, w, h);
                }
                g.at(480, 170, 0.55, () => g.car(g.c.a2));
                g.at(480, 360, 1.1, () => g.car(g.c.a1));
                if (beat === 0) {
                    ctx.save(); ctx.globalAlpha = 0.25 + 0.15 * Math.sin(t * 8);
                    ctx.beginPath(); ctx.moveTo(480, 310); ctx.lineTo(300, 60); ctx.lineTo(660, 60); ctx.closePath(); ctx.fillStyle = g.c.a3; ctx.fill(); ctx.restore();
                    for (let i = 0; i < 24; i += 1) { const a = (i / 24) * Math.PI - Math.PI; const r = 80 + 70 * ((t + i * 0.13) % 1); ctx.fillStyle = withAlpha(g.c.a3, 0.7); ctx.fillRect(480 + Math.cos(a) * r * 2, 310 + Math.sin(a) * r, 3, 3); }
                }
                if (beat >= 1) {
                    g.alpha(beat === 1 ? win(k, 0, 0.5) : 1, () => {
                        ctx.save(); ctx.strokeStyle = g.c.good; ctx.lineWidth = 3; ctx.strokeRect(430, 140, 100, 60); ctx.restore();
                        g.text('car 18 m', 480, 128, { size: 12, color: g.c.good, weight: 700 });
                        ctx.save(); ctx.strokeStyle = withAlpha(g.c.a3, 0.9); ctx.lineWidth = 4;
                        ctx.beginPath(); ctx.moveTo(420, 40); ctx.lineTo(200, 430); ctx.moveTo(540, 40); ctx.lineTo(760, 430); ctx.stroke(); ctx.restore();
                        g.text('lane', 270, 330, { size: 12, color: g.c.a3, weight: 700 });
                    });
                }
                if (beat >= 2) {
                    ctx.save(); ctx.strokeStyle = g.c.a1; ctx.lineWidth = 6; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -t * 30;
                    ctx.beginPath(); ctx.moveTo(480, 300); ctx.quadraticCurveTo(480, 250, 480, 220); ctx.stroke(); ctx.restore();
                    g.rr(690, 70, 230, 40, 8); g.fillStroke(g.c.screen, g.c.a1); g.text('plan: keep lane, 40 → 30 km/h', 805, 90, { size: 12, color: '#e2e8f0', mono: true });
                }
                if (beat === 3) {
                    g.rr(40, 70, 210, 120, 10); g.fillStroke(g.c.body);
                    [['steer', 0.5], ['throttle', 0.2], ['brake', 0.2 + 0.5 * ease(k)]].forEach(([n, v], i) => {
                        g.text(String(n), 80, 95 + i * 32, { size: 12, align: 'left', color: g.c.soft });
                        g.rr(140, 88 + i * 32, 90, 12, 6); g.fillStroke(g.c.bg2, '');
                        g.rr(140, 88 + i * 32, 90 * Number(v), 12, 6); g.fillStroke(i === 2 ? g.c.bad : g.c.good, '');
                    });
                    g.glow(450, 380, 30, g.c.bad, 0.6); g.glow(510, 380, 30, g.c.bad, 0.6);
                }
            },
        };
    },

    cycle: (L) => {
        const names = (L.length >= 3 ? L : [...L, ...['Plan', 'Build', 'Test', 'Release'].slice(L.length)]).slice(0, 6);
        const n = names.length;
        return {
            beats: [
                ...names.map((name, i) => ({ caption: `${i + 1}. ${name}${i === n - 1 ? ' - and then the loop starts again with what was learned.' : ', then on to the next stage.'}`, dur: 2.4 })),
            ],
            draw(g, { t, beat, k }) {
                const cx = 480, cy = 220, r = 150;
                const cols = [g.c.a1, g.c.a2, g.c.a3, g.c.good, '#f59e0b', '#8b5cf6'];
                g.ctx.beginPath(); g.ctx.arc(cx, cy, r, 0, Math.PI * 2); g.ctx.strokeStyle = g.c.line; g.ctx.lineWidth = 10; g.ctx.stroke();
                const a0 = -Math.PI / 2;
                const prog = (beat + ease(k)) / n;
                g.ctx.beginPath(); g.ctx.arc(cx, cy, r, a0, a0 + prog * Math.PI * 2); g.ctx.strokeStyle = cols[beat % cols.length]; g.ctx.lineWidth = 10; g.ctx.lineCap = 'round'; g.ctx.stroke();
                names.forEach((name, i) => {
                    const a = a0 + (i / n) * Math.PI * 2;
                    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
                    const on = i === beat;
                    if (on) g.glow(x, y, 60, cols[i % cols.length], 0.4);
                    g.ctx.beginPath(); g.ctx.arc(x, y, on ? 36 : 28, 0, Math.PI * 2);
                    g.fillStroke(on ? cols[i % cols.length] : g.c.body, cols[i % cols.length], 3);
                    g.text(String(i + 1), x, y, { size: on ? 20 : 16, weight: 800, color: on ? '#fff' : g.c.ink });
                    const lx = cx + Math.cos(a) * (r + 80), ly = cy + Math.sin(a) * (r + 50);
                    g.tag(name, lx, ly, on ? cols[i % cols.length] : undefined);
                });
                const a = a0 + prog * Math.PI * 2;
                g.at(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.5, () => g.gear('#ffffff', t * 3));
                g.text('repeat', cx, cy, { size: 16, color: g.c.soft });
            },
        };
    },

    hub: (L) => {
        const hub = nameOr(L, 0, 'Hub');
        const spokes = L.slice(1, 6).length ? L.slice(1, 6) : ['Service A', 'Service B', 'Service C', 'Service D'];
        const n = spokes.length;
        return {
            beats: [
                { caption: `1. ${hub} sits in the middle; every part connects only to it.`, dur: 2.8 },
                { caption: `2. ${spokes[0]} sends a message to ${hub}.`, dur: 2.6 },
                { caption: `3. ${hub} routes it to the right destination: ${spokes[Math.min(2, n - 1)]}.`, dur: 2.8 },
                { caption: '4. Adding a new part needs one new connection, not one per existing part.', dur: 3 },
            ],
            draw(g, { t, beat, k }) {
                const cx = 480, cy = 220;
                const count = n + (beat === 3 ? 1 : 0);
                const pos = Array.from({ length: count }, (_, i) => { const a = -Math.PI / 2 + (i / count) * Math.PI * 2; return [cx + Math.cos(a) * 280, cy + Math.sin(a) * 150]; });
                pos.forEach(([x, y], i) => {
                    const isNew = beat === 3 && i === count - 1;
                    g.alpha(isNew ? win(k, 0, 0.5) : 1, () => {
                        g.line(cx, cy, lerp(cx, x, isNew ? win(k, 0.3, 0.8) : 1), lerp(cy, y, isNew ? win(k, 0.3, 0.8) : 1), isNew ? g.c.good : g.c.soft, 3);
                        g.at(x, y, 0.55, () => g.server(t, 0.2, [g.c.a1, g.c.a2, g.c.a3, g.c.good][i % 4]));
                        g.tag(isNew ? 'New part' : spokes[i], x, y + 46, isNew ? g.c.good : undefined);
                    });
                });
                g.glow(cx, cy, 90, g.c.a1, 0.35);
                g.ctx.beginPath(); g.ctx.arc(cx, cy, 50, 0, Math.PI * 2); g.fillStroke(g.c.a1, shade(g.c.a1, 0.3), 3);
                g.text(fit(hub, 12), cx, cy, { size: 14, weight: 800, color: '#fff' });
                const dst = Math.min(2, n - 1);
                if (beat === 1) { const [x, y] = along(pos[0][0], pos[0][1], cx, cy, ease(k), 0); g.at(x, y, 0.5, () => g.envelope(g.c.a2, 'msg')); }
                if (beat === 2) { const [x, y] = along(cx, cy, pos[dst][0], pos[dst][1], ease(k), 0); g.at(x, y, 0.5, () => g.envelope(g.c.a2, 'msg')); if (k > 0.85) g.at(pos[dst][0] + 50, pos[dst][1] - 40, 0.7, () => g.check(g.c.good)); }
            },
        };
    },

    chart: (L) => {
        const series = L.length ? L.slice(0, 3) : ['Sales'];
        return {
            beats: [
                { caption: '1. Raw data arrives as individual records.', dur: 2.6 },
                { caption: `2. The records are grouped and summed per period${series.length > 1 ? ` for ${series.join(', ')}` : ''}.`, dur: 3.4 },
                { caption: '3. The chart turns the totals into a picture: the trend is visible at a glance.', dur: 3.4 },
            ],
            draw(g, { t, beat, k }) {
                const ox = 140, oy = 370, w = 700, h = 270;
                const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
                const cols = [g.c.a1, g.c.a2, g.c.a3];
                g.line(ox, oy, ox + w, oy, g.c.soft, 2); g.line(ox, oy, ox, oy - h, g.c.soft, 2);
                months.forEach((m, i) => g.text(m, ox + 60 + i * 110, oy + 20, { size: 12, color: g.c.soft }));
                const val = (s: number, i: number) => 0.3 + 0.12 * i + 0.1 * Math.sin(i * 1.7 + s * 2) - s * 0.08;
                if (beat === 0) {
                    for (let d = 0; d < 30; d += 1) {
                        const kk = clamp(k * 1.6 - d / 30);
                        if (kk <= 0) continue;
                        const x = ox + 40 + ((d * 97) % 640), y = 60 + ((d * 53) % 200);
                        g.alpha(kk, () => { g.rr(x, y + (1 - kk) * -20, 26, 16, 3); g.fillStroke(g.c.body, g.c.bodyEdge, 1); });
                    }
                    return;
                }
                const grow = beat === 1 ? ease(k) : 1;
                const bw = 70 / series.length;
                series.forEach((_, s) => months.forEach((__, i) => {
                    const bh = h * val(s, i) * grow;
                    const x = ox + 60 + i * 110 - 35 + s * bw;
                    g.rr(x, oy - bh, bw - 4, bh, 4); g.fillStroke(withAlpha(cols[s], beat === 2 ? 0.45 : 0.9), '');
                }));
                series.forEach((name, s) => { g.rr(ox + 20 + s * 150, 40, 14, 14, 3); g.fillStroke(cols[s], ''); g.text(fit(name, 14), ox + 40 + s * 150, 47, { size: 13, align: 'left' }); });
                if (beat === 2) {
                    const { ctx } = g;
                    ctx.beginPath();
                    const pts = months.map((_, i) => [ox + 60 + i * 110, oy - h * (val(0, i) + 0.08)]);
                    const upto = k * (pts.length - 1);
                    pts.forEach(([x, y], i) => { if (i <= upto + 1) { const kk = clamp(upto - i + 1); const px = i ? lerp(pts[i - 1][0], x, kk) : x; const py = i ? lerp(pts[i - 1][1], y, kk) : y; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); } });
                    ctx.strokeStyle = g.c.a2; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke();
                    if (k > 0.8) { g.text('↑ trend', ox + w - 60, oy - h + 10, { size: 15, weight: 800, color: g.c.good }); }
                    void t;
                }
            },
        };
    },
};

/** Build the explainer for one scene kind. Unknown kinds answer null rather than throw. */
export function buildExplainer(kind: SceneKind, labels: string[]): Explainer | null {
    const builder = SCENES[kind];
    if (!builder) return null;
    return builder((labels || []).filter(Boolean).slice(0, 6));
}

export const EXPLAINER_KINDS = Object.keys(SCENES);

/** Which beat a time falls in, and how far through it - the whole loop repeats. */
export function locate(beats: Beat[], time: number): { beat: number; k: number } {
    const total = beats.reduce((s, b) => s + b.dur, 0) || 1;
    let at = ((time % total) + total) % total;
    for (let i = 0; i < beats.length; i += 1) {
        if (at < beats[i].dur) return { beat: i, k: at / beats[i].dur };
        at -= beats[i].dur;
    }
    return { beat: beats.length - 1, k: 1 };
}

/** The start time of a beat, for jumping to it. */
export function beatStart(beats: Beat[], index: number): number {
    return beats.slice(0, Math.max(0, index)).reduce((s, b) => s + b.dur, 0);
}

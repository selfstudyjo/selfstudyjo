/**
 * The boot screen: what a monitor, a laptop panel or a phone display shows
 * after the power button, painted on a canvas that becomes the screen's
 * texture. The SEQUENCE comes from the engine (`device.screen`: mode, final,
 * POST lines, error, OS); this file only draws it over time.
 *
 *   desktop  logo -> POST lines -> OS loading -> desktop | error | BSOD | off
 *   laptop   maker logo -> OS loading -> desktop | error | BSOD
 *   phone    maker logo -> lock screen | error
 *   'nosignal'  the monitor's own "No Signal" box (the PC gives no video)
 *   'diag'      the pre-boot diagnostic results, PASS / WARN / FAIL
 *
 * Plain canvas 2D, no network (portal rule): every logo is drawn.
 */
import type * as THREE_NS from 'three';

export interface ScreenData {
    device?: string; mode?: string; final?: string; lines?: string[]; error?: string;
    os?: string; brand?: string; monitor?: string; res?: string; hz?: number;
    rows?: { name: string; verdict: string; detail: string }[]; verdict?: string;
}

const W = 1024;
const H = 640;

export class ScreenPainter {
    readonly canvas: HTMLCanvasElement;
    readonly texture: THREE_NS.CanvasTexture;
    private g: CanvasRenderingContext2D;
    private data: ScreenData = {};
    private on = false;
    private start = 0;
    private lastKey = '';
    private doneAt = 0;

    constructor(T: typeof THREE_NS) {
        this.canvas = document.createElement('canvas');
        this.canvas.width = W;
        this.canvas.height = H;
        this.g = this.canvas.getContext('2d')!;
        this.texture = new T.CanvasTexture(this.canvas);
        (this.texture as any).colorSpace = (T as any).SRGBColorSpace;
        this.paintBlack();
    }

    /** New data. Restarts the sequence only when something really changed. */
    set(data: ScreenData | null, powered: boolean, sig: string) {
        const key = `${sig}|${powered}|${JSON.stringify(data || {})}`;
        if (key === this.lastKey) return;
        this.lastKey = key;
        this.data = data || {};
        this.on = powered || data?.mode === 'nosignal' || data?.mode === 'diag';
        this.start = performance.now();
        this.doneAt = 0;
        this.tick(true);
    }

    /** Paint the current frame. Returns true while animating. */
    tick(force = false): boolean {
        if (!force && this.doneAt && performance.now() - this.doneAt > 100) return false;
        const t = (performance.now() - this.start) / 1000;
        const d = this.data;
        if (!this.on || !d.mode || d.mode === 'none') {
            this.paintBlack();
            this.finish();
            return false;
        }
        if (d.mode === 'nosignal') { this.paintNoSignal(t); return true; }
        if (d.mode === 'diag') { this.paintDiag(); this.finish(); return false; }
        const animating = d.device === 'phone' ? this.paintPhone(t) : this.paintBoot(t);
        this.texture.needsUpdate = true;
        if (!animating) this.finish();
        return animating;
    }

    private finish() {
        this.texture.needsUpdate = true;
        if (!this.doneAt) this.doneAt = performance.now();
    }

    // ------------------------------------------------------------- frames

    private paintBlack() {
        this.g.fillStyle = '#020203';
        this.g.fillRect(0, 0, W, H);
        this.texture && (this.texture.needsUpdate = true);
    }

    private paintNoSignal(t: number) {
        const g = this.g;
        g.fillStyle = '#000';
        g.fillRect(0, 0, W, H);
        // The OSD box drifts like a real monitor's to avoid burn-in.
        const x = 300 + Math.sin(t * 0.4) * 160, y = 260 + Math.cos(t * 0.3) * 120;
        g.fillStyle = '#1b1f2a';
        g.fillRect(x, y, 420, 120);
        g.strokeStyle = '#4a5568';
        g.strokeRect(x, y, 420, 120);
        g.fillStyle = '#e2e8f0';
        g.font = 'bold 34px Arial';
        g.fillText('No Signal', x + 30, y + 52);
        g.font = '20px Arial';
        g.fillStyle = '#a0aec0';
        g.fillText('Check the cable and the source.', x + 30, y + 90);
        this.texture.needsUpdate = true;
    }

    private logo(brand: string, sub = '') {
        const g = this.g;
        g.fillStyle = '#000';
        g.fillRect(0, 0, W, H);
        const b = (brand || 'SELFSTUDY').toUpperCase();
        const grad = g.createLinearGradient(0, 220, 0, 340);
        grad.addColorStop(0, '#e9eef5');
        grad.addColorStop(1, '#8fa3bb');
        g.fillStyle = grad;
        g.font = 'bold 92px Arial';
        const w = g.measureText(b).width;
        g.fillText(b, (W - w) / 2, 320);
        if (sub) {
            g.font = '22px Arial';
            g.fillStyle = '#a0aec0';
            const sw = g.measureText(sub).width;
            g.fillText(sub, (W - sw) / 2, 370);
        }
    }

    private osLogo(os: string, t: number) {
        const g = this.g;
        const lower = (os || '').toLowerCase();
        g.fillStyle = '#000';
        g.fillRect(0, 0, W, H);
        if (lower.includes('windows')) {
            const s = 46, gap = 6, x0 = W / 2 - s - gap / 2, y0 = 210;
            g.fillStyle = '#2b8ae2';
            for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g.fillRect(x0 + dx * (s + gap), y0 + dy * (s + gap), s, s);
        } else if (lower.includes('mac')) {
            g.fillStyle = '#f2f2f2';
            g.beginPath();
            g.arc(W / 2, 270, 48, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = '#000';
            g.beginPath();
            g.arc(W / 2 + 44, 250, 22, 0, Math.PI * 2);
            g.fill();
        } else {
            g.strokeStyle = '#e95420';
            g.lineWidth = 14;
            g.beginPath();
            g.arc(W / 2, 260, 48, 0, Math.PI * 2);
            g.stroke();
            g.fillStyle = '#ffffff';
            g.font = 'bold 30px Arial';
            g.fillText('ubuntu', W / 2 - 52, 360);
        }
        // spinner of dots
        for (let i = 0; i < 6; i++) {
            const a = t * 5 + i * 0.55;
            g.fillStyle = `rgba(255,255,255,${0.25 + i * 0.12})`;
            g.beginPath();
            g.arc(W / 2 + Math.cos(a) * 24, 450 + Math.sin(a) * 24, 4.5, 0, Math.PI * 2);
            g.fill();
        }
    }

    private desktop(os: string) {
        const g = this.g;
        const lower = (os || '').toLowerCase();
        const grad = g.createLinearGradient(0, 0, W, H);
        if (lower.includes('windows')) {
            grad.addColorStop(0, '#0b2a5b');
            grad.addColorStop(1, '#2f7ad8');
        } else if (lower.includes('mac')) {
            grad.addColorStop(0, '#3a2a6b');
            grad.addColorStop(1, '#d36c4a');
        } else {
            grad.addColorStop(0, '#2c001e');
            grad.addColorStop(1, '#e95420');
        }
        g.fillStyle = grad;
        g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(255,255,255,0.08)';
        g.beginPath();
        g.ellipse(W * 0.7, H * 0.4, 360, 160, -0.4, 0, Math.PI * 2);
        g.fill();
        if (lower.includes('windows')) {
            g.fillStyle = 'rgba(20,24,32,0.85)';
            g.fillRect(0, H - 54, W, 54);
            g.fillStyle = '#2b8ae2';
            for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g.fillRect(W / 2 - 12 + dx * 12, H - 38 + dy * 12, 10, 10);
            g.fillStyle = '#e8edf3';
            g.font = '18px Arial';
            g.fillText('10:42', W - 74, H - 22);
        } else {
            g.fillStyle = 'rgba(10,10,12,0.85)';
            g.fillRect(0, 0, W, 34);
            g.fillStyle = '#e8edf3';
            g.font = '18px Arial';
            g.fillText('10:42', W / 2 - 22, 23);
        }
        g.fillStyle = 'rgba(255,255,255,0.9)';
        g.font = '16px Arial';
        ['This PC', 'Documents', 'Recycle Bin'].forEach((n, i) => {
            g.fillStyle = 'rgba(255,255,255,0.25)';
            g.fillRect(30, 60 + i * 96, 52, 46);
            g.fillStyle = '#fff';
            g.fillText(n, 20, 128 + i * 96);
        });
        g.fillStyle = 'rgba(255,255,255,0.75)';
        g.font = '18px Arial';
        g.fillText(os || '', 30, H - 80);
    }

    private paintBoot(t: number): boolean {
        const d = this.data;
        const g = this.g;
        const laptop = d.device === 'laptop';
        const logoEnd = laptop ? 2.2 : 1.4;
        const lines = d.lines || [];
        const postEnd = laptop ? logoEnd : logoEnd + 0.35 * lines.length + 0.6;
        if (t < logoEnd) {
            this.logo(d.brand || '', laptop ? '' : 'Press DEL or F2 to enter SETUP  |  F12 Boot Menu');
            return true;
        }
        if (!laptop && t < postEnd + (d.final === 'error' ? 99999 : 0)) {
            g.fillStyle = '#000';
            g.fillRect(0, 0, W, H);
            g.font = '22px "Courier New", monospace';
            g.fillStyle = '#d7dde5';
            const shown = Math.min(lines.length, Math.floor((t - logoEnd) / 0.35) + 1);
            lines.slice(0, shown).forEach((line, i) => {
                g.fillStyle = line.includes('BAD') ? '#ffcf4d' : '#d7dde5';
                this.wrap(line, 40, 60 + i * 38, W - 80, 26);
            });
            if (d.final === 'error' && t >= postEnd) {
                g.fillStyle = '#ffffff';
                g.font = 'bold 26px "Courier New", monospace';
                this.wrap(d.error || '', 40, H - 110, W - 80, 32);
                return false;
            }
            return true;
        }
        if (laptop && d.final === 'error') {
            g.fillStyle = '#000';
            g.fillRect(0, 0, W, H);
            g.fillStyle = '#fff';
            g.font = 'bold 28px "Courier New", monospace';
            this.wrap(d.error || '', 60, 280, W - 120, 36);
            return false;
        }
        const osStart = postEnd;
        const osEnd = osStart + 2.6;
        if (t < osEnd) {
            this.osLogo(d.os || '', t);
            return true;
        }
        if (d.final === 'bsod') {
            g.fillStyle = '#0a5ed7';
            g.fillRect(0, 0, W, H);
            g.fillStyle = '#fff';
            g.font = '120px Arial';
            g.fillText(':(', 80, 200);
            g.font = '30px Arial';
            this.wrap('Your PC ran into a problem and needs to restart. We\'re just collecting some error info.', 80, 280, W - 160, 40);
            g.font = '22px Arial';
            g.fillText('Stop code: MEMORY_MANAGEMENT', 80, 470);
            return false;
        }
        if (d.final === 'off') {
            if (t < osEnd + 0.4) {
                g.fillStyle = '#fff';
                g.fillRect(0, 0, W, H);
                return true;
            }
            this.paintBlack();
            return false;
        }
        this.desktop(d.os || '');
        return false;
    }

    private paintPhone(t: number): boolean {
        const d = this.data;
        const g = this.g;
        g.fillStyle = '#000';
        g.fillRect(0, 0, W, H);
        const brand = (d.brand || '').toLowerCase();
        if (t < 2.4) {
            if (brand === 'apple') {
                g.fillStyle = '#f2f2f2';
                g.beginPath();
                g.arc(W / 2, H / 2, 70, 0, Math.PI * 2);
                g.fill();
                g.fillStyle = '#000';
                g.beginPath();
                g.arc(W / 2 + 62, H / 2 - 26, 32, 0, Math.PI * 2);
                g.fill();
            } else {
                this.logo(d.brand || '');
            }
            return true;
        }
        if (d.final === 'error') {
            g.fillStyle = '#fff';
            g.font = 'bold 30px Arial';
            this.wrap(d.error || '', 60, H / 2, W - 120, 38);
            return false;
        }
        const grad = g.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, '#1d2b64');
        grad.addColorStop(1, '#f8cdda');
        g.fillStyle = grad;
        g.fillRect(0, 0, W, H);
        g.fillStyle = '#fff';
        g.font = 'bold 160px Arial';
        g.fillText('10:42', W / 2 - 220, H / 2 + 20);
        g.font = '34px Arial';
        g.fillText('Saturday, 28 November', W / 2 - 180, H / 2 + 90);
        return false;
    }

    private paintDiag() {
        const d = this.data;
        const g = this.g;
        g.fillStyle = '#0d2538';
        g.fillRect(0, 0, W, H);
        g.fillStyle = '#ffffff';
        g.font = 'bold 34px Arial';
        g.fillText('Hardware Diagnostics', 40, 60);
        g.font = 'bold 28px Arial';
        g.fillStyle = d.verdict === 'PASS' ? '#4ade80' : d.verdict === 'WARN' ? '#facc15' : '#f87171';
        g.fillText(`Result: ${d.verdict || ''}`, W - 260, 60);
        (d.rows || []).forEach((r, i) => {
            const y = 120 + i * 58;
            g.fillStyle = 'rgba(255,255,255,0.06)';
            g.fillRect(40, y - 34, W - 80, 48);
            g.fillStyle = r.verdict === 'PASS' ? '#4ade80' : r.verdict === 'WARN' ? '#facc15' : '#f87171';
            g.font = 'bold 22px Arial';
            g.fillText(r.verdict, 56, y);
            g.fillStyle = '#e2e8f0';
            g.fillText(r.name, 150, y);
            g.font = '20px Arial';
            g.fillStyle = '#a7b4c4';
            g.fillText(r.detail.slice(0, 48), 470, y);
        });
    }

    private wrap(text: string, x: number, y: number, max: number, lh: number) {
        const words = String(text || '').split(' ');
        let line = '';
        for (const w of words) {
            const test = line ? line + ' ' + w : w;
            if (this.g.measureText(test).width > max && line) {
                this.g.fillText(line, x, y);
                line = w;
                y += lh;
            } else {
                line = test;
            }
        }
        if (line) this.g.fillText(line, x, y);
    }

    dispose() { this.texture.dispose(); }
}

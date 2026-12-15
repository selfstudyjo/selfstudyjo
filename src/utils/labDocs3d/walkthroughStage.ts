/**
 * The animated GUI walkthrough: a monitor showing a schematic of the product's
 * window, and a 3D mouse pointer that travels to each control, clicks it, and
 * types the value - one recipe step at a time.
 *
 * The screen is a CanvasTexture painted from the step (`paintScreen`), not a
 * screenshot: a screenshot of a console is the wrong picture the day the skin
 * changes, while a schematic built from the recipe's own labels - the nav item,
 * the button, the field - says exactly what the text beside it says. The
 * product's brand colour, its top bar and its left navigation come from the
 * recipe map, so "Fabric" looks like Fabric and "AWS" like AWS at a glance.
 *
 * The screen texture is repainted only when what it shows changes (a new step,
 * one more typed character, the click highlight), never per frame.
 */
import * as THREE from 'three';
import type { GuiSection, GuiStep } from '@/utils/labDocs';
import { createStage, ease, type Palette, type Stage } from './sceneKit';

const CW = 1280;
const CH = 800;
const SW = 8;          // screen plane width in world units
const SH = SW * CH / CW;

export interface Rect { x: number; y: number; w: number; h: number }

interface Paint {
    step: GuiStep;
    typed: number;        // characters of the value shown
    pressed: boolean;     // target drawn in its active state
    section: GuiSection;
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color: string, weight = 400, max = 0) {
    ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    let out = value;
    if (max) while (out.length > 1 && ctx.measureText(out).width > max) out = out.slice(0, -2) + '…';
    ctx.fillText(out, x, y);
    return ctx.measureText(out).width;
}

/**
 * Paint one moment of one step and return where its TARGET is, in canvas
 * pixels. Pure 2D, no three.js - so it is also what a check could drive.
 */
export function paintScreen(ctx: CanvasRenderingContext2D, paint: Paint): Rect {
    const { step, section } = paint;
    // The lab's own workbench is not a product with a nav bar and a table: it
    // is tabs over a terminal, a file explorer or a query editor. Draw that.
    if (section.skin === 'workspace') return paintWorkbench(ctx, paint);
    const brand = section.brand || '#4f46e5';
    const value = step.value || '';
    const shown = value.slice(0, paint.typed);
    ctx.fillStyle = '#f5f6f8';
    ctx.fillRect(0, 0, CW, CH);
    // Top bar.
    ctx.fillStyle = brand;
    ctx.fillRect(0, 0, CW, 64);
    text(ctx, section.top || section.product, 28, 32, 26, '#ffffff', 700, 420);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    rr(ctx, 520, 16, 380, 32, 16); ctx.fill();
    text(ctx, 'Search', 540, 32, 18, 'rgba(255,255,255,0.8)');
    let target: Rect = { x: CW - 200, y: 14, w: 170, h: 36 };
    if (step.zone === 'top') {
        ctx.fillStyle = paint.pressed ? '#ffffff' : 'rgba(255,255,255,0.22)';
        rr(ctx, target.x, target.y, target.w, target.h, 8); ctx.fill();
        text(ctx, step.target, target.x + 14, 32, 18, paint.pressed ? brand : '#ffffff', 600, target.w - 24);
    } else {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath(); ctx.arc(CW - 40, 32, 16, 0, Math.PI * 2); ctx.fill();
    }
    // Left navigation.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 64, 250, CH - 64);
    ctx.fillStyle = '#e3e5ea';
    ctx.fillRect(250, 64, 2, CH - 64);
    const nav = [...section.nav];
    if (step.zone === 'nav' && !nav.includes(step.target)) nav.push(step.target);
    const active = step.zone === 'nav' ? step.target : (step.nav || '');
    nav.slice(0, 11).forEach((item, i) => {
        const y = 108 + i * 54;
        const isTarget = step.zone === 'nav' && item === step.target;
        const on = item === active;
        if (on || (isTarget && paint.pressed)) {
            ctx.fillStyle = hexA(brand, 0.14);
            rr(ctx, 12, y - 22, 226, 44, 8); ctx.fill();
            ctx.fillStyle = brand;
            ctx.fillRect(12, y - 14, 4, 28);
        }
        ctx.fillStyle = on ? brand : '#9aa1ad';
        rr(ctx, 30, y - 9, 18, 18, 4); ctx.fill();
        text(ctx, item, 60, y, 19, on ? '#111827' : '#374151', on ? 600 : 400, 170);
        if (isTarget) target = { x: 12, y: y - 22, w: 226, h: 44 };
    });
    // Page header.
    const left = 290;
    text(ctx, step.screen || section.title, left, 112, 32, '#111827', 700, CW - left - 60);
    // Tabs.
    const tabs = step.zone === 'tab' ? ['Overview', step.target, 'Settings'].filter((t, i, a) => a.indexOf(t) === i) : ['Overview', 'Details', 'Settings'];
    let tx = left;
    tabs.forEach((tab, i) => {
        const isTarget = step.zone === 'tab' && tab === step.target;
        const w = text(ctx, tab, tx, 164, 19, isTarget ? brand : '#4b5563', isTarget ? 600 : 400) + 8;
        if ((isTarget && paint.pressed) || (!isTarget && i === 0 && step.zone !== 'tab')) {
            ctx.fillStyle = isTarget ? brand : '#9ca3af';
            ctx.fillRect(tx, 182, w - 8, 3);
        }
        if (isTarget) target = { x: tx - 10, y: 146, w: w + 12, h: 38 };
        tx += w + 28;
    });
    ctx.fillStyle = '#e3e5ea';
    ctx.fillRect(left, 186, CW - left - 40, 2);
    // Toolbar.
    const toolbar = step.zone === 'toolbar' ? [step.target, 'Refresh', 'Filter'] : ['+ Create', 'Refresh', 'Filter'];
    let bx = left;
    toolbar.forEach((btn, i) => {
        ctx.font = '600 18px system-ui, sans-serif';
        const w = Math.min(320, ctx.measureText(btn).width + 36);
        const primary = i === 0;
        const isTarget = step.zone === 'toolbar' && i === 0;
        ctx.fillStyle = primary ? (isTarget && paint.pressed ? shade(brand, -0.2) : brand) : '#ffffff';
        rr(ctx, bx, 206, w, 42, 8); ctx.fill();
        if (!primary) { ctx.strokeStyle = '#cfd4dc'; ctx.lineWidth = 2; ctx.stroke(); }
        text(ctx, btn, bx + 18, 227, 18, primary ? '#ffffff' : '#374151', 600, w - 30);
        if (isTarget) target = { x: bx, y: 206, w, h: 42 };
        bx += w + 14;
    });
    // Main content: a list with the target as one row when the step points there. The
    // other rows are READABLE sample entries named after the page, never grey bars: a
    // screen of empty bars reads as a picture that did not load.
    const noun = sampleNoun(step.screen || section.title);
    const sample = [0, 1, 2, 3, 4, 5].map((r) => ({
        name: noun + '-' + String(r + 1).padStart(2, '0'),
        state: ['Active', 'Available', 'Running', 'Active', 'Ready', 'Available'][r],
        when: ['Today', 'Today', 'Yesterday', '2 days ago', 'Last week', 'Last week'][r],
    }));
    text(ctx, 'Name', left + 22, 264, 16, '#6b7280', 600);
    text(ctx, 'Status', left + 600, 264, 16, '#6b7280', 600);
    text(ctx, 'Updated', left + 780, 264, 16, '#6b7280', 600);
    const rows = 6;
    for (let r = 0; r < rows; r += 1) {
        const y = 300 + r * 66;
        const isTarget = step.zone === 'main' && r === 1;
        ctx.fillStyle = isTarget && paint.pressed ? hexA(brand, 0.12) : '#ffffff';
        rr(ctx, left, y - 26, CW - left - 40, 52, 8); ctx.fill();
        ctx.strokeStyle = isTarget ? hexA(brand, 0.5) : '#eceef2';
        ctx.lineWidth = 2;
        ctx.stroke();
        if (isTarget) {
            text(ctx, step.target, left + 22, y, 20, brand, 600, 520);
            text(ctx, sample[r].state, left + 600, y, 18, '#047857', 600, 160);
            text(ctx, sample[r].when, left + 780, y, 18, '#6b7280', 400, 200);
            target = { x: left, y: y - 26, w: Math.min(560, CW - left - 40), h: 52 };
        } else {
            text(ctx, sample[r].name, left + 22, y, 19, '#1f2937', 500, 540);
            text(ctx, sample[r].state, left + 600, y, 18, '#047857', 600, 160);
            text(ctx, sample[r].when, left + 780, y, 18, '#6b7280', 400, 200);
        }
    }
    // Editor zone: a code surface in the content area.
    if (step.zone === 'editor') {
        ctx.fillStyle = '#1e1e2e';
        rr(ctx, left, 270, CW - left - 40, 380, 10); ctx.fill();
        const lines = ['# ' + (section.title || section.product), '# ' + (step.screen || ''), ''];
        lines.forEach((line, i) => text(ctx, line, left + 30, 310 + i * 36, 18, '#7f849c', 400, CW - left - 120));
        text(ctx, (step.action === 'see' ? step.target : shown) + (paint.typed < value.length ? '▌' : ''), left + 30, 310 + 3 * 36, 20, '#a6e3a1', 500, CW - left - 120);
        target = { x: left + 10, y: 280, w: CW - left - 60, h: 360 };
    }
    // Side panel / dialog: a form containing the target.
    if (step.zone === 'panel' || step.zone === 'dialog') {
        ctx.fillStyle = 'rgba(17, 24, 39, 0.32)';
        ctx.fillRect(0, 64, CW, CH - 64);
        const box: Rect = step.zone === 'panel'
            ? { x: CW - 520, y: 64, w: 520, h: CH - 64 }
            : { x: CW / 2 - 330, y: 170, w: 660, h: 470 };
        ctx.fillStyle = '#ffffff';
        rr(ctx, box.x, box.y, box.w, box.h, step.zone === 'dialog' ? 14 : 0); ctx.fill();
        text(ctx, step.screen || section.title, box.x + 32, box.y + 50, 26, '#111827', 700, box.w - 64);
        const fieldY = box.y + 130;
        const isInput = step.action === 'type' || step.action === 'select';
        if (isInput || step.action === 'check') {
            text(ctx, step.target, box.x + 32, fieldY, 18, '#374151', 600, box.w - 64);
            const f: Rect = { x: box.x + 32, y: fieldY + 18, w: box.w - 64, h: 48 };
            if (step.action === 'check') {
                ctx.strokeStyle = brand; ctx.lineWidth = 3;
                rr(ctx, f.x, f.y + 6, 32, 32, 6); ctx.stroke();
                if (paint.pressed) { ctx.fillStyle = brand; rr(ctx, f.x + 6, f.y + 12, 20, 20, 4); ctx.fill(); }
                target = { x: f.x, y: f.y + 6, w: 32, h: 32 };
            } else {
                ctx.fillStyle = '#ffffff';
                rr(ctx, f.x, f.y, f.w, f.h, 8); ctx.fill();
                ctx.strokeStyle = paint.typed > 0 || paint.pressed ? brand : '#c4c9d2'; ctx.lineWidth = 2; ctx.stroke();
                text(ctx, shown + (paint.pressed && paint.typed < value.length ? '|' : ''), f.x + 16, f.y + f.h / 2, 19, '#111827', 400, f.w - 60);
                if (step.action === 'select') {
                    ctx.fillStyle = '#6b7280';
                    ctx.beginPath(); ctx.moveTo(f.x + f.w - 30, f.y + 20); ctx.lineTo(f.x + f.w - 18, f.y + 20); ctx.lineTo(f.x + f.w - 24, f.y + 28); ctx.fill();
                }
                target = f;
            }
            ['Description (optional)', 'Tags (optional)'].forEach((label, i) => {
                text(ctx, label, box.x + 32, fieldY + 120 + i * 70, 16, '#6b7280', 600, box.w - 64);
                ctx.strokeStyle = '#e1e4ea'; ctx.lineWidth = 2; rr(ctx, box.x + 32, fieldY + 136 + i * 70, box.w - 64, 30, 6); ctx.stroke();
            });
        } else {
            [['Name', noun + '-01'], ['Region', 'Default'], ['Status', 'Ready']].forEach(([k, v], i) => {
                text(ctx, k, box.x + 32, fieldY + i * 66, 16, '#6b7280', 600, 200);
                text(ctx, v, box.x + 32, fieldY + 28 + i * 66, 19, '#111827', 500, box.w - 64);
            });
            ctx.font = '600 19px system-ui, sans-serif';
            const w = Math.min(box.w - 64, ctx.measureText(step.target).width + 44);
            const b: Rect = { x: box.x + box.w - 32 - w, y: box.y + box.h - 76, w, h: 46 };
            ctx.fillStyle = paint.pressed ? shade(brand, -0.2) : brand;
            rr(ctx, b.x, b.y, b.w, b.h, 8); ctx.fill();
            text(ctx, step.target, b.x + 22, b.y + 23, 19, '#ffffff', 600, b.w - 30);
            target = step.action === 'see' ? { x: box.x + 24, y: fieldY - 30, w: box.w - 48, h: 220 } : b;
        }
    }
    // The halo round the target: what the eye should land on.
    if (paint.pressed || step.action === 'see') {
        ctx.strokeStyle = hexA('#f59e0b', 0.95);
        ctx.lineWidth = 4;
        rr(ctx, target.x - 6, target.y - 6, target.w + 12, target.h + 12, 12);
        ctx.stroke();
    }
    return target;
}

type BenchMode = 'console' | 'query' | 'files' | 'web' | 'browser';

/** Which workbench tool a section drives, read from its own steps. */
export function benchMode(section: GuiSection): BenchMode {
    const targets = section.steps.map(s => s.target);
    if (targets.includes('Address')) return 'browser';
    if (targets.includes('Command line') || targets.includes('Enter')) return 'console';
    if (targets.includes('Query editor') || targets.includes('Run')) return 'query';
    if (section.steps.some(s => /web|html/i.test(s.nav || '') || /HTML|CSS|JavaScript/.test(s.target))) return 'web';
    return 'files';
}

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

function mono(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color: string, max = 0, weight = 400) {
    ctx.font = `${weight} ${size}px ${MONO}`;
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    let out = value;
    if (max) while (out.length > 1 && ctx.measureText(out).width > max) out = out.slice(0, -2) + '…';
    ctx.fillText(out, x, y);
    return ctx.measureText(out).width;
}

/**
 * The lab workbench, drawn as it really looks: the tool tabs along the top,
 * then a terminal (prompt, the command typed character by character, Enter,
 * output), the Files explorer (tree + editor + Save) or a query editor (Run +
 * result grid). Returns the target rectangle for the pointer.
 */
function paintWorkbench(ctx: CanvasRenderingContext2D, paint: Paint): Rect {
    const { step, section } = paint;
    const brand = section.brand || '#4f46e5';
    const at = section.steps.indexOf(step);
    const typeStep = section.steps.find(s => s.action === 'type');
    const typeAt = typeStep ? section.steps.indexOf(typeStep) : -1;
    const full = typeStep?.value && typeStep.value !== '...' ? typeStep.value : section.command;
    const typedText = at === typeAt ? full.slice(0, paint.typed) : at > typeAt && typeAt >= 0 ? full : '';
    const done = typeAt >= 0 && at > typeAt + 1;           // after Enter / Run / Save
    const mode = benchMode(section);
    // Frame and header.
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, CW, CH);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, CW, 56);
    ctx.fillStyle = brand;
    rr(ctx, 22, 16, 24, 24, 6); ctx.fill();
    text(ctx, 'Lab workspace', 58, 28, 20, '#e5e7eb', 700, 260);
    text(ctx, 'Check my work', CW - 190, 28, 17, '#a5b4fc', 600, 170);
    // Tool tabs.
    let target: Rect = { x: 40, y: 140, w: 400, h: 60 };
    const tabs = [...section.nav];
    if (step.zone === 'tab' && !tabs.includes(step.target)) tabs.unshift(step.target);
    const active = step.nav || section.top;
    let tx = 22;
    for (const tab of tabs.slice(0, 7)) {
        ctx.font = '600 17px system-ui, sans-serif';
        const w = Math.min(230, ctx.measureText(tab).width + 34);
        if (tx + w > CW - 20) break;
        const on = tab === active;
        const isTarget = step.zone === 'tab' && tab === step.target;
        ctx.fillStyle = on && !(isTarget && !paint.pressed) ? '#1e293b' : '#0f172a';
        rr(ctx, tx, 66, w, 42, 8); ctx.fill();
        if (on) { ctx.fillStyle = brand; ctx.fillRect(tx + 10, 104, w - 20, 3); }
        text(ctx, tab, tx + 17, 87, 17, on ? '#f8fafc' : '#94a3b8', on ? 600 : 500, w - 24);
        if (isTarget) target = { x: tx, y: 66, w, h: 42 };
        tx += w + 8;
    }
    const box: Rect = { x: 22, y: 122, w: CW - 44, h: CH - 144 };
    if (mode === 'browser') {
        ctx.fillStyle = '#ffffff';
        rr(ctx, box.x, box.y, box.w, box.h, 12); ctx.fill();
        ctx.fillStyle = '#f1f3f4'; ctx.fillRect(box.x, box.y + 12, box.w, 56);
        const bar: Rect = { x: box.x + 70, y: box.y + 22, w: box.w - 240, h: 38 };
        ctx.fillStyle = '#ffffff'; rr(ctx, bar.x, bar.y, bar.w, bar.h, 19); ctx.fill();
        ctx.strokeStyle = step.target === 'Address' ? brand : '#dadce0'; ctx.lineWidth = 2; ctx.stroke();
        text(ctx, '⟳', box.x + 28, box.y + 41, 22, '#5f6368', 400);
        const addr = 'http://127.0.0.1:8000' + (typedText || '');
        mono(ctx, addr, bar.x + 18, bar.y + 19, 17, '#202124', bar.w - 36);
        if (step.target === 'Address') target = bar;
        if (step.target === 'Enter') {
            const k: Rect = { x: bar.x + bar.w + 14, y: bar.y, w: 120, h: 38 };
            ctx.fillStyle = paint.pressed ? brand : '#e8eaed'; rr(ctx, k.x, k.y, k.w, k.h, 8); ctx.fill();
            text(ctx, 'Enter ⏎', k.x + 22, k.y + 19, 16, paint.pressed ? '#fff' : '#202124', 600, 90);
            target = k;
        }
        const page: Rect = { x: box.x + 30, y: box.y + 96, w: box.w - 60, h: box.h - 120 };
        if (done) {
            text(ctx, 'Your page', page.x, page.y + 20, 30, '#202124', 700, page.w);
            ['Rendered by your view and template, live.', 'ID   Title                    Author'].forEach((l, i) =>
                mono(ctx, l, page.x, page.y + 80 + i * 40, 17, i ? '#3c4043' : '#5f6368', page.w));
            for (let r = 0; r < 3; r += 1) { ctx.fillStyle = r % 2 ? '#f8f9fa' : '#ffffff'; ctx.fillRect(page.x, page.y + 140 + r * 40, page.w, 38);
                mono(ctx, String(r + 1) + '    row from your data', page.x + 4, page.y + 159 + r * 40, 16, '#202124', page.w); }
            if (step.action === 'see') target = page;
        } else {
            text(ctx, 'Type the address, then press Enter', page.x, page.y + 40, 20, '#9aa0a6', 500, page.w);
        }
    } else if (mode === 'console') {
        ctx.fillStyle = '#0b1020';
        rr(ctx, box.x, box.y, box.w, box.h, 12); ctx.fill();
        ctx.strokeStyle = '#1f2a44'; ctx.lineWidth = 2; ctx.stroke();
        mono(ctx, section.top + ' - simulated, saved per lab', box.x + 24, box.y + 30, 15, '#64748b', box.w - 48);
        const prompt = 'student@lab:~$ ';
        const lines = full.split('\n');
        const shownLines = typedText.split('\n');
        let y = box.y + 80;
        const pw = mono(ctx, prompt, box.x + 24, y, 21, '#4ade80', 0, 600);
        shownLines.forEach((line, i) => {
            mono(ctx, line, box.x + 24 + (i ? 0 : pw), y, 21, '#e2e8f0', box.w - 60 - (i ? 0 : pw));
            if (i < shownLines.length - 1) y += 34;
        });
        const cursorX = box.x + 24 + (shownLines.length > 1 ? 0 : pw) + (ctx.measureText(shownLines[shownLines.length - 1]).width);
        if (!done && (at <= typeAt || typeAt < 0)) { ctx.fillStyle = '#e2e8f0'; ctx.fillRect(Math.min(cursorX + 2, box.x + box.w - 30), y - 12, 11, 24); }
        if (step.target === 'Command line') target = { x: box.x + 12, y: y - 24, w: box.w - 24, h: 48 };
        if (step.action === 'type') target = { x: box.x + 12, y: y - 24, w: Math.min(box.w - 24, cursorX - box.x + 30), h: 48 };
        if (step.target === 'Enter') {
            const k: Rect = { x: box.x + box.w - 170, y: y - 22, w: 136, h: 44 };
            ctx.fillStyle = paint.pressed ? brand : '#1e293b';
            rr(ctx, k.x, k.y, k.w, k.h, 8); ctx.fill();
            ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.stroke();
            text(ctx, 'Enter ⏎', k.x + 26, k.y + 22, 18, '#f8fafc', 600, k.w - 30);
            target = k;
        }
        if (done) {
            const out: Rect = { x: box.x + 12, y: y + 26, w: box.w - 24, h: Math.min(300, box.y + box.h - y - 40) };
            ['(the program prints its result here)', 'Read it: an error message names the line or the flag that is wrong.', ''].forEach((line, i) =>
                mono(ctx, line, box.x + 24, y + 50 + i * 32, 18, i ? '#64748b' : '#cbd5e1', box.w - 60));
            mono(ctx, prompt, box.x + 24, y + 50 + 3 * 32, 21, '#4ade80', 0, 600);
            if (step.action === 'see') target = out;
        }
        void lines;
    } else if (mode === 'query') {
        ctx.fillStyle = '#ffffff';
        rr(ctx, box.x, box.y, box.w, box.h, 12); ctx.fill();
        const ed: Rect = { x: box.x + 20, y: box.y + 70, w: box.w - 40, h: 220 };
        text(ctx, section.top, box.x + 22, box.y + 34, 22, '#111827', 700, 600);
        const run: Rect = { x: box.x + box.w - 160, y: box.y + 14, w: 140, h: 42 };
        ctx.fillStyle = step.target === 'Run' && paint.pressed ? shade(brand, -0.2) : brand;
        rr(ctx, run.x, run.y, run.w, run.h, 8); ctx.fill();
        text(ctx, '▶ Run', run.x + 36, run.y + 21, 18, '#ffffff', 600, 100);
        ctx.fillStyle = '#1e1e2e';
        rr(ctx, ed.x, ed.y, ed.w, ed.h, 8); ctx.fill();
        const shown = typedText.split('\n');
        shown.slice(0, 5).forEach((line, i) => mono(ctx, line, ed.x + 20, ed.y + 30 + i * 32, 19, '#a6e3a1', ed.w - 40));
        if (step.target === 'Run') target = run;
        else if (step.zone === 'editor' || step.action === 'type') target = ed;
        if (done) {
            const grid: Rect = { x: box.x + 20, y: ed.y + ed.h + 24, w: box.w - 40, h: box.y + box.h - ed.y - ed.h - 44 };
            ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 2;
            ['column_1', 'column_2', 'column_3'].forEach((c, i) => text(ctx, c, grid.x + 16 + i * 300, grid.y + 22, 16, '#6b7280', 600, 280));
            for (let r = 0; r < 4; r += 1) {
                ctx.fillStyle = r % 2 ? '#f9fafb' : '#ffffff';
                ctx.fillRect(grid.x, grid.y + 44 + r * 40, grid.w, 40);
                text(ctx, 'result row ' + (r + 1), grid.x + 16, grid.y + 64 + r * 40, 17, '#374151', 400, 280);
            }
            if (step.action === 'see') target = grid;
        }
    } else {
        // Files explorer (and the web playground): tree on the left, editor on the right.
        ctx.fillStyle = '#111827';
        rr(ctx, box.x, box.y, 300, box.h, 12); ctx.fill();
        const path = (step.screen && step.screen !== 'Explorer' ? step.screen : section.command) || 'file';
        const tool: Rect = { x: box.x + 16, y: box.y + 16, w: 130, h: 38 };
        ctx.fillStyle = step.target === 'New File' && paint.pressed ? brand : '#1f2937';
        rr(ctx, tool.x, tool.y, tool.w, tool.h, 8); ctx.fill();
        text(ctx, '+ New File', tool.x + 14, tool.y + 19, 16, '#e5e7eb', 600, tool.w - 20);
        if (step.target === 'New File') target = tool;
        const parts = path.split('/');
        const entries = [...parts.slice(0, -1).map((p, i) => ({ name: '▾ ' + p + '/', depth: i })),
            { name: parts[parts.length - 1], depth: parts.length - 1, file: true }];
        const rest = ['README.md', 'requirements.txt'].filter(n => n !== parts[parts.length - 1]);
        let ty = box.y + 90;
        for (const e of entries) {
            const isFile = Boolean((e as { file?: boolean }).file);
            if (isFile) {
                ctx.fillStyle = hexA(brand, step.zone === 'main' && paint.pressed ? 0.45 : 0.22);
                rr(ctx, box.x + 10, ty - 18, 280, 36, 6); ctx.fill();
                if (step.zone === 'main' && step.action !== 'type') target = { x: box.x + 10, y: ty - 18, w: 280, h: 36 };
            }
            mono(ctx, e.name, box.x + 24 + e.depth * 18, ty, 17, isFile ? '#f8fafc' : '#cbd5e1', 250 - e.depth * 18);
            ty += 40;
        }
        rest.forEach(n => { mono(ctx, n, box.x + 24, ty, 17, '#94a3b8', 250); ty += 40; });
        if (step.action === 'type' && step.zone === 'main') {
            const nameBox: Rect = { x: box.x + 16, y: box.y + 64, w: 268, h: 34 };
            ctx.fillStyle = '#0b1020'; rr(ctx, nameBox.x, nameBox.y, nameBox.w, nameBox.h, 6); ctx.fill();
            ctx.strokeStyle = brand; ctx.lineWidth = 2; ctx.stroke();
            mono(ctx, (step.value || '').slice(0, paint.typed), nameBox.x + 10, nameBox.y + 17, 16, '#f8fafc', nameBox.w - 20);
            target = nameBox;
        }
        const ed: Rect = { x: box.x + 316, y: box.y, w: box.w - 316, h: box.h };
        ctx.fillStyle = '#1e1e2e';
        rr(ctx, ed.x, ed.y, ed.w, ed.h, 12); ctx.fill();
        ctx.fillStyle = '#181825'; ctx.fillRect(ed.x, ed.y + 12, ed.w, 44);
        mono(ctx, parts[parts.length - 1] + (step.target === 'Save' && paint.pressed ? '' : ' ●'), ed.x + 20, ed.y + 34, 16, '#cdd6f4', 400);
        const save: Rect = { x: ed.x + ed.w - 120, y: ed.y + 18, w: 100, h: 32 };
        ctx.fillStyle = step.target === 'Save' && paint.pressed ? shade(brand, -0.2) : brand;
        rr(ctx, save.x, save.y, save.w, save.h, 6); ctx.fill();
        text(ctx, 'Save', save.x + 30, save.y + 16, 16, '#ffffff', 600, 60);
        if (step.target === 'Save') target = save;
        const body = step.zone === 'editor' && step.action === 'type'
            ? ['# your contents, exactly as the step gives them', '...'.slice(0, Math.max(1, paint.typed))]
            : ['# ' + path];
        body.forEach((line, i) => mono(ctx, String(i + 1).padStart(2) + '  ' + line, ed.x + 20, ed.y + 90 + i * 32, 18, i ? '#a6e3a1' : '#7f849c', ed.w - 40));
        if (step.zone === 'editor') target = { x: ed.x + 10, y: ed.y + 64, w: ed.w - 20, h: ed.h - 80 };
    }
    if (paint.pressed || step.action === 'see') {
        ctx.strokeStyle = hexA('#f59e0b', 0.95);
        ctx.lineWidth = 4;
        rr(ctx, target.x - 6, target.y - 6, target.w + 12, target.h + 12, 12);
        ctx.stroke();
    }
    return target;
}

/** A short lower-case noun from a page title, for sample rows: "Your VPCs" -> "vpc". */
function sampleNoun(title: string): string {
    const words = String(title || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/)
        .filter((w) => w.length > 1 && !['your', 'the', 'all', 'my', 'a', 'an', 'of', 'and', 'new', 'list', 'page', 'home', 'console'].includes(w));
    const w = (words[words.length - 1] || 'item').replace(/s$/, '');
    return w.slice(0, 18) || 'item';
}

function hexA(hex: string, alpha: number) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function shade(hex: string, k: number) {
    const n = parseInt(hex.slice(1), 16);
    const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + (k < 0 ? c * k : (255 - c) * k))));
    return `rgb(${f((n >> 16) & 255)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}

function arrowMesh(color: string) {
    const s = new THREE.Shape();
    // A classic pointer, tip at the origin, pointing up-left.
    const pts: Array<[number, number]> = [[0, 0], [0, -0.62], [0.15, -0.48], [0.27, -0.74], [0.37, -0.69], [0.25, -0.44], [0.45, -0.44]];
    s.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts.slice(1)) s.lineTo(x, y);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
    const group = new THREE.Group();
    const fill = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
    const edge = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#111111', side: THREE.BackSide }));
    edge.scale.setScalar(1.08);
    edge.position.set(-0.015, 0.02, -0.01);
    group.add(edge, fill);
    return group;
}

export interface Walkthrough {
    play(): void;
    pause(): void;
    goTo(index: number): void;
    setSpeed(speed: number): void;
    dispose(): void;
}

export function createWalkthrough(canvas: HTMLCanvasElement, section: GuiSection, palette: Palette,
                                  opts: { reduced: boolean; onStep: (index: number) => void; onEnd?: () => void }): Walkthrough {
    const stage: Stage = createStage(canvas, palette, { reduced: opts.reduced, camera: [1.1, 0.5, 8.2], target: [0, 0.35, 0], fov: 34 });
    const screenCanvas = document.createElement('canvas');
    screenCanvas.width = CW;
    screenCanvas.height = CH;
    const ctx = screenCanvas.getContext('2d')!;
    const texture = new THREE.CanvasTexture(screenCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const monitor = new THREE.Group();
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.4, SH + 0.4, 0.3), new THREE.MeshStandardMaterial({ color: '#1f2430', roughness: 0.5 }));
    bezel.position.z = -0.17;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, 0.25), new THREE.MeshStandardMaterial({ color: '#2b3140' }));
    neck.position.set(0, -SH / 2 - 0.55, -0.3);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 1.2), new THREE.MeshStandardMaterial({ color: '#2b3140' }));
    foot.position.set(0, -SH / 2 - 1.1, -0.2);
    monitor.add(bezel, screen, neck, foot);
    monitor.rotation.y = -0.16;
    monitor.position.y = 0.45;
    stage.root.add(monitor);
    const cursor = arrowMesh('#ffffff');
    cursor.scale.setScalar(0.62);
    monitor.add(cursor);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.16, 32), new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0, depthWrite: false }));
    monitor.add(ring);

    const steps = section.steps;
    let index = 0;
    let stepTime = 0;
    let playing = !opts.reduced;
    let speed = 1;
    let from = new THREE.Vector2(SW * 0.3, -SH * 0.25);
    let to = new THREE.Vector2(0, 0);
    let lastKey = '';
    let targetRect: Rect = { x: 0, y: 0, w: 1, h: 1 };

    const toLocal = (r: Rect) => new THREE.Vector2(((r.x + r.w / 2) / CW - 0.5) * SW, (0.5 - (r.y + r.h / 2) / CH) * SH);
    const valueLen = (s: GuiStep) => (s.action === 'type' || s.action === 'select' || (s.zone === 'editor' && s.action !== 'see')) ? (s.value || '').length : 0;
    const MOVE = 1.0, PRESS = 0.3, HOLD = 1.0;
    const typeTime = (s: GuiStep) => Math.min(1.4, valueLen(s) * 0.05);
    const duration = (s: GuiStep) => MOVE + PRESS + typeTime(s) + HOLD;

    const repaint = (typed: number, pressed: boolean) => {
        const key = `${index}|${typed}|${pressed}`;
        if (key === lastKey) return;
        lastKey = key;
        targetRect = paintScreen(ctx, { step: steps[index], typed, pressed, section });
        texture.needsUpdate = true;
    };

    const enterStep = (i: number) => {
        index = Math.max(0, Math.min(steps.length - 1, i));
        stepTime = 0;
        lastKey = '';
        from = new THREE.Vector2(cursor.position.x, cursor.position.y);
        repaint(0, false);
        to = toLocal(targetRect);
        opts.onStep(index);
    };

    const pose = (t: number) => {
        const s = steps[index];
        const move = Math.min(1, t / MOVE);
        const k = ease(move);
        const x = from.x + (to.x - from.x) * k;
        const y = from.y + (to.y - from.y) * k;
        const pressing = t >= MOVE && t < MOVE + PRESS;
        const pressed = t >= MOVE;
        const typed = pressed ? Math.floor(valueLen(s) * Math.min(1, (t - MOVE - PRESS) / Math.max(0.001, typeTime(s)))) : 0;
        repaint(t >= MOVE + PRESS ? typed : 0, pressed && s.action !== 'see');
        cursor.position.set(x, y, 0.12 + Math.sin(move * Math.PI) * 0.5);
        cursor.scale.setScalar(pressing ? 0.54 : 0.62);
        ring.position.set(to.x, to.y, 0.03);
        const rk = t >= MOVE ? Math.min(1, (t - MOVE) / 0.5) : 0;
        ring.scale.setScalar(1 + rk * 2.5);
        (ring.material as THREE.MeshBasicMaterial).opacity = s.action === 'see' ? 0 : (t >= MOVE ? (1 - rk) * 0.9 : 0);
    };

    const show = (i: number, end: boolean) => {
        enterStep(i);
        if (end) {
            cursor.position.set(to.x, to.y, 0.12);
            stepTime = duration(steps[index]) - 0.01;
        }
        pose(stepTime);
        stage.renderOnce();
    };

    enterStep(0);
    stage.pose = 0;
    stage.setUpdate((_, dt) => {
        if (opts.reduced) { pose(duration(steps[index])); return; }
        if (playing) {
            stepTime += dt * speed;
            if (stepTime >= duration(steps[index])) {
                if (index < steps.length - 1) enterStep(index + 1);
                else { playing = false; opts.onEnd?.(); }
            }
        }
        pose(stepTime);
        monitor.rotation.y = -0.16 + Math.sin(stepTime * 0.4 + index) * 0.02;
    });
    if (opts.reduced) show(0, true);

    return {
        play() {
            if (opts.reduced) return;
            if (!playing && index === steps.length - 1 && stepTime >= duration(steps[index]) - 0.02) enterStep(0);
            playing = true;
        },
        pause() { playing = false; },
        goTo(i) { show(i, opts.reduced || !playing); },
        setSpeed(s) { speed = Math.max(0.25, Math.min(3, s)); },
        dispose() { texture.dispose(); stage.dispose(); },
    };
}

/**
 * src/utils/uiDriver.ts - the assistant's hands on a REAL interface.
 *
 * Runs a `DriveScript` (realDemos.ts) against whatever is mounted under `root`:
 * the student's playground in the assistant's stage, or the page they are
 * working in. It finds things the way a person does - by the text on a tab or a
 * button, the label of a field - moves a visible cursor there, and clicks or
 * types through the components' own event handlers, so every action is the
 * application's real behaviour (a console line is really run in the student's
 * environment, a portal button really changes its state).
 *
 * The DOM half. Decisions live in realDemos.ts.
 */
import type { DriveStep } from './realDemos';

export interface DriverHooks {
    /** move the cursor to a viewport point */
    point(x: number, y: number): void;
    /** press animation */
    press(): void;
    /** a callout near the cursor */
    note(text: string): void;
    /** speak (resolves when done, or at once when the voice is off) */
    say(text: string): Promise<void>;
    /** still allowed to run? */
    alive(): boolean;
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

function visible(el: Element): boolean {
    const r = (el as HTMLElement).getBoundingClientRect?.();
    if (!r || r.width < 2 || r.height < 2) return false;
    const st = getComputedStyle(el as HTMLElement);
    return st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.05;
}

const CLICKABLE = 'button, a, [role="tab"], [role="button"], [role="menuitem"], [role="option"], [role="treeitem"], li, label, summary, td, th, span, div, svg text, text';

/** The best visible element whose own text matches: exact, then starts-with, then contains. Smallest wins. */
export function findByText(root: ParentNode, text: string): HTMLElement | null {
    const want = norm(text);
    if (!want) return null;
    let best: { el: HTMLElement; rank: number; area: number } | null = null;
    for (const el of Array.from(root.querySelectorAll<HTMLElement>(CLICKABLE))) {
        const raw = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
        const own = raw.toLowerCase();
        if (!own || own.length > want.length * 4 + 40) continue;
        // exact with the same capitals first: "Azure portal" and "Azure Portal" are two tools
        const rank = raw === text.trim() ? -0.25 : own === want ? 0 : own.startsWith(want) ? 1 : own.includes(want) ? 2 : -1;
        if (rank === -1 || !visible(el)) continue;
        const r = el.getBoundingClientRect();
        const area = r.width * r.height;
        // prefer real controls over the text inside them
        const controlBonus = el.matches('button, a, [role="tab"], [role="button"], [role="menuitem"]') ? -0.5 : 0;
        // "Git" is both a pane and the tool inside it: prefer the one not already selected
        const selected = el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-pressed') === 'true'
            || el.classList.contains('is-active') ? 0.6 : 0;
        const score = rank + controlBonus + selected;
        if (!best || score < best.rank || (score === best.rank && area < best.area)) best = { el, rank: score, area };
    }
    return best?.el || null;
}

/** An input/textarea/select by its label, aria-label, placeholder or name. */
export function findField(root: ParentNode, label: string): HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null {
    const want = norm(label);
    const fields = Array.from(root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select'))
        .filter(f => visible(f) && (f as HTMLInputElement).type !== 'hidden');
    const named = (f: Element) => norm([f.getAttribute('aria-label'), f.getAttribute('placeholder'), f.getAttribute('name'), f.id].filter(Boolean).join(' '));
    let hit = fields.find(f => named(f) === want) || fields.find(f => named(f).includes(want));
    if (hit) return hit;
    for (const lab of Array.from(root.querySelectorAll<HTMLElement>('label, .field-label, dt, th, span'))) {
        if (!norm(lab.textContent || '').startsWith(want)) continue;
        const forId = lab.getAttribute('for');
        const f = (forId && root.querySelector<HTMLInputElement>(`#${CSS.escape(forId)}`))
            || lab.querySelector<HTMLInputElement>('input, textarea, select')
            || lab.parentElement?.querySelector<HTMLInputElement>('input, textarea, select');
        if (f && visible(f)) return f;
    }
    return null;
}

function centre(el: Element) {
    const r = el.getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 80), y: r.top + Math.min(r.height / 2, 18) };
}

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
}

export class UiDriver {
    constructor(private root: () => HTMLElement | null, private hooks: DriverHooks) {}

    private async waitFor<T>(find: () => T | null, ms = 6000): Promise<T | null> {
        const end = Date.now() + ms;
        while (Date.now() < end && this.hooks.alive()) {
            const hit = find();
            if (hit) return hit;
            await sleep(200);
        }
        return null;
    }

    private async moveTo(el: Element) {
        el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        await sleep(60);
        const c = centre(el);
        this.hooks.point(c.x, c.y);
        await sleep(620);
    }

    private async clickEl(el: HTMLElement) {
        await this.moveTo(el);
        this.hooks.press();
        el.focus?.({ preventScroll: true });
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
            el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
        }
        el.click();
        await sleep(350);
    }

    /** The active console's input (the one that is visible). */
    private consoleInput(): HTMLInputElement | null {
        const r = this.root();
        if (!r) return null;
        return Array.from(r.querySelectorAll<HTMLInputElement>('.sl-console__input')).find(visible) || null;
    }

    private async typeInto(el: HTMLInputElement | HTMLTextAreaElement, text: string) {
        const per = Math.max(10, Math.min(55, 1600 / Math.max(1, text.length)));
        let v = '';
        for (const ch of text) {
            if (!this.hooks.alive()) return;
            v += ch;
            setNativeValue(el, v);
            await sleep(per);
        }
    }

    private pressEnter(el: HTMLElement) {
        for (const type of ['keydown', 'keypress', 'keyup']) {
            el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
        }
    }

    /** Type into the visible CodeMirror editor through its own view, so the editor's state is real. */
    private async writeCode(text: string): Promise<boolean> {
        const r = this.root();
        const host = r ? Array.from(r.querySelectorAll<HTMLElement>('.cm-editor')).find(visible) : null;
        if (!host) {
            // a plain textarea editor (some query tools)
            const area = r ? Array.from(r.querySelectorAll<HTMLTextAreaElement>('textarea')).find(a => visible(a) && !a.closest('.sfs-bot')) : null;
            if (!area) return false;
            await this.clickEl(area);
            await this.typeInto(area, text);
            return true;
        }
        await this.moveTo(host.querySelector('.cm-content') || host);
        this.hooks.press();
        const { EditorView } = await import('@codemirror/view');
        const view = EditorView.findFromDOM(host);
        if (!view) return false;
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: '' } });
        const per = Math.max(6, Math.min(40, 2600 / Math.max(1, text.length)));
        let pos = 0;
        for (const ch of text) {
            if (!this.hooks.alive()) return true;
            view.dispatch({ changes: { from: pos, insert: ch }, selection: { anchor: pos + 1 } });
            pos += 1;
            await sleep(ch === '\n' ? per * 3 : per);
        }
        return true;
    }

    /** Run one step. Answers false when the thing to act on was not found (the caller says so and moves on). */
    async step(st: DriveStep): Promise<boolean> {
        const r = this.root();
        if (!r || !this.hooks.alive()) return false;
        const speech = 'say' in st && st.say ? this.hooks.say(st.say) : Promise.resolve();
        let ok = true;
        switch (st.do) {
            case 'tab':
            case 'click': {
                const el = await this.waitFor(() => findByText(r, st.text), st.do === 'tab' ? 7000 : 4000);
                if (el) await this.clickEl(el); else ok = st.do === 'click' && !!st.optional;
                if (st.do === 'tab') await sleep(500);
                break;
            }
            case 'type': {
                const f = await this.waitFor(() => findField(r, st.field), 4000);
                if (f && !(f instanceof HTMLSelectElement)) { await this.clickEl(f as HTMLElement); await this.typeInto(f, st.text); }
                else ok = false;
                break;
            }
            case 'select': {
                // A select with no label is found by the option it must hold (a device picker).
                const byOption = () => Array.from(r.querySelectorAll<HTMLSelectElement>('select')).find(sel => visible(sel)
                    && Array.from(sel.options).some(o => norm(o.text).includes(norm(st.text)))) || null;
                const f = await this.waitFor(() => byOption() || findField(r, st.field), 4000);
                if (f instanceof HTMLSelectElement) {
                    await this.clickEl(f);
                    const opt = Array.from(f.options).find(o => norm(o.text).includes(norm(st.text)) || norm(o.value) === norm(st.text)) || f.options[1] || f.options[0];
                    if (opt) { f.value = opt.value; f.dispatchEvent(new Event('change', { bubbles: true })); f.dispatchEvent(new Event('input', { bubbles: true })); }
                } else {
                    const el = findByText(r, st.text) || (f as HTMLElement | null);
                    if (el) await this.clickEl(el); else ok = false;
                }
                break;
            }
            case 'run': {
                const input = await this.waitFor(() => this.consoleInput(), 8000);
                if (!input) { ok = false; break; }
                await this.clickEl(input);
                await this.typeInto(input, st.text);
                await sleep(200);
                // A console inside a <form> runs on SUBMIT; a synthetic Enter never triggers
                // the browser's implicit submission, so ask the form directly.
                if (input.form) input.form.requestSubmit(); else this.pressEnter(input);
                await sleep(1300);
                break;
            }
            case 'write': ok = await this.writeCode(st.text); break;
            case 'note': this.hooks.note(st.text); await sleep(1500 + st.text.length * 30); break;
            case 'wait': await sleep(st.ms); break;
        }
        await speech;
        return ok;
    }
}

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

/** A field's name as a person reads it - the SAME rule for the screen listing and for finding it again. */
export function fieldLabel(f: Element, root: ParentNode): string {
    const byFor = f.id ? (root as Element).querySelector?.(`label[for="${CSS.escape(f.id)}"]`) : null;
    const lab = (byFor && byFor.textContent) || f.getAttribute('aria-label') || f.getAttribute('placeholder') || f.getAttribute('name')
        || f.closest('label')?.textContent || f.parentElement?.querySelector('label, span')?.textContent
        || f.parentElement?.parentElement?.querySelector('label, span')?.textContent || '';
    return lab.replace(/\s+/g, ' ').trim().slice(0, 50);
}

const CLICKABLE = 'button, a, [role="tab"], [role="button"], [role="menuitem"], [role="option"], [role="treeitem"], li, label, summary, td, th, span, div, svg text, text';

/** The best visible element whose own text matches: exact, then starts-with, then contains. Smallest wins. */
export function findByText(root: ParentNode, text: string): HTMLElement | null {
    const want = norm(text);
    if (!want) return null;
    let best: { el: HTMLElement; rank: number; area: number } | null = null;
    for (const el of Array.from(root.querySelectorAll<HTMLElement>(CLICKABLE))) {
        // an icon button has no text: its tooltip is its name
        const raw = (el.getAttribute('aria-label') || el.textContent?.trim() || (el.matches('button, a') ? el.title : '') || '').replace(/\s+/g, ' ').trim();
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
    // the planner sometimes copies the listing's annotations: `"KQL query" (text box, holds: ...)`, `x = "y"`, `(select)`
    const want = norm(label.replace(/\s*\((select|dropdown|text box|field)[^)]*\)\s*$/i, '').replace(/\s*=\s*".*$/, '').replace(/^"|"$/g, '')).replace(/^\*\s*|\s*\*$/g, '');
    const fields = Array.from(root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select'))
        .filter(f => visible(f) && (f as HTMLInputElement).type !== 'hidden');
    const named = (f: Element) => norm([f.getAttribute('aria-label'), f.getAttribute('placeholder'), f.getAttribute('name'), f.id].filter(Boolean).join(' '));
    // "*Short description", "Name *": a required field, called by its name
    const shown = (f: Element) => norm(fieldLabel(f, root)).replace(/^\*\s*|\s*\*$/g, '');
    let hit = fields.find(f => shown(f) === want) || fields.find(f => named(f) === want)
        || fields.find(f => shown(f).startsWith(want) || want.startsWith(shown(f)) && shown(f).length > 3)
        || fields.find(f => named(f).includes(want));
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

/** The product screen inside the workbench, and in it the dialog on top (a step there means THAT dialog). */
function portalScopes(r: HTMLElement): HTMLElement[] {
    const frame = Array.from(r.querySelectorAll<HTMLElement>('.sl-portal__frame')).find(visible) || r;
    const dialogs = Array.from(frame.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"], [aria-modal="true"]')).filter(visible).reverse();
    return [...dialogs, frame];
}
const enabled = (el: Element) => !(el as HTMLButtonElement).disabled && el.getAttribute('aria-disabled') !== 'true';

export class UiDriver {
    /** `pace` < 1 plays faster (the click paths are checked at 0.1). */
    constructor(private root: () => HTMLElement | null, private hooks: DriverHooks, private pace = 1) {}

    private inPortal<T>(r: HTMLElement, zone: string | undefined, find: (root: HTMLElement) => T | null): T | null {
        if (!zone) return find(r);
        for (const scope of portalScopes(r)) { const hit = find(scope); if (hit) return hit; }
        return null;
    }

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
        await sleep(60 * this.pace);
        const c = centre(el);
        this.hooks.point(c.x, c.y);
        await sleep(620 * this.pace);
    }

    private async clickEl(el: HTMLElement) {
        await this.moveTo(el);
        this.hooks.press();
        el.focus?.({ preventScroll: true });
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
            el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
        }
        el.click();
        await sleep(350 * this.pace);
    }

    /** The active console's input (the one that is visible). */
    private consoleInput(): HTMLInputElement | null {
        const r = this.root();
        if (!r) return null;
        return Array.from(r.querySelectorAll<HTMLInputElement>('.sl-console__input')).find(visible) || null;
    }

    private async typeInto(el: HTMLInputElement | HTMLTextAreaElement, text: string) {
        const per = Math.max(10, Math.min(55, 1600 / Math.max(1, text.length)));
        if (this.pace < 0.5) { setNativeValue(el, text); await sleep(30); return; }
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
    private async writeCode(text: string, zone?: string): Promise<boolean> {
        const whole = this.root();
        const r = whole && zone ? portalScopes(whole)[0]! : whole;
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
    /** Until nothing visible is still "Running..." - a real person reads the answer before typing on. */
    private async settled(r: HTMLElement): Promise<void> {
        const busy = () => Array.from(r.querySelectorAll<HTMLElement>('[data-busy]')).some(visible);
        for (let i = 0; i < 80 && busy() && this.hooks.alive(); i++) await sleep(250);
    }

    /** One step, never longer than a minute and a half: a stuck screen must not end the demonstration. */
    step(st: DriveStep): Promise<boolean> {
        return Promise.race([this.act(st), sleep(90000).then(() => false)]);
    }

    private async act(st: DriveStep): Promise<boolean> {
        const r = this.root();
        if (!r || !this.hooks.alive()) return false;
        const speech = 'say' in st && st.say ? this.hooks.say(st.say) : Promise.resolve();
        let ok = true;
        switch (st.do) {
            case 'tab':
            case 'click': {
                // a "click" on a dropdown or field the planner named by its label: act on that control
                const zone = st.do === 'click' ? st.in : undefined;
                // two tools of one lab may carry the same name (the ServiceNow console and its portal)
                if (st.do === 'tab' && st.tool) {
                    const tab = await this.waitFor(() => Array.from(r.querySelectorAll<HTMLElement>(`[data-tool="${st.tool}"]`)).find(visible) || null, 2500);
                    // a product's first screen loads its data: wait for it, as a person would
                    if (tab) { await this.clickEl(tab); await sleep(500 * Math.max(0.3, this.pace)); }
                    if (tab) {
                        // its code may still be downloading: nothing can be pressed before something is there
                        await this.waitFor(() => portalScopes(r).pop()!.querySelector('button, input') || r.querySelector('.sl-console__input') || null, 12000);
                        await this.settled(r); break;
                    }
                }
                // "Tools > Query Tool": the menu first, then its entry
                const path = zone ? st.text.split(/\s+>\s+/) : [st.text];
                for (const part of path.slice(0, -1)) {
                    const menu = await this.waitFor(() => this.inPortal(r, zone, s => findByText(s, part)), 3000);
                    if (menu) await this.clickEl(menu);
                }
                const wanted = path[path.length - 1]!;
                const look = () => this.inPortal(r, zone, s => {
                    const hit = findByText(s, wanted) || (findField(s, wanted) as HTMLElement | null);
                    // the name of a COLUMN means "open the one in the list": its first row's link
                    const head = zone ? hit?.closest('th') : null;
                    if (head) {
                        const row = Array.from(head.closest('table')!.querySelectorAll<HTMLElement>('tbody tr')).find(visible);
                        return row?.children[(head as HTMLTableCellElement).cellIndex]?.querySelector<HTMLElement>('a, button') || row?.querySelector<HTMLElement>('a, button') || null;
                    }
                    return hit && (!zone || enabled(hit.closest('button') || hit)) ? hit : null;
                });
                // on a narrow screen the product folds its left menu away: open it first
                if (zone === 'nav' && !look()) {
                    await sleep(400);
                    const menu = look() ? null : Array.from(portalScopes(r).pop()!.querySelectorAll<HTMLElement>('button')).find(b => visible(b)
                        && /(toggle|open|show|expand) (the )?(side ?)?(nav|menu|sidebar)|^menu$/i.test(b.getAttribute('aria-label') || b.title || ''));
                    if (menu) await this.clickEl(menu);
                }
                // and it keeps entries in folded groups: unfold them until the entry shows
                if (zone && zone !== 'dialog' && !look()) {
                    await sleep(300);
                    const frame = portalScopes(r).pop()!;
                    for (const fold of Array.from(frame.querySelectorAll<HTMLElement>('nav [aria-expanded="false"], aside [aria-expanded="false"], [role="navigation"] [aria-expanded="false"], [role="tree"] [aria-expanded="false"]')).filter(visible).slice(0, 12)) {
                        if (look()) break;
                        fold.click(); await sleep(140);
                    }
                }
                const el = await this.waitFor(look, st.do === 'tab' ? 7000 : st.do === 'click' && st.optional ? 1200 : zone ? 7000 : 4000);
                if (el) await this.clickEl(el); else ok = st.do === 'click' && !!st.optional;
                // pressed Run: bring the result into view, as a person would look down at it
                if (el && /^\s*(run|execute)/i.test(st.text)) {
                    await sleep(900);
                    const out = Array.from(r.querySelectorAll<HTMLElement>('table, .sl-console__body, [class*="result"], [class*="output"]')).filter(visible).pop();
                    out?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                }
                if (st.do === 'tab') await sleep(500 * Math.max(0.3, this.pace));
                if (zone && el) { await sleep(150 * this.pace); await this.settled(r); }
                break;
            }
            case 'type': {
                const f = await this.waitFor(() => this.inPortal(r, st.in, s => findField(s, st.field)), st.in ? 8000 : 4000);
                if (f && !(f instanceof HTMLSelectElement)) { await this.clickEl(f as HTMLElement); await this.typeInto(f, st.text); }
                else ok = false;
                break;
            }
            case 'select': {
                // A select with no label is found by the option it must hold (a device picker).
                const byOption = (s: HTMLElement) => Array.from(s.querySelectorAll<HTMLSelectElement>('select')).find(sel => visible(sel)
                    && Array.from(sel.options).some(o => norm(o.text).includes(norm(st.text)))) || null;
                // in a portal the FIELD decides ("Region" and "Image" may share an option word)
                const f = await this.waitFor(() => this.inPortal<HTMLElement>(r, st.in, s => (st.in ? findField(s, st.field) || byOption(s) : byOption(s) || findField(s, st.field))), 4000);
                if (f instanceof HTMLSelectElement) {
                    await this.clickEl(f);
                    const want = norm(st.text), flat = (x: string) => norm(x).replace(/[\s_-]+/g, '');
                    const opts = Array.from(f.options);
                    const named = opts.find(o => norm(o.value) === want || norm(o.text) === want) || opts.find(o => norm(o.text).includes(want))
                        || opts.find(o => flat(o.text).includes(flat(want)) || flat(o.value) === flat(want));
                    // a portal's list without this value: say so rather than choose something else
                    if (!named && st.in) { ok = false; break; }
                    const opt = named || f.options[1] || f.options[0];
                    if (opt) { f.value = opt.value; f.dispatchEvent(new Event('change', { bubbles: true })); f.dispatchEvent(new Event('input', { bubbles: true })); }
                } else if (st.in && f && !(f instanceof HTMLInputElement && /radio|checkbox/.test(f.type))) {
                    // a box that is typed in, or one that opens its own list
                    if (f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement) { await this.clickEl(f); await this.typeInto(f, st.text); }
                    const el = await this.waitFor(() => this.inPortal(r, st.in, s => findByText(s, st.text)), 800);
                    if (el && el !== (f as Element)) await this.clickEl(el);
                } else {
                    const el = this.inPortal(r, st.in, s => findByText(s, st.text)) || (f as HTMLElement | null);
                    if (el) await this.clickEl(el); else ok = false;
                }
                break;
            }
            case 'open': {
                // the entry the search found; with none on offer, Enter opens the first
                const el = await this.waitFor(() => this.inPortal(r, st.in, s => findByText(s, st.text)), 1500);
                if (el) await this.clickEl(el);
                else { const box = document.activeElement as HTMLElement | null; if (box) this.pressEnter(box); }
                await sleep(400 * this.pace);
                break;
            }
            case 'check': {
                const BOX = 'input[type="checkbox"], input[type="radio"], [role="checkbox"], [role="radio"], [role="switch"]';
                const el = await this.waitFor(() => this.inPortal<HTMLElement>(r, st.in, s => {
                    const want = norm(st.text);
                    const rows = Array.from(s.querySelectorAll<HTMLElement>('tr, [role="row"], li, label')).filter(x => visible(x) && norm(x.innerText || '').includes(want))
                        .sort((a, b) => a.innerText.length - b.innerText.length);
                    for (const row of rows) { const box = row.querySelector<HTMLElement>(BOX); if (box) return box; }
                    return Array.from(s.querySelectorAll<HTMLElement>(BOX)).find(b => norm(fieldLabel(b, s)).includes(want)) || rows[0] || null;
                }), 4000);
                if (!el) { ok = false; break; }
                if (!((el as HTMLInputElement).checked || el.getAttribute('aria-checked') === 'true')) await this.clickEl(el);
                break;
            }
            case 'look': {
                const el = await this.waitFor(() => this.inPortal(r, st.in, s => findByText(s, st.text)), 5000);
                if (el) await this.moveTo(el);          // nothing to press: a missing heading is not a failed step
                await sleep(500 * this.pace);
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
                await sleep(500);
                await this.settled(r);       // the RESULT first, then the next line
                await sleep(500);
                break;
            }
            case 'write': ok = await this.writeCode(st.text, st.in); break;
            case 'scroll': ok = scrollDown(r, st.text || ''); await sleep(700); break;
            case 'note': this.hooks.note(st.text); await sleep(1500 + st.text.length * 30); break;
            case 'wait': await sleep(st.ms); break;
        }
        await speech;
        return ok;
    }
}

/**
 * WHAT IS ON THE SCREEN, as text the planner can act on: the tabs (and which is
 * open), every visible button/link label, every field's label, the headings,
 * the last console lines and a short excerpt of the main text. The planner may
 * only use labels from here, which is what keeps her words and her clicks the
 * same thing.
 */
export function screenSnapshot(root: HTMLElement | null): string {
    if (!root) return '(nothing open yet)';
    const seen = new Set<string>();
    const label = (el: Element) => (el.getAttribute('aria-label') || el.textContent?.trim() || (el as HTMLElement).title || '').replace(/\s+/g, ' ').trim();
    const tabs = Array.from(root.querySelectorAll<HTMLElement>('[role="tab"]')).filter(visible)
        .map(el => `${label(el)}${el.getAttribute('aria-selected') === 'true' || el.classList.contains('is-active') ? ' [open]' : ''}`)
        .filter(x => x && !seen.has(x) && seen.add(x)).slice(0, 30);
    const clicks = Array.from(root.querySelectorAll<HTMLElement>('button, a, [role="button"], [role="menuitem"], [role="treeitem"], summary, li[tabindex], tr[tabindex], .is-clickable'))
        .filter(el => visible(el) && !el.closest('.sfs-bot')).map(label)
        .filter(x => x && x.length <= 60 && !seen.has(x) && seen.add(x)).slice(0, 90);
    const fields = Array.from(root.querySelectorAll<HTMLElement>('input, textarea, select')).filter(f => visible(f) && (f as HTMLInputElement).type !== 'hidden')
        .map(f => {
            const lab = fieldLabel(f, root);
            const val = (f as HTMLInputElement).value || '';
            const kind = f.tagName === 'SELECT' ? 'dropdown' : f.tagName === 'TEXTAREA' ? 'text box' : 'field';
            return `"${lab}" (${kind}${val ? `, holds: ${val.replace(/\s+/g, ' ').slice(0, 40)}` : ', empty'})`;
        }).filter(Boolean).slice(0, 30);
    const heads = Array.from(root.querySelectorAll<HTMLElement>('h1, h2, h3, h4')).filter(visible).map(label).filter(Boolean).slice(0, 12);
    const consoleLines = Array.from(root.querySelectorAll<HTMLElement>('.sl-console__line')).slice(-12).map(l => l.innerText.slice(0, 160));
    // what a result looks like on a page: table rows, messages and errors
    const rows = Array.from(root.querySelectorAll<HTMLElement>('table tr')).filter(visible).slice(0, 12)
        .map(tr => tr.innerText.replace(/\s+/g, ' ').trim().slice(0, 160)).filter(Boolean);
    const messages = Array.from(root.querySelectorAll<HTMLElement>('[role="alert"], [role="status"], .error, .is-error, .toast, [class*="error"], [class*="result"] > p'))
        .filter(visible).map(el => el.innerText.replace(/\s+/g, ' ').trim().slice(0, 160)).filter(Boolean).slice(0, 6);
    return [
        `TABS: ${tabs.join(' | ') || '-'}`,
        `HEADINGS: ${heads.join(' | ') || '-'}`,
        `BUTTONS/LINKS: ${clicks.join(' | ') || '-'}`,
        `FIELDS: ${fields.join(' | ') || '-'}`,
        `CONSOLE (last lines):\n${consoleLines.join('\n') || '-'}`,
        `TABLE ROWS ON SCREEN:\n${rows.join('\n') || '-'}`,
        `MESSAGES: ${messages.join(' | ') || '-'}`,
    ].join('\n').slice(0, 4500);
}

/** Scroll the nearest scrollable area under `root` (or the one holding `text`) down. */
export function scrollDown(root: HTMLElement | null, text = ''): boolean {
    if (!root) return false;
    const target = text ? findByText(root, text) : null;
    if (target) { target.scrollIntoView({ block: 'center' }); return true; }
    const scrollers = Array.from(root.querySelectorAll<HTMLElement>('*')).filter(el => el.scrollHeight > el.clientHeight + 40
        && /(auto|scroll)/.test(getComputedStyle(el).overflowY) && visible(el));
    const el = scrollers.sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0] || root;
    el.scrollBy({ top: el.clientHeight * 0.6, behavior: 'smooth' });
    return true;
}

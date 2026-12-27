/**
 * src/utils/guiDemo.ts - the same task, done by CLICKS in the product's own screens.
 *
 * A verified task is a list of commands. Each portal has a map (labWalkthrough/maps) that
 * says "this command is done with these clicks", so a task becomes a click path with the
 * same names filled in. `tools/playgrounds-preview?guiverify=` plays every one of them on
 * the real portal and keeps those that did the job (app 11 `utils/labs/actions_gui/`), and
 * only those are offered as ready-made demonstrations. Plain: no Vue, no DOM.
 */
import { findRecipeHits, resolveRecipe, type GuiStep, type WalkthroughMap } from './labDocs';
import type { DriveStep } from './realDemos';

export type Interface = 'gui' | 'terminal';

const GUI = /\b(gui|ui|graphical|portal|management console|web console|aws console|azure console|dashboard|click(s|ing)?|mouse|screens?|buttons?|user interface|visual(ly)? interface|docker desktop|github desktop)\b|الواجهة|واجهة رسومية|رسومية|البوابة|بالنقر|图形|界面|门户|控制台界面|鼠标/i;
const TERMINAL = /\b(terminal|cli|command[- ]line|commands?|shell|bash|powershell|cloudshell|kubectl|console commands?)\b|الطرفية|سطر الأوامر|الأوامر|命令行|终端/i;

/** Which interface the words ask for; '' when they name neither (or both). */
export function interfaceOf(text: string): Interface | '' {
    // "not the terminal", "instead of the CLI", "without commands": the other one
    const s = text.replace(/\b(not|instead of|rather than|without|no|don'?t use|never)( using)?( the| any| a)?\s+(terminal|cli|command[- ]line|commands?|shell)\b/gi, ' gui ')
        .replace(/\b(not|instead of|rather than|without|don'?t use|never)( using)?( the| any| a)?\s+(gui|graphical( user)? interface|portal|console|dashboard)\b/gi, ' terminal ');
    const g = GUI.test(s), c = TERMINAL.test(s);
    return g === c ? '' : g ? 'gui' : 'terminal';
}
/** "Now with the GUI", "do it in the portal": only the interface, so the last task again. */
const FILLER = /\b(now|please|and|do|show|make|repeat|try|it|that|this|same|thing|task|again|me|the|a|in|on|with|using|use|via|through|by|from|how|to|can|could|you|i|want|would|like|prefer|instead|of|not|graphical|user|interface|gui|ui|portal|console|management|web|dashboard|terminal|cli|command|commands|line|shell|aws|azure|proceed|option|mode|one|yes|ok|okay)\b|الواجهة|الرسومية|رسومية|واجهة|الطرفية|سطر|الأوامر|استخدم|باستخدام|عبر|من|في|على|نفس|الشيء|أرني|图形|界面|命令行|终端|用|请|使用|再|一次|[^\p{L}\p{N}]/giu;
export const onlyInterface = (text: string): boolean => !!interfaceOf(text) && text.replace(FILLER, '').trim().length === 0;

/** The question without its interface words: "create a VM using the Azure portal" is about a VM. */
export const withoutInterface = (text: string): string => text.replace(new RegExp(GUI.source, 'gi'), ' ').replace(new RegExp(TERMINAL.source, 'gi'), ' ').replace(/\b(aws|azure|using|via|through)\b/gi, ' ');

/** The names a click path types carry "gui"; a new ending each time, so showing it twice still works. */
export function freshNames(steps: DriveStep[], tag: string): DriveStep[] {
    const named = steps.filter((s) => s.do === 'type' && /gui$/i.test(s.text)).map((s) => (s as { text: string }).text);
    return steps.map((s) => ('text' in s && s.text && named.includes(s.text) ? { ...s, text: `${s.text}${tag}` } : { ...s }) as DriveStep);
}

/** A command's flags in other orders: `--name x -g y` is the same command as `-g y --name x`. */
function orders(command: string): string[] {
    const words = command.match(/"[^"]*"|'[^']*'|\S+/g) || [];
    const at = words.findIndex((w) => w.startsWith('-'));
    if (at < 1) return [command];
    const head = words.slice(0, at).join(' '), flags: string[] = [];
    for (const w of words.slice(at)) { if (/^-/.test(w) && !/^-\d/.test(w)) flags.push(w); else flags[flags.length - 1] += ` ${w}`; }
    if (flags.length > 6) return [command];
    const out = [command];
    // every ordered choice of flags, the longest first, so a path that uses more of the command wins
    const walk = (left: string[], taken: string[], size: number) => {
        if (taken.length === size) { out.push(`${head} ${taken.join(' ')}`); return; }
        left.forEach((f, i) => walk(left.filter((_x, j) => j !== i), [...taken, f], size));
    };
    for (let n = flags.length; n >= 0; n--) walk(flags, [], n);
    return out;
}

/** The click path that does this command, or null. */
export function clicksFor(command: string, map: WalkthroughMap): { id: string; title: string; steps: GuiStep[]; verify: string } | null {
    // the workbench folds its panels into tabs only on a narrow screen
    const wide = map.skin === 'hwbench';
    for (const line of orders(command)) {
        const hit = findRecipeHits([line], map).find((h) => h.at === 0);
        const steps = hit && resolveRecipe(hit.recipe, hit.groups);
        // an unfilled value ("…") is a field the command never gave: nothing to type there
        if (hit && steps && !steps.some((s) => s.target.includes('…'))) {
            return { id: hit.recipe.id, title: hit.recipe.title, verify: hit.recipe.verify || '', steps: steps.filter((s) => s.value !== '…').map((s) => (wide && s.zone === 'tab' ? { ...s, optional: true } : s)) };
        }
    }
    return null;
}

/** One click path as steps of the driver. `in: 'gui'` keeps every step inside the portal. */
export function guiToDrive(steps: GuiStep[]): DriveStep[] {
    const out: DriveStep[] = [];
    for (const s of steps) {
        const zone = s.zone, say = s.say || undefined;
        // Docker's run form: `-p 8080:80 -v data:/data -e KEY=value` is one box each
        const flags = s.action === 'type' ? [...(s.value || '').matchAll(/-([pve])\s+(\S+)/g)] : [];
        if (flags.length) {
            const two = (add: string, a: string, x: string, b: string, y: string, why: string) => {
                out.push({ do: 'click', text: add, in: zone, optional: true }, { do: 'type', field: a, text: x, say: why, in: zone }, { do: 'type', field: b, text: y, in: zone });
            };
            for (const [, kind, text] of flags) {
                const at = kind === 'e' ? text!.indexOf('=') : text!.lastIndexOf(':'), x = text!.slice(0, at), y = text!.slice(at + 1);
                if (kind === 'p') two('Add port', 'Container port', y, 'Host port', x, `Port ${x} of this computer reaches port ${y} of the container.`);
                else if (kind === 'v') two('', 'Host path or volume name', x, 'Container path', y, `The volume ${x} appears inside the container as ${y}.`);
                else two('', 'Variable', x, 'Value', y, `The variable ${x} is set for the container.`);
            }
            for (let i = out.length - 1; i >= 0; i--) if (out[i]!.do === 'click' && !(out[i] as { text: string }).text) out.splice(i, 1);
        } else if (s.action === 'type') {
            out.push({ do: 'type', field: s.target, text: s.value || '', say, in: zone });
            if (/search/i.test(s.target) && zone === 'top') out.push({ do: 'open', text: s.value || '', in: zone });
        } else if (s.action === 'select') {
            // no value: something to look at ("choose the network if the task names one")
            if (s.value) out.push({ do: 'select', field: s.target, text: s.value, say, in: zone });
        } else if (s.action === 'check') out.push({ do: 'check', text: s.target, say, in: zone });
        else if (s.action === 'see') out.push({ do: 'look', text: s.target, say, in: zone });
        else out.push({ do: 'click', text: s.target, say, in: zone, optional: s.optional });
    }
    return out;
}

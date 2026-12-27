/**
 * src/utils/assistantChoices.ts - the buttons under an answer.
 *
 * A technical question can be answered in several ways, and the learner chooses: a hands-on
 * demonstration in the real playground, an animated example from our own lessons, a spoken
 * lesson, or the lab and runbook themselves. The choices are built from what REALLY exists
 * for the question (a matching playground, a lesson that covers it), never offered blind,
 * and they do not depend on the language of the question or on a model remembering to
 * offer them. Plain: no Vue, no DOM.
 */
import { interfaceOf } from './guiDemo';
import type { Hit } from './ssmModel';

export type ChoiceKind = 'gui' | 'terminal' | 'playground' | 'example' | 'explain' | 'open';
export interface Choice { kind: ChoiceKind; label: string; vars?: Record<string, string>; to?: string; title?: string; doc?: 'lesson' | 'runbook' | 'lab' }

export interface ChoiceSource {
    /** The playground the question names, if any. */
    playground: { id: string; title: string;
        /** Its graphical console and its command line, by name, when it has both: the learner picks. */
        gui?: string; terminal?: string } | null;
    /** Our own material about it, best first. */
    hits: Hit[];
    canLab: boolean; canRunbook: boolean;
    /** What the answer already is: the same thing is not offered again. */
    already?: ChoiceKind;
}

export const CHOICE_LABELS = {
    playground: 'Show me in the {v0} playground',
    gui: 'Graphical interface (GUI): {v0}',
    terminal: 'Terminal (commands): {v0}',
    example: 'Watch an example: {v0}',
    explain: 'Teach me with a spoken lesson',
    openLab: 'Open the lab: {v0}',
    openRunbook: 'Open the runbook: {v0}',
    openLesson: 'Open the lesson: {v0}',
} as const;
/** Asked under the answer, above the buttons. */
export const CHOICE_QUESTION = 'What would you like to see?';
/** Asked instead when the playground can be worked in both ways. */
export const INTERFACE_QUESTION = 'Would you like me to use the terminal or the graphical interface (GUI)?';
export const questionFor = (list: Choice[]): string => (list.some((c) => c.kind === 'gui') && list.some((c) => c.kind === 'terminal') ? INTERFACE_QUESTION : CHOICE_QUESTION);
/** The two ways of working in a playground, clicks first; [] when there is only one way. */
export function interfaceChoices(p: ChoiceSource['playground']): Choice[] {
    return p?.gui && p.terminal ? [{ kind: 'gui', label: CHOICE_LABELS.gui, vars: { v0: p.gui } }, { kind: 'terminal', label: CHOICE_LABELS.terminal, vars: { v0: p.terminal } }] : [];
}
/** The question's words are in the material AND it is mainly about them (measured on the live
 *  model: a real topic scores 1.2-2.1, "the capital of France" 0.55). */
const COVERAGE = 0.8, STRENGTH = 0.95;
/** "Course - Module 3: Compute" -> "Module 3: Compute"; "Lab: Lab: x" -> "x". */
export const shortTitle = (t: string): string => t.replace(/^((lab|runbook)\s*:\s*)+/i, '').replace(/^.{3,90}? - (?=(module|lecture|lesson|part|chapter)\b)/i, '');

/** "The playground", "the second one", "مثال": which offered choice a short answer means. */
export function pickChoice(text: string, choices: Choice[]): Choice | null {
    const s = text.trim().toLowerCase();
    if (!s || s.split(/\s+/).length > 7 || /[?؟？]/.test(s)) return null;
    const order = [/^(the )?(1|first|one|الأول|الاول|第一)/, /^(the )?(2|second|two|الثاني|第二)/, /^(the )?(3|third|three|الثالث|第三)/].findIndex((r) => r.test(s));
    if (order >= 0) return choices[order] || null;
    // "the portal", "use the CLI": which way of working
    const way = interfaceOf(s), hit = way ? choices.find((c) => c.kind === way) : undefined;
    if (hit) return hit;
    const yes = /^(yes|yeah|sure|ok(ay)?|please|نعم|أجل|好的|是的)\b/i.test(s) || /^(نعم|好|是)/.test(s);
    const wants: Array<[ChoiceKind, RegExp]> = [
        ['playground', /playground|hands[- ]?on|simulator|demonstrat|\bdemo\b|ساحة|المحاكي|تجربة عملية|演练|操作|模拟/],
        ['example', /example|animation|watch|مثال|شاهد|示例|例子|动画/],
        ['explain', /spoken|teach|explain|lesson|voice|اشرح|شرح|درس|صوت|讲解|语音/],
        ['open', /\bopen\b|\blab\b|runbook|افتح|المختبر|打开|实验/]];
    for (const [kind, re] of wants) if (re.test(s)) { const hit = choices.find((c) => c.kind === kind); if (hit) return hit; }
    return yes ? choices[0] || null : null;
}

export function buildChoices(src: ChoiceSource): Choice[] {
    const out: Choice[] = [];
    const cut = (t: string) => { const s = shortTitle(t); return s.length > 64 ? `${s.slice(0, 63)}…` : s; };
    const top = Math.max(0, ...src.hits.map((h) => h.norm));
    // and nearly as much about it as the best match: a page that mentions AWS is not a page about EC2
    const near = src.hits.filter((h) => h.coverage >= COVERAGE && h.norm >= STRENGTH && h.norm >= top * 0.78);
    const first = (k: string) => near.find((h) => h.doc.k === k)?.doc;
    const ways = interfaceChoices(src.playground);
    // both ways are offered; after one of them was shown, the other is
    if (ways.length) out.push(...ways.filter((c) => c.kind !== src.already));
    else if (src.playground && !['playground', 'gui', 'terminal'].includes(src.already || '')) out.push({ kind: 'playground', label: CHOICE_LABELS.playground, vars: { v0: src.playground.title } });
    const lesson = first('lesson'), runbook = src.canRunbook ? first('runbook') : undefined, lab = src.canLab ? first('lab') : undefined;
    const shown = lesson || runbook || lab;
    if (shown && src.already !== 'example') out.push({ kind: 'example', label: CHOICE_LABELS.example, vars: { v0: cut(shown.t) }, to: shown.u, title: shown.t, doc: shown.k as Choice['doc'] });
    if ((out.length || near.length || src.playground) && src.already !== 'explain') out.push({ kind: 'explain', label: CHOICE_LABELS.explain });
    if (lab) out.push({ kind: 'open', label: CHOICE_LABELS.openLab, vars: { v0: cut(lab.t) }, to: lab.u });
    if (runbook && out.length < 6) out.push({ kind: 'open', label: CHOICE_LABELS.openRunbook, vars: { v0: cut(runbook.t) }, to: runbook.u });
    if (lesson && out.length < 6) out.push({ kind: 'open', label: CHOICE_LABELS.openLesson, vars: { v0: cut(lesson.t) }, to: lesson.u });
    return out;
}

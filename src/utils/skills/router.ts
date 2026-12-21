/**
 * src/utils/skills/router.ts - the Self-Study Skills router.
 *
 * ONE decision per message, in well under a millisecond, with no network:
 *   1. fold the text (case, accents, Arabic letter forms) so any spelling matches;
 *   2. score the 50 skills of skills.json on their multilingual triggers;
 *   3. resolve a FOLLOW-UP ("use the draw tool", "draw it", "again, simpler",
 *      "ارسمها") against the previous question, so the conversation is never lost;
 *   4. when the skill draws, try the offline formula pack (formulas.json) first:
 *      a math or physics board is drawn instantly with no model at all.
 *
 * Plain: no Vue, no DOM. The same JSON ships in the web app, the E-Learning
 * desktop app (which runs the web build) and as one downloadable package
 * (public/models/selfstudy-skills.json). Never throws.
 */
import SKILLS from './skills.json';
import FORMULAS from './formulas.json';
import { normaliseSketch, type Sketch } from '../assistantSketch';
import { solveProblem, type ProblemSpec } from './solver';
export { solveProblem };

export type SkillTool = 'board' | 'chart' | 'results' | 'lesson' | 'playground' | 'navigate' | 'answer' | 'refuse';
export interface Skill {
    id: string; tool: SkillTool; priority: number; autoBoard?: boolean; grounding: string[];
    tokens: number; prompt: string; subject?: string; triggers: Record<string, string[]>;
}
interface Formula {
    id: string; figure: string; title: string; names: Record<string, string[]>;
    formulas: string[]; symbols: string[][]; steps: string[]; example: string[];
}
export interface Route {
    skill: Skill;
    /** Every skill that matched, best first (the first is `skill`). */
    matches: Array<{ skill: Skill; score: number }>;
    /** The question to answer: the message itself, or the previous question plus this instruction. */
    question: string;
    followUp: boolean;
    /** Open the explanation board for this answer. */
    board: boolean;
    /** An offline formula that matches, if any. */
    formula: Formula | null;
    /** A problem the offline solver worked out, line by line (an equation or a calculation). */
    problem: ProblemSpec | null;
}

export const SKILL_LIST = (SKILLS as { skills: Skill[] }).skills;
export const FORMULA_LIST = (FORMULAS as { formulas: Formula[] }).formulas;
export const SKILLS_VERSION = (SKILLS as { version: string }).version;
const byId = new Map(SKILL_LIST.map(s => [s.id, s]));
export const skillById = (id: string): Skill => byId.get(id) || byId.get('general')!;

/** Lower case, accents off, Arabic letter forms unified, punctuation to spaces. */
export function fold(text: string): string {
    return ` ${String(text || '').toLowerCase()
        .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
        .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
        .replace(/[’']/g, "'")
        .replace(/[^\p{L}\p{N}'+#/.\s-]+/gu, ' ')
        .replace(/\s+/g, ' ').trim()} `;
}

const CJK_OR_ARABIC = /[\u0600-\u06ff\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af\u0e00-\u0e7f]/;
/** Does the folded text contain this folded trigger? Latin triggers match at a word start (plurals still match). */
function has(text: string, trigger: string): boolean {
    const t = fold(trigger).trim();
    if (!t) return false;
    if (CJK_OR_ARABIC.test(t)) return text.includes(t);
    return text.includes(` ${t}`);
}

/** Folded triggers, built once. */
const TRIGGERS = SKILL_LIST.map(s => ({ skill: s, words: Object.values(s.triggers || {}).flat().map(w => fold(w).trim()).filter(Boolean) }));

/** Words that carry no topic: instructions, pronouns, politeness - in the main languages. */
const NON_TOPIC = new Set(fold(`please can could would you me my i it this that these those them do does did use using with
  the a an to of in on for and or now again also just tool tools explain show draw sketch board canvas whiteboard tell give make
  let lets want need simpler easier more another example same way one more time ok okay yes sure thanks
  من فضلك لو سمحت هذا هذه ذلك تلك هو هي ارسم اشرح استخدم أداة الرسم مرة أخرى أعد نعم حسنا
  请 这个 那个 它 用 画 解释 再 一次 工具 好的 是的`).trim().split(' '));
/** Pronouns that point back at what was just discussed. */
const POINTS_BACK = /\b(it|this|that|them|these|those|the same|again)\b|هذا|هذه|ذلك|تلك|ها\b|它|这个|那个|再/i;

/** The words of a message that name a SUBJECT (not an instruction). */
export function topicWords(text: string): string[] {
    const folded = fold(text).trim();
    if (!folded) return [];
    const words = CJK_OR_ARABIC.test(folded) && !/\s/.test(folded) ? [folded] : folded.split(' ');
    return words.filter(w => w.length > 1 && !NON_TOPIC.has(w));
}

function scoreSkills(folded: string): Array<{ skill: Skill; score: number }> {
    const out: Array<{ skill: Skill; score: number }> = [];
    for (const { skill, words } of TRIGGERS) {
        let score = 0;
        for (const w of words) if (has(folded, w)) score += 1 + Math.min(3, w.split(' ').length - 1) * 0.8 + (w.length > 8 ? 0.3 : 0);
        if (score) out.push({ skill, score: score + skill.priority * 0.15 });
    }
    out.sort((a, b) => b.score - a.score || b.skill.priority - a.skill.priority);
    // A generic intent ("what is", "explain") only wins when no subject or tool skill matched:
    // "what is docker" is a DevOps question, asked in the concept way.
    const generic = new Set(['concept', 'general']);
    if (out.length > 1 && generic.has(out[0].skill.id)) out.push(out.shift()!);
    return out;
}

/** The best formula for this text, or null. Needs a name match; a longer name wins. */
export function matchFormula(text: string): Formula | null {
    const folded = fold(text);
    let best: Formula | null = null, bestScore = 0;
    for (const f of FORMULA_LIST) {
        let s = 0;
        for (const n of Object.values(f.names).flat()) if (has(folded, n)) s = Math.max(s, fold(n).trim().length);
        if (s > bestScore) { best = f; bestScore = s; }
    }
    return bestScore >= 2 ? best : null;
}

/**
 * Route one message. `previous` is the reader's previous question in this
 * conversation (not the assistant's answer), used to resolve a follow-up.
 */
export function route(message: string, previous = ''): Route {
    const text = String(message || '').trim();
    const folded = fold(text);
    const matches = scoreSkills(folded);
    const topic = topicWords(text);
    // A follow-up: few subject words of its own, or it points back ("draw IT"), and there was a question before.
    const followUp = !!previous.trim() && (topic.length === 0 || (topic.length <= 2 && POINTS_BACK.test(text))
        || (topic.length <= 2 && matches.length > 0 && ['board', 'chart', 'lesson', 'playground', 'simplify', 'example', 'summarise', 'practice', 'translate'].includes(matches[0].skill.id)));
    const question = followUp ? `${previous.trim()} — ${text}` : text;
    // For a follow-up the SUBJECT comes from the previous question; the TOOL from this one.
    const subject = followUp ? scoreSkills(fold(previous)) : matches;
    const toolSkill = matches[0]?.skill;
    let skill = toolSkill || subject[0]?.skill || skillById('general');
    if (followUp && toolSkill && !['board', 'chart', 'lesson', 'playground', 'simplify', 'example', 'summarise', 'practice', 'translate', 'results'].includes(toolSkill.id)) {
        skill = subject[0]?.skill || toolSkill;
    }
    const subjectSkill = subject.find(m => m.skill.autoBoard)?.skill;
    const board = skill.tool === 'board' || !!skill.autoBoard || (skill.id === 'board') || (!!subjectSkill && matches.some(m => m.skill.id === 'board'));
    // A concrete problem (2x + 3 = 11, 12 × (3 + 4)) is WORKED on the board, line by line.
    const problem = solveProblem(text) || (followUp ? solveProblem(previous) : null);
    const formula = problem ? null : board || subjectSkill ? matchFormula(question) : null;
    return { skill: problem ? skillById('math') : skill, matches, question, followUp,
             board: board || !!problem || (!!formula && !!subjectSkill), formula, problem };
}

/* --------------------------------------------------------------------------
 * The offline formula board
 * ------------------------------------------------------------------------ */

type Item = Record<string, unknown>;
/** The figure on the left half of the sheet (0-760 wide). */
function figure(kind: string): Item[] {
    switch (kind) {
        case 'circle': return [
            { shape: 'circle', id: 'circle', x: 130, y: 220, w: 460, h: 460, color: 'blue' },
            { shape: 'line', x: 130, y: 450, x2: 590, y2: 450, color: 'green' },
            { shape: 'text', label: 'd = 2r (diameter)', x: 150, y: 462, w: 300, color: 'green' },
            { shape: 'line', x: 360, y: 450, x2: 523, y2: 287, color: 'red' },
            { shape: 'text', label: 'r', x: 478, y: 346, w: 40, size: 34, color: 'red' },
            { shape: 'circle', x: 353, y: 443, w: 14, h: 14, color: 'black' },
            { shape: 'text', label: 'centre', x: 300, y: 405, w: 120, color: 'grey' },
            { shape: 'text', label: 'C (around)', x: 420, y: 205, w: 220, color: 'blue' },
        ];
        case 'rect': return [
            { shape: 'box', x: 120, y: 280, w: 520, h: 300, color: 'blue' },
            { shape: 'text', label: 'l (length)', x: 300, y: 590, w: 200, color: 'red' },
            { shape: 'text', label: 'w', x: 650, y: 410, w: 60, color: 'green' },
        ];
        case 'triangle': return [
            { shape: 'line', x: 120, y: 620, x2: 640, y2: 620, color: 'blue', label: 'b (base)' },
            { shape: 'line', x: 120, y: 620, x2: 420, y2: 260, color: 'blue' },
            { shape: 'line', x: 640, y: 620, x2: 420, y2: 260, color: 'blue' },
            { shape: 'line', x: 420, y: 260, x2: 420, y2: 620, color: 'red' },
            { shape: 'text', label: 'h', x: 430, y: 430, w: 60, color: 'red' },
        ];
        case 'right_triangle': return [
            { shape: 'line', x: 160, y: 620, x2: 620, y2: 620, color: 'blue' },
            { shape: 'line', x: 160, y: 620, x2: 160, y2: 280, color: 'blue' },
            { shape: 'line', x: 160, y: 280, x2: 620, y2: 620, color: 'red' },
            { shape: 'box', x: 160, y: 580, w: 40, h: 40, color: 'grey' },
            { shape: 'text', label: 'a', x: 110, y: 430, w: 40, color: 'blue' },
            { shape: 'text', label: 'b', x: 380, y: 630, w: 40, color: 'blue' },
            { shape: 'text', label: 'c (hypotenuse)', x: 400, y: 400, w: 260, color: 'red' },
        ];
        case 'slope': return [
            { shape: 'arrow', x: 120, y: 640, x2: 700, y2: 640, color: 'grey', label: 'x' },
            { shape: 'arrow', x: 140, y: 660, x2: 140, y2: 220, color: 'grey' },
            { shape: 'line', x: 180, y: 600, x2: 660, y2: 260, color: 'blue' },
            { shape: 'line', x: 300, y: 515, x2: 540, y2: 515, color: 'green', label: 'run Δx' },
            { shape: 'line', x: 540, y: 515, x2: 540, y2: 345, color: 'red' },
            { shape: 'text', label: 'rise Δy', x: 550, y: 420, w: 160, color: 'red' },
        ];
        case 'motion': return [
            { shape: 'box', id: 'car', label: 'object', x: 120, y: 360, w: 200, h: 110, color: 'blue' },
            { shape: 'arrow', x: 330, y: 415, x2: 640, y2: 415, color: 'red', label: 'v (velocity)' },
            { shape: 'line', x: 100, y: 520, x2: 700, y2: 520, color: 'grey' },
            { shape: 'text', label: 'distance d in time t', x: 220, y: 540, w: 400, color: 'grey' },
        ];
        case 'force': return [
            { shape: 'box', id: 'mass', label: 'm', x: 260, y: 360, w: 220, h: 160, color: 'blue' },
            { shape: 'arrow', x: 60, y: 440, x2: 255, y2: 440, color: 'red', label: 'F' },
            { shape: 'arrow', x: 490, y: 440, x2: 700, y2: 440, color: 'green', label: 'a' },
            { shape: 'arrow', x: 370, y: 525, x2: 370, y2: 660, color: 'orange', label: 'W = mg' },
            { shape: 'line', x: 100, y: 522, x2: 700, y2: 522, color: 'grey' },
        ];
        case 'height': return [
            { shape: 'box', label: 'm', x: 300, y: 240, w: 140, h: 100, color: 'blue' },
            { shape: 'line', x: 100, y: 640, x2: 700, y2: 640, color: 'grey' },
            { shape: 'arrow', x: 520, y: 640, x2: 520, y2: 345, color: 'red', label: 'h' },
        ];
        case 'circuit': return [
            { shape: 'box', id: 'battery', label: 'V (battery)', x: 120, y: 380, w: 180, h: 100, color: 'green' },
            { shape: 'box', id: 'resistor', label: 'R', x: 470, y: 380, w: 180, h: 100, color: 'orange' },
            { shape: 'line', x: 210, y: 380, x2: 210, y2: 250, color: 'black' },
            { shape: 'line', x: 210, y: 250, x2: 560, y2: 250, color: 'black' },
            { shape: 'line', x: 560, y: 250, x2: 560, y2: 380, color: 'black' },
            { shape: 'line', x: 210, y: 480, x2: 210, y2: 610, color: 'black' },
            { shape: 'line', x: 210, y: 610, x2: 560, y2: 610, color: 'black' },
            { shape: 'line', x: 560, y: 610, x2: 560, y2: 480, color: 'black' },
            { shape: 'arrow', x: 320, y: 230, x2: 450, y2: 230, color: 'red', label: 'I (current)' },
        ];
        case 'wave': return [
            { shape: 'wave', x: 100, y: 440, w: 600, h: 120, color: 'blue' },
            { shape: 'line', x: 175, y: 330, x2: 475, y2: 330, color: 'red', label: 'λ (wavelength)' },
        ];
        case 'box': return [
            { shape: 'box', label: 'm, V', x: 220, y: 330, w: 300, h: 220, color: 'blue' },
            { shape: 'arrow', x: 370, y: 200, x2: 370, y2: 325, color: 'red', label: 'F' },
            { shape: 'text', label: 'A (area)', x: 300, y: 560, w: 200, color: 'grey' },
        ];
        case 'bars': return [
            { shape: 'chart', type: 'bar', labels: ['x₁', 'x₂', 'x₃', 'x₄'], values: [4, 8, 6, 10], x: 90, y: 250, w: 620, h: 420 },
        ];
        default: return [];
    }
}

/** A board for one formula, drawn by the web canvas. */
export function formulaSketch(f: Formula): Sketch | null {
    return normaliseSketch(formulaSpec(f));
}

/**
 * The same board as a RAW sketch spec (shapes on the 1600 x 900 sheet, in steps): what the
 * desktop apps' whiteboard (sketch.js) and the admin apps draw, and what a model would return.
 */
export function formulaSpec(f: Formula): { title: string; steps: Array<{ say: string; items: Item[] }> } {
    const fig = figure(f.figure);
    const right = fig.length ? 800 : 160;
    const width = fig.length ? 760 : 1280;
    const steps: Array<{ say: string; items: Item[] }> = [];
    steps.push({ say: f.steps[0] || f.title, items: [{ shape: 'title', label: f.title, x: 0, y: 40, color: 'blue' }, ...fig] });
    let y = 180;
    f.formulas.forEach((formula, i) => {
        const say = f.steps[i + 1] || f.steps[f.steps.length - 1] || formula;
        steps.push({ say, items: [{ shape: 'formula', label: formula, x: right, y, w: width, color: i ? 'purple' : 'red' }] });
        y += 86;
    });
    const legend = f.symbols.slice(0, 5).map(([sym, what]) => `${sym} = ${what}`).join('\n');
    steps.push({ say: 'Here is what each symbol means.', items: [{ shape: 'text', label: legend, x: right, y: y + 4, w: width, size: 22, color: 'grey' }] });
    y += Math.min(5, f.symbols.length) * 30 + 30;
    if (f.example.length) {
        steps.push({ say: f.example.join('. '), items: [{ shape: 'note', label: f.example.join('\n'), x: right, y: Math.min(y, 900 - 220), w: Math.min(width, 620), h: 190, color: 'orange' }] });
    }
    return { title: f.title, steps };
}

/** The prompt addition for a skill (the model's instructions for THIS kind of request). */
export function skillPrompt(r: Route): string {
    const s = r.skill;
    const lines = [`\n\nSKILL FOR THIS MESSAGE: ${s.id} (${s.tool}). ${s.prompt}`];
    if (r.board) lines.push('Open the explanation board: you MUST include "sketch" (see DRAWING) that writes and draws the explanation step by step, using "formula" items for equations. Do not add a "lesson" in the same reply.');
    if (r.followUp) lines.push(`This message continues the previous question. The full request is: "${r.question}". Answer THAT, not a new topic.`);
    return lines.join('\n');
}

/** The whole package, as it is published for download (one file, any app). */
export function skillsPackage() {
    return { ...(SKILLS as object), formulas: FORMULA_LIST };
}

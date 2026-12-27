/**
 * src/utils/playgroundActions.ts - what the assistant KNOWS it can do in a playground.
 *
 * App 11 serves one JSON file per playground (`GET /api/labs/playgrounds/<id>/actions/`),
 * built by running every line in it (`_build_playground_actions.py`):
 *
 *   tools     each console, editor and portal, and the command words it answers
 *   commands  lines proved to work, by tool
 *   tasks     what can be done, step by step ("Launch an EC2 instance")
 *   gui       the portal's screens and the clicks for each action
 *
 * So a demonstration starts from a task that is known to work, and a line a model writes is
 * checked against this list and rehearsed on a copy of the student's playground before it
 * is typed. Plain: no Vue, no DOM, so `check:assistant` drives it.
 */
import type { DriveScript, DriveStep, PgTool } from './realDemos';

export interface ActionStep { tool: string; command: string; say: string }
export interface ActionTask { id: string; title: string; words: string[]; steps: ActionStep[]; source: string }
export interface ActionTool { id: string; label: string; kind: string; words: string[]; skin: string }
export interface GuiAction { title: string; steps: Array<{ action: string; target?: string; value?: string }> }
export interface PlaygroundActions {
    id: string; title: string; tools: ActionTool[];
    commands: Record<string, string[]>; tasks: ActionTask[];
    gui: Array<{ tool: string; label: string; product: string; screens: string[]; actions: GuiAction[] }>;
}

const STOP = new Set(['the', 'and', 'for', 'with', 'how', 'what', 'show', 'see', 'me', 'my', 'is', 'are', 'to', 'in', 'on', 'of', 'an', 'can', 'you',
    'it', 'this', 'that', 'do', 'does', 'use', 'help', 'explain', 'about', 'want', 'playground', 'work', 'works', 'please', 'example', 'practical', 'would', 'like']);
const stem = (w: string) => (w.length > 4 ? w.replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, '') : w);
/** What is DONE decides over what it is done to: "list the pods and scale the deployment" is a scaling task. */
const DEEDS = new Set(('create launch run start stop delete remove scale update upgrade roll rollback install uninstall deploy build push commit merge branch restore backup attach detach '
    + 'connect encrypt schedule join group insert load import export assign grant block isolate restart resize tag').split(' ').map(stem));
export function wordsOf(text: string): string[] {
    return [...new Set((text.toLowerCase().match(/[a-z0-9][a-z0-9.+#-]*/g) || []).filter((w) => w.length > 1 && !STOP.has(w)).map(stem))];
}

/** The task this question is about, or null. Rare words decide: "aws" is in every AWS task. */
export function matchTask(question: string, acts: PlaygroundActions | null): ActionTask | null {
    if (!acts) return null;
    const q = wordsOf(question);
    if (!q.length) return null;
    const own = new Set(wordsOf(`${acts.title} ${acts.id.replace('play-', '')}`));
    const sets = acts.tasks.map((t) => ({ t, title: new Set(wordsOf(t.title)), all: new Set([...wordsOf(t.title), ...t.words.map(stem)]) }));
    let best: ActionTask | null = null, score = 0;
    for (const { t, title, all } of sets) {
        let s = 0;
        for (const w of q) {
            if (own.has(w) || !all.has(w)) continue;
            const rarity = 1 + Math.log(acts.tasks.length / sets.filter((x) => x.all.has(w)).length);
            s += rarity * (title.has(w) ? 1.5 : 1) * (DEEDS.has(w) ? 1.7 : 1);
        }
        if (t.source === 'recipe') s *= 1.35;      // written for exactly this question
        if (s > score) { score = s; best = t; }
    }
    if (best && score >= 1.6) return best;
    // "How does Docker work?" names the playground and nothing else: its first recipe
    return q.every((w) => own.has(w)) ? acts.tasks.find((t) => t.source === 'recipe') || acts.tasks[0] || null : null;
}

/** A task as steps on the real screen: open the tool, then type or write each line. */
export function taskScript(task: ActionTask, acts: PlaygroundActions, catalogue: Record<string, PgTool>, pane: (family: string) => string,
                           playground: string, words: { intro: string; portal: string }): DriveScript {
    const steps: DriveStep[] = [];
    let open = '';
    for (const s of task.steps) {
        const tool = catalogue[s.tool];
        if (!tool) continue;
        if (open !== tool.id) { steps.push({ do: 'tab', text: pane(tool.family) }, { do: 'tab', text: tool.label }); open = tool.id; }
        const say = s.say || undefined;
        if (tool.kind === 'console') steps.push({ do: 'run', text: s.command, say });
        else steps.push({ do: 'write', text: s.command, say }, { do: 'click', text: 'Run' }, { do: 'wait', ms: 1200 });
    }
    // the same work in the product's own screen, when the playground has one
    const portal = acts.tools.find((t) => t.kind === 'portal' && catalogue[t.id] && task.steps.some((s) => catalogue[s.tool]?.family === catalogue[t.id]!.family));
    if (portal) steps.push({ do: 'tab', text: portal.label, say: words.portal.replace('{v0}', portal.label) }, { do: 'click', text: 'Refresh', optional: true });
    return { title: task.title, target: 'playground', playground, intro: words.intro, steps };
}

/** Is this line one the tool can run at all? Unknown words are refused before any rehearsal. */
export function knownCommand(line: string, toolId: string, acts: PlaygroundActions | null): boolean {
    const tool = acts?.tools.find((t) => t.id === toolId);
    if (!tool || tool.kind !== 'console' || !tool.words.length) return true;    // nothing to judge by: the rehearsal decides
    const first = line.trim().replace(/^\w+=\$\(\s*/, '').split(/\s+/)[0] || '';
    return tool.words.includes(first) || SHELL.has(first) || /^(\.\/|\w+=|#)/.test(first);
}
const SHELL = new Set(('ls cd cat pwd mkdir touch cp mv rm echo head tail wc grep find tree sort uniq cut sed tr chmod stat du df ps history clear diff curl export env which '
    + 'printf tee nano vi python python3 whoami id date sudo').split(' '));

/** What the planner is told: the closest tasks in full, and the lines that are known to work. */
export function actionsPrompt(question: string, acts: PlaygroundActions | null): string {
    if (!acts) return '';
    const q = new Set(wordsOf(question));
    const near = <T,>(rows: T[], text: (r: T) => string, n: number) => rows
        .map((r, i) => ({ r, i, s: wordsOf(text(r)).filter((w) => q.has(w)).length })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, n).map((x) => x.r);
    const label = (id: string) => acts.tools.find((t) => t.id === id)?.label || id;
    const tasks = near(acts.tasks, (t) => `${t.title} ${t.words.join(' ')}`, 5)
        .map((t) => `  * ${t.title}\n${t.steps.slice(0, 8).map((s) => `      [${label(s.tool)}] ${s.command.replace(/\n/g, ' ; ')}`).join('\n')}`);
    const lines = Object.entries(acts.commands).map(([tool, all]) => `  [${label(tool)}] ${near(all, (c) => c, 18).join(' | ')}`);
    const gui = acts.gui.map((g) => `  [${g.label}] screens: ${g.screens.slice(0, 20).join(', ')}\n${near(g.actions, (a) => a.title, 5)
        .map((a) => `      ${a.title}: ${a.steps.map((s) => `${s.action} "${s.target || ''}"${s.value ? ` = ${s.value}` : ''}`).join(' > ')}`).join('\n')}`);
    return `WHAT CAN BE DONE HERE (every line below was run and works; this is a teaching simulator, not the real product):
Tasks:
${tasks.join('\n')}
Commands, by the tool that accepts them:
${lines.join('\n')}
${gui.length ? `Graphical screens:\n${gui.join('\n')}\n` : ''}Command words each console accepts: ${acts.tools.filter((t) => t.words.length).map((t) => `${t.label}: ${t.words.join(', ')}`).join('; ')}
STRICT: type only commands from this list, or the same command with other names and values. Never a subcommand or a
flag that is not shown here. A command belongs ONLY in the console it is listed under.`;
}

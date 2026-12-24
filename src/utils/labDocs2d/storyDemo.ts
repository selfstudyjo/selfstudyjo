/**
 * THE LIVE DEMO of a narrated lesson: the page's own commands and queries run in the
 * student's REAL self-study playground for that tool (app 11's LabWorkspace in playground
 * mode), driven by the same visible cursor the site assistant uses (uiDriver), or the real
 * Network Simulator canvas for a networking page.
 *
 *   terminal lines  -> typed into the playground's console and run, one by one
 *   SQL / code      -> written into its query or code editor, then Run
 *   product screen  -> its portal tab opened
 *
 * Only the page's OWN code is run - nothing invented. A page with no code gets the
 * playground's own verified try-lines (genericScript), which app 11 runs and checks in
 * `_playgrounds.py`. Plain module: no Vue, no DOM.
 */
import type { DriveScript, DriveStep, PgRow, PgTool } from '@/utils/realDemos';
import { genericScript, withPanes } from '@/utils/realDemos';
import type { Story } from './story';

const MAX_LINES = 8;

/** Console lines worth running: no comments, no blank lines, no prompts, no line continuations. */
export function runnableLines(code: string): string[] {
    return code.split('\n').map((l) => l.replace(/^\s*\$\s?/, '').trimEnd())
        .filter((l) => l.trim() && !/^\s*#/.test(l) && !/\\$/.test(l)).slice(0, MAX_LINES);
}

export function demoScript(story: Story, row: PgRow | null, catalogue: Record<string, PgTool>,
                           paneLabel: (family: string) => string, words: { intro: string; run: string; write: string; portal: string }): DriveScript | null {
    const tool = story.tool;
    if (!tool) return null;
    if (tool.netsim) {
        return { title: tool.name, target: 'netsim', net: story.beats[0]?.caption || 'two PCs and a switch', intro: words.intro, steps: [] };
    }
    if (!tool.playground || !row) return null;
    const steps: DriveStep[] = [];
    for (const b of story.beats) {
        if (!b.code) continue;
        if (b.scene === 'terminal') for (const line of runnableLines(b.code)) steps.push({ do: 'run', text: line, say: b.caption });
        else if (b.scene === 'sql' || b.scene === 'editor') steps.push({ do: 'write', text: b.code, say: b.caption }, { do: 'click', text: 'Run', optional: true });
        if (steps.length >= 16) break;
    }
    const portal = row.tools.map((x) => catalogue[x.id]).find((x) => x && (x.kind === 'portal' || x.kind === 'gui'));
    if (portal) steps.push({ do: 'tab', text: paneLabel(portal.family) }, { do: 'tab', text: portal.label, say: words.portal.replace('{v0}', portal.label) }, { do: 'click', text: 'Refresh', optional: true });
    if (!steps.some((s) => s.do === 'run' || s.do === 'write')) {
        // no code on the page: the playground's own verified commands
        const g = genericScript(row, catalogue, paneLabel, tool.playground);
        return { ...g, intro: words.intro };
    }
    return withPanes({ title: row.title, target: 'playground', playground: tool.playground, intro: words.intro, steps }, row, catalogue, paneLabel);
}

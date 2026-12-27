/**
 * src/utils/activityLog.ts - what this learner has been doing, for the assistant.
 *
 * Pages opened, tools used, commands run, searches made: so "continue where I left off",
 * "why did my last command fail?" and "what did I study today?" have a real answer with
 * links. It stays IN THIS BROWSER (localStorage, per account); the few latest rows go with
 * a question to the assistant, and the learner can clear it from her window. Never kept:
 * what was typed in a form, a message or an answer, and anything during an exam or quiz.
 * Plain: no Vue, no DOM except the Storage passed in.
 */
export type ActivityKind = 'page' | 'command' | 'search' | 'watch' | 'demo';
export interface Activity { kind: ActivityKind; text: string; to?: string; ok?: boolean; at: number }

export const ACTIVITY_MAX = 150;
export const ACTIVITY_TTL_MS = 30 * 24 * 3600 * 1000;
const KEY = 'sfs-activity:';
/** Sat work and account pages: nothing about them is recorded. */
const PRIVATE = /^\/(take-exam|take-quiz|login|register|verify|reset|forgot|payment|profile|messages|exam-approval|proctor|lab\/[^/]+\/assessment)/i;
/** A command that carries a secret is not kept. */
const SECRET = /(password|passwd|secret|token|api[-_]?key)\s*[=: ]\s*\S+/i;

export function readActivity(store: Storage | null, user: string, now = Date.now()): Activity[] {
    if (!store || !user) return [];
    try {
        const rows = JSON.parse(store.getItem(KEY + user) || '[]');
        return Array.isArray(rows) ? rows.filter((r) => r && r.text && now - r.at < ACTIVITY_TTL_MS) : [];
    } catch { return []; }
}

export function logActivity(store: Storage | null, user: string, row: Omit<Activity, 'at'>, now = Date.now()): void {
    if (!store || !user || !row.text.trim() || (row.to && PRIVATE.test(row.to)) || SECRET.test(row.text)) return;
    const rows = readActivity(store, user, now);
    const last = rows[rows.length - 1];
    const next: Activity = { ...row, text: row.text.replace(/\s+/g, ' ').trim().slice(0, 160), at: now };
    // the same page again (a title arriving late, a query change) updates its row
    if (last && last.kind === next.kind && last.kind === 'page' && last.to === next.to) rows[rows.length - 1] = next; else rows.push(next);
    try { store.setItem(KEY + user, JSON.stringify(rows.slice(-ACTIVITY_MAX))); } catch { /* full: forget, never fail */ }
}

export function clearActivity(store: Storage | null, user: string): void {
    try { store?.removeItem(KEY + user); } catch { /* private mode */ }
}

const ago = (ms: number) => { const m = Math.round(ms / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };

/** The latest rows for the model, newest first, in few words. */
export function activityPrompt(rows: Activity[], now = Date.now(), n = 18): string {
    if (!rows.length) return '';
    const line = (r: Activity) => `  - ${ago(now - r.at)}: ${{ page: 'opened', command: 'ran', search: 'searched for', watch: 'watched', demo: 'saw a demonstration of' }[r.kind]} ${r.text}`
        + `${r.ok === false ? ' (it FAILED)' : ''}${r.to ? ` [${r.to}]` : ''}`;
    return `\n\nWHAT THIS LEARNER DID RECENTLY (newest first; use it when it helps the answer, or when they ask what they did,
where they stopped or why something failed; name the page and give its address; never read the whole list out):\n${rows.slice(-n).reverse().map(line).join('\n')}`;
}

/** "What did I do today?", "continue where I left off": asked about this log. */
const ASKS = new RegExp([String.raw`\bwhere (did i|i) (stop|left off|leave off)`, String.raw`\bcontinue where\b`, String.raw`\bwhat (did|have) i (do|did|done|study|studied|open|opened|learn|learned)\b`,
    String.raw`\bmy (recent|last) (activity|activities|pages|lessons|work)\b`, 'أين توقفت', 'اين توقفت', 'ماذا فعلت', 'ماذا درست', 'نشاطي', 'أكمل من حيث', '我上次', '我做了什么', '继续上次', '最近的活动'].join('|'), 'i');
export const asksActivity = (q: string): boolean => ASKS.test(q);

/** The places worth returning to: the latest different pages, learning pages first. */
export function resumeLinks(rows: Activity[], here = '', n = 5): Activity[] {
    const seen = new Set<string>([here]);
    const pages = rows.filter((r) => r.kind === 'page' && r.to).reverse().filter((r) => !seen.has(r.to!) && seen.add(r.to!));
    const learning = (r: Activity) => /^\/(course\/|lab\/|playground\/|runbooks\/|network-simulator|languages|simulator|roadmaps\/)/.test(r.to!);
    return [...pages.filter(learning), ...pages.filter((r) => !learning(r))].slice(0, n);
}

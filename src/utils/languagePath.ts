/**
 * src/utils/languagePath.ts — the staged learning path, milestones, the
 * language log and the live-session reports. Plain: no Vue, no DOM, so
 * `npm run check:languages` drives it in node.
 *
 * WHY A PATH: the old hub listed the same word topics and the same quiz at every
 * level (B2-C2 have no word topics, so they fell back to ALL topics). Here each
 * level is a sequence of DIFFERENT stages that unlock one after another:
 *   words (A1-B1 only) -> grammar -> dialogues on the level's themes ->
 *   a live AI conversation -> the level checkpoint (word quiz on A1-B1, a
 *   speaking test on every level).
 * Upper levels get themes rotated from the topic list, so their dialogues and
 * conversations are about different subjects and are written for that level.
 *
 * Completion keys live in Progress.done; the keys used by the older page
 * (`<level>:grammar:<unit>`, `<level>:dialogue:<topic>`, `quiz:<level>`) are
 * kept, so nobody loses what they already finished.
 */
import { LEVEL_IDS, mastered, streak, type Card, type Level, type LevelId, type Pack, type Progress } from './languageLearning';

export type StageKind = 'words' | 'grammar' | 'dialogue' | 'talk' | 'quiz' | 'test';
export interface Stage {
    key: string;          // completion key in Progress.done
    kind: StageKind;
    level: LevelId;
    ref: string;          // topic id or grammar unit id
    title: string;
    icon: string;         // topic emoji, or '' (the view draws a kind icon)
    xp: number;
}
export type StageState = 'done' | 'current' | 'open' | 'locked';

export const STAGE_XP: Record<StageKind, number> = { words: 30, grammar: 25, dialogue: 20, talk: 40, quiz: 50, test: 60 };
/** A speaking test at or above this score passes the level checkpoint. */
export const TEST_PASS = 60;
/** A topic's words stage is done once this share of its words reached Leitner box 2. */
export const WORDS_DONE_SHARE = 0.7;

/** Themes for a level: its own word topics, or (B2-C2) a rotation of four topics. */
export function levelThemes(pack: Pack, level: Level): string[] {
    const all = pack.manifest.topics.map(t => t.id);
    if (level.topics?.length) return level.topics.filter(t => all.includes(t));
    const i = Math.max(0, LEVEL_IDS.indexOf(level.id));
    return [0, 1, 2, 3].map(k => all[(i * 3 + k * 2) % Math.max(1, all.length)])
        .filter((v, k, a): v is string => !!v && a.indexOf(v) === k);
}

export function stagesFor(pack: Pack, levelId: LevelId): Stage[] {
    const level = pack.levels.find(l => l.id === levelId);
    if (!level) return [];
    const topic = (id: string) => pack.manifest.topics.find(t => t.id === id);
    const out: Stage[] = [];
    const add = (kind: StageKind, ref: string, title: string, icon = '', key = `${levelId}:${kind}:${ref}`) =>
        out.push({ key, kind, level: levelId, ref, title, icon, xp: STAGE_XP[kind] });
    const hasWords = !!level.topics?.length;
    const themes = levelThemes(pack, level);
    const grammar = level.grammar || [];
    // interleave: words/grammar/dialogue per theme, so the path alternates skills
    const rounds = Math.max(themes.length, grammar.length);
    for (let r = 0; r < rounds; r++) {
        const th = themes[r];
        if (th && hasWords) add('words', th, topic(th)?.title || th, topic(th)?.icon || '');
        const g = grammar[r];
        if (g) add('grammar', g.id, g.title);
        if (th) add('dialogue', th, topic(th)?.title || th, topic(th)?.icon || '');
    }
    const talkTheme = themes[0] || pack.manifest.topics[0]?.id || 'daily-life';
    add('talk', talkTheme, topic(talkTheme)?.title || talkTheme, topic(talkTheme)?.icon || '');
    if (hasWords) add('quiz', levelId, levelId, '', `quiz:${levelId}`);
    add('test', levelId, levelId);
    return out;
}

/** Words stages complete themselves from the spaced-repetition cards. */
export function wordsShare(pack: Pack, topic: string, cards: Record<string, Card>): number {
    const ws = pack.topics[topic] || [];
    if (!ws.length) return 0;
    return ws.filter(w => (cards[w.id]?.box || 0) >= 2).length / ws.length;
}

export function isStageDone(stage: Stage, p: Progress, pack: Pack): boolean {
    if (p.done[stage.key]) return true;
    return stage.kind === 'words' && wordsShare(pack, stage.ref, p.cards) >= WORDS_DONE_SHARE;
}

/** Sequential unlock: everything before the first unfinished stage is open; that one is current. */
export function stageStates(stages: Stage[], p: Progress, pack: Pack): StageState[] {
    let current = -1;
    return stages.map((s, i) => {
        if (isStageDone(s, p, pack)) return 'done';
        if (current < 0) { current = i; return 'current'; }
        // an unfinished stage after the current one stays locked
        return i > current ? 'locked' : 'open';
    });
}

export function levelPercent(pack: Pack, p: Progress, levelId: LevelId): number {
    const st = stagesFor(pack, levelId);
    return st.length ? Math.round(100 * st.filter(s => isStageDone(s, p, pack)).length / st.length) : 0;
}

/** A level is complete when its checkpoint(s) are done. */
export function levelComplete(pack: Pack, p: Progress, levelId: LevelId): boolean {
    const st = stagesFor(pack, levelId).filter(s => s.kind === 'quiz' || s.kind === 'test');
    return st.length > 0 && st.every(s => isStageDone(s, p, pack));
}

// ---------------------------------------------------------------- reports

export interface TalkMessage { role: 'user' | 'assistant'; content: string; translation?: string; correction?: string; tip?: string }
export interface Report {
    schema: number; mode: 'talk' | 'test'; source: 'ai' | 'measured';
    turns: number; words: number; score: number; cefr: string;
    breakdown: Partial<Record<'fluency' | 'grammar' | 'vocabulary' | 'interaction' | 'pronunciation', number>>;
    summary: string; strengths: string[]; improvements: string[];
    corrections: { said: string; better: string; why?: string }[]; next_steps: string[];
}
export interface SessionRecord {
    id: string; at: number; mode: 'talk' | 'test'; level: LevelId; topic: string; seconds: number;
    report: Report; transcript: TalkMessage[];
}
export const MAX_SESSIONS = 30;

/** Words in a string, CJK/Thai/Korean counted per character (rule 40). */
export function countWords(text: string): number {
    const s = String(text || '');
    const cjk = (s.match(/[぀-ヿ㐀-鿿가-힯฀-๿]/g) || []).length;
    const rest = (s.match(/[^\s぀-ヿ㐀-鿿가-힯฀-๿]+/g) || []).length;
    return cjk + rest;
}

/** The same measurement app 27 makes, for when no AI answers (offline, no model). */
export function measuredReport(messages: TalkMessage[], mode: 'talk' | 'test'): Report {
    const turns = messages.filter(m => m.role === 'user' && m.content.trim());
    const words = turns.reduce((n, m) => n + countWords(m.content), 0);
    const avg = turns.length ? words / turns.length : 0;
    return { schema: 1, mode, source: 'measured', turns: turns.length, words,
        score: turns.length ? Math.min(70, 20 + Math.floor(avg * 4) + turns.length * 3) : 0, cefr: '',
        breakdown: {}, summary: '', strengths: [], improvements: [], corrections: [], next_steps: [] };
}

/** A report from the network is untrusted. */
export function normaliseReport(raw: any, fallback: Report): Report {
    if (!raw || typeof raw !== 'object' || typeof raw.score !== 'number') return fallback;
    const list = (v: any, n = 6) => (Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, n) : []);
    const bd: Report['breakdown'] = {};
    for (const k of ['fluency', 'grammar', 'vocabulary', 'interaction', 'pronunciation'] as const) {
        const v = Number(raw.breakdown?.[k]);
        if (Number.isFinite(v)) bd[k] = Math.max(0, Math.min(100, Math.round(v)));
    }
    return { ...fallback, source: raw.source === 'ai' ? 'ai' : fallback.source,
        score: Math.max(0, Math.min(100, Math.round(raw.score))), cefr: String(raw.cefr || ''),
        breakdown: bd, summary: String(raw.summary || ''), strengths: list(raw.strengths), improvements: list(raw.improvements),
        next_steps: list(raw.next_steps, 4),
        corrections: (Array.isArray(raw.corrections) ? raw.corrections : [])
            .filter((c: any) => c && c.said && c.better).slice(0, 8)
            .map((c: any) => ({ said: String(c.said), better: String(c.better), why: String(c.why || '') })) };
}

export function scoreBand(score: number): 'excellent' | 'good' | 'fair' | 'weak' {
    return score >= 85 ? 'excellent' : score >= 70 ? 'good' : score >= TEST_PASS ? 'fair' : 'weak';
}

// ---------------------------------------------------------------- milestones

export interface Milestone { id: string; icon: string; title: string; note: string; earned: boolean }
/** English catalogue keys (check:i18n verifies both catalogues cover them). */
export const MILESTONE_TEXT: Record<string, [string, string]> = {
    'first-word': ['First word', 'Learn your first word.'],
    'words-25': ['Word collector', 'Master 25 words.'],
    'words-60': ['Vocabulary builder', 'Master 60 words.'],
    'grammar-3': ['Grammar explorer', 'Finish 3 grammar lessons.'],
    'first-talk': ['First conversation', 'Finish a live conversation with the AI.'],
    'talk-5': ['Chatterbox', 'Finish 5 live conversations.'],
    'test-pass': ['Speaking certified', 'Pass a speaking test.'],
    'test-85': ['Fluent speaker', 'Score 85 or more in a speaking test.'],
    'streak-7': ['One-week streak', 'Study 7 days in a row.'],
    'level-1': ['Level up', 'Complete a whole level.'],
    'level-3': ['Halfway there', 'Complete three levels.'],
    'xp-1000': ['1,000 XP', 'Earn 1,000 experience points.'],
};
const ICONS: Record<string, string> = {
    'first-word': '🌱', 'words-25': '📚', 'words-60': '🏛️', 'grammar-3': '🧩', 'first-talk': '🗣️', 'talk-5': '🎙️',
    'test-pass': '🎖️', 'test-85': '🏆', 'streak-7': '🔥', 'level-1': '⭐', 'level-3': '🚀', 'xp-1000': '💎',
};

export function milestones(pack: Pack, p: Progress, sessions: SessionRecord[], now: number): Milestone[] {
    const m = mastered(p.cards);
    const seen = Object.keys(p.cards).length;
    const grammar = Object.keys(p.done).filter(k => k.includes(':grammar:')).length;
    const talks = sessions.filter(s => s.mode === 'talk' && s.report.turns >= 3).length;
    const tests = sessions.filter(s => s.mode === 'test').map(s => s.report.score);
    const levels = LEVEL_IDS.filter(l => levelComplete(pack, p, l)).length;
    const earned: Record<string, boolean> = {
        'first-word': seen > 0, 'words-25': m >= 25, 'words-60': m >= 60, 'grammar-3': grammar >= 3,
        'first-talk': talks >= 1, 'talk-5': talks >= 5, 'test-pass': tests.some(s => s >= TEST_PASS),
        'test-85': tests.some(s => s >= 85), 'streak-7': streak(p.days, now) >= 7 || longestStreak(p.days) >= 7,
        'level-1': levels >= 1, 'level-3': levels >= 3, 'xp-1000': p.xp >= 1000,
    };
    return Object.entries(MILESTONE_TEXT).map(([id, [title, note]]) => ({ id, icon: ICONS[id] || '🏅', title, note, earned: !!earned[id] }));
}

export function longestStreak(days: string[]): number {
    const sorted = [...new Set(days)].sort();
    let best = 0, run = 0, prev = 0;
    for (const d of sorted) {
        const t = Date.parse(d + 'T00:00:00Z');
        run = prev && t - prev === 86_400_000 ? run + 1 : 1;
        best = Math.max(best, run); prev = t;
    }
    return best;
}

// ---------------------------------------------------------------- the language log

export interface LogEntry { target: string; native: string; level: LevelId; xp: number; percent: number; lastDay: string; status: 'studying' | 'planned' }

/** One row per language studied (from saved progress) plus the planned ones. */
export function languageLog(pack: Pack, saved: Progress[], planned: string[]): LogEntry[] {
    const rows: LogEntry[] = saved.filter(p => p && p.target).map(p => {
        const done = LEVEL_IDS.reduce((n, l) => n + stagesFor(pack, l).filter(s => isStageDone(s, p, pack)).length, 0);
        const total = LEVEL_IDS.reduce((n, l) => n + stagesFor(pack, l).length, 0);
        return { target: p.target, native: p.native, level: p.level, xp: p.xp, percent: total ? Math.round(100 * done / total) : 0,
            lastDay: p.days[p.days.length - 1] || '', status: 'studying' as const };
    });
    const studied = new Set(rows.map(r => r.target));
    for (const t of planned) if (!studied.has(t)) rows.push({ target: t, native: '', level: 'A1', xp: 0, percent: 0, lastDay: '', status: 'planned' });
    return rows.sort((a, b) => (a.status === b.status ? (b.lastDay > a.lastDay ? 1 : b.lastDay < a.lastDay ? -1 : a.target < b.target ? -1 : 1)
        : a.status === 'studying' ? -1 : 1));
}

// ---------------------------------------------------------------- labels reached through a variable

export const KIND_LABEL: Record<StageKind, string> = { words: 'Words', grammar: 'Grammar', dialogue: 'Dialogue', talk: 'Live conversation', quiz: 'Level quiz', test: 'Speaking test' };
export const SKILL_LABEL: Record<string, string> = { fluency: 'Fluency', grammar: 'Grammar', vocabulary: 'Vocabulary', interaction: 'Interaction', pronunciation: 'Pronunciation' };
export const PANEL_TITLE: Record<string, string> = { talk: 'Live conversation with AI', test: 'Speaking test', reports: 'My reports', log: 'My languages', speaking: 'Pronunciation', conversation: 'Text chat' };
/** Every catalogue key this module hands to $t through a variable (check:i18n imports it). */
export const LANGUAGE_PATH_KEYS: string[] = [
    ...Object.values(MILESTONE_TEXT).flat(), ...Object.values(KIND_LABEL), ...Object.values(SKILL_LABEL), ...Object.values(PANEL_TITLE),
];

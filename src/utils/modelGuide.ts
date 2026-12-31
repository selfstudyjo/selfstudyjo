/**
 * What each AI model is for, on the website.
 *
 * The words are the desktop apps' own (selfstudycode src/localai/ui/modelinfo.mjs, written here as
 * modelInfo.json by its scripts/sync-localai.mjs), so a model is described the same way everywhere.
 * They are catalogue KEYS: a page shows them through `t()`. Plain module: no Vue, no DOM.
 */
import rows from './modelInfo.json';

export interface ModelGuide { best: string; use: string; strength: string }

/** A free online model as app 27 lists it (`GET /api/aichat/models/`). */
export interface OnlineModel extends ModelGuide {
    id: string;
    label: string;
    limits?: string;
    vision?: boolean;
    context?: number;
}

const RULES = (rows as string[][]).map(([re, best, use, strength]) => ({ re: new RegExp(re!, 'i'), best: best!, use: use!, strength: strength! }));

export function guideFor(...names: string[]): ModelGuide | null {
    for (const name of names) {
        const s = name.trim().replace(/\s+/g, '-');
        const hit = s && RULES.find((r) => r.re.test(s));
        if (hit) return { best: hit.best, use: hit.use, strength: hit.strength };
    }
    return null;
}

export const AUTO_MODEL: OnlineModel = {
    id: 'auto', label: 'Auto (best free model)', best: 'Anything', use: 'Every kind of request.',
    strength: 'Picks the strongest free model that answers first, and changes to another when one is busy.',
};

/** Models of the free online catalogue whose texts must exist in every bundled language. */
export const GUIDED_ONLINE = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'gemini-3.8-flash', 'gemini-3.5-flash-lite',
    'nvidia/nemotron-3-ultra-550b', 'nvidia/nemotron-3.5-super-vl', 'nvidia/nemotron-3.5-lightning', 'thinkingmachines/inkling',
    'thinkingmachines/inkling-small', 'cohere/north-mini-code', 'google/gemma-4-31b-it', 'openrouter/free', 'qwen/qwen3.8-27b',
    'moonshotai/kimi-k2.6', 'deepseek-v4.1-flash', 'DeepSeek-V3.1', 'glm-4.7-flash', 'mistral-large-4', 'codestral-latest'];

export const LIMIT_KEYS = ['Free, for short to medium requests', 'Free, with a daily limit', 'Free, with a daily limit shared by the OpenRouter models',
    'Free, about 40 requests a minute', 'Free tier', 'Free, one request at a time', 'Free, about 20 requests a day',
    'Free, a small number of requests a day: keep it for the big files', 'Free, with a generous daily limit'];

/** Every key these pages reach through a variable (check:i18n). */
export function guideKeys(suiteIds: readonly string[], suiteBase: readonly string[] = []): string[] {
    const out = new Set<string>([AUTO_MODEL.label, AUTO_MODEL.best, AUTO_MODEL.use, AUTO_MODEL.strength, ...LIMIT_KEYS]);
    for (const id of GUIDED_ONLINE) { const g = guideFor(id); if (g) for (const v of [g.best, g.use, g.strength]) out.add(v); }
    suiteIds.forEach((id, i) => { const g = guideFor(id, suiteBase[i] || ''); if (g) for (const v of [g.best, g.use, g.strength]) out.add(v); });
    return [...out];
}

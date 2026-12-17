/**
 * src/utils/assistantMemory.ts - the part of the Self-Study ML JSON Model that
 * LEARNS.
 *
 * Every answer the online AI gives to a general question (not one about the
 * reader's own record) is kept in this browser, keyed by the question's stemmed
 * words in any order, so the second time anybody here asks it the answer -
 * lesson, demo and all - is instant and costs no provider call. Plain: no Vue,
 * no DOM except a `Storage` passed in, so `check:assistant` drives it in node.
 *
 * Personal questions are never kept: "how many certificates do I have" has an
 * answer that is only true for one person on one day.
 */
import type { Lesson } from './teachLesson';

export interface LearnedAnswer { say: string; lesson: Lesson | null; action: { kind: string; to: string; label: string } | null; at: number }

export const MEMORY_MAX = 250;
export const MEMORY_TTL_MS = 14 * 24 * 3600 * 1000;
const PREFIX = 'sfs-assistant-learned:';

/** "my", "me", "I"... in the languages that matter most here. */
const PERSONAL = /\b(my|me|mine|i|i'm|am i|do i|have i)\b|(لدي|عندي|شهاداتي|نتائجي|اشتراكي|حسابي)|(我的|我有)/i;
export const isPersonal = (q: string): boolean => PERSONAL.test(q);

/** Order-free key from already-stemmed tokens. Fewer than two words is too vague to reuse. */
export function memoryKey(tokens: string[]): string {
    const set = [...new Set(tokens)].sort();
    return set.length >= 2 ? set.join(' ') : '';
}

function load(store: Storage, lang: string): Record<string, LearnedAnswer> {
    try { return JSON.parse(store.getItem(PREFIX + lang) || '{}') || {}; } catch { return {}; }
}

export function recall(store: Storage | null, lang: string, key: string, now = Date.now()): LearnedAnswer | null {
    if (!store || !key) return null;
    const hit = load(store, lang)[key];
    return hit && now - hit.at < MEMORY_TTL_MS && hit.say ? hit : null;
}

export function remember(store: Storage | null, lang: string, key: string, answer: Omit<LearnedAnswer, 'at'>, now = Date.now()): void {
    if (!store || !key || !answer.say) return;
    const all = load(store, lang);
    all[key] = { ...answer, at: now };
    const keys = Object.keys(all).filter(k => now - all[k].at < MEMORY_TTL_MS).sort((a, b) => all[b].at - all[a].at);
    const kept: Record<string, LearnedAnswer> = {};
    for (const k of keys.slice(0, MEMORY_MAX)) kept[k] = all[k];
    try { store.setItem(PREFIX + lang, JSON.stringify(kept)); } catch { /* quota: forget, never fail */ }
}

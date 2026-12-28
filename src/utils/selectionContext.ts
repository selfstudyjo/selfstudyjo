/**
 * What the selection translator decides, without Vue: which kind of material a
 * page is, which language a piece of text is probably written in (for the
 * speaker button, before any translation has been asked for), and whether a
 * selection is worth offering at all. The DOM half is SelectionTranslator.vue.
 */
import type { SelectionKind } from '@/services/selectionTranslate.service';

/** The kind of material, from the route path. Order matters: most specific first. */
export function kindForPath(path: string): SelectionKind {
    const p = String(path || '').toLowerCase();
    if (/^\/course\/[^/]+\/lesson\//.test(p)) return 'lesson';
    if (/^\/(lab|playground)s?\b|^\/simulator|^\/network-simulator|^\/tools/.test(p)) return 'lab';
    if (p.startsWith('/runbooks')) return 'runbook';
    if (/^\/(take-exam|take-quiz|review-results|exams|exam-|practice)/.test(p)) return 'exam';
    if (/^\/courses?\b/.test(p)) return 'course';
    if (/^\/(ai-chat|messages)/.test(p)) return 'chat';
    if (p.startsWith('/newscast')) return 'news';
    if (p.startsWith('/languages')) return 'languages';
    if (p.startsWith('/roadmaps')) return 'roadmap';
    return 'page';
}

/** Whether the interface language makes a translation pointless (requirement 4). */
export function translationNeeded(native: string | null | undefined, interfaceLocale: string): boolean {
    return !!native && native !== interfaceLocale;
}

/**
 * The language to translate into: the one saved in the profile, else the language the reader
 * chose for the interface, else the one of their time zone. '' only when all of them say English,
 * which is also what most of the material is written in.
 */
export function targetLanguage(profile: string, interfaceLocale: string, zone: string): string {
    if (profile) return profile;
    if (interfaceLocale && interfaceLocale !== 'en') return interfaceLocale;
    return zone && zone !== 'en' ? zone : '';
}

/**
 * Whether to offer a translation of THIS text. An Arabic reader with an Arabic interface still
 * reads English lessons, so the text decides, not only the interface.
 */
export function offersTranslation(target: string, interfaceLocale: string, text: string): boolean {
    return !target || translationNeeded(target, interfaceLocale) || guessLanguage(text, 'en') !== target;
}

/** A selection worth a box: has a letter, is not just whitespace or punctuation. */
export function isTranslatable(text: string, max: number): boolean {
    const t = String(text || '').trim();
    if (!t || t.length > max) return false;
    return /\p{L}/u.test(t);
}

/**
 * The language a text is probably written in, from its script. Latin script is
 * ambiguous, so it falls back to the page's language when that is a Latin one,
 * else English. Only used to pick a voice; the server detects properly.
 */
export function guessLanguage(text: string, pageLocale: string): string {
    const t = String(text || '');
    const count = (re: RegExp) => (t.match(re) || []).length;
    const scripts: Array<[string, number]> = [
        ['ar', count(/[\u0600-\u06ff]/g)],
        ['ja', count(/[\u3040-\u30ff]/g) * 3],
        ['zh', count(/[\u4e00-\u9fff]/g)],
        ['ko', count(/[\uac00-\ud7af]/g)],
        ['th', count(/[\u0e00-\u0e7f]/g)],
        ['hi', count(/[\u0900-\u097f]/g)],
        ['ru', count(/[\u0400-\u04ff]/g)],
    ];
    scripts.sort((a, b) => b[1] - a[1]);
    if (scripts[0][1] > 0) return scripts[0][0];
    const latin = ['en', 'tr', 'fr', 'de', 'es', 'pt', 'ms', 'pl'];
    return latin.includes(pageLocale) ? pageLocale : 'en';
}

/** Up to `limit` characters of `block`, centred on the first occurrence of `text`. */
export function surroundingText(block: string, text: string, limit = 700): string {
    const b = String(block || '').replace(/\s+/g, ' ').trim();
    if (b.length <= limit) return b;
    const at = Math.max(0, b.indexOf(String(text || '').replace(/\s+/g, ' ').trim()));
    const start = Math.max(0, Math.min(b.length - limit, at - Math.floor(limit / 2)));
    return b.slice(start, start + limit);
}

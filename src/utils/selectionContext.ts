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
 * The language to translate into: the one picked in the box, else the one saved in the profile,
 * else the interface's, else the time zone's, else Arabic. Never the language the text is already
 * in, unless the reader picked it: then the interface's, else English (Arabic for an English text).
 */
export function targetLanguage(o: { picked?: string; profile?: string; page: string; zone?: string; text: string }): string {
    if (o.picked) return o.picked;
    const wanted = o.profile || (o.page !== 'en' ? o.page : '') || (o.zone !== 'en' ? o.zone : '') || 'ar';
    if (wanted !== o.text) return wanted;
    return o.page !== o.text ? o.page : (o.text === 'en' ? 'ar' : 'en');
}

/** One word or a short term: its sense depends on the subject, so the AI is asked as well. */
export function isTerm(text: string): boolean {
    const t = text.trim();
    if (/[\u3040-\u9fff\u0e00-\u0e7f]/.test(t)) return t.length <= 8;
    return t.length <= 60 && t.split(/\s+/).length <= 3 && !/[.!?؟\n]/.test(t);
}

/** Commands, flags, paths and identifiers: the offline model may translate them, the AI does not. */
export function hasCode(text: string): boolean {
    return /(^|\s)-{1,2}[a-z]|[\w)]\(|\w_\w|\$\w|\w\/\w+\/|[a-z][A-Z]|[{}<>|=;]|\b(sudo|kubectl|docker|git|npm|pip|ls|cd|ssh|curl) \w/.test(text);
}

const TOOLS = 'sudo|kubectl|docker|git|npm|npx|pip3?|python3?|node|ls|cd|cat|grep|ssh|scp|curl|wget|chmod|chown|mkdir|systemctl|journalctl|apt|apt-get|yum|dnf|terraform|ansible(?:-\\w+)?|helm|aws|az|gcloud|hdfs|psql|mysql|netstat|nmap|ping|ipconfig|ifconfig';
// What follows a tool's name in a command: one of these words, or something no sentence has in it.
const SUB = 'get|describe|apply|delete|create|logs|exec|rollout|scale|pods?|nodes|deployments?|services|run|build|ps|images|pull|push|stop|start|restart|status|enable|disable|compose|up|down|init|clone|commit|add|merge|checkout|switch|branch|rebase|stash|diff|install|update|upgrade|remove|plan|validate|destroy|fmt|s3|ec2|iam|vm|group|network|sudo|reload';
const ODD = '[\\w"\'./:=@%*~$-]*[./:=@*~$_\\d-][\\w"\'./:=@%*~$-]*[\\w*~"\'/]';
const CODE = new RegExp([
    '`[^`]+`', 'https?://\\S+',
    `\\b(?:${TOOLS})(?: (?:(?:${SUB})\\b|-{1,2}[A-Za-z][\\w-]*(?:[ =](?!(?:and|then|or|to|for|on|in)\\b)[\\w./:-]*\\w)?|${ODD}))+`,
    '\\B-{1,2}[A-Za-z][\\w-]*(?:=[\\w./:-]*\\w)?',
    '[A-Z]:\\\\[\\w\\\\.-]*\\w', '\\B~?/\\w[\\w./-]*\\w', '\\$\\w+', '\\w+_\\w+(?:\\(\\))?', '\\w+\\(\\)', '\\w+\\.(?:py|js|ts|sh|ya?ml|json|txt|conf|log|tf|html|css|sql|exe|dll|ini|md)\\b',
].join('|'), 'g');

/**
 * The offline model translates a command as if it were a sentence, and a translated command does
 * not run. Commands, flags, paths and identifiers travel as X1, X2..., which every model keeps.
 */
export function protectCode(text: string): { text: string; restore: (out: string) => string | null } {
    const parts: string[] = [];
    const mark = /X\d/.test(text) ? 'CMD' : 'X';
    const safe = text.replace(CODE, (m) => { parts.push(m); return mark + parts.length; });
    return {
        text: safe,
        restore: (out) => {
            const seen = new Set<string>();
            const back = out.replace(new RegExp(mark + ' ?(\\d+)', 'g'), (m, n) => { seen.add(n); return parts[+n - 1] ?? m; });
            return seen.size === parts.length ? back : null;
        },
    };
}

/** A selection worth a box: has a letter, is not just whitespace or punctuation. */
export function isTranslatable(text: string, max: number): boolean {
    const t = String(text || '').trim();
    if (!t || t.length > max) return false;
    return /\p{L}/u.test(t);
}

const small = (s: string) => new Set(s.split(' '));
const LATIN: Array<[string, Set<string>, RegExp | null]> = [
    ['en', small('the of and to is in that for it with as on are this by be an or from which not'), null],
    ['fr', small('le la les des et est une dans pour que qui sur pas au du avec ce sont'), /[œêèùç]/gi],
    ['de', small('der die das und ist nicht ein eine zu den mit von für auf im dem sind'), /[ßä]/gi],
    ['es', small('el los las y es una que en por para con del no se su como'), /[ñ¿¡]/gi],
    ['pt', small('o os as e é uma que em por para com do da não se um dos na no'), /[ãõ]/gi],
    ['tr', small('ve bir bu için ile de da olarak daha çok gibi olan'), /[ğışİ]/g],
    ['ms', small('dan yang untuk dengan ini itu adalah dalam pada tidak ke dari akan'), null],
    ['pl', small('i w na z jest nie to się do że oraz dla przez od'), /[łąęśźżćń]/gi],
];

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
    // Latin script: the small words of each language, and its own letters.
    const words = t.toLowerCase().split(/[^\p{L}]+/u);
    let best = '', top = 0;
    for (const [lang, small, letters] of LATIN) {
        const n = words.filter((w) => small.has(w)).length + (letters ? (t.match(letters) || []).length : 0);
        if (n > top) { top = n; best = lang; }
    }
    if (best) return best;
    return LATIN.some(([l]) => l === pageLocale) ? pageLocale : 'en';
}

/** Up to `limit` characters of `block`, centred on the first occurrence of `text`. */
export function surroundingText(block: string, text: string, limit = 700): string {
    const b = String(block || '').replace(/\s+/g, ' ').trim();
    if (b.length <= limit) return b;
    const at = Math.max(0, b.indexOf(String(text || '').replace(/\s+/g, ' ').trim()));
    const start = Math.max(0, Math.min(b.length - limit, at - Math.floor(limit / 2)));
    return b.slice(start, start + limit);
}

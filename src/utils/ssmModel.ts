/**
 * src/utils/ssmModel.ts — the SELF-STUDY ML JSON MODEL engine.
 *
 * The assistant (and the support chat) answer from this FIRST, in the browser or
 * the desktop app, in milliseconds, with no network: the model file
 * (app 27 `GET /api/assistant/model/?lang=`) holds every course, lesson, lab and
 * runbook passage of the reader's language. Only when the model has no good
 * answer does the caller ask the online AI.
 *
 * Plain: no Vue, no DOM, no services. `npm run check:assistant` drives it.
 *
 * DECISIONS IT MAKES (`decide`), in order:
 *   1. small talk (hello, thanks, bye)             -> an instant reply
 *   2. "open / go to / show me <page>"             -> a navigate action
 *   3. a support question (plans, payment, exams…) -> a FAQ answer + its page
 *   4. a question our content covers well           -> an explanation from OUR
 *      lesson/lab/runbook text, an animated lesson built from that text, and a
 *      button to open the source
 *   5. anything else (or "solve/write/compare…")   -> `ai`: hand to the online AI
 *      with the best passages attached
 *
 * Search is BM25 over an inverted index (postings lists, built once, chunked so
 * the page never freezes), with title boost and CJK bigrams — the same tokens as
 * app 27's knowledge.py, so local and server rank alike.
 */
import { resolveIcon, TEACH_ICONS, type Lesson, type LessonScene } from './teachLesson';

// ---------------------------------------------------------------- the model file

export interface ModelDoc { k: 'course' | 'lesson' | 'lab' | 'runbook'; t: string; u: string; x: string }
export interface ModelFile { schema: number; name: string; version: string; lang: string; built_at: number; docs: ModelDoc[] }

export function validModel(raw: any): raw is ModelFile {
    return !!raw && typeof raw === 'object' && typeof raw.version === 'string' && Array.isArray(raw.docs);
}

// ---------------------------------------------------------------- tokens

const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0e00-\u0e7f]/g;
const STOP = new Set(('the a an and or of to in on for is are be it this that with as by at from how what why do does you your i me my can '
    + 'we our will was were not no yes into about explain teach tell show please its it\'s which who when where there their they '
    + 'has have had if then than so but just more most some any all also been being would should could').split(' '));

/** A light stemmer for Latin-script words (volumes/volume, keeps/keep, running/run): enough
 *  for recall, never applied to other scripts or short words. */
export function stem(w: string): string {
    if (w.length < 5 || !/^[a-z]+$/.test(w)) return w;
    for (const suf of ['ations', 'ation', 'ings', 'ing', 'ies', 'ied', 'ed', 'es', 'ly', 's']) {
        if (w.endsWith(suf) && w.length - suf.length >= 3) {
            const base = w.slice(0, -suf.length);
            if (suf === 'ies' || suf === 'ied') return base + 'y';
            if ((suf === 'ing' || suf === 'ed') && /(.)\1$/.test(base)) return base.slice(0, -1);
            return base;
        }
    }
    return w;
}

export function tokens(text: string): string[] {
    const lower = String(text || '').toLowerCase();
    const words = lower.replace(CJK, ' ').match(/[\p{L}\p{N}]+/gu) || [];
    const out = words.filter(w => w.length > 1 && !STOP.has(w)).map(stem);
    const cjk = lower.match(CJK) || [];
    for (let i = 0; i < cjk.length - 1; i++) out.push(cjk[i] + cjk[i + 1]);
    if (cjk.length === 1) out.push(cjk[0]);
    return out;
}

// ---------------------------------------------------------------- the index

export interface ModelIndex {
    docs: ModelDoc[];
    postings: Map<string, Array<[number, number]>>;   // term -> [docIndex, tf]
    lengths: Float32Array;
    avg: number;
}

/** Build the inverted index; yields to the page every `slice` docs so it never freezes. */
export async function buildIndex(docs: ModelDoc[], slice = 800, yieldFn: () => Promise<void> = () => new Promise(r => setTimeout(r, 0))): Promise<ModelIndex> {
    const postings = new Map<string, Array<[number, number]>>();
    const lengths = new Float32Array(docs.length);
    let total = 0;
    for (let i = 0; i < docs.length; i++) {
        const d = docs[i];
        const tf = new Map<string, number>();
        const toks = [...tokens(d.t), ...tokens(d.t), ...tokens(d.t), ...tokens(d.x)];
        for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
        for (const [t, f] of tf) {
            let list = postings.get(t);
            if (!list) postings.set(t, list = []);
            list.push([i, f]);
        }
        lengths[i] = toks.length;
        total += toks.length;
        if (i % slice === slice - 1) await yieldFn();
    }
    return { docs, postings, lengths, avg: docs.length ? total / docs.length : 1 };
}

/** `coverage` = share of the query's weight the doc contains (0..1); `norm` = score / query weight
 *  (0..2.4), comparable across corpora of any size, unlike the raw BM25 score. */
export interface Hit { doc: ModelDoc; score: number; coverage: number; norm: number }

/** BM25 over the postings of the query terms only (fast: never scans every doc). */
export function search(idx: ModelIndex | null, query: string, k = 5): Hit[] {
    if (!idx || !idx.docs.length) return [];
    const q = [...new Set(tokens(query))];
    if (!q.length) return [];
    const n = idx.docs.length, k1 = 1.4, b = 0.75;
    const scores = new Map<number, number>();
    const matched = new Map<number, number>();
    let idfTotal = 0;
    for (const t of q) {
        const list = idx.postings.get(t);
        const df = list?.length || 0;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        idfTotal += idf;
        if (!list) continue;
        for (const [i, f] of list) {
            const s = idf * f * (k1 + 1) / (f + k1 * (1 - b + b * idx.lengths[i] / idx.avg));
            scores.set(i, (scores.get(i) || 0) + s);
            matched.set(i, (matched.get(i) || 0) + idf);
        }
    }
    const ranked = [...scores.entries()].sort((a, c) => c[1] - a[1]);
    const out: Hit[] = [];
    const perUrl = new Map<string, number>();
    for (const [i, score] of ranked) {
        const doc = idx.docs[i];
        if ((perUrl.get(doc.u) || 0) >= 2) continue;
        perUrl.set(doc.u, (perUrl.get(doc.u) || 0) + 1);
        out.push({ doc, score, coverage: idfTotal ? (matched.get(i) || 0) / idfTotal : 0, norm: idfTotal ? score / idfTotal : 0 });
        if (out.length >= k) break;
    }
    return out;
}

// ---------------------------------------------------------------- explaining from our text

/** Plain sentences of a passage: markdown markers and code fences removed. */
export function sentencesOf(text: string): string[] {
    // Line by line first: a heading is a title, not a sentence (dropped), and a
    // bullet or step is a sentence of its own even when it has no full stop -
    // otherwise both get glued onto the next sentence.
    const lines = String(text || '').replace(/```[\s\S]*?(```|$)/g, '\n').split('\n').map(l => l.trim());
    const prose = lines.filter(l => l && !/^#{1,6}\s/.test(l) && !(l.length < 60 && !/[.!?:\u061F\u3002]$/.test(l) && !/^([-*]|\d+[.)])\s/.test(l)))
        .map(l => l.replace(/^([-*]|\d+[.)])\s+/, ''))
        .map(l => (/[.!?\u061F\u3002\uFF01\uFF1F\u0964:]$/.test(l) ? l : l + '.'))
        .join(' ').replace(/[`*_>|]/g, ' ').replace(/\s+/g, ' ').trim();
    return (prose.match(/[^.!?\u061F\u3002\uFF01\uFF1F\u0964]+[.!?\u061F\u3002\uFF01\uFF1F\u0964]?/g) || [])
        .map(s => s.trim()).filter(s => s.length > 25 && s.length < 400 && !looksLikeCode(s) && !/^task:/i.test(s) && !isFragment(s));
}

/** A "sentence" that is really code or a command line (chunks can cut through a fence). */
export function looksLikeCode(s: string): boolean {
    const symbols = (s.match(/[{}()[\]=;$<>\\|"'/:#]/g) || []).length;
    if (symbols / s.length > 0.07) return true;
    return /(^|\s)(--?[a-z]|\$\(|=>|::|\w+\.\w+\(|sudo |kubectl |docker |az |terraform |git |pip |npm )/.test(s)
        && !/\b(is|are|means|lets|allows|used|helps)\b/i.test(s);
}

/** A piece of a sentence (a chunk boundary cut it): starts in lower case or is too short. */
export function isFragment(s: string): boolean {
    if (!/^[\x00-\x7f\u00c0-\u024f]/.test(s)) return false;            // other scripts: no case to test
    return !/^[A-Z0-9"\u201c(\u00c0-\u00de]/.test(s) || s.split(/\s+/).length < 5;
}

const DEFINES = /\b(is|are|means|refers to|lets|allows|enables|used to|helps)\b/i;

/** The `n` sentences that best answer the query, kept in reading order (extractive summary). */
export function summarise(text: string, query: string, n = 3): string {
    const sents = sentencesOf(text);
    if (!sents.length) return '';
    const q = new Set(tokens(query));
    const scored = sents.map((s, i) => {
        const st = tokens(s);
        const overlap = st.filter(t => q.has(t)).length;
        return { i, s, score: overlap * 2 + (overlap && DEFINES.test(s) ? 1.5 : 0) + (i === 0 ? 0.8 : 0) + Math.min(st.length, 25) / 50 };
    });
    return scored.sort((a, c) => c.score - a.score).slice(0, n).sort((a, c) => a.i - c.i).map(x => x.s).join(' ');
}

function iconOf(term: string): string | null {
    const t = term.toLowerCase();
    for (const [id, kw] of Object.entries(TEACH_ICONS)) if (id === t || kw.split(/\s+/).includes(t)) return id;
    return null;
}

const shortLabel = (s: string, words = 5) => s.replace(/[`*_#>]/g, '').split(/\s+/).slice(0, words).join(' ').replace(/[,;:.]$/, '').slice(0, 40);

/**
 * An animated lesson built FROM our own passages, with no model: the topic and
 * its key terms (hub), the steps or points (steps/list), and a code snippet if
 * the text has one. Every icon comes from the catalogue.
 */
export function autoLesson(title: string, hits: Hit[], query: string): Lesson | null {
    if (!hits.length) return null;
    const main = hits[0].doc;
    const text = hits.map(h => h.doc.x).join('\n\n');
    const scenes: LessonScene[] = [];
    // 1. the big picture: centre = topic, around it the terms the text leans on
    const freq = new Map<string, number>();
    for (const t of tokens(text)) if (t.length > 2 && !/^\d+$/.test(t)) freq.set(t, (freq.get(t) || 0) + 1);
    const terms = [...freq.entries()].sort((a, c) => c[1] - a[1]).map(([t]) => t)
        .filter(t => !tokens(title).includes(t)).slice(0, 5);
    const topic = title.split(/[-:—]/).pop()!.trim() || title;
    scenes.push({ layout: 'hub', title: topic.slice(0, 80), say: summarise(main.x, query, 1),
        items: [{ icon: resolveIcon(tokens(topic)[0] || topic), label: shortLabel(topic, 4) },
            ...terms.map(t => ({ icon: iconOf(t) || resolveIcon(t), label: t.slice(0, 40) }))], code: '' });
    // 2. steps (numbered lines) or points (bullets), else the key sentences
    const lines = main.x.split('\n').map(l => l.trim());
    const numbered = lines.filter(l => /^\d+[.)]\s+/.test(l)).map(l => l.replace(/^\d+[.)]\s+/, ''));
    const bullets = lines.filter(l => /^[-*]\s+/.test(l)).map(l => l.replace(/^[-*]\s+/, ''));
    const points = numbered.length >= 2 ? numbered : bullets.length >= 2 ? bullets : sentencesOf(main.x).slice(0, 4);
    if (points.length >= 2) {
        scenes.push({ layout: numbered.length >= 2 ? 'flow' : 'list', title: numbered.length >= 2 ? 'Step by step' : 'Key points',
            say: points.slice(0, 3).join(' ').slice(0, 400),
            items: points.slice(0, 5).map(p => ({ icon: iconOf(tokens(p).find(t => iconOf(t)) || '') || resolveIcon(tokens(p)[0] || 'info'), label: shortLabel(p) })), code: '' });
    }
    // 3. code from the text, verbatim
    const code = /```[a-zA-Z0-9]*\n([\s\S]*?)```/.exec(text);
    if (code && code[1].trim()) scenes.push({ layout: 'code', title: 'Try it', say: '', items: [], code: code[1].trim().slice(0, 900) });
    // 4. where it comes from
    scenes.push({ layout: 'stack', title: 'From your courses', say: '',
        items: hits.slice(0, 4).map(h => ({ icon: h.doc.k === 'lab' ? 'flask' : h.doc.k === 'runbook' ? 'list-checks' : h.doc.k === 'course' ? 'graduation-cap' : 'book-open', label: shortLabel(h.doc.t, 6) })), code: '' });
    return { title: topic.slice(0, 100), scenes, tips: [], docs: [] };
}

// ---------------------------------------------------------------- small talk, pages, support

const GREETING = /^(hi|hello|hey|salam|marhaba|مرحبا|السلام عليكم|أهلا|你好|您好|merhaba|selam|привет|здравствуйте|hola|bonjour|salut|hallo|guten tag|olá|ola|oi|こんにちは|안녕하세요|안녕|namaste|नमस्ते|halo|hai|สวัสดี|cześć|dzień dobry)(?=$|[\s!.,?،؟。！？])[!. ]*$/i;
const THANKS = /^(thanks|thank you|thx|شكرا|شكرًا|谢谢|teşekkürler|teşekkür ederim|спасибо|gracias|merci|danke|obrigad[oa]|ありがとう|감사합니다|धन्यवाद|terima kasih|ขอบคุณ|dziękuję)(?=$|[\s!.,?،؟。！？])/i;
const BYE = /^(bye|goodbye|see you|مع السلامة|再见|hoşça kal|görüşürüz|пока|adiós|au revoir|tschüss|tchau|さようなら|안녕히|अलविदा|selamat tinggal|ลาก่อน|do widzenia)(?=$|[\s!.,?،؟。！？])/i;
/** Words that ask for WORK, not an explanation: these go to the online AI. */
const NEEDS_AI = /^(please\s+|can you\s+|could you\s+)?(solve|write|generate|create|design|build|compare|debug|fix|translate|summari[sz]e|calculate|prove|review|make)\b|\bdifference between\b|\bfor me\b|\bmy (code|script|homework|error)\b/i;
const OPEN = /\b(open|go to|take me|navigate|show me|where (is|are|can i find)|افتح|اذهب|انتقل|打开|前往|aç|git|открой|abre|abrir|ouvre|öffne|buka|เปิด|otwórz)(?=$|[\s!.,?،؟。！？])/i;

/** Support questions every student asks. English keys; the view translates them with $t. */
export const FAQ: Array<{ q: string[]; a: string; page?: string }> = [
    { q: ['price plans subscription cost how much pay'], a: 'Our plans are listed on the Plans page with their prices and features. Pick one and pay by bank transfer or CliQ; an operator activates it after checking the payment.', page: 'plans' },
    { q: ['payment transfer cliq iban pay bank receipt verify'], a: 'Choose a plan, send the amount to the account shown on the payment page, then submit the payment. Your subscription starts as soon as an operator verifies it, and you get a notification.', page: 'plans' },
    { q: ['free trial try free'], a: 'There is a free 7-day trial plan. Open Plans and choose the free trial to start right away.', page: 'plans' },
    { q: ['certificate get certificate download print'], a: 'You get a certificate automatically when you pass an exam, and course certificates are issued when you finish a course. All of them are under My Certificates, ready to view and print.', page: 'user-certificates' },
    { q: ['exam book schedule appointment proctor take exam'], a: 'Open Exams, pick the exam and book a time with a proctor. On the day, the proctor lets you in and you sit the exam online; you need a passing score to earn the certificate.', page: 'exams' },
    { q: ['quiz results score my results grades'], a: 'Every quiz and exam you take is saved. Open My Results to see your scores, and the dashboard shows your progress.', page: 'user-results' },
    { q: ['lab labs practice hands-on virtual laboratory'], a: 'Labs are hands-on workspaces with real tools: a terminal, editors, portals and simulators. Each lab has a brief and tasks that are checked automatically. Open Labs to choose one.', page: 'labs' },
    { q: ['course courses enroll start lesson learn'], a: 'Open Courses, choose a course and enroll. Each course has lessons with write-ups, quizzes, labs and runbooks, and your progress is saved.', page: 'courses' },
    { q: ['runbook runbooks step guide'], a: 'Runbooks are step-by-step guides with commands for real tasks. Open Runbooks to browse them; many lessons link to theirs.', page: 'runbooks' },
    { q: ['password reset forgot login sign in account'], a: 'Use the sign-in page to log in. If you forgot your password, use the reset link there; you will get a code by email to set a new one.', page: 'login' },
    { q: ['language change interface arabic english language selector'], a: 'Change the language from the language picker at the bottom of the side menu. The whole platform, and I, switch to it at once.' },
    { q: ['contact support help human operator talk to someone'], a: 'Use the support chat button at the bottom of the page to write to our team. An operator answers you there.' },
    { q: ['languages learn language learning speak practice'], a: 'Open Languages to learn any of our 15 languages with a staged path, live conversation with the AI and a speaking test.', page: 'languages' },
    { q: ['desktop app download store install windows mac linux'], a: 'Our desktop apps are on the Products page and in the Self-Study App Store, for Windows, macOS and Linux.', page: 'products' },
    { q: ['leaderboard rank points top students'], a: 'The Leaderboard ranks every learner by what they earned in exams, quizzes and labs. Open it to see your place.', page: 'leaderboard' },
];
export const SSM_KEYS: string[] = [...FAQ.map(f => f.a), 'Hello! How can I help you learn today?', 'You are welcome! Anything else?',
    'Goodbye, and good luck with your studies!', 'Here is {v0}.', 'Here is what our {v0} says:', 'Step by step', 'Key points', 'Try it', 'From your courses'];

export interface PageRef { id: string; to: string; label: string; about: string }

export type Decision =
    | { kind: 'smalltalk'; say: string }
    | { kind: 'navigate'; say: string; page: PageRef }
    | { kind: 'faq'; say: string; page: PageRef | null }
    | { kind: 'content'; say: string; hits: Hit[]; lesson: Lesson | null; source: ModelDoc }
    | { kind: 'ai'; hits: Hit[]; reason: string; lesson?: Lesson | null };

export const CONTENT_MIN_COVERAGE = 0.6;
const DEFINITION_Q = /^(what('s| is| are)|explain|define|describe|tell me about|meaning of|ما هو|ما هي|什么是|nedir|что такое|qu'est-ce|qué es|was ist|o que é)/i;
export const CONTENT_MIN_NORM = 0.7;

function bestPage(question: string, pages: PageRef[]): { page: PageRef; score: number } | null {
    const q = new Set(tokens(question));
    let best: { page: PageRef; score: number } | null = null;
    for (const p of pages) {
        const lt = tokens(p.label), at = tokens(p.about);
        const score = lt.filter(t => q.has(t)).length * 3 + at.filter(t => q.has(t)).length;
        if (score > 0 && (!best || score > best.score)) best = { page: p, score };
    }
    return best;
}

/** Would a teacher accept this as the answer? It must use the question's key terms,
 *  and a "what is" question needs a sentence that actually defines something. */
export function goodAnswer(say: string, question: string): boolean {
    const q = tokens(question);
    const a = new Set(tokens(say));
    const hit = q.filter(t => a.has(t)).length / Math.max(1, q.length);
    if (hit < 0.6) return false;
    if (DEFINITION_Q.test(question)) return sentencesOf(say).some(sn => DEFINES.test(sn) && tokens(sn).some(t => q.includes(t)));
    return true;
}

/** What to do with a question. `pages` = the destinations this reader may open. */
export function decide(question: string, idx: ModelIndex | null, pages: PageRef[]): Decision {
    const qtext = String(question || '').trim();
    const qt = tokens(qtext);
    if (GREETING.test(qtext)) return { kind: 'smalltalk', say: 'Hello! How can I help you learn today?' };
    if (THANKS.test(qtext)) return { kind: 'smalltalk', say: 'You are welcome! Anything else?' };
    if (BYE.test(qtext)) return { kind: 'smalltalk', say: 'Goodbye, and good luck with your studies!' };

    const hits = search(idx, qtext, 5);
    if (OPEN.test(qtext) && qt.length <= 8) {
        const p = bestPage(qtext, pages);
        if (p && p.score >= 3) return { kind: 'navigate', say: 'Here is {v0}.', page: p.page };
    }
    // support FAQ: a short question whose words are mostly an FAQ's
    if (qt.length && qt.length <= 12) {
        let best: { f: typeof FAQ[number]; score: number } | null = null;
        for (const f of FAQ) {
            const ft = new Set(tokens(f.q.join(' ')));
            const score = qt.filter(t => ft.has(t)).length / qt.length;
            if (score > (best?.score || 0)) best = { f, score };
        }
        const personal = /\b(my|mine|i|me)\b/i.test(qtext);
        if (best && (best.score >= 0.75 || (personal && best.score >= 0.5)
                     || (best.score >= 0.5 && !(hits[0] && hits[0].coverage > 0.9 && hits[0].norm > 1.5)))) {
            return { kind: 'faq', say: best.f.a, page: pages.find(p => p.id === best!.f.page) || null };
        }
    }
    if (NEEDS_AI.test(qtext) || qt.length > 30) return { kind: 'ai', hits, reason: 'work' };
    // "what is / explain / define …" is answered best by a lesson or a course, not a lab's code
    if (DEFINITION_Q.test(qtext)) {
        const w: Record<string, number> = { lesson: 1.25, course: 1.15, runbook: 1, lab: 0.85 };
        hits.sort((a, c) => c.norm * (w[c.doc.k] || 1) - a.norm * (w[a.doc.k] || 1));
    }
    const top = hits[0];
    if (top && top.coverage >= CONTENT_MIN_COVERAGE && top.norm >= CONTENT_MIN_NORM) {
        const sameSource = hits.filter(h => h.doc.u === top.doc.u || h.coverage >= CONTENT_MIN_COVERAGE).slice(0, 3);
        const say = summarise(sameSource.map(h => h.doc.x).join('\n\n'), qtext, 3);
        const lesson = autoLesson(top.doc.t, sameSource, qtext);
        if (say && goodAnswer(say, qtext)) return { kind: 'content', say, hits: sameSource, lesson, source: top.doc };
        // The material is right but our sentences do not answer it cleanly: show the
        // lesson now and let the AI WORD the answer from this same material.
        return { kind: 'ai', hits: sameSource, reason: 'wording', lesson };
    }
    return { kind: 'ai', hits, reason: top ? 'low-confidence' : 'no-match' };
}

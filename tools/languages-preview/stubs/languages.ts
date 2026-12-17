// Stands in for `@/services/languages.service` in the Languages preview: the
// REAL built-in content pack from selfstudyai/languages_builtin, and canned AI
// answers, so the page renders with no account and no network.
import { normalisePack, type Pack } from '@/utils/languageLearning';
import manifest from '../../../../selfstudyai/languages_builtin/manifest.json';
import levels from '../../../../selfstudyai/languages_builtin/content/levels.json';
import phrases from '../../../../selfstudyai/languages_builtin/content/phrases.json';

const topicFiles = import.meta.glob('../../../../selfstudyai/languages_builtin/content/topics/*.json', { eager: true, import: 'default' });
const topics: Record<string, unknown[]> = {};
for (const [path, data] of Object.entries(topicFiles)) topics[path.split('/').pop()!.replace('.json', '')] = (data as any).words;
const PACK = normalisePack({ version: 'preview', source: 'builtin', manifest, levels: (levels as any).levels,
    phrases: (phrases as any).phrases, topics }) as Pack;

export function errorText(e: unknown) { return e instanceof Error ? e.message : String(e); }
export const languagesService = {
    cachedPack: () => PACK,
    pack: async () => PACK,
    lessonKey: (...a: string[]) => a.join('|'),
    cachedLesson: () => null,
    lesson: async () => { throw new Error('preview: no AI'); },
    tutor: async () => ({ reply: 'Merhaba!', translation: 'Hello!', correction: '', tip: '' }),
    live: async (_t: string, _n: string, _l: string, _tp: string, mode: string, msgs: unknown[]) => ({
        reply: 'Harika! Bana biraz daha anlatır mısın?', translation: 'Great! Can you tell me a bit more?', correction: '', tip: '',
        done: false, answered: msgs.filter((m: any) => m.role === 'user').length, questions: mode === 'test' ? 6 : 0 }),
    report: async () => ({ score: 74, cefr: 'A2', source: 'ai', breakdown: { fluency: 70, grammar: 64, vocabulary: 78, interaction: 82, pronunciation: 72 },
        summary: 'You kept the conversation going well and used good everyday words.', strengths: ['Clear answers', 'Good questions back'],
        improvements: ['Past tense endings', 'Longer sentences'], corrections: [{ said: 'Ben gitmek dün', better: 'Dün gittim', why: 'Past tense.' }],
        next_steps: ['Practise the past tense'] }),
    translate: async () => '',
    transcribe: async () => '',
};

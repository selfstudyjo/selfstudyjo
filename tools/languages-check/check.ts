// Verifies the language app's model without a browser, against app 27's own
// built-in content pack when the sibling repo is checked out.
//
//   npm run check:languages
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import {
    dueQueue, emptyProgress, fold, makeQuestion, makeQuiz, newsAllowed, normalisePack, recordActivity,
    review, shuffle, similarity, streak, verdict, type Word,
} from '@/utils/languageLearning';

let failed = 0;
const ok = (name: string, cond: boolean) => { console.log((cond ? '  ok    ' : '  FAIL  ') + name); if (!cond) failed++; };

const now = Date.UTC(2026, 10, 30, 12);
const DAY = 86_400_000;

// spaced repetition
let c = review(undefined, true, now);
ok('a right answer moves a new card to box 1 (due tomorrow)', c.box === 1 && c.due === now + DAY);
c = review(c, true, now); ok('box 2 = 2 days', c.box === 2 && c.due === now + 2 * DAY);
c = review(c, false, now); ok('a miss resets to box 0, due in a minute', c.box === 0 && c.due === now + 60_000);
let top = review(undefined, true, now); for (let i = 0; i < 9; i++) top = review(top, true, now);
ok('box is capped', top.box === 5);
const q = dueQueue(['a', 'b', 'c', 'd'], { b: { box: 1, due: now - 5, seen: 1, right: 1 }, a: { box: 1, due: now - 9, seen: 1, right: 1 },
    c: { box: 2, due: now + DAY, seen: 1, right: 1 } }, now);
ok('due first (oldest first), then new, not-due excluded', q.join() === 'a,b,d');

// activity and streak
let p = emptyProgress('tr', 'ar');
p = recordActivity(p, 10, now); p = recordActivity(p, 5, now); p = recordActivity(p, 5, now - DAY); p = recordActivity(p, 5, now - 2 * DAY);
ok('xp adds up and a day is recorded once', p.xp === 25 && p.days.length === 3);
ok('streak counts consecutive days', streak(p.days, now) === 3);
ok('a streak survives until today is over', streak(p.days, now + DAY) === 3);
ok('a missed day breaks it', streak(p.days, now + 2 * DAY) === 0);

// answers
ok('fold strips accents and case', fold('Café!') === 'cafe');
ok('fold strips Arabic harakat', fold('تُفَّاحَة') === fold('تفاحة'));
ok('similarity of an exact answer is 1', similarity('elma', 'Elma') === 1);
ok('one typo is close', verdict(similarity('elmaa', 'elma')) !== 'retry');
ok('a different word is retry', verdict(similarity('muz', 'elma')) === 'retry');
ok('empty is 0', similarity('', 'x') === 0);

// shuffle determinism
ok('shuffle is deterministic', shuffle([1, 2, 3, 4, 5], 's').join() === shuffle([1, 2, 3, 4, 5], 's').join());
ok('shuffle keeps every item', shuffle([1, 2, 3, 4, 5], 's').sort().join() === '1,2,3,4,5');

// news filter
const rules = { allow: ['sport', 'tech'], deny: ['politic', 'war'] };
ok('sport allowed', newsAllowed('sport', 'Sport', rules));
ok('politics denied', !newsAllowed('politics', 'Politics', rules));
ok('deny wins over allow', !newsAllowed('tech-war', 'Tech at war', rules));
ok('unlisted denied', !newsAllowed('world', 'World', rules));

// pack normalisation
ok('a non-pack is null', normalisePack({}) === null && normalisePack(null) === null);
const raw = { version: '1', manifest: { languages: [{ id: 'en' }], topics: [] },
    levels: [{ id: 'A1' }, { id: 'Z9' }], phrases: [], topics: { food: [{ id: 'x', text: { en: 'x' }, image: 'javascript:alert(1)' }, { bad: 1 }] } };
const np = normalisePack(raw)!;
ok('unknown level dropped', np.levels.length === 1);
ok('malformed word dropped', np.topics.food.length === 1);
ok('a non-https image is dropped', np.topics.food[0].image === '');

// the real content pack
const builtin = resolve('..', 'selfstudyai', 'languages_builtin');
if (!existsSync(builtin)) {
    console.log('  skip  real pack (selfstudyai not checked out)');
} else {
    const man = JSON.parse(readFileSync(join(builtin, 'manifest.json'), 'utf8'));
    const ids: string[] = man.languages.map((l: any) => l.id);
    const words: Word[] = readdirSync(join(builtin, 'content', 'topics')).flatMap(f =>
        JSON.parse(readFileSync(join(builtin, 'content', 'topics', f), 'utf8')).words);
    ok('15 languages in the pack', ids.length === 15);
    ok('every word in every language', words.every(w => ids.every(i => (w.text[i] || '').trim())));
    ok('every word has a picture', words.every(w => w.emoji && /^https:\/\//.test(w.image)));
    for (const [tgt, nat] of [['en', 'es'], ['ar', 'en'], ['ja', 'hi'], ['tr', 'ar'], ['es', 'zh']]) {
        const quiz = makeQuiz(words, tgt, nat, 'seed', 10);
        ok(`quiz ${tgt}<-${nat}: 10 questions, one right answer, 4 distinct labels`, quiz.length === 10 && quiz.every(qq =>
            qq.options.length === 4 && qq.options.filter(o => o.id === qq.answer).length === 1 && new Set(qq.options.map(o => o.label)).size === 4));
    }
    const q1 = makeQuestion(words[0], words, 'pick-word', 'en', 'ar', 'x');
    ok('same seed, same options', JSON.stringify(q1) === JSON.stringify(makeQuestion(words[0], words, 'pick-word', 'en', 'ar', 'x')));
}

// the view: no v-html, Babylon/three not imported
const view = readFileSync(resolve('src/views/LanguageLearning.vue'), 'utf8');
ok('no v-html in the view', !/v-html/.test(view));
ok('no 3D engine import in the view', !/from ['"](three|@babylonjs)/.test(view));
ok('every target-language text carries a lang attribute', (view.match(/:lang="target"/g) || []).length >= 10);

console.log(failed ? `\nFAIL (${failed})` : '\nPASS');
process.exit(failed ? 1 : 0);

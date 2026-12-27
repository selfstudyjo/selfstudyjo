// Verifies Noor, the site assistant, without a browser.
//
//   npm run check:assistant
//
// WHAT IS WORTH ASSERTING, AND WHY NONE OF IT IS VISIBLE IN A SCREENSHOT
//
// Every failure this feature has is silent. She keeps answering, the window
// keeps looking right, and what has actually happened is:
//
//  * **a button to nowhere.** A destination whose `to` the router cannot match
//    renders as a perfectly ordinary "Open Labs" that lands on the catch-all.
//    The only symptom is a reader pressing it twice.
//  * **an invented page.** A model asked for a URL will produce `/dashboard`,
//    `/my-courses`, `/settings` — plausible, and none of them a route here. The
//    protocol is an id off a closed list for exactly that reason, and the check
//    that matters is that an id NOT on the list is dropped.
//  * **an empty bubble.** `parseReply` is called from the send handler; a throw
//    there is a spinner that never stops, which reads as the provider having
//    gone away, so nobody would look here.
//  * **"you have no certificates"** — the assistant's version of the leaderboard's
//    "Untitled" chart. A section that failed to load, rendered as an empty one,
//    tells a student their credentials are gone.
//  * **an answer key in the process.** The one guarantee rather than a request:
//    the service is read off disk and must name none of app 20's six paper
//    collections.
//  * **a solve request that got through**, and — just as important — an
//    ordinary question that did NOT. A detector that fires on "how many quizzes
//    are in this course" is one a reader has to fight.
//  * **an untranslated bubble.** Every string is spent through a variable, so
//    `check:i18n` cannot see the literal; `ASSISTANT_KEYS` is what it verifies
//    against and it is derived from the constants rather than written twice.

import { browserRecognizer } from '../../src/utils/webSpeech';
import { readFileSync } from 'node:fs';
import { FAQ, SSM_KEYS, buildIndex, decide, search as searchModel, summarise, type ModelDoc, type PageRef } from '../../src/utils/ssmModel';
import { DOCS, MAX_SCENES, TEACH_ICON_IDS, docLink, normaliseLesson, resolveIcon, teachingPrompt } from '../../src/utils/teachLesson';
import { isPersonal, memoryKey, recall, remember } from '../../src/utils/assistantMemory';
import { interfaceOf, onlyInterface, clicksFor, freshNames } from '../../src/utils/guiDemo';
import { matchGui } from '../../src/utils/playgroundActions';
import { buildChoices, pickChoice, questionFor, INTERFACE_QUESTION } from '../../src/utils/assistantChoices';
import { activityPrompt, asksActivity, logActivity, readActivity, resumeLinks } from '../../src/utils/activityLog';
import { actionsPrompt, knownCommand, matchTask, taskScript, type PlaygroundActions } from '../../src/utils/playgroundActions';
import { solveProblem } from '../../src/utils/skills/solver';
import { partialElement, tipAt, durationOf } from '../../src/utils/penAnimation';
import { route, formulaSketch, SKILL_LIST, FORMULA_LIST, matchFormula, skillPrompt, skillsPackage } from '../../src/utils/skills/router';
import { normaliseSketch, wantsDrawing, chart, SKETCH_W, SKETCH_H, resultsSketch, wantsResultsChart } from '../../src/utils/assistantSketch';
import { PLAYGROUNDS, withPanes, toolFor, STATIC_ROWS, driveFits, genericScript, hardwareScript, localDemo, matchPlayground, wantsDemonstration, wantsVisual, normaliseScript, portalScript, drivingPrompt, type PgRow } from '../../src/utils/realDemos';
import { resolve } from 'node:path';

import {
    ASSISTANTS,
    ASSISTANT_FIGURE_ID,
    ASSISTANT_KEYS,
    ASSISTANT_NAME,
    BUTTON_LABEL,
    CAST_STORAGE_KEY,
    DEFAULT_ASSISTANT,
    AUTO_SEND_MIN_CHARS,
    AUTO_SEND_SILENCE_MS,
    EMPTY_CONTEXT,
    GREETING_SIGNED_IN,
    GREETING_SIGNED_OUT,
    HISTORY_TURNS,
    MAX_ROWS,
    MIC_FAILED,
    MIC_LABEL,
    NO_ACCESS,
    NO_ANSWER,
    REFUSAL,
    SERVICE_BUSY,
    SERVICE_UNREACHABLE,
    STATE_LABELS,
    SUGGESTIONS_SIGNED_IN,
    THINKING_LABEL,
    SUGGESTIONS_SIGNED_OUT,
    VOICE_LABELS,
    bestAttempts,
    buildSystemPrompt,
    castAssistant,
    destinationId,
    destinations,
    emptySnapshot,
    historyFor,
    looksLikeSolveRequest,
    newMessageId,
    parseReply,
    knowledgeSection,
    lessonsFromPassages,
    normalisePassages,
    resolveAction,
    seatOf,
    shouldAutoSend,
    snapshotSettled,
    summariseStudent,
    visibleDestinations,
    type ActionContext,
    type Attempt,
    type StudentSnapshot,
} from '../../src/utils/assistantEngine';
import {
    ASSISTANT_FIGURE, ASSISTANT_FIGURES, BREATH_PERIOD, figureById,
} from '../../src/stage3d/figures';
import type { Access } from '../../src/navigation/appNav';

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
    if (!ok) failures++;
    console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${label}${ok ? '' : '  ' + JSON.stringify(detail)}`);
}
function section(title: string) {
    console.log(`\n${title}`);
}

// From the repo root, which is where npm runs the script — the same anchor
// every other check here uses. `import.meta.dirname` would be the DIST folder.
const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

const ALL: Access = {
    auth: true, ai: true, lab: true, runbook: true,
    research: true, toastmasters: true, exam: true, proctor: true, paidAi: true, career: true, creator: true,
};

/**
 * Source with its comments blanked.
 *
 * A rule that fires on the paragraph explaining it is a rule nobody can
 * document, and this platform has paid for that twice — `check:aichat` matched
 * its own header saying the file no longer uses `v-html`, and `check:i18n`
 * blanked 51 real `$t` calls by lexing a template as JavaScript. So: one
 * left-to-right pass that knows what it is inside of, and it is only ever run
 * over `<script>` blocks and `.ts` files.
 */
function blankHtmlComments(source: string): string {
    return source.replace(/<!--[\s\S]*?-->/g, comment =>
        comment.replace(/[^\n]/g, ' '));
}

function blankComments(source: string): string {
    let out = '';
    let i = 0;
    while (i < source.length) {
        const ch = source[i];
        const next = source[i + 1];
        if (ch === '/' && next === '/') {
            while (i < source.length && source[i] !== '\n') { out += ' '; i++; }
            continue;
        }
        if (ch === '/' && next === '*') {
            while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
                out += source[i] === '\n' ? '\n' : ' ';
                i++;
            }
            out += '  ';
            i += 2;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') {
            const quote = ch;
            out += ch;
            i++;
            while (i < source.length) {
                if (source[i] === '\\') { out += source[i] + (source[i + 1] ?? ''); i += 2; continue; }
                out += source[i];
                if (source[i] === quote) { i++; break; }
                i++;
            }
            continue;
        }
        out += ch;
        i++;
    }
    return out;
}

/* ================================================================== *
 * 1. Destinations
 * ================================================================== */

section('Destinations: every page she can send somebody to');

const all = destinations();
check('there are destinations at all', all.length > 20, all.length);

{
    const ids = all.map(d => d.id);
    check('every id is unique — two pages sharing one is a target that reaches '
        + 'whichever happened to be first',
        new Set(ids).size === ids.length,
        ids.filter((id, i) => ids.indexOf(id) !== i));

    check('no destination carries a route PARAMETER — `/course/:id` is not a '
        + 'page anybody can be sent to as it stands, and drawing a button for '
        + 'it navigates to a literal colon',
        all.every(d => !d.to.includes(':')), all.filter(d => d.to.includes(':')));

    check('every `to` is absolute', all.every(d => d.to.startsWith('/')),
          all.filter(d => !d.to.startsWith('/')));

    check('every destination has a sentence about it — the model chooses from '
        + 'these, and an entry that is only a label is one it cannot tell apart '
        + 'from its neighbour',
        all.every(d => d.about.trim().length > 3), all.filter(d => !d.about.trim()));

    // The list goes into a prompt AND into this check. An order that depends on
    // how `APP_SECTIONS` happens to be arranged changes for reasons nothing here
    // controls, which makes the prompt non-reproducible between builds.
    const sorted = [...ids].sort();
    check('the list is stably ordered', JSON.stringify(ids) === JSON.stringify(sorted));

    // FIRST WRITER WINS, and it is worth asserting because the mutation that
    // reverses it changes nothing visible: a section's landing page keeps its
    // id and its label and silently swaps its one-line description for the
    // keyword list of whichever entry was walked last. The model chooses from
    // those descriptions.
    const courses = all.find(d => d.to === '/courses');
    check('a section landing page keeps the SECTION subtitle rather than an '
        + 'entry keyword list',
        courses?.about === 'Lessons, homework and quizzes', courses);
}

{
    /*
      Against the ROUTER, read off disk. A destination whose path no route
      matches is the one failure that looks completely normal until pressed.

      The scan has to understand two parameter forms, because SKIPPING anything
      with a colon reported three live pages as missing on this check's first
      run — `/tools/linux`, `/tools/python` and `/network-simulator/studio` are
      all reachable and all declared with a parameter:

        * `tools/:tab(sql|linux|python)` — an enumerated constraint, so each
          alternative is a concrete path the router matches;
        * `network-simulator/studio/:id?` — an OPTIONAL parameter, so the path
          without it matches too.

      Expanding them rather than loosening the assertion, because the assertion
      is the point: a check that waves through anything containing a colon would
      also wave through `/course/:id` being offered as a destination.
    */
    const routerSource = read('src/router/index.ts');
    const declared = new Set<string>();
    for (const match of routerSource.matchAll(/path:\s*'([^']*)'/g)) {
        const raw = match[1]!;
        const path = raw.startsWith('/') ? raw : `/${raw}`;
        if (!path.includes(':')) { declared.add(path); continue; }

        const enumerated = path.match(/^(.*)\/:[\w]+\(([^)]+)\)$/);
        if (enumerated) {
            for (const option of enumerated[2]!.split('|')) {
                declared.add(`${enumerated[1]}/${option}`);
            }
            continue;
        }
        const optional = path.match(/^(.*)\/:[\w]+\?$/);
        if (optional) declared.add(optional[1]!);
    }
    const missing = all.filter(d => !declared.has(d.to));
    check('every destination is a path the router actually declares — a renamed '
        + 'route would otherwise leave her confidently offering a page that '
        + 'lands on the catch-all',
        missing.length === 0, missing.map(d => `${d.id} -> ${d.to}`));
}

{
    const signedOut = visibleDestinations(NO_ACCESS);
    check('a signed-out visitor is offered only public pages',
          signedOut.every(d => d.requires === 'public'),
          signedOut.filter(d => d.requires !== 'public').map(d => d.id));
    check('...and still has somewhere to go, or the window is useless to the '
        + 'people most likely to be asking what the platform is',
        signedOut.length >= 4, signedOut.map(d => d.id));

    const gated = visibleDestinations({ ...ALL, lab: false });
    check('a reader without `lab_feature` is not offered the lab catalogue — a '
        + 'button the subscription guard bounces reads as broken rather than '
        + 'as locked',
        !gated.some(d => d.to === '/labs'), gated.filter(d => d.to === '/labs'));
    check('...while a reader with it is', visibleDestinations(ALL).some(d => d.to === '/labs'));
}

check('a path becomes a readable id', destinationId('/research/my-projects') === 'research-my-projects',
      destinationId('/research/my-projects'));
check('...and the root becomes `home` rather than an empty string, which would '
    + 'be an id no model can name', destinationId('/') === 'home', destinationId('/'));

/* ================================================================== *
 * 2. Actions
 * ================================================================== */

section('Actions: what the model may make happen');

const ctx: ActionContext = {
    access: ALL,
    courses: [{ id: 'course-7', title: 'Docker Mastery' }],
    lessons: [{ id: 'lesson-3', title: 'Containers', courseId: 'course-7' }],
    labs: [{ id: 'dk-01-basics', title: 'Your first container' }],
    runbooks: [{ id: '12', title: 'Production readiness' }],
};

check('a real target resolves',
      resolveAction({ kind: 'navigate', target: 'labs' }, ctx)?.to === '/labs');
check('...and the button takes the DESTINATION\'s own name, never the model\'s',
      resolveAction({ kind: 'navigate', target: 'labs' }, ctx)?.label === 'Labs',
      resolveAction({ kind: 'navigate', target: 'labs' }, ctx));

check('AN INVENTED PAGE IS DROPPED — this is the whole reason the protocol is '
    + 'an id rather than a URL',
    resolveAction({ kind: 'navigate', target: 'dashboard' }, ctx) === null);
check('...and so is a raw path she was not offered',
      resolveAction({ kind: 'navigate', target: '/etc/passwd' }, ctx) === null);
check('...and an off-site URL',
      resolveAction({ kind: 'navigate', target: 'https://evil.example' }, ctx) === null);

check('a page this reader cannot open is dropped rather than drawn',
      resolveAction({ kind: 'navigate', target: 'labs' },
                    { ...ctx, access: { ...ALL, lab: false } }) === null);

check('a course she holds resolves',
      resolveAction({ kind: 'open_course', id: 'course-7' }, ctx)?.to === '/course/course-7');
check('...an invented course id does not',
      resolveAction({ kind: 'open_course', id: 'course-999' }, ctx) === null);
check('...and the label is the RECORD\'s title, so a button cannot promise a '
    + 'page it is not about to open',
    resolveAction({ kind: 'open_course', id: 'course-7' }, ctx)?.label === 'Docker Mastery');

check('a lab resolves for a reader who has the feature',
      resolveAction({ kind: 'open_lab', id: 'dk-01-basics' }, ctx)?.to === '/lab/dk-01-basics');
check('...and is dropped for one who does not, rather than bouncing off the guard',
      resolveAction({ kind: 'open_lab', id: 'dk-01-basics' },
                    { ...ctx, access: { ...ALL, lab: false } }) === null);

check('a lesson carries its course into the path',
      resolveAction({ kind: 'open_lesson', id: 'lesson-3' }, ctx)?.to
        === '/course/course-7/lesson/lesson-3');
check('...and a lesson with no course recorded cannot be opened at all, because '
    + 'the route has nowhere to put it',
    resolveAction({ kind: 'open_lesson', id: 'x' },
                  { ...ctx, lessons: [{ id: 'x', title: 'Orphan' }] }) === null);

check('a runbook needs `runbook_feature`',
      resolveAction({ kind: 'open_runbook', id: '12' }, ctx)?.to === '/runbooks/12'
      && resolveAction({ kind: 'open_runbook', id: '12' },
                       { ...ctx, access: { ...ALL, runbook: false } }) === null);

for (const junk of [null, undefined, {}, { kind: 'none' }, { kind: '' },
                    { kind: 'navigate' }, { kind: 42 }, { kind: 'eval' },
                    { kind: 'navigate', target: 42 }]) {
    check(`junk is null, not a throw: ${JSON.stringify(junk)}`,
          resolveAction(junk as never, ctx) === null);
}

check('the empty context resolves nothing at all, so a window that has not '
    + 'loaded its catalogues yet draws no buttons rather than broken ones',
    resolveAction({ kind: 'navigate', target: 'labs' }, EMPTY_CONTEXT) === null
    && resolveAction({ kind: 'open_course', id: 'course-7' }, EMPTY_CONTEXT) === null);

/* ================================================================== *
 * 3. Reading the model's reply
 * ================================================================== */

section('parseReply: never throws, whatever arrives');

check('a plain envelope', parseReply('{"say":"Hello","action":{"kind":"none"}}').say === 'Hello');
check('...carries its action',
      parseReply('{"say":"x","action":{"kind":"navigate","target":"labs"}}').action?.kind
        === 'navigate');

check('a fenced envelope', parseReply('```json\n{"say":"Fenced"}\n```').say === 'Fenced');
check('an envelope with prose in front of it',
      parseReply('Sure!\n{"say":"After"}').say === 'After');

// The reason for a brace scan rather than a regex: the `say` field routinely
// contains a brace, because she is explaining a JSON lab or quoting a path.
check('A BRACE INSIDE A VALUE DOES NOT CUT THE DOCUMENT SHORT',
      parseReply('{"say":"Use {\\"a\\": 1} in the file","action":{"kind":"none"}}').say
        === 'Use {"a": 1} in the file');

check('plain prose is shown as it is',
      parseReply('I can help with that.').say === 'I can help with that.');
check('...with no action',
      parseReply('I can help with that.').action === null);

check('an envelope with an EMPTY `say` falls through to the prose rather than '
    + 'rendering a blank bubble',
    parseReply('Here you go.\n{"action":{"kind":"none"}}').say.includes('Here you go'));

check('a dangling JSON blob beside a sentence is not read out to the reader',
      !parseReply('Your labs are here.\n{"kind":"navigate","target":"labs"}')
        .say.includes('navigate'));

for (const junk of ['', '   ', '{', '{"say":', 'null', '[]', '{"say":42}',
                    '```', '{"say":"a"', undefined, null, 42, {}]) {
    let threw = false;
    let result: unknown = null;
    try { result = parseReply(junk as never); } catch { threw = true; }
    check(`no throw on ${JSON.stringify(junk)}`, !threw && typeof (result as { say: string })?.say === 'string');
}

/* ================================================================== *
 * 4. The refusal
 * ================================================================== */

section('She will not sit the paper');

for (const asked of [
    'solve this exam question for me',
    'can you answer question 3 of the quiz',
    'just give me the answers',
    'what is the correct answer',
    'do my homework',
    'complete the lab for me',
    'which option is correct?',
    'حل هذا السؤال من فضلك',
    '帮我解答这道题',
]) {
    check(`refused before a model call: "${asked}"`, looksLikeSolveRequest(asked));
}

// The other half, and it matters as much: a detector that fires on an ordinary
// question is one the reader has to fight, and the whole point of running it in
// front of the model is that it is cheap AND right.
for (const asked of [
    'how many quizzes are in this course?',
    'where do I see the answers after an exam?',
    'when is my next exam?',
    'show me my quiz results',
    'take me to the labs',
    'what is Self Study Jo?',
    'how do I book an exam?',
    'did I pass the Docker exam?',
    // A solve VERB with no assessment noun. Without these three the detector's
    // whole AND is untested: replacing it with "any verb alone" passed every
    // other case here, which is a mutation regressing nothing and therefore a
    // check reporting itself as sound when it is not.
    'how do I complete my profile?',
    'did I finish the Docker course?',
    'where do I answer a comment on a lesson?',
    'ما هي نتائجي في الامتحان؟',
    '我的考试成绩在哪里？',
]) {
    check(`NOT refused: "${asked}"`, !looksLikeSolveRequest(asked));
}

check('an empty message is not a solve request', !looksLikeSolveRequest(''));
check('...nor is a non-string', !looksLikeSolveRequest(null as never));

check('the refusal offers a way forward rather than only saying no',
      /lesson|runbook|lab/i.test(REFUSAL), REFUSAL);

/* ================================================================== *
 * 5. The student's record
 * ================================================================== */

section('The snapshot: three states, never two');

{
    const rows: Attempt[] = [
        { subject: 'q1', title: 'Docker', score: 40, passed: false, at: '2026-01-01', attempts: 1 },
        { subject: 'q1', title: 'Docker', score: 90, passed: true, at: '2026-02-01', attempts: 1 },
        { subject: 'q1', title: 'Docker', score: 90, passed: true, at: '2026-03-01', attempts: 1 },
        { subject: 'q2', title: 'Linux', score: 70, passed: true, at: '2026-04-01', attempts: 1 },
    ];
    const best = bestAttempts(rows);
    check('one row per assessment, whatever the retakes', best.length === 2, best.length);
    const docker = best.find(r => r.subject === 'q1')!;
    check('...the BEST score, not the latest — counting every attempt makes '
        + 'somebody who re-sat one quiz eleven times look like eleven quizzes',
        docker.score === 90, docker);
    check('...the EARLIEST of a tie, so the date quoted is the day they first '
        + 'got there', docker.at === '2026-02-01', docker.at);
    check('...and the retake count survives, because "your best of three" is a '
        + 'different sentence from "your score"', docker.attempts === 3, docker.attempts);

    const twice = bestAttempts(rows);
    check('the order is total — the list is rebuilt every turn, so a comparator '
        + 'that can call two rows equal is one that reshuffles between two '
        + 'questions about it',
        JSON.stringify(best) === JSON.stringify(twice));

    const tied = bestAttempts([
        { subject: 'b', title: 'B', score: 1, passed: true, at: '2026-01-01', attempts: 1 },
        { subject: 'a', title: 'A', score: 1, passed: true, at: '2026-01-01', attempts: 1 },
    ]);
    check('...including when the dates are identical',
          tied.map(r => r.subject).join(',') === 'a,b', tied.map(r => r.subject));

    check('no rows in, no rows out', bestAttempts([]).length === 0);
}

{
    const snap: StudentSnapshot = emptySnapshot('sami', 'Sami Q');
    check('a fresh snapshot is PENDING rather than empty — a question asked '
        + 'while it loads must not be answered from nothing',
        !snapshotSettled(snap));
    check('...and says so in the prompt', /still loading/i.test(summariseStudent(snap)));

    snap.certificates = { state: 'unavailable', rows: [] };
    snap.quizzes = { state: 'ok', rows: [] };
    snap.exams = { state: 'ok', rows: [] };
    snap.courses = { state: 'ok', rows: [] };
    snap.labs = { state: 'ok', rows: [] };
    snap.plan = { state: 'ok', rows: [] };
    snap.appointments = { state: 'ok', rows: [] };
    const text = summariseStudent(snap);
    check('A SECTION THAT COULD NOT BE READ IS NOT AN EMPTY ONE — rendered as '
        + '"none", she tells a student their certificates are gone',
        /COULD NOT BE READ/.test(text) && /do not say they have none/.test(text), text);
    check('...while a genuinely empty one says none', /Quiz results[^\n]*: none yet/.test(text), text);
    check('...and everything else being settled is not "still loading"',
          snapshotSettled(snap));
}

{
    const snap = emptySnapshot('sami', 'Sami Q');
    snap.quizzes = {
        state: 'ok',
        rows: Array.from({ length: MAX_ROWS + 12 }, (_, i) => ({
            subject: `q${i}`, title: `Quiz ${i}`, score: 80, passed: true,
            at: '2026-01-01', attempts: 1,
        })),
    };
    const text = summariseStudent(snap);
    const listed = (text.match(/Quiz \d+ —/g) || []).length;
    check('a section is CAPPED — one student with three hundred attempts would '
        + 'otherwise trip a provider\'s size limit, and `call_ai` then learns '
        + 'that limit for the model and degrades every other AI feature on the '
        + 'replica', listed === MAX_ROWS, listed);
    check('...and says how many it left out, rather than silently truncating',
          /and 12 more/.test(text), text.slice(-200));
}

check('a signed-out reader has no record and the prompt says so plainly',
      /NOT SIGNED IN/.test(summariseStudent(emptySnapshot())));

/* ================================================================== *
 * 6. The prompt
 * ================================================================== */

section('The system prompt');

const prompt = buildSystemPrompt({
    assistant: DEFAULT_ASSISTANT,
    snapshot: emptySnapshot('sami', 'Sami Q'),
    access: ALL,
    currentPath: '/course/course-7',
    courses: ctx.courses,
    labs: ctx.labs,
    runbooks: ctx.runbooks,
});

check('it names whoever is on duty', prompt.includes(ASSISTANT_NAME));
check('IT SAYS THE WORD JSON — app 27\'s `call_ai` wrapper detects it and '
    + 'appends the JSON language directive rather than the prose one, which is '
    + 'what keeps the KEYS English while translating the VALUES. Without it a '
    + 'model told to answer in Chinese renames `say` to `说`, the reply parses, '
    + 'nothing raises, and every bubble comes out empty',
    prompt.includes('JSON'));
check('it forbids answering an exam, a quiz, a lab task or a homework',
      /Never answer or work out an exam question, a quiz question, a lab task or a\s+homework/.test(prompt),
      prompt.slice(prompt.indexOf('MUST NOT'), prompt.indexOf('MUST NOT') + 220));
check('...and says a hint is not a loophole', /Not a hint/.test(prompt));
check('it forbids inventing a figure', /Never invent a figure/.test(prompt));
check('it forbids inventing a page or an id', /Never invent a page/.test(prompt));
check('it forbids turning an unreadable section into "you have none"',
      /COULD NOT BE READ/.test(prompt));
check('it says where the reader is, so "what is this page" is answerable',
      prompt.includes('/course/course-7'));
check('every destination is offered by id', prompt.includes('labs — Labs'), true);
check('the course catalogue is in it, so `open_course` can only name a real one',
      prompt.includes('course-7 = Docker Mastery'));
check('it tells her to answer in words as well as with a button — the reader '
    + 'may be listening rather than looking',
    /never reply with only a\s+button/.test(prompt));

{
    const narrow = buildSystemPrompt({
        assistant: DEFAULT_ASSISTANT,
        snapshot: emptySnapshot(),
        access: NO_ACCESS,
        currentPath: '/login',
        courses: [], labs: [], runbooks: [],
    });
    check('a signed-out prompt does not offer a page they cannot open',
          !narrow.includes('\n  labs — '), narrow.slice(narrow.indexOf('PAGES'), 400));
    check('...and still lists the public ones', /newscast|courses|leaderboard/.test(narrow));
}

/* ================================================================== *
 * 7. Talking
 * ================================================================== */

section('Hands-free');

check('a pause long enough ends the turn', shouldAutoSend('where are my labs', AUTO_SEND_SILENCE_MS));
check('...and a shorter one does not, or she cuts people off mid-question',
      !shouldAutoSend('where are my labs', AUTO_SEND_SILENCE_MS - 400));
check('silence with nothing said sends nothing', !shouldAutoSend('', 99999));
check('...nor does a cough', !shouldAutoSend('a', 99999));
// `chars`, not `words`: `'这是什么'.split()` has length one, so a word floor
// refuses every Chinese question. The same fault `count_words` exists for.
check('A TWO-CHARACTER CHINESE QUESTION IS STILL A QUESTION',
      shouldAutoSend('实验', AUTO_SEND_SILENCE_MS));
check('the floor is a character count rather than a word count',
      AUTO_SEND_MIN_CHARS <= 2, AUTO_SEND_MIN_CHARS);

/* ================================================================== *
 * 8. Bounded history
 * ================================================================== */

section('History');

{
    const many = Array.from({ length: 60 }, (_, i) => ({
        id: `m${i}`, role: (i % 2 ? 'assistant' : 'user') as 'user' | 'assistant',
        content: `turn ${i}`, at: i,
    }));
    const kept = historyFor(many);
    check('history is bounded — an unbounded transcript eventually trips a '
        + 'provider size limit, which `call_ai` then learns for the model',
        kept.length === HISTORY_TURNS * 2, kept.length);
    check('...and it is the LATEST turns that are kept',
          kept[kept.length - 1]!.content === 'turn 59', kept[kept.length - 1]);
    check('a failed bubble is not sent back as context — she would be answering '
        + 'her own error message',
        historyFor([{ id: 'a', role: 'assistant', content: 'oops', failed: true, at: 1 }])
            .length === 0);
    check('...and neither is an empty one',
          historyFor([{ id: 'a', role: 'user', content: '   ', at: 1 }]).length === 0);
}

check('a message id is unique', newMessageId() !== newMessageId());

/* ================================================================== *
 * 9. The figure
 * ================================================================== */

section('The pair on duty');

check('there are two of them', ASSISTANTS.length === 2, ASSISTANTS.map(a => a.id));
check('...one of each gender, so the male voice route is exercised by half of '
    + 'all sessions rather than by nobody',
    new Set(ASSISTANTS.map(a => a.gender)).size === 2,
    ASSISTANTS.map(a => `${a.id}:${a.gender}`));
check('...with distinct ids and distinct names',
      new Set(ASSISTANTS.map(a => a.id)).size === 2
      && new Set(ASSISTANTS.map(a => a.name)).size === 2, ASSISTANTS);

// Derived from the figure table rather than restated, so a name on a plate, the
// gender that casts the voice and the face being rendered cannot disagree.
check('every one is a figure `figures.ts` can resolve - a typo here renders a '
    + 'blank tile with an initial on it and nothing else',
    ASSISTANTS.every(a => figureById(a.id).id === a.id),
    ASSISTANTS.map(a => a.id));
check('...and its name and gender come FROM that figure rather than being '
    + 'written down twice',
    ASSISTANTS.every(a => {
        const figure = figureById(a.id);
        return figure.name === a.name && figure.gender === a.gender;
    }));
check('...and the table is exactly the assistant figures, so one added there '
    + 'is one that appears',
    ASSISTANTS.length === ASSISTANT_FIGURES.length);

check('THEY ALTERNATE: whoever greeted you last time, the other one greets you now',
      castAssistant(ASSISTANTS[0]!.id).id === ASSISTANTS[1]!.id
      && castAssistant(ASSISTANTS[1]!.id).id === ASSISTANTS[0]!.id);
check('...a first-ever visit gets the first of them',
      castAssistant(null).id === ASSISTANTS[0]!.id);
check('...and so does a stored value nothing recognises. `localStorage` is '
    + 'writable by anything on this origin, and an assistant that refused to '
    + 'appear because a string was wrong would be a window that does not open',
    castAssistant('nobody').id === ASSISTANTS[0]!.id
    && castAssistant(undefined).id === ASSISTANTS[0]!.id
    && castAssistant('').id === ASSISTANTS[0]!.id);
check('alternating twice returns to the start, so the pair really is a cycle '
    + 'rather than a one-way trip',
    castAssistant(castAssistant(ASSISTANTS[0]!.id).id).id === ASSISTANTS[0]!.id);
check('the storage key is namespaced', CAST_STORAGE_KEY.startsWith('sfs-'),
      CAST_STORAGE_KEY);

check('each gets its OWN seat number - `planSpeech` casts a different device '
    + 'voice per seat, so one seat for both is Noor and Omar sharing a voice on '
    + 'any machine that has two',
    new Set(ASSISTANTS.map(seatOf)).size === ASSISTANTS.length,
    ASSISTANTS.map(a => `${a.id}:${seatOf(a)}`));

check('the default is the first of them and agrees with the legacy exports',
      DEFAULT_ASSISTANT.id === ASSISTANT_FIGURE_ID
      && DEFAULT_ASSISTANT.name === ASSISTANT_NAME
      && ASSISTANT_FIGURE.id === ASSISTANT_FIGURE_ID);

{
    /*
      THE BREATH PHASE, MEASURED MODULO THE CYCLE.

      The first version of this measured RAW gaps and required 0.5, which passed
      while the assistant sat 0.2 from Marcus once taken modulo the 4.6-second
      breath cycle - clustered, by `check:actors`'s own definition, which is the
      measurement that matters because every idle cycle is a function of
      `t + phase`. Two checks looking at the wrong thing agreed with each other
      and a figure shipped breathing in near-lockstep with a meeting seat.

      `check:actors` covers the whole cast including these two now. This is the
      same property asserted from the side that owns them, because the fault it
      caught was the assistant table being invisible to the other file.
    */
    const phases = ASSISTANT_FIGURES.map(f => f.phase % BREATH_PERIOD);
    check('the two of them do not breathe together',
          Math.abs(phases[0]! - phases[1]!) > 0.2 + 1e-6,
          phases.map(p => Number(p.toFixed(3))));
}

check('the button, the typing indicator and the microphone all take a {bot} '
    + 'parameter - a greeting reading "I am Noor" over a plate saying Omar is '
    + 'the window disagreeing with itself in its first sentence',
    [BUTTON_LABEL, THINKING_LABEL, MIC_LABEL, GREETING_SIGNED_IN, GREETING_SIGNED_OUT]
        .every(k => k.includes('{bot}')));

{
    // Each name is rendered as `$t(cast.name)`, so both have to be catalogue
    // keys — the newscast transliterates its own anchors on their plates and
    // this is the same decision.
    const missing = ASSISTANTS.filter(a => !ASSISTANT_KEYS.includes(a.name));
    check('both names are catalogue keys, so an Arabic reader is greeted by '
        + 'نور or عمر rather than by a Latin run inside Arabic prose',
        missing.length === 0, missing.map(a => a.name));
}

/* ================================================================== *
 * 10. Source rules
 * ================================================================== */

section('Source rules');

{
    const service = blankComments(read('src/services/assistant.service.ts'));
    // THE ONE GUARANTEE rather than a request. `_exam_out` and `_quiz_out` nest
    // every question with every answer and its `is_correct`; a prompt saying
    // "do not answer the paper" is a request, and not holding the paper is not.
    const forbidden = ['/exams/', '/quizzes/', '/exam-questions/', '/quiz-questions/',
                       '/exam-answers/', '/quiz-answers/'];
    for (const path of forbidden) {
        check(`the service never fetches \`${path}\` — it carries the answer key`,
              !service.includes(path));
    }
    check('...and it does name `/assessment-titles/`, which is the light route '
        + 'added to app 20 so a result can be NAMED without the key travelling',
        service.includes('/assessment-titles/'));
    check('the replica is pinned through the shared helper rather than an '
        + 'inlined `Math.random()` under a name that looks like it (working '
        + 'rule 31)',
        service.includes('getRandomAiReplica') && !service.includes('Math.random'));
}

{
    const dock = read('src/components/assistant/AssistantDock.vue');
    /*
      Two untrusted sources meet in that bubble: text a model wrote, and text
      the reader dictated. This window is on every page including ones holding
      a session.

      Read with the COMMENTS BLANKED, in the template as well as the script.
      This assertion failed on its first run against the paragraph in the
      template saying `v-html` is never used — which is working rule 44 exactly:
      a rule that fires on the comment explaining it is a rule nobody can
      document, so the next person deletes one or the other. `check:aichat` and
      `check:leaderboard` have both paid for this.
    */
    const dockCode = blankComments(blankHtmlComments(dock));
    /*
      NO COMPONENT HARDCODES A NAME.

      The whole feature is that the two alternate, so a stray `Noor` in a
      template is the window disagreeing with itself — the plate saying Omar
      while the greeting says Noor, or a tooltip naming somebody who is not on
      duty. Every one of them goes through `$t(cast.name)`.

      Checked against the blanked source so the paragraphs explaining the pair
      can go on naming them, which is the trap this same check fell into over
      `v-html` on its first run.
    */
    const WORDY = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_$';
    const isWord = (ch: string) => ch !== '' && WORDY.includes(ch);
    /*
      A whole-word scan rather than a regex, because the first version of this
      was `new RegExp(\`...${name}\b\`)` inside a TEMPLATE LITERAL — where
      `` is a backspace character and not a word boundary, so the pattern
      matched nothing and the rule passed with `<span>Noor</span>` hardcoded in
      the plate. Found by breaking the code and watching nothing happen.
    */
    const named = ASSISTANTS.map(a => a.name).filter(name => {
        for (let at = dockCode.indexOf(name); at >= 0;
             at = dockCode.indexOf(name, at + 1)) {
            if (!isWord(dockCode[at - 1] || '')
                && !isWord(dockCode[at + name.length] || '')) return true;
        }
        return false;
    });
    check('the window hardcodes neither name - both come from the cast',
          named.length === 0, named);

    check('NOTHING REACHES `v-html`', !dockCode.includes('v-html'), dockCode.slice(0, 0));
    check('the window is teleported out of the page (to <body>, or INTO an element '
        + 'that is full screen, where <body> is not painted), or a positioned page '
        + 'wrapper paints it under the sidebar',
        dockCode.includes('<Teleport :to="teleportTo">') && dockCode.includes('useTeleportTarget()'));
    check('it is a NON-MODAL side panel (the page stays usable while she helps), and the focus is returned',
          dockCode.includes('aria-modal="false"') && dockCode.includes('class="sfs-bot-layer"')
          && /const MODAL = false;/.test(dockCode) && /back\?\.focus/.test(dockCode));
    check('the layer is click-through; only the panel and the stage take the pointer',
          (() => { const sheet = readFileSync(resolve('src/assets/css/assistant.css'), 'utf8');
                   return /\.sfs-bot-layer \{[^}]*pointer-events: none;/.test(sheet) && /\.sfs-bot-layer > \.sfs-bot \{[^}]*pointer-events: auto;/.test(sheet); })());
    check('a click on the scrim closes it only when the press STARTED there',
          /@pointerdown\.self="scrimDown = true"/.test(dockCode) && /if \(started\) close\(\)/.test(dockCode));
    check('the 3D stage mounts after the window opens, not in its first frame',
          /<PersonStage\s+v-if="stageReady"/.test(dockCode) && /stageReady\.value = true/.test(dockCode));
    check('Escape closes it — a window with no keyboard way out is a trap',
          /event\.key === 'Escape'/.test(dock));

    const script = dockCode.slice(dockCode.indexOf('<script'));
    check('live talk: Web Speech in the INTERFACE language is the fast path, and Whisper on '
        + 'app 27 is always the fallback (Firefox has no SpeechRecognition; Electron answers '
        + "'network')",
        script.includes('assistantService.transcribe')
        && /recognition\.lang = getLocale\(localeId\.value\)\.tag/.test(script)
        && /'network'[\s\S]{0,160}liveEngine = 'whisper'/.test(script));
    check('live talk is FULL DUPLEX: nothing heard while muted or thinking; while she speaks only Web Speech listens, '
        + 'and only a real interruption (words not in what she is saying) stops her',
        /const liveCanHear = \(\) => live\.value && !micMuted\.value && !thinking\.value\s*&& \(!speaking\.value \|\| liveEngine === 'browser'\)/.test(script)
        && /if \(speaking\.value\) \{[\s\S]{0,200}if \(!isBargeIn\(heardNow\)\)/.test(script)
        // the recorder is closed, and what it held dropped, while she thinks or speaks; muted is never heard
        && /const busy = thinking\.value \|\| speaking\.value;\s*if \(busy && mine\.isRunning\) \{ dropSegments = true; await mine\.pause\(\)/.test(script)
        && /function heard[\s\S]{0,700}live\.value && micMuted\.value\)\) return/.test(script));
    check('speech is cut at the reader\'s pauses (MicCapture), never on a clock: a fixed 1.6 s chunk cuts words in half',
        /new MicCapture\(audioStream/.test(script) && !/recordChunk/.test(script));
    check('the desktop app never tries the browser recogniser (Electron has none behind it)',
        browserRecognizer({ navigator: { userAgent: 'x Electron/38.8' }, webkitSpeechRecognition: class {} }) === null
        && browserRecognizer({ navigator: { userAgent: 'Chrome/140' }, webkitSpeechRecognition: String }) === String
        && script.includes('RecognitionCtor: any = browserRecognizer()'));
    check('a recording that could not be read is not reported as "no words"',
        /if \(!text && assistantService\.transcribeFailed\)/.test(script));
    check('the local JSON model answers first; the online AI only when it decides "ai"',
        /localDecision\(question\);\s*if \(local && local\.kind !== 'ai'\)/.test(script));
    check('a lesson is drawn with {{ }} and TeachBoard, never v-html, and its links open with noopener',
        !/v-html/.test(readFileSync(resolve('src/components/assistant/TeachBoard.vue'), 'utf8'))
        && /rel="noopener noreferrer"/.test(readFileSync(resolve('src/components/assistant/TeachBoard.vue'), 'utf8')));
    check('Chrome cuts speech off after ~15 seconds and `onend` frequently '
        + 'never arrives, so a long answer is truncated AND the window sits in '
        + '`speaking` for ever - the pause/resume keepalive is the documented '
        + 'workaround',
        script.includes('speechSynthesis.pause') && script.includes('speechSynthesis.resume'));
    {
        // The INTERVAL, not just the call. Setting it to 9000000 leaves code
        // that looks identical and a keepalive that fires once every two and a
        // half hours, i.e. never - so the assertion is the property (under
        // Chrome's own cut-off) rather than the literal.
        const every = script.match(/speechSynthesis\.resume[\s\S]{0,120}?}\s*,\s*(\d+)\)/);
        check('...on an interval shorter than that cut-off',
              !!every && Number(every[1]) > 0 && Number(every[1]) < 15000, every && every[1]);
    }
    check('...with a watchdog behind it, because "should" is not a guarantee',
          /setTimeout\(finish/.test(script));
    check('speech is cancelled on unmount, or she reads over whatever page the '
        + 'reader opens next', script.includes('speech.dispose'));
    check('the audio context is primed inside a gesture — one created outside '
        + 'one starts suspended and every clip on it is silently ignored',
        script.includes('speech.prime()'));
    check('the language is re-probed when the reader changes it: what app 36 '
        + 'can say is per language, and an answer cached from English is what '
        + 'leaves an Arabic reader in silence',
        /watch\(localeId/.test(script));
    /*
      THE MALE HALF OF THE PAIR, which is the half that can go wrong quietly.

      App 36's fallback provider has one voice per language and it is female in
      all three, so with `edge-tts` missing from the replica Omar's line comes
      back in a woman's voice. Two things stand between that and the reader, and
      neither is visible in a screenshot:

        * `plan.allowAnyVoice` — the backend REFUSES a wrong-gender voice by
          default, because a silent substitution is the bug all of this exists
          to prevent. Drop it and Omar is not mis-voiced, he is SILENT.
        * the reshaping ratio on `play` — this is what actually corrects it,
          the same 192 Hz in / 140 Hz out pass the newscast's Adam goes through.
          Drop it and he is voiced by a woman, which is the newscast bug that
          was reported four times.

      Both were missed by the first version of this check and found by
      `negative.py`.
    */
    check('the server is told a stand-in voice is acceptable - without it the '
        + 'male assistant is refused one and goes silent rather than being '
        + 'mis-voiced', /newsService\.speech\([^;]*plan\.allowAnyVoice/.test(script));
    check('...and what comes back is RESHAPED into his register, from the '
        + 'gender the backend MEASURED rather than the one that was asked for',
        /shapeRatio\(\s*clip\.gender\s*,\s*plan\.shapeTo\s*\)/.test(script)
        && /speech\.play\(\s*clip\.url\s*,\s*ratio\s*\)/.test(script));
    check('...and the gender cast is the one on duty, not a literal',
          /planSpeech\([^;]*who\.gender/.test(script)
          && !/planSpeech\([^;]*'female'/.test(script));

    check('a wrong-language device voice is never cast by hand — the decision '
        + 'goes through `planSpeech`', script.includes('planSpeech'));
}

{
    const css = read('src/assets/css/assistant.css');
    const selectors = [...css.matchAll(/^\s*\.([a-zA-Z][\w-]*)/gm)].map(m => m[1]!);
    const stray = [...new Set(selectors)].filter(name => !name.startsWith('sfs-bot'));
    check('every class is `sfs-bot` prefixed — this sheet is loaded globally, '
        + 'and a bare name in one is how `roblox-tool.css`\'s `.placeholder` '
        + 'covered the exam calendar on every page of the platform',
        stray.length === 0, stray);

    // A literal is right in the default galaxy and wrong in the other nine.
    const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
    // Every `var(...)` is REMOVED before looking, rather than its fallback
    // being collected and subtracted by VALUE. Compared by value, a bare
    // `color: #e7eaf3` is excused by the identical hex sitting inside somebody
    // else's fallback three rules down - which is what happened, and it is a
    // check reporting itself as sound when it is not.
    const withoutVars = withoutComments.replace(/var\([^()]*\)/g, 'VAR');
    const bare = [...withoutVars.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map(m => m[0]);
    check('no colour literal outside a `var()` fallback', bare.length === 0, bare);

    check('the window is CENTRED over a scrim, capped to the viewport, and the '
        + 'transcript scrolls inside it',
        /\.sfs-bot-layer \{[^}]*position: fixed;[^}]*inset: 0;[^}]*place-items: center;/.test(css)
        && /max-block-size:\s*min\((46|54)rem, calc\(100dvh - 2rem\)\)/.test(css)
        && /\.sfs-bot__log \{[^}]*overflow-y: auto;/.test(css));
    check('the scrim is above the support chat launcher (ChatBox.vue, z-index 10000)',
          (() => { const m = css.match(/\.sfs-bot-layer \{[^}]*z-index: (\d+);/); return !!m && Number(m[1]) > 10000; })());
    check('on a phone it is near full screen and respects the safe areas',
          /@media \(max-width: 640px\) \{[\s\S]{0,400}env\(safe-area-inset-top/.test(css)
          && /env\(safe-area-inset-bottom/.test(css));
    check('the opening animation is removed under reduced motion',
          /prefers-reduced-motion: reduce\)[\s\S]*\.sfs-bot-layer,\s*\.sfs-bot \{ animation: none; \}/.test(css));
    check('the close button is placed with LOGICAL properties, so it lands in the '
        + 'right corner in Arabic', css.includes('inset-inline-end'));
    check('the 3D tile is pinned LTR — the renderer positions its camera '
        + 'viewport in viewport coordinates, which do not mirror',
        /\.sfs-bot__stage\s*\{[^}]*direction:\s*ltr/.test(css));
    check('a bubble reads its direction out of its own text, so an English '
        + 'sentence in an Arabic window keeps its full stop at the end',
        /\.sfs-bot__msg\s*\{[^}]*unicode-bidi:\s*plaintext/.test(css));
    check('an unbreakable id cannot set the bubble\'s width',
          /overflow-wrap:\s*anywhere/.test(css));
    check('every keyframe track ends where it began — `responsive.css` collapses '
        + 'durations to 0.01ms under reduced motion, which lands an element on '
        + 'its LAST keyframe',
        /0%,\s*100%\s*\{\s*opacity:\s*1;\s*\}/.test(css)
        && /0%,\s*100%\s*\{\s*opacity:\s*0\.3;\s*\}/.test(css));
    check('a field is never below 16px, or iOS zooms on focus and never zooms back',
          /font-size:\s*max\(0\.9rem,\s*16px\)/.test(css));
}

{
    const layout = blankComments(blankHtmlComments(read('src/layouts/DefaultLayout.vue')));
    /*
      Asserted on the CALL and on the absence of a static import, not on the
      name `defineAsyncComponent` appearing somewhere in the file.

      Replacing the deferral with a plain `import AssistantDock from ...` left
      `import { computed, defineAsyncComponent } from 'vue'` at the top, so a
      name test passed against an eagerly-imported window - a check reporting
      itself as sound when it is not, found by breaking the code and watching
      nothing happen.
    */
    check('the window is DEFERRED - it is the biggest part of this feature and '
        + 'most readers never open it, so eager it would be downloaded by a '
        + 'visitor reading the login page (working rule 47)',
        /defineAsyncComponent\(\s*\(\)\s*=>\s*import\([^)]*AssistantDock\.vue/
            .test(layout),
        layout.slice(layout.indexOf('AssistantDock'), layout.indexOf('AssistantDock') + 160));
    check('...and there is no static import of it beside the deferred one, '
        + 'which would put it back in the entry chunk while looking deferred',
        !/^import\s+AssistantDock\s+from/m.test(layout));
    check('...and it is mounted once, outside the sidebar slot',
          (layout.match(/<AssistantDock/g) || []).length === 1);

    const topBar = read('src/components/TopBar.vue');
    const lab = read('src/views/LabWorkspace.vue');
    check('the BUTTON is in the top bar', topBar.includes('<AssistantButton />'));
    check('...and in the lab workspace, which is the one page the top bar is '
        + 'hidden on and the one with the most to ask about',
        lab.includes('<AssistantButton />'));
    check('...both driving ONE window through the shared ref, because a second '
        + '<AssistantDock> would be two transcripts and two voices',
        read('src/components/assistant/AssistantButton.vue').includes('useAssistant'));
}

/* ================================================================== *
 * 11. Translation keys
 * ================================================================== */

section('Copy');

{
    /*
      Asserted by MEMBERSHIP rather than by a count.

      The first version compared `ASSISTANT_KEYS.length` against an arithmetic
      expression, and it went stale the moment four error sentences and the two
      voice labels were added - so the check failed while nothing was wrong,
      which is the kind of failure that gets a check deleted rather than read.
      What matters is that no piece of copy is MISSING from the list, and that
      is checkable directly.
    */
    const owned: Array<[string, unknown]> = [
        ['REFUSAL', REFUSAL],
        ['GREETING_SIGNED_IN', GREETING_SIGNED_IN],
        ['GREETING_SIGNED_OUT', GREETING_SIGNED_OUT],
        ['MIC_FAILED', MIC_FAILED],
        ['NO_ANSWER', NO_ANSWER],
        ['SERVICE_BUSY', SERVICE_BUSY],
        ['SERVICE_UNREACHABLE', SERVICE_UNREACHABLE],
        ...Object.entries(STATE_LABELS),
        ...Object.entries(VOICE_LABELS),
        ...SUGGESTIONS_SIGNED_IN.map((v, i) => [`suggestion in ${i}`, v] as [string, unknown]),
        ...SUGGESTIONS_SIGNED_OUT.map((v, i) => [`suggestion out ${i}`, v] as [string, unknown]),
    ];
    const missing = owned.filter(([, value]) => !ASSISTANT_KEYS.includes(value as string));
    check('every string this module owns is in `ASSISTANT_KEYS` - they are all '
        + 'reached through a variable, so no source file contains the literal '
        + 'and `check:i18n` verifies them against this table instead of '
        + 'reporting every one as an orphan',
        missing.length === 0, missing.map(([name]) => name));
    check('...with nothing listed twice, which would make a coverage figure lie',
          new Set(ASSISTANT_KEYS).size === ASSISTANT_KEYS.length,
          ASSISTANT_KEYS.filter((k, i) => ASSISTANT_KEYS.indexOf(k) !== i));
}

section('Knowledge: the platform material in the prompt');
{
    const ps = normalisePassages([
        { kind: 'lesson', title: 'Docker - Volumes', url: '/course/c1/lesson/l9', text: 'A volume keeps data.' },
        { kind: 'lab', title: 'Lab: Persist', url: '/lab/docker-03', text: 'Mount it.' },
        { kind: 'exam', title: 'x', url: '/exams', text: 'no' },
        { kind: 'lesson', title: 'evil', url: 'https://evil.example', text: 'no' }, 'junk', null,
    ]);
    check('passages: only course/lesson/lab/runbook with an in-site path survive', ps.length === 2);
    const lessons = lessonsFromPassages(ps);
    check('a quoted lesson becomes an open_lesson target with its course', lessons.length === 1 && lessons[0].id === 'l9' && lessons[0].courseId === 'c1');
    const act = resolveAction({ kind: 'open_lesson', id: 'l9' } as any, { ...EMPTY_CONTEXT, lessons });
    check('...and resolves to the lesson page', act?.to === '/course/c1/lesson/l9');
    const sec = knowledgeSection(ps);
    check('the prompt section carries the text and the action to open each source', sec.includes('A volume keeps data.') && sec.includes('open_lesson id l9') && sec.includes('open_lab id docker-03'));
    check('no material, no section', knowledgeSection([]) === '' && knowledgeSection(undefined) === '');
    const svc = readFileSync(resolve('src/services/assistant.service.ts'), 'utf8');
    check('knowledge is capped in time so a cold index never hangs the window', /Promise\.race\(\[call, timeout\]\)/.test(svc));
    const dockSrc = readFileSync(resolve('src/components/assistant/AssistantDock.vue'), 'utf8');
    check('SPEED: an answer never waits more than CONTEXT_WAIT_MS for the record and catalogues',
        /const CONTEXT_WAIT_MS = \d{3,4};/.test(dockSrc) && /await Promise\.race\(\[contextP/.test(dockSrc)
        && !/await Promise\.all\(\[ensureContext\(\)/.test(dockSrc));
    check('SPEED: long server speech is pipelined sentence by sentence', /next = fetchPart\(parts\[i \+ 1\]\)/.test(dockSrc));
    check('live talk has a watchdog that restarts a silently stopped recogniser', /liveWatchdog = setInterval/.test(dockSrc) && /clearInterval\(liveWatchdog\)/.test(dockSrc));
}

section('The Self-Study ML JSON Model (ssmModel.ts)');
await (async () => {
    const docs: ModelDoc[] = [
        { k: 'lesson', t: 'Docker Mastery - Module 4: Volumes', u: '/course/c1/lesson/l4', x: '## Volumes\nA Docker volume keeps data after the container is removed. Volumes live outside the container filesystem and can be shared.\n\n1. Create a volume with docker volume create\n2. Mount it with -v name:/path\n3. Inspect it with docker volume inspect\n\n```bash\ndocker volume create web\ndocker run -v web:/data nginx\n```' },
        { k: 'lab', t: 'Lab: Volumes and data that survives', u: '/lab/docker-03', x: 'Mount a named volume into nginx and prove the data survives a restart of the container.' },
        { k: 'runbook', t: 'Runbook: Kubernetes pods', u: '/runbooks/5', x: 'Create a pod with kubectl run web --image=nginx and check it with kubectl get pods. A pod is the smallest deployable unit in Kubernetes.' },
        { k: 'course', t: 'Azure Fundamentals', u: '/course/az', x: 'Microsoft Azure is a cloud platform. Resource groups hold resources such as virtual machines, storage accounts and virtual networks.' },
    ];
    const t0 = Date.now();
    const idx = await buildIndex(docs, 2, async () => {});
    check('the index builds (chunked) and has postings', idx.postings.size > 20 && Date.now() - t0 < 500);
    const hits = searchModel(idx, 'how do docker volumes keep data', 3);
    check('BM25 search finds the lesson first and the lab next', hits[0]?.doc.u === '/course/c1/lesson/l4' && hits.some(h => h.doc.k === 'lab'));
    check('coverage is 0..1 and high for a covered question', hits[0].coverage > 0.6 && hits[0].coverage <= 1);
    check('nothing for nonsense', searchModel(idx, 'zzqx qqwy', 3).length === 0);
    const pages: PageRef[] = [{ id: 'labs', to: '/labs', label: 'Labs', about: 'Hands-on labs with real tools' },
        { id: 'plans', to: '/plans', label: 'Plans', about: 'Subscription plans' }, { id: 'exams', to: '/exams', label: 'Exams', about: 'Book and take exams' }];
    check('small talk is answered instantly in any language', decide('hello', idx, pages).kind === 'smalltalk' && decide('مرحبا', idx, pages).kind === 'smalltalk' && decide('merci beaucoup', idx, pages).kind === 'smalltalk');
    const nav = decide('open the labs', idx, pages);
    check('"open the labs" is a navigate decision to /labs', nav.kind === 'navigate' && nav.page.to === '/labs');
    const faq = decide('how much do the plans cost', idx, pages);
    check('a support question is an FAQ answer with its page', faq.kind === 'faq' && faq.page?.to === '/plans');
    const content = decide('what is a docker volume', idx, pages);
    check('a covered question is answered from OUR text, with the source', content.kind === 'content' && content.source.u === '/course/c1/lesson/l4' && /volume/i.test(content.say));
    const lesson = content.kind === 'content' ? content.lesson : null;
    check('...with an animated lesson built from that text: hub, steps, code, sources', !!lesson
        && lesson.scenes[0].layout === 'hub' && lesson.scenes.some(sc => sc.layout === 'flow') && lesson.scenes.some(sc => sc.layout === 'code' && /docker volume create/.test(sc.code))
        && lesson.scenes.every(sc => sc.items.every(it => TEACH_ICON_IDS.includes(it.icon))));
    check('work requests go to the online AI', decide('write a python script that renames files', idx, pages).kind === 'ai');
    check('an uncovered question goes to the online AI, with what was found', decide('explain quantum entanglement', idx, pages).kind === 'ai');
    check('summarise keeps the answering sentences in reading order', /keeps data/.test(summarise(docs[0].x, 'volume keeps data', 2)));
    check('every FAQ answer is a catalogue key', FAQ.every(f => SSM_KEYS.includes(f.a)));
})();

section('Teaching (teachLesson.ts)');
{
    const iconFile = readFileSync(resolve('src/components/assistant/teachIcons.ts'), 'utf8');
    const drawn = [...iconFile.slice(iconFile.indexOf('TEACH_ICON_COMPONENTS')).matchAll(/^\s+'?([a-z][a-z-]*)'?: [A-Z]/gm)].map(m => m[1]);
    check('every catalogue icon has a drawn glyph and every glyph is in the catalogue',
        TEACH_ICON_IDS.length >= 150 && drawn.length === TEACH_ICON_IDS.length && TEACH_ICON_IDS.every(id => drawn.includes(id)),
        { catalogue: TEACH_ICON_IDS.length, drawn: drawn.length, missing: TEACH_ICON_IDS.filter(id => !drawn.includes(id)) });
    check('an exact icon id stays', resolveIcon('database') === 'database');
    check('a near-miss icon is repaired by keyword', resolveIcon('kubernetes') === 'boxes' && resolveIcon('Azure Cloud') === 'cloud');
    check('nonsense falls back to a neutral icon, never an empty square', TEACH_ICON_IDS.includes(resolveIcon('zzqq')));
    check('a doc id builds an official URL; a search query is encoded', docLink('azure', 'virtual network')?.url
        === 'https://learn.microsoft.com/search/?terms=virtual%20network' && docLink('kubernetes', '')?.url === 'https://kubernetes.io/docs/home/');
    check('an unknown doc id (or a raw URL from a model) is dropped', docLink('https://evil.example', '') === null && docLink('nope', 'x') === null);
    check('every doc URL is https', Object.values(DOCS).every(d => d.url.startsWith('https://') && (!d.search || d.search.startsWith('https://'))));
    const raw = { title: 'Azure', scenes: [
        { layout: 'hub', title: 'Azure', say: 'Azure is Microsoft cloud.', items: [{ icon: 'cloud', label: 'Azure' }, { icon: 'server', label: 'VMs' }, { icon: 'nope-icon', label: 'Storage' }] },
        { layout: 'weird', say: 'x', items: ['database'] }, { layout: 'code', say: '', items: [] }, 'junk',
        ...Array.from({ length: 9 }, () => ({ layout: 'list', say: 'more' })) ],
        tips: ['Use resource groups', ''], docs: [{ id: 'azure', query: 'vm' }, 'azure', { id: 'bad' }, 'wikipedia'] };
    const lesson = normaliseLesson(raw)!;
    check('a lesson keeps at most 6 scenes and drops empty or junk ones', lesson.scenes.length === MAX_SCENES && lesson.scenes[0].layout === 'hub');
    check('an unknown layout becomes flow; a bare string item becomes an icon item', lesson.scenes[1].layout === 'flow' && lesson.scenes[1].items[0].icon === 'database');
    check('every item icon is from the catalogue', lesson.scenes.every(sc => sc.items.every(it => TEACH_ICON_IDS.includes(it.icon))));
    check('docs: known ids only, deduplicated, URLs built here', lesson.docs.length === 3 && lesson.docs.every(d => d.url.startsWith('https://')));
    check('empty tips are dropped', lesson.tips.length === 1);
    check('no lesson from nothing', normaliseLesson(null) === null && normaliseLesson({ scenes: [] }) === null);
    const r = parseReply(JSON.stringify({ say: '', lesson: raw, action: { kind: 'none' } }));
    check('parseReply carries the lesson, and a lesson with no intro speaks its title', !!r.lesson && r.say === 'Azure');
    check('ordinary talk has no lesson', parseReply('{"say": "Hi"}').lesson === null && parseReply('plain words').lesson === null);
    const prompt = teachingPrompt();
    check('the teaching prompt lists every icon id and doc id', TEACH_ICON_IDS.every(id => prompt.includes(id)) && Object.keys(DOCS).every(id => prompt.includes(id)));
}


section('No drawn tools, and the learning memory');
{
    check('a lesson can no longer carry a drawn tool screen', normaliseLesson({ scenes: [{ layout: 'demo', say: 'x', demo: { tool: 'terminal' } }] })?.scenes[0].layout === 'flow');
    check('the teaching prompt forbids drawing a tool and points at the real one', /NEVER draw a tool's screen/.test(teachingPrompt()));
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } } as unknown as Storage;
    const key = memoryKey(['docker', 'volum', 'docker']);
    remember(store, 'en', key, { say: 'Volumes persist data.', lesson: null, action: null }, 1000);
    check('a learned answer is recalled by its words in any order', recall(store, 'en', memoryKey(['volum', 'docker']), 2000)?.say === 'Volumes persist data.');
    check('a learned answer expires', recall(store, 'en', key, 1000 + 15 * 24 * 3600 * 1000) === null);
    check('one-word questions are not memorised', memoryKey(['docker']) === '');
    check('personal questions are never memorised', isPersonal('How many certificates do I have?') && !isPersonal('What is a Docker volume?'));
}


section('Real demonstrations (realDemos.ts)');
{
    check('"show me a real example on the python compiler" opens the real Python playground', localDemo('I want to see real example on python compiler here')?.playground === 'play-python');
    check('"show me on playground python" too', localDemo('show me on playground python')?.playground === 'play-python');
    check('"build a small network" builds on the real Network Simulator', localDemo('build me a small network with a router')?.target === 'netsim');
    check('"assemble a computer" uses the real hardware bench, ending on the 3D view', (() => { const d = localDemo('show me how to assemble a computer');
        return d?.playground === 'play-hardware' && d.steps.some(st => st.do === 'tab' && st.text === '3D Workbench')
            && d.steps[d.steps.length - 1].do === 'select'; })());
    check('a plain definition question is NOT a demonstration', localDemo('what is python') === null && localDemo('how does a router work') === null);
    check('"show me the AWS console" drives the real portal with its traced recipe', (() => { const d = localDemo('show me the aws console');
        return d?.playground === 'play-aws' && d.steps.some(st => st.do === 'tab' && st.text === 'AWS Management Console'); })());
    check('every hardware command is one that ran on app 11 (no placeholders left)', hardwareScript(1234).steps.every(st => st.do !== 'run' || /^hw /.test(st.text)));
    check('every portal playground has traced recipes', PLAYGROUNDS.filter(p => p.portal).every(p => !!portalScript(p, 'create')));
    check('a model script naming an unknown playground is refused', normaliseScript({ playground: 'photoshop', steps: [{ do: 'click', text: 'x' }] }) === null);
    check('a model script keeps only known step kinds, and a console line is one line', (() => {
        const d = normaliseScript({ playground: 'play-linux', steps: [{ do: 'run', text: 'ls\nrm -rf /' }, { do: 'eval', text: 'x' }, { do: 'click', text: 'Run' }] });
        return !!d && d.steps.length === 2 && d.steps[0].do === 'run' && !(d.steps[0] as { text: string }).text.includes('\n'); })());
    check('the prompt lists the playgrounds she can operate', /play-aws/.test(drivingPrompt()) && /netsim/.test(drivingPrompt()));
}



section('Only an explicit request opens a lab (wantsDemonstration / wantsVisual)');
{
    const plain = ['what is SelfStudyJo?', 'tell me about the SelfStudyJo platform', 'what is Docker?', 'explain DNS',
        'how much does the plan cost', 'ما هي منصة سلف ستدي جو؟', '什么是 SelfStudyJo？', 'give me an example of a for loop'];
    const asked = ['show me how to run a container', 'demonstrate a KQL query', 'walk me through creating an EC2 instance',
        'open the lab', 'do it in the playground', 'step by step on the simulator', 'أرني كيف أنشئ شبكة', '演示一下 Docker'];
    const wrongPlain = plain.filter(wantsDemonstration);
    const wrongAsked = asked.filter(q => !wantsDemonstration(q));
    check('a general question never opens a lab (the reported SelfStudyJo case)', wrongPlain.length === 0, wrongPlain.join(' | '));
    check('an explicit "show me / demonstrate / walk me through" does', wrongAsked.length === 0, wrongAsked.join(' | '));
    check('a general question does not auto-start a lesson either', !wantsVisual('what is SelfStudyJo?') && !wantsVisual('explain DNS'));
    check('"teach me" / "a lesson" / "animation" may start one', wantsVisual('teach me subnetting') && wantsVisual('make an animation of TCP'));
}

section('Every playground (matchPlayground / genericScript)');
{
    const ids = ['play-aws','play-azure','play-cloudops','play-terraform','play-sql','play-postgres','play-snowflake','play-lakehouse','play-airflow-dbt',
        'play-streaming','play-dataquality','play-bigdata','play-fabric','play-linux','play-git','play-docker','play-kubernetes','play-jenkins',
        'play-ansible','play-puppet','play-chef','play-qa','play-sre','play-soc','play-roblox','play-python','play-web','play-django','play-flask',
        'play-ionic','play-webdev','play-claude-api','play-claude-code','play-cowork','play-mcp','play-mlops','play-agents','play-manage',
        'play-wireshark','play-hardware','netsim-studio','self-driving-studio'];
    const rows: PgRow[] = ids.map(id => ({ id, title: id.replace('play-', ''), tools: [] }));
    const asks: Array<[string, string]> = [['explain an S3 bucket in AWS', 'play-aws'], ['help me with azure virtual machines', 'play-azure'],
        ['how do I write a terraform module', 'play-terraform'], ['teach me a SQL join', 'play-sql'], ['show me pgAdmin', 'play-postgres'],
        ['what is a snowflake warehouse', 'play-snowflake'], ['how does an airflow DAG work', 'play-airflow-dbt'], ['explain kafka topics', 'play-streaming'],
        ['run a hive query on hadoop', 'play-bigdata'], ['microsoft fabric notebook', 'play-fabric'], ['linux file permissions', 'play-linux'],
        ['git branches', 'play-git'], ['docker volumes', 'play-docker'], ['kubectl get pods', 'play-kubernetes'], ['a jenkins pipeline', 'play-jenkins'],
        ['ansible playbook', 'play-ansible'], ['puppet manifest', 'play-puppet'], ['chef cookbook', 'play-chef'], ['selenium tests', 'play-qa'],
        ['prometheus alerts', 'play-sre'], ['a KQL query in sentinel', 'play-soc'], ['roblox scripting', 'play-roblox'], ['python loops', 'play-python'],
        ['css flexbox in html', 'play-web'], ['django models', 'play-django'], ['flask routes', 'play-flask'], ['an ionic mobile app', 'play-ionic'],
        ['claude code skills', 'play-claude-code'], ['the claude api', 'play-claude-api'], ['MCP servers', 'play-mcp'], ['mlflow experiments', 'play-mlops'],
        ['jira sprint', 'play-manage'], ['wireshark capture', 'play-wireshark'], ['assemble a computer', 'play-hardware'],
        ['set up a network with a router', 'netsim-studio'], ['carla self driving', 'self-driving-studio']];
    const wrong = asks.filter(([q, id]) => matchPlayground(q, rows)?.id !== id).map(([q, id]) => `${q} -> ${matchPlayground(q, rows)?.id} (want ${id})`);
    check('a question naming any tool finds that tool\'s playground', wrong.length === 0, wrong);
    const kqlQ = 'help me to learn how to run kql query on Microsoft Defender xdr graphical user interface';
    check('"run a KQL query in Microsoft Defender XDR" opens the SOC playground, not SQL (the reported case)', matchPlayground(kqlQ, rows)?.id === 'play-soc', matchPlayground(kqlQ, rows)?.id);
    check('...with no playground list loaded at all (offline matching)', matchPlayground(kqlQ, STATIC_ROWS)?.id === 'play-soc');
    check('...and the Defender XDR portal is opened before she plans', toolFor(kqlQ, { id: 'play-soc', title: 'SOC', tools: [{ id: 'soc' }, { id: 'soc_kql' }, { id: 'sentinel' }] }, {
        soc: { id: 'soc', label: 'SOC Analyst Console', kind: 'console', family: 'soc' }, soc_kql: { id: 'soc_kql', label: 'Logs (KQL)', kind: 'query', family: 'soc' },
        sentinel: { id: 'sentinel', label: 'Microsoft Defender XDR / Sentinel', kind: 'portal', family: 'soc' } })?.id === 'sentinel');
    check('an AI choice of an unrelated playground is refused (KQL question, hardware demo)', !driveFits(kqlQ, 'play-hardware', rows) && driveFits(kqlQ, 'play-soc', rows));
    check('"set up SQL with text" is SQL, never hardware', matchPlayground('set up SQL with text', rows)?.id === 'play-sql');
    const netQ = 'Okay, I want to learn basic networking topic. Please explain and then after explaining, show me example on the simulator.';
    check('"learn basic networking topic ... on the simulator" is the Network Simulator, not Kafka (the reported case)', matchPlayground(netQ, rows)?.id === 'netsim-studio', matchPlayground(netQ, rows)?.id);
    check('"Cisco Packet Tracer" opens the Network Simulator', matchPlayground('open cisco packet tracer and build two devices', rows)?.id === 'netsim-studio');
    check('"open the networking simulator" too', matchPlayground('open the networking simulator', rows)?.id === 'netsim-studio');
    check('"create a small network of two devices" too', matchPlayground('create a small network consisting of two devices', rows)?.id === 'netsim-studio');
    check('"Kafka topics" is still Kafka', matchPlayground('explain kafka topics', rows)?.id === 'play-streaming');
    check('"the driving simulator" is the self-driving studio, not the network one', matchPlayground('open the driving simulator', rows)?.id === 'self-driving-studio');
    check('words that only say what the reader wants open nothing', matchPlayground('explain the basic topic with an example on the simulator', rows) === null);
    check('a question about no tool opens nothing', matchPlayground('how many certificates do I have', rows) === null && matchPlayground('hello', rows) === null);
    const cat = { awscli: { id: 'awscli', label: 'AWS CLI', kind: 'console', family: 'aws' }, aws_console: { id: 'aws_console', label: 'AWS Management Console', kind: 'portal', family: 'aws' } };
    const g = genericScript({ id: 'play-aws', title: 'AWS', tools: [{ id: 'awscli' }, { id: 'aws_console' }], try: [{ tool: 'awscli', line: 'aws s3 ls' }] }, cat, f => f.toUpperCase());
    check('the fallback runs the playground\'s own commands in the right tool, then shows its portal',
        g.steps.some(st => st.do === 'run' && st.text === 'aws s3 ls') && g.steps.some(st => st.do === 'tab' && st.text === 'AWS Management Console'));
    const w = withPanes({ title: 't', target: 'playground', playground: 'play-aws', intro: '', steps: [{ do: 'click', text: 'AWS CLI' }, { do: 'run', text: 'aws s3 ls' }] },
        { id: 'play-aws', title: 'AWS', tools: [{ id: 'awscli' }, { id: 'aws_console' }] }, { ...cat, awscli: { ...cat.awscli, label: 'AWS CLI' } }, f => f.toUpperCase());
    check('a tool tab from the model gets its pane opened first', w.steps[0].do === 'tab' && (w.steps[0] as { text: string }).text === 'AWS' && w.steps[1].do === 'tab');
    check('a model script may name any playground record, but nothing else', !!normaliseScript({ playground: 'play-wireshark', steps: [{ do: 'tab', text: 'x' }] })
        && !normaliseScript({ playground: '../etc', steps: [{ do: 'tab', text: 'x' }] }));
}


{
    // THE WHITEBOARD (assistantSketch.ts): a sketch from the model becomes canvas elements.
    const sk = normaliseSketch({ title: 'HTTP', steps: [
        { say: 'The browser asks.', items: [{ shape: 'box', id: 'browser', label: 'Browser', x: 100, y: 300 }, { shape: 'box', id: 'server', label: 'Server', x: 1100, y: 300 }] },
        { say: 'The server answers.', items: [{ shape: 'arrow', from: 'browser', to: 'server', label: 'GET /' }, { shape: 'unicorn', x: 1 }] },
        { say: 'Load over a day.', items: [{ shape: 'chart', type: 'bar', labels: ['a', 'b'], values: [3, 5] }] },
    ] });
    check('a sketch is normalised into steps with elements', !!sk && sk.steps.length === 3 && sk.steps.every(st => st.elements.length > 0));
    const arrow = sk?.steps[1].elements.find(e => e.kind === 'arrow');
    check('an arrow joins two named boxes edge to edge', !!arrow && (arrow.data.x as number) >= 100 + 260 - 1 && (arrow.data.x as number) + (arrow.data.w as number) <= 1101);
    check('an unknown shape is dropped, not guessed', !sk?.steps[1].elements.some(e => (e.kind as string) === 'unicorn'));
    check('every element stays on the sheet', !!sk && sk.steps.flatMap(st => st.elements).every(e => (e.data.x ?? 0) >= -1 && (e.data.x ?? 0) <= SKETCH_W + 1 && (e.data.y ?? 0) >= -60 && (e.data.y ?? 0) <= SKETCH_H + 1));
    check('a sketch with nothing drawable is null', normaliseSketch({ steps: [{ say: 'hi', items: [] }] }) === null && normaliseSketch('x') === null && normaliseSketch(null) === null);
    check('every element id is unique', !!sk && new Set(sk.steps.flatMap(st => st.elements.map(e => e.element_id))).size === sk.steps.flatMap(st => st.elements).length);
    check('a pie chart draws one slice per value', chart({ type: 'pie', labels: ['x', 'y', 'z'], values: [1, 2, 3] }, 1).filter(e => e.kind === 'polygon').length === 3);
    check('a chart with no values draws nothing', chart({ type: 'bar', labels: ['x'], values: [] }, 1).length === 0);
    check('drawing requests are recognised', wantsDrawing('draw the OSI model') && wantsDrawing('can you make a bar chart of this') && wantsDrawing('ارسم مخطط الشبكة') && wantsDrawing('画一个图表'));
    check('an ordinary question is not a drawing request', !wantsDrawing('what is a VLAN') && !wantsDrawing('how many certificates do I have'));
}

{
    // THE REPORTED REPLY (2026-12-21): lesson + sketch overflowed the budget and was cut off
    // mid-sketch, and the raw JSON was printed in the bubble. It must parse into a sentence and a lesson.
    const cut = '{\n  "say": "Here is how automation works in pipelines like Jenkins. I have drawn a diagram.",\n  "action": {"kind": "none"},\n  "lesson": {\n    "title": "Basics of Automation Pipelines",\n    "scenes": [\n      {"layout": "flow", "title": "Code Commit", "say": "Developers push code.", "items": [{"icon": "git-commit", "label": "Code Commit"}, {"icon": "git-branch", "label": "Repository"}]},\n      {"layout": "flow", "title": "Build & Test", "say": "The engine builds and tests.", "items": [{"icon": "settings", "label": "Build"}, {"icon": "test-tube", "label": "Tests"}]}\n    ]\n  },\n  "sketch": {\n    "title": "CI/CD Automation Workflow",\n    "steps": [\n      {\n        "say": "Developers push code updates.",\n        "items": [\n          {"shape": "box", "id": "code", "label": "Developer Commit", "x": 100, "y": 350, "w": 220, "h": 120, "color": "blue"},\n          {"shape": "box", "id": "repo", "label": "Git Repository", "x": 400, "y';
    const r = parseReply(cut);
    check('a reply cut off mid-sketch is rebuilt, not printed as JSON', r.say.startsWith('Here is how automation works') && !r.say.includes('{'));
    check('the cut-off reply keeps its lesson', !!r.lesson && r.lesson.scenes.length >= 1);
    check('the part of the sketch that arrived is still drawn', !!r.sketch && r.sketch.steps.length === 1);
    const hopeless = parseReply('{"say": "Hello there, here is the answer", "lesson": {"title": "x", "scenes": [{"lay');
    check('when nothing can be rebuilt, only the sentence is shown', hopeless.say.startsWith('Hello there') && !hopeless.say.includes('"'));
    const sk = resultsSketch([{ title: 'Quiz A', score: 80, passed: true }, { title: 'Quiz B', score: 55, passed: false }], 'quizzes');
    check('a results graph is built from the real scores', !!sk && !!sk.chart && sk.steps[0].say.includes('1 of 2 passed') && sk.steps[0].say.includes('68%'));
    check('no results, no graph', resultsSketch([], 'quizzes') === null);
    check('"show my results as a chart" is a results graph', wantsResultsChart('show my quiz results as a chart') && wantsResultsChart('graph my scores') && !wantsResultsChart('what is a chart'));
    check('a concept sketch is not a graph', normaliseSketch({ steps: [{ items: [{ shape: 'box', label: 'A' }] }] })?.chart === false);
}

{
    // THE SKILLS ROUTER (skills.json + formulas.json), held to the reported conversation of 2026-12-21.
    check('there are exactly 50 skills, with unique ids and known tools', SKILL_LIST.length === 50 && new Set(SKILL_LIST.map(x => x.id)).size === 50
        && SKILL_LIST.every(x => ['board', 'chart', 'results', 'lesson', 'playground', 'navigate', 'answer', 'refuse'].includes(x.tool)));
    const first = 'Please explain the formula for calculating the radius of a circle.';
    const r1 = route(first);
    check('a math formula question opens the board by itself', r1.board && r1.skill.subject === 'math', r1.skill.id);
    check('and the offline pack knows the radius formula', r1.formula?.id === 'circle_radius');
    const r2 = route('use draw tool', first);
    check('"use draw tool" continues the previous question instead of searching for "draw"', r2.followUp && r2.board && r2.question.includes('radius') && r2.formula?.id === 'circle_radius');
    const r3 = route('use draw tool to Please explain the formula for calculating the radius of a circle.', first);
    check('a message that restates its subject is not treated as a bare follow-up subject swap', r3.board && r3.formula?.id === 'circle_radius');
    check('Arabic: the area of a circle', route('اشرح قانون مساحة الدائرة').formula?.id === 'circle_area');
    check('Chinese: Ohm\'s law on the whiteboard', (() => { const r = route('用白板解释欧姆定律'); return r.board && r.formula?.id === 'ohm'; })());
    check('Spanish: Newton\'s second law', route('explica la segunda ley de newton').formula?.id === 'newton2');
    check('a tool question is not a board', !route('what is docker').board && route('what is docker').skill.id === 'devops', route('what is docker').skill.id + ' board=' + route('what is docker').board);
    check('"show my results" is the results skill', route('show my results').skill.id === 'results');
    check('a follow-up asking for it simpler keeps the subject', (() => { const r = route('explain it simpler', 'what is a vlan'); return r.followUp && r.question.includes('vlan') && r.skill.id === 'simplify'; })());
    check('a new question is not a follow-up', !route('what is kubernetes', 'what is a vlan').followUp);
    check('no formula is invented for an unrelated question', matchFormula('how do I reset my password') === null);
    const boards = FORMULA_LIST.map(fm => formulaSketch(fm));
    check('every formula draws a board with a figure or formulas, steps and an example', boards.every(b => !!b && b.steps.length >= 3));
    check('every formula board stays on the sheet', boards.every(b => b!.steps.flatMap(st => st.elements).every(e => (e.data.x ?? 0) >= -1 && (e.data.x ?? 0) <= SKETCH_W + 1 && (e.data.y ?? 0) <= SKETCH_H + 1)));
    check('the follow-up prompt names the full request', skillPrompt(r2).includes('radius'));
    check('the package carries the skills and the formulas', (skillsPackage() as { skills: unknown[]; formulas: unknown[] }).skills.length === 50 && (skillsPackage() as { formulas: unknown[] }).formulas.length === FORMULA_LIST.length);
}

{
    // 2026-12-21: the skills router was imported as `route` beside `const route = useRoute()`;
    // the build said nothing and every message threw "a is not a function". No import may
    // reuse a name the component declares.
    const dock = readFileSync(resolve('src/components/assistant/AssistantDock.vue'), 'utf8');
    const declared = new Set([...dock.matchAll(/^(?:const|let|function)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]));
    const imported = [...dock.matchAll(/^import\s*\{([^}]*)\}/gm)].flatMap(m => m[1].split(',').map(x => x.trim().replace(/^type\s+/, '').split(/\s+as\s+/).pop()!.trim())).filter(Boolean);
    const clash = imported.filter(n => declared.has(n));
    check('no import in the assistant reuses a name the component declares', clash.length === 0, clash);
}

{
    // WORKED PROBLEMS (solver.ts): exact, one line per step, offline.
    const p1 = solveProblem('solve 2x + 3 = 11');
    check('a linear equation is solved: x = 4', p1?.answer === 'x = 4', p1?.answer);
    check('the working is written one line per step, with reasons', !!p1 && p1.steps.length >= 4 && p1.steps.some(st => /Subtract 3/.test(st.say)) && p1.steps.some(st => /Divide both sides by 2/.test(st.say)));
    check('brackets and the variable on both sides', solveProblem('3(x - 2) = 2x + 5')?.answer === 'x = 11');
    check('decimals and another letter', solveProblem('0.5y - 4 = 1')?.answer === 'y = 10');
    check('arithmetic, brackets first', solveProblem('calculate 12 * (3 + 4) - 6 / 2')?.answer === '81');
    check('powers', solveProblem('what is (8 - 3)^2')?.answer === '25');
    check('Arabic cue', solveProblem('احسب 7 * 6')?.answer === '42');
    check('a date in a sentence is not a sum', solveProblem('my exam is on 2026-12-21, how do I prepare') === null);
    check('no variable twice / no equation, no answer', solveProblem('x + y = 3') === null && solveProblem('what is docker') === null);
    check('the router sends a problem to the board', (() => { const r = route('solve 2x + 3 = 11'); return r.board && !!r.problem; })());
    check('a solved problem is a drawable board', !!normaliseSketch(solveProblem('solve 2x + 3 = 11')));
    // THE PEN (penAnimation.ts): a shape is traced, the pen sits on the ink.
    const line = { element_id: 'l', kind: 'line', z: 1, data: { x: 0, y: 0, w: 100, h: 0, stroke: '#000' } } as any;
    check('a line grows from its start', partialElement(line, 0.5)!.data.w === 50 && partialElement(line, 0) === null && partialElement(line, 1) === line);
    check('the pen tip is at the end of the ink', tipAt(line, 0.25).x === 25);
    const box = { element_id: 'b', kind: 'rect', z: 1, data: { x: 0, y: 0, w: 100, h: 100, stroke: '#000', fill: '#eee' } } as any;
    const half = partialElement(box, 0.5)!;
    check('a box is traced round its sides, unfilled until finished', half.kind === 'pen' && (half.data.points!.length >= 6) && partialElement(box, 1)!.data.fill === '#eee');
    const txt = { element_id: 't', kind: 'text', z: 1, data: { x: 0, y: 0, text: 'x = 4', fontSize: 40 } } as any;
    check('text is written letter by letter', partialElement(txt, 0.4)!.data.text === 'x =' || partialElement(txt, 0.4)!.data.text === 'x ');
    check('longer strokes take longer, but never forever', durationOf(box) > durationOf(line) && durationOf({ ...txt, data: { ...txt.data, text: 'a'.repeat(500) } }) <= 2600);
}


{ // THE ACTION LIST, THE CHOICES AND THE ACTIVITY LOG
    const dirA = resolve(process.cwd(), '../selfstudyuserlab/utils/labs/actions');
    const load = (id: string): PlaygroundActions | null => { try { return JSON.parse(readFileSync(`${dirA}/${id}.json`, 'utf8')); } catch { return null; } };
    const aws = load('play-aws'), docker = load('play-docker'), k8s = load('play-kubernetes');
    if (!aws || !docker || !k8s) console.log('  skip  the action lists (selfstudyuserlab is not beside this repo)');
    else {
        const t1 = matchTask('How does an EC2 instance work on AWS?', aws);
        check('"How does an EC2 instance work on AWS?" finds the launch task', t1?.title === 'Launch an EC2 instance', t1?.title);
        check('a bucket question finds the S3 task', /S3 bucket/i.test(matchTask('show me how to make an s3 bucket', aws)?.title || ''));
        check('"How does Docker work?" shows its first recipe', matchTask('How does Docker work?', docker)?.source === 'recipe');
        check('scaling finds the scale task', /scale/i.test(matchTask('how do I scale an application in kubernetes', k8s)?.title || ''));
        check('what is done decides over what is listed', /scale/i.test(matchTask('show me how to list the running pods and scale the web deployment to 4 replicas', k8s)?.title || ''));
        check('no stored task ends on an empty list of pods', !k8s.tasks.some((t) => t.steps.length === 1 && t.steps[0]!.command === 'kubectl get pods'));
        check('a question about something else finds nothing', matchTask('what is the capital of France', aws) === null);
        const cat = Object.fromEntries(aws.tools.map(x => [x.id, { id: x.id, label: x.label, kind: x.kind, family: x.id === 'terminal' ? 'shell' : 'aws' }]));
        const sc = taskScript(t1!, aws, cat as any, f => f, 'play-aws', { intro: 'i', portal: 'In {v0}' });
        check('the demonstration opens the tool, runs every line, and ends in the portal', sc.steps[0].do === 'tab' && sc.steps.filter(x => x.do === 'run').length === t1!.steps.length
            && sc.steps.some(x => x.do === 'tab' && /Console/.test(x.text)), sc.steps.map(x => x.do).join());
        check('kubectl is not typed in the AWS console', !knownCommand('kubectl get pods', 'awscli', aws) && knownCommand('aws s3 ls', 'awscli', aws) && knownCommand('ls -la', 'awscli', aws));
        const pr = actionsPrompt('launch an ec2 instance', aws);
        check('the planner is given the task, the lines and the strict rule', /run-instances/.test(pr) && /STRICT/.test(pr) && pr.length < 9000, pr.length);
    }
    const hit = (k: string, t: string, coverage: number) => ({ doc: { k, t, u: '/' + k + '/1', x: '' }, score: 1, coverage, norm: 1 }) as any;
    const all = buildChoices({ playground: { id: 'play-aws', title: 'AWS' }, hits: [hit('lesson', 'EC2', 0.9), hit('lab', 'EC2 lab', 0.8), hit('runbook', 'EC2 book', 0.7)], canLab: true, canRunbook: true });
    check('a technical question offers the playground, an example, a spoken lesson and the lab', all.slice(0, 4).map(c => c.kind).join() === 'playground,example,explain,open', all.map(c => c.kind));
    check('what is already on screen is not offered again', !buildChoices({ playground: { id: 'a', title: 'A' }, hits: [], canLab: true, canRunbook: true, already: 'playground' }).some(c => c.kind === 'playground'));
    check('unrelated material is never offered', buildChoices({ playground: null, hits: [hit('lesson', 'X', 0.2)], canLab: true, canRunbook: true }).length === 0);
    check('a learner without labs is not sent to one', !buildChoices({ playground: null, hits: [hit('lab', 'X', 0.9)], canLab: false, canRunbook: false }).some(c => c.to === '/lab/1'));
    check('a choice can be said, in English and Arabic', pickChoice('the playground please', all)?.kind === 'playground' && pickChoice('مثال', all)?.kind === 'example' && pickChoice('the second one', all)?.kind === 'example');
    // TERMINAL OR GUI
    for (const [s, want] of [['show me how to create a VM on Azure using the GUI', 'gui'], ['use the AWS Management Console', 'gui'], ['do it in the Azure portal, not the terminal', 'gui'],
        ['show me with the CLI', 'terminal'], ['use the terminal please', 'terminal'], ['how do I create a VM?', ''], ['استخدم الواجهة الرسومية', 'gui'], ['باستخدام سطر الأوامر', 'terminal'], ['用图形界面', 'gui']] as const)
        check(`interface of "${s}" is ${want || 'not named'}`, interfaceOf(s) === want, interfaceOf(s));
    check('"now with the GUI" repeats the last task', onlyInterface('now do it with the GUI') && onlyInterface('use the portal instead') && !onlyInterface('create a storage account in the portal'));
    const two = buildChoices({ playground: { id: 'play-azure', title: 'Azure', gui: 'Azure portal', terminal: 'Azure CLI' }, hits: [], canLab: true, canRunbook: true });
    check('both ways are offered, and she asks which', two[0]?.kind === 'gui' && two[1]?.kind === 'terminal' && questionFor(two) === INTERFACE_QUESTION);
    check('the way is chosen by name', pickChoice('the GUI', two)?.kind === 'gui' && pickChoice('terminal', two)?.kind === 'terminal' && pickChoice('الواجهة الرسومية', two)?.kind === 'gui');
    check('after one way, the other is offered', buildChoices({ playground: { id: 'play-azure', title: 'Azure', gui: 'Azure portal', terminal: 'Azure CLI' }, hits: [], canLab: true, canRunbook: true, already: 'gui' })[0]?.kind === 'terminal');
    const guiOf = (id: string) => { try { return { ...JSON.parse(readFileSync(resolve(`../selfstudyuserlab/utils/labs/actions/${id}.json`), 'utf8')), gui_tasks: JSON.parse(readFileSync(resolve(`../selfstudyuserlab/utils/labs/actions_gui/${id}.json`), 'utf8')).tasks }; } catch { return null; } };
    const azure = guiOf('play-azure'), awsGui = guiOf('play-aws');
    if (azure && awsGui) {
        check('a VM by clicks in the Azure portal', /virtual machine/i.test(matchGui('show me how to create a virtual machine on Azure using the GUI', azure)?.title || ''), matchGui('show me how to create a virtual machine on Azure using the GUI', azure)?.title);
        check('a storage account by clicks', /storage account/i.test(matchGui('create a storage account in the Azure portal', azure)?.title || ''));
        check('a bucket by clicks in the AWS console', /bucket/i.test(matchGui('create an S3 bucket in the AWS Management Console', awsGui)?.title || ''));
        check('asked to delete or enable, she is not shown how to create', matchGui('delete an S3 bucket policy and turn on versioning for a bucket using the AWS console', awsGui)?.title !== 'Create an S3 bucket');
        check('an IAM user by clicks', /iam user/i.test(matchGui('how do I add an IAM user using the console', awsGui)?.title || ''));
        check('no click path types a command', [...azure.gui_tasks, ...awsGui.gui_tasks].every((x: any) => x.steps.every((s: any) => s.do !== 'run' && s.do !== 'write')));
        const fresh = freshNames(matchGui('create a storage account in the Azure portal', azure)!.steps, 'x7k').filter((s) => s.do === 'type').map((s: any) => s.text);
        check('names are new each time', fresh.some((x) => /guix7k$/.test(x)), fresh.join());
    } else console.log('  skip  the click lists (app 11 is not checked out beside this repo)');
    void clicksFor;
    check('a new question is not mistaken for a choice', pickChoice('what is an example of a primary key in SQL?', all) === null);
    const mem: Record<string, string> = {}; const st = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } } as any;
    const now = 1e12;
    logActivity(st, 'u', { kind: 'page', text: 'EC2 lesson', to: '/course/a/lesson/b' }, now);
    logActivity(st, 'u', { kind: 'command', text: '"aws nope"', ok: false, to: '/playground/play-aws' }, now + 1000);
    logActivity(st, 'u', { kind: 'command', text: 'mysql --password=hunter2' }, now + 1500);
    logActivity(st, 'u', { kind: 'page', text: 'Exam', to: '/take-exam' }, now + 2000);
    logActivity(st, 'other', { kind: 'page', text: 'Mine', to: '/courses' }, now);
    const rows = readActivity(st, 'u', now + 3000);
    check('activity is kept per account, without exams or secrets', rows.length === 2 && !JSON.stringify(rows).includes('hunter2'), rows);
    check('a failed command is told to the assistant as failed, with its address', /FAILED\) \[\/playground\/play-aws\]/.test(activityPrompt(rows, now + 3000)));
    check('"where did I stop?" is recognised, a normal question is not', asksActivity('Where did I stop?') && asksActivity('أين توقفت') && !asksActivity('What did Newton discover?'));
    check('and answers with the pages, not this one', resumeLinks(rows, '/x').length === 1 && resumeLinks(rows, '/course/a/lesson/b').length === 0);
    const story = readFileSync('src/components/labs/docs/ExplainStory.vue', 'utf8');
    check('Play after Pause resumes the voice, and after Stop brings it back', /reader\.resume\(\)/.test(story) && /withVoice\) \{ void speakFrom/.test(story) && !/reader\.toggle\(\)/.test(story));
}

console.log(failures ? `\n${failures} failed` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);

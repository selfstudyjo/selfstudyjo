/**
 * `npm run check:i18n` — the three languages, verified without a browser.
 *
 * Same shape as `tools/theme-check` and `tools/appnav-check`: the modules under
 * test are plain (no Vue, no DOM), so node can load them and assert the
 * properties that are invisible until they are wrong in front of a reader.
 *
 * ============================================================
 * WHAT IT ACTUALLY GUARDS, IN THE ORDER IT MATTERS
 * ============================================================
 *
 *  1. **A placeholder cannot go missing.** `'{v0} of {v1}'` translated without
 *     its `{v1}` renders a sentence with a number silently absent from ONE
 *     language. Nothing raises, the page looks fine, and only a reader of that
 *     language can see it. This is the check that had to exist.
 *  2. **The sidebar is never half-translated.** Every `NavEntry.text` in
 *     `appNav.ts` must have an entry in both catalogues, because the sidebar is
 *     on every screen at once — a gap there reads as a broken build rather than
 *     as unfinished work.
 *  3. **A key cannot be declared twice.** The catalogues are five modules each,
 *     spread with `...`, so a duplicate is a silent overwrite. With 2,200
 *     strings, "why is this one word wrong on that one screen" is otherwise
 *     unfindable.
 *  4. **An orphan is reported.** An entry no source file asks for is either a
 *     reword nobody carried across — in which case that string has silently
 *     reverted to English — or dead weight. Both are worth seeing, and neither
 *     is visible any other way.
 *  5. **`$t` is never used in a `<script>` block.** It is a template-only
 *     global; in script it is `undefined` and the call throws at runtime, on
 *     whichever branch happens to reach it. The composable is what script uses.
 *  6. **Coverage is a number.** Not a belief. Printed per area, so what is left
 *     is a worklist.
 *
 * Plus the locale invariants and the two gender tables, below.
 */

import fs from 'node:fs';
import path from 'node:path';

import {
    LOCALES, DEFAULT_LOCALE_ID, getLocale, matchLocale, isRtl,
    countWords, endsSentence, type Locale,
} from '../../src/i18n/locales';
import {
    interpolate, placeholdersOf, selectPlural, translate, register,
    formatNumber, formatCurrency, type Catalogue, type Message,
} from '../../src/i18n/index';
import { pickVoice, voicesFor, canSpeak, hasGenderedPair, _KNOWN_GENDER } from '../../src/i18n/speech';

import ar from '../../src/i18n/messages/ar/index';
import zh from '../../src/i18n/messages/zh/index';

import arCommon from '../../src/i18n/messages/ar/common';
import arAccount from '../../src/i18n/messages/ar/account';
import arLearning from '../../src/i18n/messages/ar/learning';
import arSpeaking from '../../src/i18n/messages/ar/speaking';
import arTools from '../../src/i18n/messages/ar/tools';
import arNetsim from '../../src/i18n/messages/ar/netsim';
import arResearch from '../../src/i18n/messages/ar/research';
import arStudio from '../../src/i18n/messages/ar/studio';
import arLabs from '../../src/i18n/messages/ar/labs';
import arPractice from '../../src/i18n/messages/ar/practice';
import arTour from '../../src/i18n/messages/ar/tour';
import arAssistant from '../../src/i18n/messages/ar/assistant';
import arReader from '../../src/i18n/messages/ar/reader';
import zhCommon from '../../src/i18n/messages/zh/common';
import zhAccount from '../../src/i18n/messages/zh/account';
import zhLearning from '../../src/i18n/messages/zh/learning';
import zhSpeaking from '../../src/i18n/messages/zh/speaking';
import zhTools from '../../src/i18n/messages/zh/tools';
import zhNetsim from '../../src/i18n/messages/zh/netsim';
import zhResearch from '../../src/i18n/messages/zh/research';
import zhStudio from '../../src/i18n/messages/zh/studio';
import zhLabs from '../../src/i18n/messages/zh/labs';
import zhPractice from '../../src/i18n/messages/zh/practice';
import zhTour from '../../src/i18n/messages/zh/tour';
import zhAssistant from '../../src/i18n/messages/zh/assistant';
import zhReader from '../../src/i18n/messages/zh/reader';
import arSearch from '../../src/i18n/messages/ar/search';
import zhSearch from '../../src/i18n/messages/zh/search';

import {
    APP_SECTIONS, HOME_ENTRY, globalGroups, sectionGroups, type Access,
} from '../../src/navigation/appNav';
import { BADGES as NETSIM_BADGES, LESSONS as NETSIM_LESSONS, TRACKS as NETSIM_TRACKS } from '../../src/netsim/lessons';
import netsimAr from '../../src/netsim/i18n/ar.json';
import netsimZh from '../../src/netsim/i18n/zh.json';
import { BUCKET_LABELS, CONTEXT_KEYS } from '../../src/utils/aichatRooms';
import { guideKeys } from '../../src/utils/modelGuide';
import { SELFSTUDY_LM, SELFSTUDY_LM_EXTRA } from '../../src/utils/products';
import { LANGUAGE_PATH_KEYS } from '../../src/utils/languagePath';
import { CHOICE_LABELS, CHOICE_QUESTION, INTERFACE_QUESTION } from '../../src/utils/assistantChoices';
import { SSM_KEYS } from '../../src/utils/ssmModel';
import { PRACTICE_KEYS } from '../../src/utils/practiceIntegrity';
import { LABEL_KEYS as REPORT_LABEL_KEYS, OTHER_KEYS as REPORT_OTHER_KEYS } from '../../src/utils/interviewReport/model';
import { TOUR_KEYS } from '../../src/utils/tourSteps';
import { ASSISTANT_KEYS } from '../../src/utils/assistantEngine';
import { KIND_LABELS, REASON_KEYS } from '../../src/utils/learnerDossier';
import { BADGE_STRINGS } from '../../src/utils/dashboardProgress';
import {
    DIFFICULTY_LABELS, FAMILY_LABEL_KEYS, GRADE_REPORT_KEYS, GUIDE_KEYS, GUI_PANELS,
    PANEL_TITLE_KEYS,
    STATUS_LABELS, TASK_STATUS_LABELS,
} from '../../src/utils/labCatalogue';

/* ------------------------------------------------------------------ *
 * Harness
 * ------------------------------------------------------------------ */

let failures = 0;
let checks = 0;

function ok(label: string, condition: boolean, detail = ''): void {
    checks++;
    if (condition) {
        console.log(`  ok    ${label}`);
        return;
    }
    failures++;
    console.log(`  FAIL  ${label}${detail ? `\n        ${detail}` : ''}`);
}

function section(title: string): void {
    console.log(`\n${title}`);
}

/* ------------------------------------------------------------------ *
 * Source scan
 * ------------------------------------------------------------------ */

const SRC = path.resolve('src');

interface Use {
    key: string;
    file: string;
    inScript: boolean;
    global: boolean;
}

/** The JavaScript half of `blankComments` below. Script regions only. */
function blankJs(src: string): string {
    const out: string[] = [];
    const keep = (s: string) => out.push(s);
    // Same length, newlines preserved, so every index and every line number is
    // exactly where it was.
    const blank = (s: string) => out.push(s.replace(/[^\n]/g, ' '));

    let i = 0;
    while (i < src.length) {
        const ch = src[i];
        const next = src[i + 1];

        if (ch === '/' && next === '/') {
            const end = src.indexOf('\n', i);
            const stop = end === -1 ? src.length : end;
            blank(src.slice(i, stop));
            i = stop;
            continue;
        }
        if (ch === '/' && next === '*') {
            const end = src.indexOf('*/', i + 2);
            const stop = end === -1 ? src.length : end + 2;
            blank(src.slice(i, stop));
            i = stop;
            continue;
        }
        if (ch === "'" || ch === '"' || ch === '`') {
            const quote = ch;
            let j = i + 1;
            while (j < src.length) {
                if (src[j] === '\\') { j += 2; continue; }
                if (src[j] === quote) { j++; break; }
                j++;
            }
            keep(src.slice(i, j));
            i = j;
            continue;
        }
        if (ch === '/') {
            // A regex literal. Scanned to its unescaped close with character
            // classes tracked, because `.replace(/'/g, …)` — which this repo
            // really contains — opens a string that never closes as far as a
            // quote-only scanner is concerned.
            let j = i + 1;
            let inClass = false;
            while (j < src.length) {
                if (src[j] === '\\') { j += 2; continue; }
                if (src[j] === '[') inClass = true;
                else if (src[j] === ']') inClass = false;
                else if (src[j] === '/' && !inClass) { j++; break; }
                else if (src[j] === '\n') break;
                j++;
            }
            keep(src.slice(i, j));
            i = j;
            continue;
        }
        keep(ch);
        i++;
    }
    return out.join('');
}

/**
 * The same source with every comment replaced by spaces of the same length.
 *
 * BLANKED, not removed, so every offset is unchanged — `inScript` below decides
 * which side of a `<script>` boundary a match fell on by its index, and shifting
 * the text would silently reclassify matches near a boundary.
 *
 * It is needed because a comment ABOUT a translation key is not a use of one,
 * and that matters in both directions. A module documenting why its keys are
 * reached through a variable — writing out the call it deliberately does not
 * make — was reported by check 8 as calling `$t` from a script block, pointing
 * at a line that is a sentence. And a key named only in a comment counted as
 * "used" by check 9, so a catalogue entry nothing renders any more went on
 * looking alive for as long as some comment still mentioned it.
 *
 * ============================================================
 * A TEMPLATE IS NOT JAVASCRIPT, AND LEXING IT AS ONE ATE 51 KEYS
 * ============================================================
 *
 * The first version ran the JS scanner over the whole file. In
 * `NetworkSimulator.vue` the template contains `<code>/api/netsim/*</code>`:
 * the first `/` reads as a regex literal, it closes at the `/` in `/api/`, and
 * the very next `/` is followed by a `*` — so `netsim/*` opened a BLOCK COMMENT
 * that ran to the next close-comment marker hundreds of lines away and blanked
 * 51 real `$t` calls with it. Coverage fell by 43 keys and every one of them
 * read as an orphaned catalogue entry.
 *
 * (And writing that marker out literally in this very comment closed it, which
 * is the same family of mistake one layer up and cost another build.)
 *
 * That is working rule 44 exactly: a check whose input has been silently
 * emptied passes, or in this case fails for a reason that has nothing to do
 * with the code. So the JS scanner runs ONLY inside `<script>` blocks, and
 * everything outside one gets HTML comments blanked and nothing else. A slash
 * in markup is a slash.
 */
function blankComments(src: string, isScriptFile: boolean): string {
    if (isScriptFile) return blankJs(src);

    const out: string[] = [];
    let at = 0;
    // Outside a <script> block, blank `<!-- -->` and touch nothing else. No
    // string tracking and no `//`: a URL in an attribute is full of both, and
    // a `$t` inside a CSS or template comment is not a call either way.
    const outsideScript = (chunk: string) =>
        chunk.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));

    for (const m of src.matchAll(/<script[\s\S]*?<\/script>/g)) {
        out.push(outsideScript(src.slice(at, m.index!)));
        out.push(blankJs(m[0]));
        at = m.index! + m[0].length;
    }
    out.push(outsideScript(src.slice(at)));
    return out.join('');
}

/**
 * Every `$t('…')` / `t('…')` in the app, with where it was and whether it was
 * inside a `<script>` block.
 *
 * The leading `(^|[^\w$])` is load-bearing: without it the pattern matches the
 * TAIL of any identifier ending in `t`, so `split('-')` and
 * `closest('.thing')` register as translatable strings. That put a hyphen and a
 * CSS selector on the translator's worklist the first time this ran. A
 * lookbehind reads better and is deliberately avoided — the repo has been bitten
 * twice by it being a *parse*-time error on Safari before 16.4, and one spelling
 * of the idiom everywhere is worth more than two characters.
 */
function scanUses(): Use[] {
    const uses: Use[] = [];
    const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const p = path.join(dir, entry.name);
            if (entry.isDirectory()) { walk(p); continue; }
            if (!/\.(vue|ts)$/.test(p)) continue;
            // The catalogues themselves are full of key strings, and the engine
            // is full of examples in its own comments.
            if (p.includes(`${path.sep}i18n${path.sep}`)) continue;
            // Comments blanked, not removed: a comment ABOUT a key is not a
            // use of one, and preserving the offsets is what keeps `inScript`
            // below correct.
            const src = blankComments(fs.readFileSync(p, 'utf8'), p.endsWith('.ts'));

            // Where do the script blocks start and end? Needed for check 5.
            const scriptRanges: [number, number][] = [];
            for (const m of src.matchAll(/<script[\s\S]*?<\/script>/g)) {
                scriptRanges.push([m.index!, m.index! + m[0].length]);
            }
            const inScript = (at: number) =>
                p.endsWith('.ts') || scriptRanges.some(([a, b]) => at >= a && at < b);

            for (const re of [
                /(^|[^\w$])(\$?)\.?tc?\(\s*'((?:[^'\\]|\\.)*)'/g,
                /(^|[^\w$])(\$?)\.?tc?\(\s*"((?:[^"\\]|\\.)*)"/g,
            ]) {
                re.lastIndex = 0;
                for (const m of src.matchAll(re)) {
                    const key = m[3]
                        .replace(/\\'/g, "'")
                        .replace(/\\"/g, '"')
                        .replace(/\\\\/g, '\\');
                    if (!/[A-Za-z]{2}/.test(key)) continue;
                    uses.push({
                        key,
                        file: path.relative(SRC, p).replace(/\\/g, '/'),
                        inScript: inScript(m.index!),
                        global: m[2] === '$',
                    });
                }
            }
        }
    };
    walk(SRC);
    return uses;
}

const uses = scanUses();
const usedKeys = new Set(uses.map(u => u.key));

/**
 * Keys deliberately left in English.
 *
 * A list rather than a silence, and an entry that is no longer used FAILS —
 * the same rule `check:cssleaks` applies to its own exceptions, and for the
 * same reason: a list that can rot is a list nobody trusts. Everything here is
 * a technical value, a sample, or a proper noun where three identical
 * catalogue entries would be three chances to be wrong.
 */
const UNTRANSLATED_PATH = path.resolve('tools/i18n-check/untranslated.json');
const untranslated: string[] = fs.existsSync(UNTRANSLATED_PATH)
    ? JSON.parse(fs.readFileSync(UNTRANSLATED_PATH, 'utf8'))
    : [];
const untranslatedSet = new Set(untranslated);

/* ------------------------------------------------------------------ *
 * 1. Locales
 * ------------------------------------------------------------------ */

section('1. The three locales');

ok('there are fifteen, and `en` is the source language',
    LOCALES.length === 15 && LOCALES[0].id === DEFAULT_LOCALE_ID
    && new Set(LOCALES.map(l => l.id)).size === LOCALES.length);

ok('every locale has a native name written in its own script',
    LOCALES.every(l => l.nativeName.length > 0)
    && getLocale('ar').nativeName === 'العربية'
    && getLocale('zh').nativeName === '简体中文');

ok('Arabic is the only right-to-left locale',
    LOCALES.filter(l => l.direction === 'rtl').map(l => l.id).join() === 'ar');

ok('Chinese, Japanese and Thai are the wordless scripts',
    LOCALES.filter(l => l.wordless).map(l => l.id).sort().join() === 'ja,th,zh');

ok('an unknown id resolves to English rather than throwing',
    getLocale('klingon').id === 'en' && getLocale(null).id === 'en');

// A reader whose browser is set to their own language should not have to find a
// picker they cannot read the label of.
ok('a browser tag is matched generously',
    matchLocale('ar-JO')?.id === 'ar'
    && matchLocale('AR')?.id === 'ar'
    && matchLocale('ar_SA')?.id === 'ar'
    && matchLocale('arb')?.id === 'ar'
    && matchLocale('zh-Hant-TW')?.id === 'zh'
    && matchLocale('zh')?.id === 'zh'
    && matchLocale('en-GB')?.id === 'en');

ok('an unrelated tag matches nothing rather than guessing',
    matchLocale('sw-KE') === null && matchLocale('') === null && matchLocale(null) === null
    && matchLocale('fr-FR')?.id === 'fr' && matchLocale('pt_BR')?.id === 'pt');

ok('isRtl agrees with the direction field',
    isRtl('ar') && !isRtl('en') && !isRtl('zh'));

// The bug `wordless` exists to close. A three-word floor on a Chinese question
// rejects every Chinese question ever written.
section('2. countWords, and the Chinese question floor');

const zhLocale = getLocale('zh');
const enLocale = getLocale('en');

ok('a Chinese sentence is counted in characters, not in whitespace runs',
    countWords('这是一个完整的问题吗？', zhLocale) >= 3,
    `got ${countWords('这是一个完整的问题吗？', zhLocale)} — a whitespace split gives 1`);

ok('...and the same string under an English locale gives the broken answer',
    countWords('这是一个完整的问题吗？', enLocale) === 1);

ok('an English sentence is still counted in words',
    countWords('Tell me about a hard project.', enLocale) === 6);

ok('an Arabic question clears a three-word floor',
    countWords('حدّثني عن مشروع صعب واجهته.', getLocale('ar')) >= 3);

ok('mixed Chinese and Latin counts both',
    countWords('请介绍 Kubernetes 的调度器', zhLocale) >= 3);

section('3. Sentence terminators');

ok('the Arabic question mark ends an Arabic sentence',
    endsSentence('ما هو أكبر تحدٍ واجهته؟', getLocale('ar')));

ok('a full-width stop ends a Chinese sentence',
    endsSentence('请介绍你的项目。', zhLocale) && endsSentence('这是什么？', zhLocale));

ok('an unterminated reply is recognised as unterminated in all three',
    !endsSentence('Tell me about a time when you', enLocale)
    && !endsSentence('حدّثني عن وقت', getLocale('ar'))
    && !endsSentence('请讲一个你', zhLocale));

ok('a closing quote after the terminator still ends the sentence',
    endsSentence('Why did you choose that approach?"', enLocale)
    && endsSentence('为什么选这个方案？”', zhLocale));

/* ------------------------------------------------------------------ *
 * 4. The engine
 * ------------------------------------------------------------------ */

section('4. The engine');

ok('a missing key returns its own English text',
    translate('ar', 'A string nothing has translated') === 'A string nothing has translated');

ok('interpolation fills a placeholder',
    interpolate('Hello {name}', { name: 'Sara' }) === 'Hello Sara');

// `{name}` on screen is a bug somebody reports; a gap in a sentence is a bug
// nobody can describe.
ok('a placeholder with no value is left visible rather than blanked',
    interpolate('Hello {name}', {}) === 'Hello {name}'
    && interpolate('Hello {name}', { name: null }) === 'Hello {name}');

ok('Arabic plural rules are six-way',
    new Set([0, 1, 2, 3, 11, 100].map(n => selectPlural(n, getLocale('ar')))).size >= 5);

ok('Chinese has one plural form for every number',
    new Set([0, 1, 2, 3, 11, 100].map(n => selectPlural(n, zhLocale))).size === 1);

// Latin digits for `ar`, deliberately — see `formatNumber`'s header for the
// reasoning. The first version of this check asserted Arabic-Indic and failed,
// which is how the wrong claim in that comment was found. It is asserted rather
// than left implicit because "why are the numbers not in Arabic numerals" is a
// question somebody will ask, and the answer is a decision rather than a bug.
ok('numbers are grouped per locale, with Latin digits in Arabic',
    formatNumber('ar', 2026) === '2,026'
    && formatNumber('en', 2026) === '2,026'
    && formatNumber('zh', 2026) === '2,026');

ok('...and Arabic-Indic digits are one locale extension away if ever wanted',
    /[٠-٩]/.test(new Intl.NumberFormat('ar-u-nu-arab').format(2026)));

ok('money keeps two decimal places, so 19.90 does not become 19.9',
    formatCurrency('en', '19.90').includes('19.90')
    && formatCurrency('zh', 19.9).includes('19.90'));

// English is the source. A catalogue for it would be a second place English
// lives, which is the failure the whole design exists to avoid.
let refused = false;
try { register('en' as never, {}); } catch { refused = true; }
ok('registering an English catalogue is refused', refused);

/* ------------------------------------------------------------------ *
 * 5. Placeholder parity — the check that had to exist
 * ------------------------------------------------------------------ */

section('5. Every translation keeps its key\'s placeholders');

const CATALOGUES: [string, Catalogue][] = [['ar', ar], ['zh', zh]];

/**
 * A placeholder written flush against a letter — `minute{v1}`, `role{v2}`,
 * `item{v1}` — is an English PLURALISATION SUFFIX, not a value.
 *
 * The codemod produced those from expressions like `{{ n === 1 ? '' : 's' }}`,
 * so what gets interpolated is an `s` or an empty string. Neither Arabic nor
 * Chinese pluralises that way, so dropping it is the CORRECT translation, and
 * demanding parity would force a translator to keep a placeholder whose only
 * two possible values are both wrong in their language.
 *
 * A placeholder with a space or punctuation in front of it is a VALUE —
 * `{v0} of {v1}` — and dropping one of those loses a number off the screen in
 * one language only, silently. That is the failure this check exists for.
 *
 * Adding a placeholder the key does not have fails either way: nothing fills it,
 * so it renders as the literal text `{v9}`.
 */
function suffixPlaceholders(key: string): Set<string> {
    const out = new Set<string>();
    for (const m of key.matchAll(/([A-Za-z])\{(v\d+)\}/g)) out.add(m[2]);
    return out;
}

for (const [id, catalogue] of CATALOGUES) {
    const broken: string[] = [];
    for (const [key, message] of Object.entries(catalogue)) {
        const want = placeholdersOf(key);
        const got = new Set(placeholdersOf(message as Message));
        const suffixes = suffixPlaceholders(key);

        const added = [...got].filter(p => !want.includes(p));
        const lost = want.filter(p => !got.has(p) && !suffixes.has(p));

        if (added.length) broken.push(`${key}\n          ${id} ADDS [${added}] — renders literally`);
        if (lost.length) broken.push(`${key}\n          ${id} DROPS the value [${lost}]`);
    }
    ok(`${id}: no translation adds a placeholder, or drops a value one`,
        broken.length === 0,
        broken.slice(0, 8).join('\n        '));
}

/* ------------------------------------------------------------------ *
 * 6. No duplicate keys across the five modules
 * ------------------------------------------------------------------ */

section('6. No key is declared twice');

// EVERY module, and it used to be nine of the thirteen.
//
// The four missing ones were `practice`, `tour`, `assistant` and `reader` --
// added as each feature landed and never added here, so the one section whose
// whole job is catching a key declared twice could not see a third of the
// catalogue. These files are spread with `...` into one object, so a duplicate
// is a SILENT overwrite: the key resolves to whichever module `index.ts`
// happens to spread last, and the symptom is one word wrong on one screen in
// one language. That is the thing this list exists to make impossible.
//
// A new area belongs in BOTH the import block above and here.
const MODULES: [string, Record<string, Catalogue>][] = [
    ['ar', { common: arCommon, account: arAccount, learning: arLearning, speaking: arSpeaking, tools: arTools, netsim: arNetsim, research: arResearch, studio: arStudio, labs: arLabs, practice: arPractice, tour: arTour, assistant: arAssistant, reader: arReader, search: arSearch }],
    ['zh', { common: zhCommon, account: zhAccount, learning: zhLearning, speaking: zhSpeaking, tools: zhTools, netsim: zhNetsim, research: zhResearch, studio: zhStudio, labs: zhLabs, practice: zhPractice, tour: zhTour, assistant: zhAssistant, reader: zhReader, search: zhSearch }],
];

for (const [id, modules] of MODULES) {
    const seen = new Map<string, string>();
    const clashes: string[] = [];
    for (const [name, catalogue] of Object.entries(modules)) {
        for (const key of Object.keys(catalogue)) {
            const first = seen.get(key);
            if (first) clashes.push(`"${key}" in ${first} and ${name}`);
            else seen.set(key, name);
        }
    }
    ok(`${id}: no key appears in two modules`,
        clashes.length === 0,
        clashes.slice(0, 10).join('\n        '));
}

/* ------------------------------------------------------------------ *
 * 7. The sidebar
 * ------------------------------------------------------------------ */

section('7. The sidebar is never half-translated');

/**
 * Everything the sidebar can render, with every access flag granted.
 *
 * Full access on purpose: an entry only a paying subscriber sees is still an
 * entry a paying subscriber sees, and gating the scan on the flags would mean
 * the sidebar's most valuable rows — the ones somebody has paid for — were the
 * only ones nothing checked.
 */
const ALL_ACCESS: Access = {
    auth: true, ai: true, lab: true, runbook: true,
    research: true, toastmasters: true, exam: true, proctor: true, paidAi: true, career: true, creator: true,
};

const navStrings = new Set<string>();
navStrings.add(HOME_ENTRY.text);
for (const group of globalGroups(ALL_ACCESS)) {
    navStrings.add(group.label);
    for (const item of group.items) navStrings.add(item.text);
}
for (const app of APP_SECTIONS) {
    // A section's group labels ("Practice", "Tools", "Related") come from
    // `sectionGroups`, not from `globalGroups` — walking only the platform menu
    // missed four of them, and "Related" is a heading on every application's
    // sidebar.
    for (const group of sectionGroups(app, ALL_ACCESS)) navStrings.add(group.label);
    navStrings.add(app.title);
    // The subtitle is the line under the title — one sentence saying what the
    // application is for. Left in English it is the only untranslated text on
    // an otherwise translated sidebar, which reads as a rendering fault.
    if (app.subtitle) navStrings.add(app.subtitle);
    for (const item of app.items) navStrings.add(item.text);
    for (const item of app.related ?? []) navStrings.add(item.text);
}

for (const [id, catalogue] of CATALOGUES) {
    const missing = [...navStrings].filter(s => catalogue[s] === undefined && !untranslatedSet.has(s));
    ok(`${id}: every sidebar label is translated`,
        missing.length === 0,
        missing.length ? `${missing.length} missing: ${missing.slice(0, 12).join(' · ')}` : '');
}

/**
 * The AI Chat list's date headings and its memory sentence.
 *
 * The same shape as the sidebar's labels and verified the same way: both are
 * reached through a variable — `$t(BUCKET_LABELS[bucket])` and `t(key, params)`
 * from `describeContext` — so no source file contains the literal
 * `$t('Yesterday')` and the scan in check 9 would read every one of them as an
 * orphan. They are the opposite of orphans: they are keys whose call site
 * cannot be scanned for, which is exactly why they are checked against the
 * exported table instead.
 *
 * `CONTEXT_KEYS` is DERIVED by calling `describeContext` rather than being a
 * second list written out by hand — a hand-written copy is the thing that goes
 * stale the day somebody rewords one of the three branches, and the symptom
 * would be a sentence that silently reverts to English in both languages.
 */
/**
 * Every string the labs reach through a variable: the difficulty and status
 * words, the tool-family tab labels, the GUI panel titles and every column
 * heading inside them.
 */
const LAB_STRINGS: string[] = [...new Set([
    ...Object.values(DIFFICULTY_LABELS),
    ...Object.values(STATUS_LABELS),
    ...Object.values(TASK_STATUS_LABELS),
    ...FAMILY_LABEL_KEYS,
    /*
      What Check my work answers with. Spent as `$t(report.key, report.params)`,
      so once again no source file holds the literal — and this one matters more
      than most: the sentence exists BECAUSE the button was silent, and a
      sentence that renders in English on an Arabic page is a button that is
      still not answering the reader.
    */
    ...GRADE_REPORT_KEYS,
    // The task information window's sentences, composed by `guideFor` and
    // spent as `$t(step.key, step.params)`.
    ...GUIDE_KEYS,
    ...PANEL_TITLE_KEYS,
    ...Object.values(GUI_PANELS).flat()
        .flatMap(panel => (panel.columns || []).map(column => column.label))
        .filter(Boolean),
])];

const dynamicStrings = new Set<string>([
    ...Object.values(BUCKET_LABELS),
    ...CONTEXT_KEYS,
    // what each AI model is for (modelGuide.ts): shown as `t(m.use)` from a list
    ...guideKeys([...SELFSTUDY_LM, ...SELFSTUDY_LM_EXTRA].map((m) => m.id), [...SELFSTUDY_LM, ...SELFSTUDY_LM_EXTRA].map((m) => m.base)),
    // SelfStudy Languages: milestones, stage kinds, skills and panel titles (languagePath.ts)
    ...LANGUAGE_PATH_KEYS,
    // The Self-Study ML JSON Model's FAQ answers and fixed replies (ssmModel.ts)
    ...SSM_KEYS,
    ...Object.values(CHOICE_LABELS), CHOICE_QUESTION, INTERFACE_QUESTION,
    /*
      The dashboard's achievement badges — a name and a requirement each,
      reached as `t(BADGE_NAMES[id])` from a `v-for` over the badge list, so
      once again no source file holds the literal. The tables live in
      `dashboardProgress.ts` rather than in Home.vue precisely so this import
      is possible: a badge added without its copy fails here instead of
      rendering its raw id (`sharp-shooter`) on somebody's dashboard.
    */
    ...BADGE_STRINGS,
    /*
      The labs' own label tables.

      Every one of these is reached through a variable — `$t(pane.label)`,
      `$t(panel.title)`, `$t(column.label)`, `$t(DIFFICULTY_LABELS[…])` — so no
      source file contains the literal and the orphan scan below would report all
      144 of them. They live in `labCatalogue.ts` rather than in the components
      exactly so this import is possible: a GUI dashboard added without its
      column headings translated is 20 English words in the middle of an
      otherwise Arabic lab page, which is the "half-translated reads worse than
      untranslated" failure the whole three-language change exists to end.

      DERIVED by reading the tables, never a second hand-written list. A copy
      goes stale the day somebody renames a panel, and the symptom is a heading
      that silently reverts to English in both languages.
    */
    ...LAB_STRINGS,
    /*
      The Network Simulator's own achievement badges.

      `$t(b.title)` / `$t(b.description)` over a `v-for` in
      NetworkSimulator.vue, so neither literal appears in any source file and
      the orphan scan below would report all 22. DERIVED by reading `BADGES`
      rather than hand-listed, for the reason LAB_STRINGS is: a copy goes stale
      the day somebody renames a badge, and the symptom is a chip that silently
      reverts to English in both languages.
    */
    ...NETSIM_BADGES.flatMap(b => [b.title, b.description]),
    /*
      The practice ledger's own copy: every action's label and the reason it is
      worth what it is worth, the strike sentences, the reprimand, the lab
      scoring rules, the kind chips and every "why this earned that" line.

      All of them are spent through a variable - `$t(rule.label)`,
      `$t(message.key, message.params)`, `$t(line.reason, reasonParams(line))`,
      `$t(kindLabel(line.kind))` - so no source file holds the literal, the
      coverage scan cannot see them and the orphan scan below would report
      every one. DERIVED by reading the catalogue and calling the functions,
      never a second hand-written list.

      This one matters more than most. The whole point of the ledger is that a
      student can read WHY they were penalised; a penalty explained in English
      on an otherwise Arabic screen is a penalty that has not been explained.
    */
    ...PRACTICE_KEYS,
    /*
      The guided tour's captions - every chapter title, every step title and
      every step body.

      Spent as `$t(step.title)` and `$t(step.body)` through a variable, so no
      source file holds the literal: the coverage scan cannot see them and the
      orphan scan below would report all 133. DERIVED by walking the chapters
      rather than written out a second time.

      It matters more here than the count suggests. The tour is what somebody
      reaches for when they cannot work out what a page is FOR, and a caption
      that reverted to English on an Arabic page would be the interface failing
      at the one moment it had been asked for help.
    */
    ...TOUR_KEYS,
    /*
      Noor's own copy: her two greetings, the refusal, the four plate states,
      the three failure sentences and the eight suggestion chips.

      Spent as `$t(REFUSAL)`, `$t(stateLabel)` and `$t(chip)` through a
      variable, so no source file holds the literal and the orphan scan below
      would report every one. DERIVED from the constants in `assistantEngine.ts`
      rather than listed again here.

      The three failure sentences are the reason they are constants at all: one
      of them was written as `t('… one is ' + 'connected …')` at the call site,
      and a concatenated literal means the RUNTIME key is the joined sentence
      while every scanner sees only the first fragment — so the catalogue would
      be keyed on half a sentence and the message would render in English in
      both languages for ever.
    */
    ...ASSISTANT_KEYS,
    ...REASON_KEYS,
    ...Object.values(KIND_LABELS),
    /*
      The downloadable interview report's headings and captions. The report is
      built in a plain module and every label is spent as `tr(LABEL_KEYS[key])`,
      so no source file holds the literal. A heading that reverted to English
      would be printed into a PDF somebody keeps -- the one place a
      half-translated page cannot be refreshed away.
    */
    ...Object.values(REPORT_LABEL_KEYS),
    ...REPORT_OTHER_KEYS,
]);

for (const [id, catalogue] of CATALOGUES) {
    const missing = [...dynamicStrings]
        .filter(s => catalogue[s] === undefined && !untranslatedSet.has(s));
    ok(`${id}: every AI Chat heading and memory line is translated`,
        missing.length === 0,
        missing.length ? `${missing.length} missing: ${missing.slice(0, 8).join(' · ')}` : '');
}

for (const [id, catalogue] of CATALOGUES) {
    const missing = BADGE_STRINGS
        .filter(s => catalogue[s] === undefined && !untranslatedSet.has(s));
    ok(`${id}: every achievement badge has a name and a requirement`,
        missing.length === 0,
        missing.length ? `${missing.length} missing: ${missing.slice(0, 8).join(' · ')}` : '');
}

for (const [id, catalogue] of CATALOGUES) {
    const missing = LAB_STRINGS
        .filter(s => catalogue[s] === undefined && !untranslatedSet.has(s));
    ok(`${id}: every lab label, panel title and column heading is translated`,
        missing.length === 0,
        missing.length ? `${missing.length} missing: ${missing.slice(0, 10).join(' · ')}` : '');
}

/* ------------------------------------------------------------------ *
 * 8. `$t` is template-only
 * ------------------------------------------------------------------ */

section('8. $t is never reached from a script block');

/*
 * `blankComments` is a PREPROCESSOR, and a check whose input has been silently
 * emptied passes — which is the worst way for a check to be wrong (working rule
 * 44). So it gets a fixture of its own, asserting in BOTH directions: a marker
 * after each known trap must SURVIVE, and text that is only ever a comment must
 * NOT. Every case below is one that has actually cost something on this
 * platform.
 */
{
    const Q = String.fromCharCode(39);      // a single quote
    const D = String.fromCharCode(34);      // a double quote
    const TICK = String.fromCharCode(96);   // a backtick

    const js = (s: string) => blankComments(s, true);
    const vue = (s: string) => blankComments(s, false);

    // Offsets must not move, or `inScript` puts a match on the wrong side of a
    // <script> boundary.
    const sample = 'const a = 1; // gone\nconst KEEP = 2;';
    ok('blankComments preserves length, so every offset still holds',
        js(sample).length === sample.length, [js(sample).length, sample.length]);
    ok('...and preserves line numbers',
        js('/* one\ntwo */\nKEEP').split('\n').length === 3);
    ok('...and blanks a line comment', !js(sample).includes('gone'));
    ok('...while keeping the code around it', js(sample).includes('KEEP'));

    // The admin console's `_js_code` emptied a file from exactly this.
    const inString = 'const a = ' + Q + '/* not a comment */' + Q + '; const KEEP = 1;';
    ok('a comment marker inside a STRING is not a comment',
        js(inString).includes('/* not a comment */') && js(inString).includes('KEEP'),
        js(inString));

    // ...and from this: an odd number of backticks inside a comment.
    const oddTicks = '/* a ' + TICK + TICK + TICK + ' fence */ const KEEP = 1;';
    ok('an odd backtick count inside a comment does not swallow the file',
        js(oddTicks).includes('KEEP'), js(oddTicks));

    // `escapeString` in this repo really is `.replace(/'/g, ...)`.
    const regexQuote = 'x.replace(/[' + Q + D + ']/g, e); const KEEP = 1;';
    ok('a quote inside a REGEX LITERAL does not open a string',
        js(regexQuote).includes('KEEP'), js(regexQuote));

    // A template is not JavaScript. `<code>/api/netsim/*</code>` in
    // NetworkSimulator.vue opened a block comment that blanked 51 real calls.
    const template = '<template>\n  <code>/api/netsim/*</code>\n'
        + '  {{ $t(' + Q + 'Connect storage' + Q + ') }}\n</template>';
    ok('a slash in MARKUP is a slash, not a regex or a comment',
        vue(template).includes('Connect storage'), vue(template));

    // ...and an apostrophe in template prose must not open a string that eats
    // the next call.
    const prose = '<template>\n  <p>the user' + Q + 's chats</p>\n'
        + '  {{ $t(' + Q + 'New chat' + Q + ') }}\n</template>';
    ok('an apostrophe in template prose does not swallow the next key',
        vue(prose).includes('New chat'), vue(prose));

    // What it is FOR: a comment describing a call is not a call.
    const doc = '<template><span>{{ $t(' + Q + 'Real' + Q + ') }}</span></template>\n'
        + '<script setup lang="ts">\n'
        + '// reached as $t(' + Q + 'Documented' + Q + '), never written out\n'
        + 'const x = 1;\n</script>';
    ok('a key named only in a comment is not a use',
        !vue(doc).includes('Documented'), vue(doc));
    ok('...while a real call beside it survives', vue(doc).includes('Real'));

    // An HTML comment in a template is not a call either.
    ok('nor is one in an HTML comment',
        !vue('<template><!-- $t(' + Q + 'Ghost' + Q + ') --></template>').includes('Ghost'));
}


const inScript = uses.filter(u => u.global && u.inScript);
ok('no `$t(` inside a <script> block or a .ts file',
    inScript.length === 0,
    inScript.slice(0, 6).map(u => `${u.file}: ${u.key.slice(0, 50)}`).join('\n        ')
    + (inScript.length ? '\n        use `useI18n()` — $t is a template global and is undefined in script' : ''));

/* ------------------------------------------------------------------ *
 * 9. Orphans
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * 8b. The netsim badges are covered in both languages
 * ------------------------------------------------------------------ */

section('8b. Every Network Simulator badge is translated');

/**
 * The POSITIVE half of exempting them from the orphan scan.
 *
 * Check 9 cannot see these keys, so without this they would be exempt from
 * everything: a badge added without its copy would render an English chip on an
 * otherwise Arabic page and no check anywhere would say so. Verified against
 * the exported table, exactly as check 7 verifies the sidebar's labels and as
 * `BADGE_STRINGS` covers the dashboard's.
 */
for (const [id, catalogue] of CATALOGUES) {
    const gaps = NETSIM_BADGES.flatMap(b => [b.title, b.description])
        .filter(key => !(catalogue as Record<string, unknown>)[key]);
    ok(`${id}: all ${NETSIM_BADGES.length} netsim badges have a name and a requirement`,
        gaps.length === 0,
        gaps.slice(0, 8).map(k => JSON.stringify(k)).join(', '));
}

/* ------------------------------------------------------------------ *
 * 8c. The netsim curriculum catalogue cannot go stale
 * ------------------------------------------------------------------ */

section('8c. The Network Simulator curriculum catalogue is current');

/**
 * The netsim lessons are a compiled-in TypeScript catalogue with their
 * translations in a JSON file beside them, keyed on the lesson id
 * (`src/netsim/i18n/`). That keying is what makes this check necessary: rename
 * a lesson, reorder its objectives or add a quiz option and the JSON does not
 * become WRONG, it becomes UNREACHABLE -- the overlay finds no entry, every
 * accessor falls back to English, and the page renders exactly as it does for a
 * reader who has not been translated yet. There is no error, no warning and
 * nothing different to look at.
 *
 * So: every id in the catalogue must still be a lesson, and every list must
 * still be the length the English is. A LONGER translated list is the one that
 * matters -- `pickList` maps over the English, so extra elements are silently
 * dropped and a quiz option nobody can pick looks like a translation that simply
 * omitted it.
 *
 * A MISSING entry is deliberately NOT a failure. These files are filled in over
 * many runs against a rate-limited provider, so "not translated yet" is the
 * normal state of a partly-finished language and must not gate the build. What
 * is checked is that what IS there is reachable and the right shape.
 */
const netsimLessonIds = new Set(NETSIM_LESSONS.map(l => l.id));
const netsimTrackIds = new Set(NETSIM_TRACKS.map(t => t.id));

for (const [id, cat] of [['ar', netsimAr], ['zh', netsimZh]] as const) {
    const lessons = (cat as { lessons?: Record<string, any> }).lessons || {};
    const tracks = (cat as { tracks?: Record<string, any> }).tracks || {};

    const strayLessons = Object.keys(lessons).filter(k => !netsimLessonIds.has(k));
    ok(`${id}: every netsim lesson it translates still exists`,
        strayLessons.length === 0,
        strayLessons.slice(0, 6).join(', '));

    const strayTracks = Object.keys(tracks).filter(k => !netsimTrackIds.has(k));
    ok(`${id}: every netsim track it translates still exists`,
        strayTracks.length === 0,
        strayTracks.slice(0, 6).join(', '));

    const badShapes: string[] = [];
    const badTasks: string[] = [];
    for (const lesson of NETSIM_LESSONS) {
        const entry = lessons[lesson.id];
        if (!entry) continue;
        if (Array.isArray(entry.objectives)
            && entry.objectives.length > lesson.objectives.length) {
            badShapes.push(`${lesson.id}/objectives`);
        }
        if (Array.isArray(entry.keyTerms)
            && entry.keyTerms.length > lesson.keyTerms.length) {
            badShapes.push(`${lesson.id}/keyTerms`);
        }
        if (Array.isArray(entry.quiz) && entry.quiz.length > (lesson.quiz?.length || 0)) {
            badShapes.push(`${lesson.id}/quiz`);
        }
        (entry.quiz || []).forEach((q: any, i: number) => {
            const English = lesson.quiz?.[i];
            if (English && Array.isArray(q?.options)
                && q.options.length > English.options.length) {
                badShapes.push(`${lesson.id}/quiz/${i}/options`);
            }
        });
        // Tasks are KEYED ON TASK ID, so a key that is not one is a translation
        // attached to nothing -- which is what a positional catalogue would
        // produce and is invisible on the page.
        const ids = new Set(lesson.tasks.map(t => t.id));
        for (const key of Object.keys(entry.tasks || {})) {
            if (!ids.has(key)) badTasks.push(`${lesson.id}/${key}`);
        }
    }
    ok(`${id}: no translated list is longer than the English it overlays`,
        badShapes.length === 0, badShapes.slice(0, 6).join(', '));
    ok(`${id}: every translated task id is a real task of that lesson`,
        badTasks.length === 0, badTasks.slice(0, 6).join(', '));
}

section('9. No catalogue entry has been orphaned by a reword');

/**
 * The sidebar's labels are reached as `$t(row.entry.text)` — a dynamic key, so
 * no source file contains the literal `$t('Courses')` and all 70-odd of them
 * would read as orphans. They are not orphans; they are the one set of keys
 * whose call site is a variable, which is exactly why check 7 verifies them
 * against `appNav.ts` instead of against the source scan.
 *
 * `dynamicStrings` is the AI Chat's version of the same thing — its date
 * headings and its memory sentence — and it is exempt here for the same reason
 * and verified positively in the same place.
 */
// A GUI panel's empty-state line is rendered as `$t(panel.empty)` by
// LabGui.vue, so it too is reached through a variable. It is exempt from the
// orphan scan only - an empty-state line that is not translated YET is a gap,
// and the coverage report is where gaps are counted.
const panelEmpties = new Set<string>(Object.values(GUI_PANELS).flat()
    .map(panel => panel.empty || '').filter(Boolean));

for (const [id, catalogue] of CATALOGUES) {
    const orphans = Object.keys(catalogue)
        .filter(k => !usedKeys.has(k) && !navStrings.has(k) && !dynamicStrings.has(k)
            && !panelEmpties.has(k));
    ok(`${id}: every entry is asked for by some source file`,
        orphans.length === 0,
        orphans.length
            ? `${orphans.length} orphaned — the English was probably reworded, so these strings have\n        silently reverted to English:\n        ${orphans.slice(0, 12).map(o => JSON.stringify(o.slice(0, 60))).join('\n        ')}`
            : '');
}

/* ------------------------------------------------------------------ *
 * 10. The deliberately-untranslated list cannot rot
 * ------------------------------------------------------------------ */

section('10. The untranslated allow-list is current');

/**
 * `usedKeys` is the SOURCE scan, and three sets of keys are legitimately absent
 * from it because their call site is a variable: the sidebar's labels, the AI
 * Chat's headings, and the labs' panel titles and column headings. Allow-listing
 * `S3` or `Pods` would otherwise read as a stale entry — the check would be
 * telling us to remove the one thing keeping `S3` from being translated.
 */
const reachable = new Set<string>([...usedKeys, ...navStrings, ...dynamicStrings,
    ...panelEmpties]);
const staleAllow = untranslated.filter(k => !reachable.has(k));
ok('every allow-listed key is still used in the app',
    staleAllow.length === 0,
    staleAllow.slice(0, 10).map(k => JSON.stringify(k)).join('\n        '));

const pointlessAllow = untranslated.filter(k => ar[k] !== undefined || zh[k] !== undefined);
ok('nothing is both allow-listed and translated',
    pointlessAllow.length === 0,
    pointlessAllow.slice(0, 10).map(k => JSON.stringify(k)).join('\n        '));

/* ------------------------------------------------------------------ *
 * 11. Speech
 * ------------------------------------------------------------------ */

section('11. A voice is never cast in the wrong language');

const DEVICE = [
    { name: 'Microsoft David - English (United States)', lang: 'en-US', localService: true },
    { name: 'Microsoft Zira - English (United States)', lang: 'en-US', localService: true },
    { name: 'Microsoft Hamed - Arabic (Saudi)', lang: 'ar-SA' },
    { name: 'Microsoft Salma - Arabic (Egypt)', lang: 'ar-EG' },
    { name: 'Microsoft Xiaoxiao Online (Natural) - Chinese (Mainland)', lang: 'zh-CN' },
    { name: 'Microsoft Yunxi Online (Natural) - Chinese (Mainland)', lang: 'zh-CN' },
];

// The whole point of `pickVoice`. An assigned `utterance.voice` OVERRIDES
// `utterance.lang`, so a foreign voice reads the characters with the wrong
// phonetics — reported on the newscast as "it reads mixed words, not Arabic".
ok('a language with no device voice returns null, never a foreign voice',
    pickVoice(DEVICE.filter(v => v.lang.startsWith('en')), 'zh') === null
    && pickVoice(DEVICE.filter(v => v.lang.startsWith('en')), 'ar') === null);

ok('an empty voice list is null rather than a crash',
    pickVoice([], 'en') === null && !canSpeak([], 'ar'));

ok('a regional voice satisfies its language — ar-EG is an Arabic voice',
    voicesFor(DEVICE, 'ar').length === 2 && canSpeak(DEVICE, 'ar'));

ok('every cast voice is in the language it was asked for',
    LOCALES.every(l => {
        const v = pickVoice(DEVICE, l.id);
        return v === null || v.lang.toLowerCase().startsWith(l.speechPrefix);
    }));

// Microsoft names its Chinese voices in pinyin and the gender is not guessable
// from the romanisation: Yunxi/Yunjian/Yunyang are all male and share `Yun`,
// Xiaoxiao/Xiaoyi/Xiaohan are all female and share `Xiao`.
ok('Chinese voices are gendered from the known table, not from hints',
    pickVoice(DEVICE, 'zh', 'male')?.name.includes('Yunxi') === true
    && pickVoice(DEVICE, 'zh', 'female')?.name.includes('Xiaoxiao') === true);

ok('Arabic and English voices are gendered correctly too',
    pickVoice(DEVICE, 'ar', 'male')?.name.includes('Hamed') === true
    && pickVoice(DEVICE, 'ar', 'female')?.name.includes('Salma') === true
    && pickVoice(DEVICE, 'en', 'male')?.name.includes('David') === true
    && pickVoice(DEVICE, 'en', 'female')?.name.includes('Zira') === true);

ok('a device with one voice per language cannot field a pair',
    hasGenderedPair(DEVICE, 'zh')
    && !hasGenderedPair(DEVICE.filter(v => v.name.includes('Xiaoxiao')), 'zh'));

// `naayf` is Microsoft's MALE Saudi voice and used to be in both lists, so its
// score cancelled to zero and it was cast at random. `ali` inside `Australia`
// is the other half of the same bug.
ok('the gender table is matched whole-word: no name is in both genders',
    Object.entries(_KNOWN_GENDER).every(([name, g]) =>
        g === 'male' || g === 'female') && _KNOWN_GENDER['naayf'] === 'male');

/**
 * The newscast keeps its own copy of the gender table (working rule 10's cost,
 * paid deliberately — its casting is F0-measured and two-anchor, and merging
 * would make it depend on a general-purpose module). What must not happen is
 * the two DISAGREEING about a name they both know: a voice that is male on the
 * newscast and female in the interview room is one bug wearing two faces.
 */
const newscastSrc = fs.readFileSync(
    path.resolve('src/components/newscast/newscastEngine.ts'), 'utf8');
const nsTable = newscastSrc.match(/const KNOWN_GENDER[\s\S]*?\n\};/)?.[0] ?? '';
const nsPairs = [...nsTable.matchAll(/(\w+):\s*'(female|male)'/g)]
    .map(m => [m[1], m[2]] as [string, string]);
const disagreements = nsPairs.filter(([name, g]) =>
    _KNOWN_GENDER[name] !== undefined && _KNOWN_GENDER[name] !== g);

ok('the newscast\'s gender table and speech.ts do not disagree about any name',
    nsPairs.length > 0 && disagreements.length === 0,
    nsPairs.length === 0
        ? 'could not read KNOWN_GENDER out of newscastEngine.ts'
        : disagreements.map(([n, g]) => `${n}: newscast=${g} speech=${_KNOWN_GENDER[n]}`).join(', '));

/* ------------------------------------------------------------------ *
 * 12. The runtime, end to end
 * ------------------------------------------------------------------ */

section('12. Switching language actually switches the language');

/*
 * Everything above tests the ENGINE — `translate(localeId, key)` with the
 * locale passed in. None of it proves the thing a reader does: press a button
 * and see the page change. That needs `runtime.ts`, which is the only file here
 * that imports Vue, holds the one reactive ref, and is what `$t` is bound to.
 *
 * Worth its own section because the two can come apart in a way nothing else
 * would catch: a catalogue registered under the wrong id, a `setLocale` that
 * writes the ref but not the document, an `aiLanguage()` reading a different
 * variable from `t()`. Every one of those leaves 45 green checks and a page
 * that does not translate.
 */
{
    // Imported here rather than at the top of the file: it pulls in Vue, and
    // the plain modules above are deliberately loadable without it.
    const runtime = await import('../../src/i18n/runtime');

    runtime.setLocale('en');
    const englishSample = runtime.t('Cancel');

    runtime.setLocale('ar');
    ok('setLocale("ar") makes t() answer in Arabic',
        runtime.t('Cancel') === 'إلغاء',
        `got ${JSON.stringify(runtime.t('Cancel'))}`);

    ok('...and the locale object follows, direction and all',
        runtime.locale.value.id === 'ar'
        && runtime.isRtl.value === true
        && runtime.dir.value === 'rtl');

    // The AI half reads the same ref as the interface half. If it did not, a
    // reader would get an Arabic page and an English interviewer — which is the
    // failure working rule 39 exists for.
    ok('...and aiLanguage() reads the same choice, so the model agrees with the page',
        runtime.aiLanguage() === 'ar'
        && runtime.aiLanguageHeaders()['X-SFS-Language'] === 'ar');

    runtime.setLocale('zh');
    ok('setLocale("zh") makes t() answer in Chinese',
        runtime.t('Cancel') === '取消',
        `got ${JSON.stringify(runtime.t('Cancel'))}`);

    ok('...and Chinese does NOT flip the layout',
        runtime.isRtl.value === false && runtime.dir.value === 'ltr');

    // Interpolation and plurals through the runtime rather than the engine.
    ok('a placeholder is filled in the translated string',
        runtime.t('Page {v0} of {v1}', { v0: 2, v1: 9 }) === '第 2 页，共 9 页',
        `got ${JSON.stringify(runtime.t('Page {v0} of {v1}', { v0: 2, v1: 9 }))}`);

    runtime.setLocale('ar');
    ok('tc() picks an Arabic plural form by count',
        runtime.tc('{n} unread', 1) !== runtime.tc('{n} unread', 5)
        && runtime.tc('{n} unread', 2) !== runtime.tc('{n} unread', 5));

    runtime.setLocale('en');
    ok('and going back to English returns the key itself, unchanged',
        runtime.t('Cancel') === 'Cancel' && englishSample === 'Cancel');
}

/* ------------------------------------------------------------------ *
 * 13. Coverage
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * RTL corrections that correct nothing
 * ------------------------------------------------------------------ */

/*
 * EVERY CLASS `rtl.css` NAMES MUST EXIST SOMEWHERE ELSE.
 *
 * This is the check that had to exist, and it is here rather than in
 * `check:cssleaks` because the failure it catches is a *language* failure: the
 * page is correct in English and broken in Arabic, so nobody working in English
 * can see it and no other check looks at `dir` at all.
 *
 * `rtl.css` is the one stylesheet on the platform whose entire job is to
 * correct declarations another file has already made. That makes it uniquely
 * fragile in a way no amount of care in the file itself can fix: a selector
 * that names a class which does not exist is not an error, it is not a warning,
 * and it is not visibly different from a correction that is working. It just
 * silently does nothing.
 *
 * It had three of them, and together they broke the mobile drawer in Arabic for
 * the whole life of the file. `.sidebar.mobile-hidden` and `.sidebar.is-closed`
 * were invented names — `SideNav.vue` uses `.active` — and `.mobile-menu-btn`
 * was a guess at `.mobile-toggle`. The consequence was not a missing
 * correction: the rule that DID match re-pinned the rail to `right: 0`, and the
 * rule that was supposed to park it off-screen never ran, so the closed drawer
 * sat `position: fixed` in the middle of the viewport with the page flowing
 * underneath it. Reported as the side menu being "destroyed and mixed into the
 * pages".
 *
 * A class is "defined" if any other stylesheet declares it, or any template
 * mentions it in a `class` / `:class` binding. That is deliberately generous —
 * the point is to catch a name that exists NOWHERE, which is always a typo or a
 * rename nobody carried across, and never a judgement call.
 */
section('14. rtl.css corrects something that exists');

const CSS_DIR = path.resolve('src/assets/css');
const RTL_CSS = path.join(CSS_DIR, 'rtl.css');

/** Class names appearing in the selector half of a stylesheet. */
function classesInCss(source: string): Set<string> {
    const found = new Set<string>();
    // Strip comments and declaration blocks, so a `content: '.foo'` or a note
    // in prose cannot register as a selector.
    const selectorsOnly = source
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\{[^{}]*\}/g, '{}');
    for (const m of selectorsOnly.matchAll(/\.(-?[A-Za-z_][\w-]*)/g)) found.add(m[1]);
    return found;
}

const rtlSource = fs.readFileSync(RTL_CSS, 'utf8');
const rtlClasses = classesInCss(rtlSource);

const defined = new Set<string>();
for (const name of fs.readdirSync(CSS_DIR)) {
    if (!name.endsWith('.css') || name === 'rtl.css') continue;
    for (const c of classesInCss(fs.readFileSync(path.join(CSS_DIR, name), 'utf8'))) defined.add(c);
}
for (const extra of ['src/style.css']) {
    if (fs.existsSync(extra)) {
        for (const c of classesInCss(fs.readFileSync(extra, 'utf8'))) defined.add(c);
    }
}

// Templates, including `<style scoped>` blocks and every `class` / `:class`
// binding — a class applied only from a component and styled only in a scoped
// block is still a real class.
const walkVue = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) { walkVue(full); continue; }
        if (!full.endsWith('.vue')) continue;
        const src = fs.readFileSync(full, 'utf8');
        for (const c of classesInCss(src)) defined.add(c);
        for (const m of src.matchAll(/:?class\s*=\s*"([^"]*)"/g)) {
            for (const c of m[1].matchAll(/[\w-]+/g)) defined.add(c[0]);
        }
        for (const m of src.matchAll(/'([\w-]+)'\s*:/g)) defined.add(m[1]);
    }
};
walkVue(path.resolve('src'));

/*
 * The allow-list, and why it is a list of names with a reason each rather than
 * a pattern.
 *
 * Two kinds of class in `rtl.css` legitimately match nothing in `src/`:
 *
 *  1. **A hook this file OFFERS.** `class="sfs-ltr"` on a uuid is the documented
 *     way to stop the bidi algorithm rearranging its hyphens. Nothing has to be
 *     using it yet for the rule to be correct — it is an interface, and an
 *     unused interface is a real state.
 *  2. **A class rendered by something that is not in `src/`.** `highlight.js`
 *     emits `.hljs`, an editor emits `.cm-editor`, and neither appears in any
 *     file here. Pinning those left-to-right is the single most valuable rule in
 *     the file (a shell command with its pipe relocated is a command that does
 *     not run), and it cannot be verified from this repository.
 *
 * Everything else is a typo, and the triage that produced this list found three:
 * `.stage` (the newscast uses `studio__stage`), `.terminal` (`lab.css` calls it
 * `terminal-wrapper`) and `.comment-text` (the research screens use
 * `rf-comment-text`). All three were corrections that silently did nothing.
 *
 * An entry that becomes defined is REMOVED, and the check below fails until it
 * is — the same rule `check:cssleaks` applies to its own exceptions and for the
 * same reason: a list that may contain dead entries is a list nobody trusts, and
 * an exemption left behind is an exemption that hides the next real typo.
 */
const RTL_ALLOWED_ORPHANS: Record<string, string> = {
    // Hooks this file offers to templates.
    'sfs-noflip': 'the escape hatch back out of .sfs-flip (used by LessonTrail)',
    'sfs-ltr': 'pin a machine identifier left-to-right',
    'uuid': 'bidi isolation for an id printed in prose',
    'record-id': 'as above',
    'external-id': 'as above',
    'nav-arrow': 'directional glyph hook',
    'back-arrow': 'directional glyph hook',
    'chevron': 'directional glyph hook — note `.nav-more-chevron` is a DISCLOSURE '
        + 'caret pointing down, and is deliberately not mirrored',
    'collapse-btn': 'the absolutely-positioned rail handle some layouts use',
    'bar-fill': 'a meter fill positioned with `left`',
    'meter__fill': 'as above',
    'msg-body': 'chat bubble text, for `unicode-bidi: plaintext`',
    'bubble__text': 'as above',
    // Rendered outside src/.
    'hljs': 'highlight.js emits this — code must never render right-to-left',
    'lab-output': 'sandbox output, inserted as text at runtime',
};

const staleAllowances = Object.keys(RTL_ALLOWED_ORPHANS)
    .filter(c => defined.has(c))
    .sort();
ok('no allow-listed rtl.css orphan has since become a real class',
    staleAllowances.length === 0,
    staleAllowances.length
        ? `these are defined now, so remove them from RTL_ALLOWED_ORPHANS: ${staleAllowances.join(', ')}`
        : '');

const orphanRtl = [...rtlClasses]
    .filter(c => !(c in RTL_ALLOWED_ORPHANS) && !defined.has(c))
    .sort();

ok('every class rtl.css corrects exists somewhere else',
    orphanRtl.length === 0,
    orphanRtl.length
        ? `rtl.css names ${orphanRtl.length} class(es) nothing else defines, so the `
          + `correction silently does nothing:\n        ${orphanRtl.join(', ')}`
        : '');

/*
 * The mobile drawer specifically, because it is the one that was broken and the
 * one whose breakage is worst. `side-nav.css` parks the closed drawer with a
 * transform inside a `max-width` query; a right-pinned drawer parked with a
 * NEGATIVE translate is on-screen, so the sign is the whole bug. Assert the
 * correction exists, is inside a media query, and pushes the right way.
 */
const sideNav = fs.readFileSync(path.join(CSS_DIR, 'side-nav.css'), 'utf8');
const parksNegative = /\.sidebar[^{}]*\{[^{}]*translateX\(-100%\)/.test(sideNav);
ok('side-nav.css still parks the mobile drawer at translateX(-100%)', parksNegative,
    'if this moved, the RTL correction below is describing a layout that no longer exists');

const rtlMedia = rtlSource.match(/@media[^{]*max-width:\s*768px[^{]*\{([\s\S]*?)\n\}/);
ok('rtl.css corrects the parked drawer inside a max-width: 768px query',
    !!rtlMedia && /translateX\(100%\)/.test(rtlMedia[1]),
    'outside the query the correction would also translate the DESKTOP rail off-screen');
ok('rtl.css brings the open drawer back to translateX(0)',
    !!rtlMedia && /\.sidebar\.active[\s\S]*translateX\(0\)/.test(rtlMedia[1]),
    'the parked rule matches the open drawer too, so this has to be restated');

section('13. Coverage');

const byArea = new Map<string, Set<string>>();
for (const use of uses) {
    const area = use.file.split('/').slice(0, 2).join('/');
    if (!byArea.has(area)) byArea.set(area, new Set());
    byArea.get(area)!.add(use.key);
}

const translatable = [...usedKeys].filter(k => !untranslatedSet.has(k));

for (const [id, catalogue] of CATALOGUES) {
    const done = translatable.filter(k => catalogue[k] !== undefined).length;
    const pct = Math.round((done / translatable.length) * 1000) / 10;
    console.log(`  ${id}: ${done} / ${translatable.length} translatable keys — ${pct}%`);
}
console.log(`  (${untranslated.length} keys deliberately left in English — see tools/i18n-check/untranslated.json)`);

if (process.argv.includes('--gaps')) {
    console.log('\n  Untranslated, by area:');
    const areas = [...byArea.entries()].sort((a, b) => b[1].size - a[1].size);
    for (const [area, keys] of areas) {
        const missing = [...keys].filter(k =>
            !untranslatedSet.has(k) && (ar[k] === undefined || zh[k] === undefined));
        if (!missing.length) continue;
        console.log(`\n  ### ${area} (${missing.length})`);
        for (const k of missing.sort()) console.log(`  ${k}`);
    }
    /*
      AND THE KEYS THAT ARE NOT IN ANY SOURCE FILE, which `byArea` cannot see:
      a panel title, a column heading, a badge name and an AI Chat date
      heading are all reached through a VARIABLE, so no template holds the
      literal and the scan above finds none of them. Three checks a few
      hundred lines up fail on exactly those, and a `--gaps` report that
      omitted them was telling somebody their worklist was empty while the
      suite was red about 280 keys.
    */
    for (const [area, keys] of [
        ['lab panels and columns', LAB_STRINGS],
        ['achievement badges', BADGE_STRINGS],
        ['AI Chat headings and memory', [...dynamicStrings]],
    ] as Array<[string, string[]]>) {
        const missing = keys.filter(k =>
            !untranslatedSet.has(k) && (ar[k] === undefined || zh[k] === undefined));
        if (!missing.length) continue;
        console.log(`\n  ### ${area} — reached through a variable (${missing.length})`);
        for (const k of [...new Set(missing)].sort()) console.log(`  ${k}`);
    }
}

/* ------------------------------------------------------------------ *
 * Result
 * ------------------------------------------------------------------ */

console.log('');
if (failures) {
    console.log(`FAIL — ${failures} of ${checks} checks failed.`);
    process.exit(1);
}
console.log(`All ${checks} checks passed.`);

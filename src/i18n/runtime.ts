/**
 * The reactive half of i18n, and the only file here that imports Vue.
 *
 * `locales.ts`, `index.ts` and `speech.ts` are plain so `npm run check:i18n`
 * can load them in node. This holds the one piece of state everything reads —
 * which language is on — and publishes it two ways:
 *
 *  - `useI18n()` for `<script setup>`;
 *  - `$t` / `$tc` / `$n` / `$d` / `$rtl` as global properties, so a template
 *    needs no import at all.
 *
 * ============================================================
 * WHY GLOBAL PROPERTIES, WHEN A COMPOSABLE IS THE MODERN ANSWER
 * ============================================================
 *
 * Because there are 62 views and ~40 components, and the difference between
 * `{{ $t('Save') }}` and `import { useI18n } from '@/i18n/runtime'` + a line in
 * every `<script setup>` is ~100 files' worth of edits that buy nothing. A
 * global is the right tool when the thing being reached for is genuinely global
 * and the alternative is boilerplate in every single consumer.
 *
 * The composable exists too, and is what `<script setup>` should use: a global
 * property is only visible to the template compiler, so `$t` in script is
 * `undefined`. That asymmetry is the one sharp edge here and `check:i18n`
 * fails on `$t(` appearing inside a `<script` block.
 *
 * ============================================================
 * HOW THE REACTIVITY WORKS, AND WHY `t` IS A PLAIN FUNCTION
 * ============================================================
 *
 * `t()` reads `current.value` on every call. Called during a component's
 * render, that read is tracked by the render effect, so changing the language
 * re-renders every component that translated anything — which is every
 * component. No `computed`, no key on `<router-view>`, no reload.
 *
 * The state is a module-level `ref` rather than a Pinia store on purpose. The
 * theme is a store because something *else* asks it questions (the picker, the
 * 3D background, the chart rebuild); the locale is asked by every render in the
 * app, and routing that through a store means every consumer needs a Pinia
 * instance — including the three places that translate outside a component
 * (`notificationEvents`, the `store/userchat` chime, `api.ts`'s error text),
 * where there may not be one yet.
 */

import { ref, computed, type App } from 'vue';

import {
    applyLocale, initialLocaleId, writeStoredLocale,
} from './apply';
import {
    catalogueFor, formatCurrency, formatDate, formatNumber, formatRelative, register,
    translate, type Catalogue, type Params,
} from './index';
import {
    BUNDLED_LOCALES, DEFAULT_LOCALE_ID, LOCALES, getLocale, type Locale, type LocaleId,
} from './locales';
import {
    field as recordField, matches as recordMatches, byField as byRecordField,
    list as recordList, nested as recordNested,
    type Translatable,
} from './records';

import ar from './messages/ar';
import zh from './messages/zh';

/* ------------------------------------------------------------------ *
 * The catalogues
 * ------------------------------------------------------------------ */

// Registered eagerly rather than lazily, and that is a considered trade.
//
// Lazy-loading a catalogue per language is the textbook answer and it is wrong
// here: switching language would then be an async operation that can fail, so
// the picker needs a spinner, an error state and a rollback — for two objects
// that gzip to a few tens of kilobytes on a bundle that already ships three.js.
// The cost of being wrong the other way is a reader who picks Arabic, sees
// English for 400ms, and reports it.
register('ar', ar);
register('zh', zh);

// The other twelve (added 2026-11-29) are JSON files, one chunk each, loaded
// only for the reader who picks that language. Eager, they would put ~1.2 MB
// of catalogues nobody reads into the entry chunk every visitor downloads
// (working rule 47). `_i18n/fill_ui.py` writes them; a key not there yet
// renders in English, exactly as an untranslated ar/zh key does.
const LAZY = import.meta.glob<Catalogue>('./messages/*.json', { import: 'default' });
const loading = new Map<string, Promise<void>>();

/** Bumped when a catalogue arrives, so every `t()` re-evaluates. */
const catalogueVersion = ref(0);

/** Load one locale's catalogue. Never rejects: a failure leaves English. */
export function loadCatalogue(id: LocaleId): Promise<void> {
    if (id === DEFAULT_LOCALE_ID || BUNDLED_LOCALES.includes(id) || catalogueFor(id)) {
        return Promise.resolve();
    }
    const cached = loading.get(id);
    if (cached) return cached;
    const loader = LAZY[`./messages/${id}.json`];
    const promise = loader
        ? loader().then(catalogue => {
            register(id, catalogue || {});
            catalogueVersion.value += 1;
        }).catch(error => {
            loading.delete(id);
            console.warn(`i18n: the ${id} catalogue did not load`, error);
        })
        : Promise.resolve();
    loading.set(id, promise);
    return promise;
}

/* ------------------------------------------------------------------ *
 * The state
 * ------------------------------------------------------------------ */

const current = ref<LocaleId>(DEFAULT_LOCALE_ID);

/**
 * Resolve and apply the opening language.
 *
 * `main.ts` has already called `bootstrapLocale()` so the first paint is the
 * right way round before Vue exists; this brings the reactive state into line
 * with what is on the document rather than applying it a second time.
 */
export function initLocale(): Promise<void> {
    current.value = initialLocaleId();
    applyLocale(getLocale(current.value));
    return loadCatalogue(current.value);
}

/**
 * Switch language. Persisted, so the next visit opens in it.
 *
 * Also re-applies the document attributes, which is what mirrors the layout —
 * `dir` on `<html>` is the only thing that actually flips anything.
 */
export function setLocale(id: LocaleId): void {
    const locale = getLocale(id);
    const changed = locale.id !== current.value;
    writeStoredLocale(locale.id);
    if (changed && typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
        // RELOAD, deliberately. Records now arrive carrying only the reader's
        // language (`?lang=` on every GET, see api.ts), so the data already on
        // screen has no copy in the new one; and the catalogue may be a chunk
        // that is not loaded yet. A reload re-fetches both in one clean pass.
        window.location.reload();
        return;
    }
    current.value = locale.id;
    applyLocale(locale);
}

export const localeId = computed<LocaleId>(() => current.value);
export const locale = computed<Locale>(() => getLocale(current.value));
export const isRtl = computed<boolean>(() => locale.value.direction === 'rtl');
export const dir = computed<'ltr' | 'rtl'>(() => locale.value.direction);

/* ------------------------------------------------------------------ *
 * The functions everything calls
 * ------------------------------------------------------------------ */

/** Translate. The key is the English text — see `index.ts`. */
export function t(key: string, params?: Params): string {
    void catalogueVersion.value;
    return translate(current.value, key, params);
}

/**
 * Translate with a count.
 *
 * `tc('{n} unread', 3)` — the count is passed separately AND merged into the
 * params as `n`, so a message never has to name it twice. Arabic has six plural
 * forms and Chinese has one; both are handled by the catalogue's shape rather
 * than by anything the caller does.
 */
export function tc(key: string, count: number, params?: Params): string {
    void catalogueVersion.value;
    return translate(current.value, key, { n: count, ...params }, count);
}

/* ------------------------------------------------------------------ *
 * A RECORD's own text
 * ------------------------------------------------------------------ */

/*
 * `$td(course, 'title')` -- "translate data".
 *
 * The retraction of a comment that used to sit a few lines below this one, in
 * `aiLanguageHeaders`: it said that "everything else on the platform stores and
 * returns records, and a record has no language". True of a RECORD, and never
 * true of the TEXT ON one -- a course title, a lesson name, a plan, an exam
 * question are all written by the platform for a reader to read. Every backend
 * that holds such text now carries `utils/translations.py` and answers with a
 * `translations` map beside the English.
 *
 * A separate global from `$t` on purpose, and the difference is worth being able
 * to see at a glance in a template: `$t` takes a KEY out of a catalogue this
 * repo ships, `$td` takes a RECORD that arrived over the network. A missing
 * catalogue entry is a gap in our own work; a missing translation on a record is
 * something an operator has not typed yet. They are reported differently, fixed
 * by different people, and conflating them would make the coverage number in
 * `check:i18n` mean nothing.
 *
 * Reactive, so switching language re-renders every title on the page without a
 * refetch -- the record already carries all three.
 */
export function td(record: Translatable | null | undefined, name = 'title'): string {
    return recordField(record, name, current.value);
}

/**
 * `$tdl(lab, 'objectives')` -- a LIST field of a record, element-wise.
 *
 * A third global rather than making `$td` polymorphic, for the reason `$td` is
 * separate from `$t`: a template should say what shape it is rendering. `$td`
 * returns a string and is interpolated; `$tdl` returns an array and is
 * `v-for`-ed, and a `$td` that sometimes returned an array would render
 * `a,b,c` into the page the first time somebody pointed it at a list.
 */
export function tdl(record: Translatable | null | undefined, name: string): string[] {
    return recordList(record, name, current.value);
}

/**
 * `$tdn(lab, 'tasks', task.id, 'title', task.title)` -- a keyed sub-record.
 *
 * The English is passed IN as the fallback rather than looked up, because the
 * sub-record is the caller's own object: the row is `task`, not
 * `lab.tasks[task.id]`, so this cannot reach the English itself and a helper
 * that returned `''` on a miss would blank every untranslated task title.
 */
export function tdn(
    record: Translatable | null | undefined,
    name: string,
    key: string,
    sub: string,
    fallback = '',
): string {
    return recordNested(record, name, key, sub, current.value, fallback);
}

/** Does this record match a filter box, in ANY language it carries? See `records.ts`. */
export function tdMatches(
    record: Translatable | null | undefined,
    names: readonly string[],
    query: string,
): boolean {
    return recordMatches(record, names, query);
}

/** A comparator over the DISPLAYED text, in the reader's own collation. */
export function tdSort<T extends Translatable>(name = 'title') {
    return byRecordField<T>(name, current.value);
}

/** A number, in the reader's digits. See `formatNumber` for when NOT to use it. */
export function n(value: number, options?: Intl.NumberFormatOptions): string {
    return formatNumber(current.value, value, options);
}

export function d(value: Date | string | number, options?: Intl.DateTimeFormatOptions): string {
    return formatDate(current.value, value, options);
}

export function rel(value: Date | string | number): string {
    return formatRelative(current.value, value);
}

export function money(amount: number | string, currency = 'JOD'): string {
    return formatCurrency(current.value, amount, currency);
}

/**
 * The language to ask a backend to answer in.
 *
 * One name for it, used by every service call, so "which spelling does this
 * endpoint want" is answered once. Every AI-facing endpoint on apps 27, 33 and
 * 36 takes this exact set of three codes, and `language.py` on the backend
 * normalises anything else rather than refusing it — see the platform guide.
 */
export function aiLanguage(): LocaleId {
    return current.value;
}

/**
 * The header that tells a backend which language to answer in.
 *
 * ============================================================
 * SPENT PER SERVICE, NEVER IN `ApiService.getHeaders()`
 * ============================================================
 *
 * `X-SFS-Language` is a custom header, so it is never CORS-simple: it triggers
 * a preflight, and a browser fails THE WHOLE REQUEST — not just the header —
 * when the server's `Access-Control-Allow-Headers` does not list it. Twenty of
 * this platform's backends declare an explicit list. Set globally, every screen
 * would stop working against all twenty until all twenty had been deployed,
 * and the frontend deploys on its own schedule.
 *
 * So this is called by the three services that actually need it — the AI chat
 * and the network simulator's assistant (app 27), the job interview and
 * Toastmasters rooms (app 27), the CV Builder (app 33) and the newscast's
 * speech (app 36). Everything else on the platform stores and returns records,
 * and a record does not have to be ASKED for a language: the services holding
 * reader-facing text answer with all three at once and `$td` picks (see
 * `records.ts`). That is why this header is still only on three services rather
 * than becoming the platform-wide mechanism -- a record's text is the same in
 * every request, so sending it once costs no preflight anywhere and needs no
 * backend redeployed in step with this bundle.
 *
 * `language.py` on those services reads the request BODY first and this second,
 * so a call with a real reason to override — the newscast asking for an Arabic
 * bulletin while the interface is in Chinese — says so explicitly in the body
 * and everything else gets the reader's language for free.
 */
export function aiLanguageHeaders(): Record<string, string> {
    return { 'X-SFS-Language': current.value };
}

/** Everything a `<script setup>` block needs, in one call. */
export function useI18n() {
    return {
        t, tc, n, d, rel, money, td, tdl, tdn, tdMatches, tdSort,
        locale, localeId, isRtl, dir,
        locales: LOCALES,
        setLocale,
        aiLanguage,
    };
}

/* ------------------------------------------------------------------ *
 * The plugin
 * ------------------------------------------------------------------ */

/**
 * Publish the globals a template uses.
 *
 * `app.use(i18n)` in `main.ts`. Installed after Pinia only for tidiness —
 * nothing here needs it.
 */
export const i18n = {
    install(app: App): void {
        const g = app.config.globalProperties;
        g.$t = t;
        g.$tc = tc;
        g.$n = n;
        g.$d = d;
        g.$rel = rel;
        g.$money = money;
        // `$td` is a record's own text, where `$t` is a catalogue key. Kept
        // visibly distinct in templates -- see `td` above for why.
        g.$td = td;
        // `$tdl` is a LIST field and `$tdn` a keyed sub-record -- app 11's lab
        // objectives and tasks. Separate globals so a template says which shape
        // it is rendering; see `tdl` and `tdn` above.
        g.$tdl = tdl;
        g.$tdn = tdn;
        // Properties rather than functions, so a template reads `$rtl` and not
        // `$rtl()`. Defined as getters so they stay reactive.
        Object.defineProperty(g, '$rtl', { get: () => isRtl.value, configurable: true });
        Object.defineProperty(g, '$dir', { get: () => dir.value, configurable: true });
        Object.defineProperty(g, '$locale', { get: () => locale.value, configurable: true });
    },
};

// Ambient declarations, so `$t` in a template is type-checked rather than
// silently `any`. Without this `vue-tsc` reports every use as an error on a
// repo where it is already not clean, and the noise would bury the real ones.
declare module 'vue' {
    interface ComponentCustomProperties {
        $t: typeof t;
        $tc: typeof tc;
        $n: typeof n;
        $d: typeof d;
        $rel: typeof rel;
        $money: typeof money;
        $td: typeof td;
        $tdl: typeof tdl;
        $tdn: typeof tdn;
        $rtl: boolean;
        $dir: 'ltr' | 'rtl';
        $locale: Locale;
    }
}

export { LOCALES, getLocale, type Locale, type LocaleId };

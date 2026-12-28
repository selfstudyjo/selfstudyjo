/**
 * Translation ON THIS DEVICE: Mozilla's Firefox Translations models run by Bergamot (WebAssembly,
 * public/translate/) in a worker. 10-160 ms a text, free, and offline once a language is here.
 *
 * - One model per direction, always to or from English; any other pair goes through English.
 * - A model (20-55 MB) is downloaded on first use, checked by sha256 against the pinned
 *   table (models.json) and kept in IndexedDB (not Cache Storage: the desktop app's own `app://`
 *   scheme has none). The desktop installer ships Arabic, served at /translate-models/.
 * - The worker holds ~200 MB, so it is ended after five quiet minutes and started again when needed.
 */
import MODELS from './models.json';
import { IS_DESKTOP } from '@/utils/desktop';
import { protectCode } from '@/utils/selectionContext';

type FileRow = [string, number, string];           // name on the CDN, bytes, sha256
interface Model { v: string; model: FileRow; lex: FileRow; vocab: FileRow[] }
const TABLE = MODELS as unknown as Record<string, Model>;
// An unmodified copy of Mozilla's files, one pinned revision: Mozilla's own server answers 406 to a
// page of any other site. What counts is the sha256, which is Mozilla's.
const CDN = 'https://huggingface.co/seungduk/bergamot-translation-models/resolve/04f683efab044e5679099c73099dbef92e778dde/main-workspace/translations-models/';
const IDLE_MS = 5 * 60 * 1000;

/** The models a translation needs, in order; [] when it cannot be done here. */
export function route(from: string, to: string): string[] {
    if (!from || !to || from === to) return [];
    const keys = from === 'en' || to === 'en' ? [`${from}-${to}`] : [`${from}-en`, `en-${to}`];
    return keys.every((k) => TABLE[k]) ? keys : [];
}

// ------------------------------------------------------------------ files
let dbJob: Promise<IDBDatabase | null> | null = null;
function db(): Promise<IDBDatabase | null> {
    dbJob ??= new Promise((resolve) => {
        try {
            const q = indexedDB.open('sfs-translate', 1);
            q.onupgradeneeded = () => q.result.createObjectStore('files');
            q.onsuccess = () => resolve(q.result);
            q.onerror = () => resolve(null);
        } catch { resolve(null); }
    });
    return dbJob;
}
async function stored(name: string): Promise<ArrayBuffer | null> {
    const d = await db();
    if (!d) return null;
    return new Promise((resolve) => {
        const q = d.transaction('files').objectStore('files').get(name);
        q.onsuccess = () => resolve(q.result || null);
        q.onerror = () => resolve(null);
    });
}
async function store(name: string, bytes: ArrayBuffer): Promise<void> {
    const d = await db();
    if (!d) return;
    await new Promise<void>((resolve) => {
        const tx = d.transaction('files', 'readwrite');
        tx.objectStore('files').put(bytes, name);
        tx.oncomplete = tx.onerror = tx.onabort = () => resolve();   // no room: it still works now
    });
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function matches(bytes: ArrayBuffer, [, size, sha]: FileRow): Promise<boolean> {
    if (bytes.byteLength !== size) return false;
    return !crypto.subtle || hex(await crypto.subtle.digest('SHA-256', bytes)) === sha;
}

const got: Record<string, number> = {};            // bytes received, for the percentage
async function file(row: FileRow): Promise<ArrayBuffer> {
    const [name, size] = row;
    const kept = await stored(name);
    if (kept && kept.byteLength === size) { got[name] = size; return kept; }
    for (const url of [...(IS_DESKTOP ? [`/translate-models/${name}`] : []), CDN + name]) {
        try {
            const res = await fetch(url, { credentials: 'omit' });
            if (!res.ok || !res.body) continue;
            const out = new Uint8Array(size);
            let at = 0;
            const reader = res.body.getReader();
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                if (at + value.length > size) throw new Error('unexpected size');
                out.set(value, at);
                at += value.length;
                got[name] = at;
            }
            if (!(await matches(out.buffer, row))) throw new Error('checksum');
            if (url.startsWith(CDN)) await store(name, out.buffer);
            return out.buffer;
        } catch { /* the next source */ }
    }
    throw new Error('The translation model could not be downloaded.');
}

const rows = (key: string): FileRow[] => [TABLE[key].model, TABLE[key].lex, ...TABLE[key].vocab];
/** How much of a route is on this device, 0-100. */
export function progress(from: string, to: string): number {
    const all = route(from, to).flatMap(rows);
    const total = all.reduce((n, r) => n + r[1], 0);
    return total ? Math.floor(100 * all.reduce((n, r) => n + (got[r[0]] || 0), 0) / total) : 0;
}

// ----------------------------------------------------------------- worker
let worker: Worker | null = null;
let started: Promise<unknown> | null = null;
let seq = 0;
let idle: ReturnType<typeof setTimeout> | undefined;
const waiting = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
const loaded = new Map<string, Promise<void>>();
const usable = new Set<string>();

function stop(why = 'The translation engine stopped.') {
    clearTimeout(idle);
    worker?.terminate();
    worker = null; started = null;
    loaded.clear(); usable.clear();
    waiting.forEach((w) => w.reject(new Error(why)));
    waiting.clear();
}
function call(name: string, ...args: unknown[]): Promise<any> {
    return new Promise((resolve, reject) => {
        const id = ++seq;
        waiting.set(id, { resolve, reject });
        worker!.postMessage({ id, name, args });
    });
}
function start(): Promise<unknown> {
    if (!started) {
        worker = new Worker('/translate/translator-worker.js');
        worker.onmessage = ({ data }) => {
            const w = waiting.get(data.id);
            waiting.delete(data.id);
            if (data.error) w?.reject(new Error(data.error.message)); else w?.resolve(data.result);
        };
        worker.onerror = (e) => stop(e.message);
        started = call('initialize', { cacheSize: 0 });
        started.catch(() => stop());
    }
    return started;
}
function load(key: string): Promise<void> {
    let job = loaded.get(key);
    if (!job) {
        job = (async () => {
            const [model, shortlist, ...vocabs] = await Promise.all(rows(key).map(file));
            await start();
            const [from, to] = key.split('-');
            await call('loadTranslationModel', { from, to }, {
                model, shortlist, vocabs,
            });
            usable.add(key);
        })();
        loaded.set(key, job);
        job.catch(() => loaded.delete(key));
    }
    return job;
}

/** True when a translation will answer at once. */
export function isReady(from: string, to: string): boolean {
    const keys = route(from, to);
    return keys.length > 0 && keys.every((k) => usable.has(k));
}
/** Downloads (when needed) and loads a pair. */
export async function prepare(from: string, to: string): Promise<void> {
    const keys = route(from, to);
    if (!keys.length || typeof WebAssembly === 'undefined') throw new Error('This pair is not available on this device.');
    await Promise.all(keys.map(load));
}
/** Only keeps the files on this device, for later and for offline use. */
export async function keep(from: string, to: string): Promise<void> {
    for (const row of route(from, to).flatMap(rows)) await file(row);
}

const LEAD = /^(\s*(?:[-*•>]\s+|\d+[.)]\s+)?)(.*?)(\s*)$/s;
/** Translates line by line, so lists, numbering and blank lines stay where they are. */
export async function translateHere(text: string, from: string, to: string): Promise<string> {
    await prepare(from, to);
    clearTimeout(idle);
    const lines = text.split('\n').map((l) => LEAD.exec(l)!);
    const safe = lines.map((m) => protectCode(m[2]));
    // A line that is only a command stays as it is.
    const at = lines.map((_, i) => (/\p{L}/u.test(safe[i].text.replace(/\b(?:X|CMD)\d+/g, '')) ? i : -1)).filter((i) => i >= 0);
    const models = route(from, to).map((k) => { const [a, b] = k.split('-'); return { from: a, to: b }; });
    const res = at.length ? await call('translate', {
        models, texts: at.map((i) => ({ text: safe[i].text, html: false, qualityScores: false })),
    }) : [];
    idle = setTimeout(() => stop(), IDLE_MS);
    const out = lines.map((m) => m[0]);
    at.forEach((i, n) => {
        const said = res[n].target.text.trim();
        out[i] = lines[i][1] + (safe[i].restore(said) ?? said) + lines[i][3];
    });
    return out.join('\n');
}

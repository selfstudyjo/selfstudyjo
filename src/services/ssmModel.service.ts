/**
 * src/services/ssmModel.service.ts — loads the Self-Study ML JSON Model.
 *
 * One file per language from app 27 (`/api/assistant/model/?lang=`), kept in the
 * browser's Cache Storage so the next visit (and an offline one) starts from the
 * copy on this device. A newer version is fetched behind it at most every
 * CHECK_MS. In the E-Learning desktop app the same endpoint is answered by the
 * in-app app 27, so the model is built from the content shipped with the app.
 *
 * The index is built once per language and shared by the assistant and the
 * support chat; callers get `null` until it is ready and simply fall back to the
 * online AI meanwhile.
 */
import { apiService } from './api';
import { serviceRegistry } from './config';
import { buildIndex, validModel, type ModelFile, type ModelIndex } from '@/utils/ssmModel';

const CACHE = 'sfs-ssm-model';
const CHECK_MS = 6 * 3600_000;
const ready = new Map<string, ModelIndex>();
const loading = new Map<string, Promise<ModelIndex | null>>();
const retries = new Map<string, number>();
const MAX_RETRIES = 6;

async function cacheGet(lang: string): Promise<ModelFile | null> {
    try {
        const c = await caches.open(CACHE);
        const r = await c.match(`/ssm-model/${lang}.json`);
        if (!r) return null;
        const json = await r.json();
        return validModel(json) ? json : null;
    } catch { return null; }
}
async function cachePut(lang: string, model: ModelFile) {
    try {
        const c = await caches.open(CACHE);
        await c.put(`/ssm-model/${lang}.json`, new Response(JSON.stringify(model),
            { headers: { 'Content-Type': 'application/json', 'X-Checked': String(Date.now()) } }));
    } catch { /* no Cache Storage here (private mode, a custom scheme): memory only */ }
}
async function cacheChecked(lang: string): Promise<number> {
    try {
        const r = await (await caches.open(CACHE)).match(`/ssm-model/${lang}.json`);
        return Number(r?.headers.get('X-Checked') || 0);
    } catch { return 0; }
}

async function download(lang: string): Promise<ModelFile | null> {
    const base = await serviceRegistry.getRandomAiReplica();
    if (!base) return null;
    try {
        const raw = await apiService.get<any>(base, `/api/assistant/model/?lang=${encodeURIComponent(lang)}`);
        return validModel(raw) ? raw : null;     // a 202 {building} is not a model
    } catch { return null; }
}

async function remoteVersion(lang: string): Promise<string> {
    try {
        const base = await serviceRegistry.getRandomAiReplica();
        const r = await apiService.get<{ version?: string }>(base!, `/api/assistant/model/?lang=${encodeURIComponent(lang)}&version=1`);
        return r?.version || '';
    } catch { return ''; }
}

async function load(lang: string): Promise<ModelIndex | null> {
    let model = await cacheGet(lang);
    if (model) {
        const idx = await buildIndex(model.docs);
        ready.set(lang, idx);
        // refresh behind, at most every CHECK_MS
        if (Date.now() - (await cacheChecked(lang)) > CHECK_MS) {
            void (async () => {
                const v = await remoteVersion(lang);
                if (v && v !== model!.version) {
                    const fresh = await download(lang);
                    if (fresh) { await cachePut(lang, fresh); ready.set(lang, await buildIndex(fresh.docs)); }
                } else if (v) await cachePut(lang, model!);
            })();
        }
        return idx;
    }
    model = await download(lang);
    if (!model) return null;
    void cachePut(lang, model);
    const idx = await buildIndex(model.docs);
    ready.set(lang, idx);
    return idx;
}

export const ssmModel = {
    /** The index if it is already in memory, else null (never waits). */
    now(lang: string): ModelIndex | null { return ready.get(lang) || null; },
    /** Start (or join) loading; resolves null when the model is not available yet. */
    warm(lang: string): Promise<ModelIndex | null> {
        if (ready.has(lang)) return Promise.resolve(ready.get(lang)!);
        let p = loading.get(lang);
        if (!p) {
            p = load(lang).catch(() => null).finally(() => {
                loading.delete(lang);
                // the server may still be preparing it (202): try again in a while
                const n = (retries.get(lang) || 0) + 1;
                retries.set(lang, n);
                if (!ready.has(lang) && n < MAX_RETRIES) setTimeout(() => { void ssmModel.warm(lang); }, 30_000);
            });
            loading.set(lang, p);
        }
        return p;
    },
};

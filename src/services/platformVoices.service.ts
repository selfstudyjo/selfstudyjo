/**
 * Platform voices from app 27 (`/api/platformvoices/`), for the speaking rooms.
 *
 * NEVER throws and never delays a line: a room asks `caster()` before speaking, and if
 * app 27 is cold or the list cannot be read the caster is simply empty, so every room
 * speaks exactly as it did before platform voices existed. Cached for ten minutes in
 * memory and in sessionStorage (a cold replica is ~20 s; a room must not wait for it).
 * The replica is the pinned one (working rule 31).
 */
import { apiService } from './api';
import { serviceRegistry } from './config';
import { VoiceCaster, cleanSettings, cleanVoices, type PlatformVoice, type PlatformVoiceSettings } from '@/utils/platformVoices';

const KEY = 'sfs-platform-voices';
const TTL_MS = 10 * 60 * 1000;

let loaded: { at: number; voices: PlatformVoice[]; settings: PlatformVoiceSettings } | null = null;
let inflight: Promise<void> | null = null;
const shared = new VoiceCaster();

function fromSession(): void {
    if (loaded) return;
    try {
        const raw = sessionStorage.getItem(KEY);
        if (!raw) return;
        const d = JSON.parse(raw);
        if (Date.now() - Number(d.at) < TTL_MS) {
            loaded = { at: Number(d.at), voices: cleanVoices(d.voices), settings: cleanSettings(d.settings) };
            shared.update(loaded.voices, loaded.settings);
        }
    } catch { /* private mode, or a corrupt entry: fetch instead */ }
}

async function refresh(): Promise<void> {
    try {
        const base = await serviceRegistry.getRandomAiReplica();
        if (!base) return;
        const r = await apiService.get<{ voices?: unknown; settings?: unknown }>(base, '/api/platformvoices/');
        loaded = { at: Date.now(), voices: cleanVoices(r?.voices), settings: cleanSettings(r?.settings) };
        shared.update(loaded.voices, loaded.settings);
        try { sessionStorage.setItem(KEY, JSON.stringify(loaded)); } catch { /* fine */ }
    } catch { /* no platform voices: the rooms use their own defaults */ }
}

/**
 * The shared caster. Resolves at once when a list is cached; otherwise waits at most
 * `waitMs` for the first answer, so a room's first line is never held up by app 27.
 */
export async function platformCaster(waitMs = 1500): Promise<VoiceCaster> {
    fromSession();
    if (!loaded || Date.now() - loaded.at > TTL_MS) {
        if (!inflight) inflight = refresh().finally(() => { inflight = null; });
        if (!loaded) await Promise.race([inflight, new Promise((r) => setTimeout(r, waitMs))]);
    }
    return shared;
}

/** Start loading early (a room's setup), without waiting. */
export function warmPlatformVoices(): void { void platformCaster(0); }

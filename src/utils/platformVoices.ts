/**
 * Platform voices: reader voices an administrator published from Self-Study Sound Studio
 * (app 27 `platformvoices.py`). Every speaking room - Toastmasters, the Job Interview,
 * the site assistant, the reader - picks a voice for each speaker from the list of that
 * speaker's gender. Plain module (no Vue, no DOM): `npm run check:platformvoices`.
 *
 * A platform voice is a MATCHED voice: a pitch factor and a speed factor measured from
 * the person's recording, applied on top of the voice the room already chose (the device
 * voice, or app 36's server voice through the shaping ratio). It is close to the person,
 * not a clone; the desktop app does the true clone.
 *
 * Selection:
 *   random  each speaker gets one voice, picked at random from the gender's list plus
 *           (when `includeBuiltin`) the room's own default voice, and KEEPS it for the
 *           rest of the page: a bot that changed voice between sentences would read as
 *           two people.
 *   fixed   the administrator's choice for that gender; random when none is set or the
 *           chosen voice is no longer published.
 */

export type Gender = 'male' | 'female';

export interface PlatformVoice {
    id: string;
    name: string;
    gender: Gender;
    language?: string;
    pitch: number;
    rate: number;
    f0?: number;
    active?: boolean;
}

/** The speaking bots an administrator can assign voices to (app 27 platformvoices.BOTS). */
export const BOTS = ['assistant', 'toastmasters', 'interview', 'languages', 'newscast', 'reader'] as const;
export type BotId = typeof BOTS[number];
export type BotMode = 'inherit' | 'default' | 'random' | 'fixed';
export interface BotVoices { mode: BotMode; male: string; female: string }

export interface PlatformVoiceSettings {
    mode: 'random' | 'fixed';
    fixed: { male: string; female: string };
    include_builtin: boolean;
    bots?: Partial<Record<BotId, BotVoices>>;
}

export const DEFAULT_SETTINGS: PlatformVoiceSettings = { mode: 'random', fixed: { male: '', female: '' }, include_builtin: true, bots: {} };

/** The limits the backend clamps to; a value outside them is a corrupt record, not a voice. */
export const PITCH_RANGE: [number, number] = [0.6, 1.6];
export const RATE_RANGE: [number, number] = [0.7, 1.4];

const clamp = (x: unknown, [lo, hi]: [number, number], d = 1): number => {
    const n = Number(x);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

/** Keep only well-formed, active voices of a known gender. */
export function cleanVoices(list: unknown): PlatformVoice[] {
    if (!Array.isArray(list)) return [];
    const out: PlatformVoice[] = [];
    for (const v of list) {
        if (!v || typeof v !== 'object') continue;
        const r = v as Record<string, unknown>;
        if (typeof r.id !== 'string' || !r.id || (r.gender !== 'male' && r.gender !== 'female')) continue;
        if (r.active === false) continue;
        out.push({ id: r.id, name: String(r.name || 'Voice'), gender: r.gender, language: String(r.language || ''),
            pitch: clamp(r.pitch, PITCH_RANGE), rate: clamp(r.rate, RATE_RANGE), f0: Number(r.f0) || 0 });
    }
    return out;
}

export function cleanSettings(s: unknown): PlatformVoiceSettings {
    const r = (s && typeof s === 'object' ? s : {}) as Record<string, any>;
    const fixed = r.fixed && typeof r.fixed === 'object' ? r.fixed : {};
    const bots: Partial<Record<BotId, BotVoices>> = {};
    const rawBots = r.bots && typeof r.bots === 'object' ? r.bots : {};
    for (const b of BOTS) {
        const row = rawBots[b] && typeof rawBots[b] === 'object' ? rawBots[b] : {};
        const mode = (['inherit', 'default', 'random', 'fixed'] as const).includes(row.mode) ? row.mode as BotMode : 'inherit';
        bots[b] = { mode, male: String(row.male || ''), female: String(row.female || '') };
    }
    return {
        mode: r.mode === 'fixed' ? 'fixed' : 'random',
        fixed: { male: String(fixed.male || ''), female: String(fixed.female || '') },
        include_builtin: r.include_builtin !== false,
        bots,
    };
}

/**
 * The settings one bot actually uses. `inherit` (the default) is the global choice;
 * `default` means the room's own built-in voice only; `random`/`fixed` are per bot.
 * `null` = speak with the built-in voice, no platform voice at all.
 */
export function settingsForBot(settings: PlatformVoiceSettings, bot?: BotId): PlatformVoiceSettings | null {
    const row = bot ? settings.bots?.[bot] : undefined;
    if (!row || row.mode === 'inherit') return settings;
    if (row.mode === 'default') return null;
    return { mode: row.mode, fixed: { male: row.male, female: row.female }, include_builtin: settings.include_builtin };
}

/**
 * The voice for one speaker. `null` means "the room's own default voice". `rand` is
 * injected so the check can drive it.
 */
export function pickVoice(voices: PlatformVoice[], settings: PlatformVoiceSettings, gender: Gender,
    rand: () => number = Math.random): PlatformVoice | null {
    const pool = voices.filter((v) => v.gender === gender);
    if (settings.mode === 'fixed') {
        const chosen = pool.find((v) => v.id === settings.fixed[gender]);
        if (chosen) return chosen;
    }
    const options: (PlatformVoice | null)[] = [...pool];
    if (settings.include_builtin || !pool.length) options.push(null);
    const i = Math.min(options.length - 1, Math.floor(rand() * options.length));
    return options[i] ?? null;
}

/**
 * Remembers each speaker's voice for the life of the page, so a bot keeps one voice.
 * The key is whatever identifies the speaker in a room (a Toastmasters role, "interviewer").
 */
export class VoiceCaster {
    private cast = new Map<string, PlatformVoice | null>();
    constructor(private voices: PlatformVoice[] = [], private settings: PlatformVoiceSettings = DEFAULT_SETTINGS,
        private rand: () => number = Math.random) {}

    update(voices: PlatformVoice[], settings: PlatformVoiceSettings): void {
        this.voices = voices; this.settings = settings; this.cast.clear();
    }

    voiceFor(speaker: string, gender: Gender, bot?: BotId): PlatformVoice | null {
        const key = `${bot || ''}|${gender}|${speaker}`;
        const s = settingsForBot(this.settings, bot);
        if (!this.cast.has(key)) this.cast.set(key, s ? pickVoice(this.voices, s, gender, this.rand) : null);
        return this.cast.get(key) ?? null;
    }
}

/** The shaping ratio for a server clip: the room's own correction times the voice's pitch. */
export function serverRatio(roomRatio: number, voice: PlatformVoice | null): number {
    const base = Number.isFinite(roomRatio) && roomRatio > 0 ? roomRatio : 1;
    if (!voice) return base;
    const r = base * voice.pitch;
    return Math.abs(r - 1) < 0.01 ? 1 : Math.round(r * 1000) / 1000;
}

/** Device-voice settings: `SpeechSynthesisUtterance.pitch` is 0..2 and rate 0.1..10. */
export function utteranceTune(pitch: number, rate: number, voice: PlatformVoice | null): { pitch: number; rate: number } {
    if (!voice) return { pitch, rate };
    return { pitch: Math.min(2, Math.max(0, pitch * voice.pitch)), rate: Math.min(3, Math.max(0.3, rate * voice.rate)) };
}

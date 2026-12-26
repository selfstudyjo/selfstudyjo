/**
 * src/services/languages.service.ts — SelfStudy Languages (app 27 `languages.py`).
 *
 * The content pack (words, phrases, levels) is cached in localStorage with its
 * version, so the app opens instantly and works offline after the first visit;
 * a fresh pack is fetched behind it. AI lessons are cached per lesson key the
 * same way, so a lesson read once can be read again with no network.
 *
 * The replica is PINNED (`getRandomAiReplica`, working rule 31).
 */
import { apiService, ApiError } from './api';
import { serviceRegistry } from './config';
import { normalisePack, type Pack, type LangId, type LevelId } from '@/utils/languageLearning';

const PACK_KEY = 'sfs-lang-pack';
const LESSON_PREFIX = 'sfs-lang-lesson:';
const MAX_LESSONS = 60;

import { EPISODE_SCHEMA, type EpisodeScript } from '@/utils/episode';

export interface LessonExample { text: string; translation: string; note: string }
export interface LessonLine { speaker: string; text: string; translation: string }
export interface LessonExercise { question: string; options: string[]; answer: string; explanation: string }
export interface Lesson {
    kind: 'grammar' | 'dialogue';
    target: LangId; native: LangId; level: LevelId; unit: string;
    title: string; explanation: string;
    examples: LessonExample[]; lines: LessonLine[];
    vocabulary: { text: string; translation: string }[];
    exercises: LessonExercise[];
}
export interface TutorTurn { reply: string; translation: string; correction: string; tip: string }
export interface LiveTurn extends TutorTurn { done: boolean; answered: number; questions: number }

function read<T>(key: string): T | null {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) as T : null; } catch { return null; }
}
function write(key: string, value: unknown) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full or private mode */ }
}

export function errorText(e: unknown): string {
    if (e instanceof ApiError) {
        if (e.status === 404) return 'Language learning is being deployed. Try again in a few minutes.';
        if (e.status === 0) return 'You appear to be offline.';
        return e.message;
    }
    return e instanceof Error ? e.message : String(e);
}

class LanguagesService {
    private async base(): Promise<string> {
        const url = await serviceRegistry.getRandomAiReplica();
        if (!url) throw new ApiError('The AI service is unavailable', 0);
        return url;
    }

    /** The pack cached on this device, if any. */
    cachedPack(): Pack | null {
        return normalisePack(read<any>(PACK_KEY));
    }

    async pack(): Promise<Pack> {
        const base = await this.base();
        const raw = await apiService.get<any>(base, '/api/languages/pack/');
        const pack = normalisePack(raw);
        if (!pack) throw new ApiError('The language content could not be read', 502);
        write(PACK_KEY, raw);
        return pack;
    }

    lessonKey(kind: string, target: string, native: string, level: string, unit: string) {
        return `${kind}|${target}|${native}|${level}|${unit}`;
    }

    cachedLesson(key: string): Lesson | null {
        return read<Lesson>(LESSON_PREFIX + key);
    }

    async lesson(kind: 'grammar' | 'dialogue', target: LangId, native: LangId, level: LevelId, unit: string, topic = ''): Promise<Lesson> {
        const key = this.lessonKey(kind, target, native, level, unit);
        const hit = this.cachedLesson(key);
        if (hit) return hit;
        const base = await this.base();
        const r = await apiService.post<{ lesson: Lesson }>(base, '/api/languages/lesson/',
            { kind, target, native, level, unit, topic });
        if (!r?.lesson) throw new ApiError('No lesson came back', 502);
        write(LESSON_PREFIX + key, r.lesson);
        this.pruneLessons();
        return r.lesson;
    }

    /** One episode's JSON screenplay (app 27 episodes.py), cached per episode like a lesson. */
    async episode(kind: 'grammar' | 'dialogue', target: LangId, native: LangId, level: LevelId, unit: string, topic = ''): Promise<EpisodeScript> {
        const key = 'episode|' + this.lessonKey(kind, target, native, level, unit);
        const hit = read<EpisodeScript>(LESSON_PREFIX + key);
        if (hit && hit.schema === EPISODE_SCHEMA) return hit;
        const base = await this.base();
        const r = await apiService.post<{ episode: EpisodeScript }>(base, '/api/languages/episode/',
            { kind, target, native, level, unit, topic });
        if (!r?.episode?.dialogue?.length) throw new ApiError('No episode came back', 502);
        write(LESSON_PREFIX + key, r.episode);
        this.pruneLessons();
        return r.episode;
    }

    /** What a speech engine should read for each text (fully vowelled Arabic); app 27 checks the letters are unchanged. */
    async pronounce(lang: string, texts: string[]): Promise<string[]> {
        const base = await this.base();
        const r = await apiService.post<{ texts: string[] }>(base, '/api/languages/pronounce/', { lang, texts });
        return Array.isArray(r?.texts) && r.texts.length === texts.length ? r.texts.map((t, i) => String(t || texts[i])) : texts;
    }

    private pruneLessons() {
        try {
            const keys = Object.keys(localStorage).filter(k => k.startsWith(LESSON_PREFIX));
            for (const k of keys.slice(0, Math.max(0, keys.length - MAX_LESSONS))) localStorage.removeItem(k);
        } catch { /* ignore */ }
    }

    async tutor(target: LangId, native: LangId, level: LevelId, topic: string,
        messages: { role: 'user' | 'assistant'; content: string }[]): Promise<TutorTurn> {
        const base = await this.base();
        return apiService.post<TutorTurn>(base, '/api/languages/tutor/', { target, native, level, topic, messages });
    }

    /** One spoken turn of a live conversation (`talk`) or a speaking test (`test`). */
    async live(target: LangId, native: LangId, level: LevelId, topic: string, mode: 'talk' | 'test',
        messages: { role: 'user' | 'assistant'; content: string }[]): Promise<LiveTurn> {
        const base = await this.base();
        return apiService.post<LiveTurn>(base, '/api/languages/live/', { target, native, level, topic, mode, messages });
    }

    /** The end-of-session report; the caller falls back to a measured report when this fails. */
    async report(target: LangId, native: LangId, level: LevelId, topic: string, mode: 'talk' | 'test',
        messages: { role: 'user' | 'assistant'; content: string }[]): Promise<any> {
        const base = await this.base();
        const r = await apiService.post<{ report: any }>(base, '/api/languages/report/', { target, native, level, topic, mode, messages });
        return r?.report;
    }

    async translate(text: string, from: LangId, to: LangId): Promise<string> {
        const base = await this.base();
        const r = await apiService.post<{ translation: string }>(base, '/api/languages/translate/', { text, from, to });
        return r?.translation || '';
    }

    /** Server speech recognition, told the TARGET language (not the interface one). */
    async transcribe(userId: string, audio: Blob, language: LangId): Promise<string> {
        const base = await this.base();
        const form = new FormData();
        form.append('audio', audio, 'voice.webm');
        const r = await apiService.post<{ text?: string }>(base, '/api/aichat/transcribe', form,
            { 'X-User-ID': userId, 'X-SFS-Language': language });
        return (r?.text || '').trim();
    }
}

export const languagesService = new LanguagesService();

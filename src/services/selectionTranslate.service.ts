/**
 * Highlight -> translate into the learner's native language (app 27,
 * `POST /api/translate/selection/`). The CONTEXT - the kind of page, its title
 * and the sentence around the selection - goes with the text, because most
 * words here have several meanings and only the material decides which one is
 * meant. See selfstudyai/selectiontranslate.py.
 *
 * App 27 is pinned through the shared `getRandomAiReplica()` (working rule 31).
 * Answers are cached per tab; a failure is not cached.
 */
import { apiService } from './api';
import { serviceRegistry } from './config';

export type SelectionKind = 'lesson' | 'lab' | 'runbook' | 'course' | 'exam' | 'chat'
    | 'news' | 'languages' | 'roadmap' | 'page';

export interface SelectionContext {
    kind: SelectionKind;
    title: string;
    surrounding: string;
}

export interface SelectionTranslation {
    translation: string;
    mode: 'word' | 'passage';
    source_language: string;
    target: string;
    part_of_speech?: string;
    meaning?: string;
    alternatives?: string[];
    note?: string;
    cached?: boolean;
    via?: string;
}

export const MAX_SELECTION_CHARS = 2400;

class SelectionTranslateService {
    private cache = new Map<string, Promise<SelectionTranslation>>();

    translate(text: string, target: string, context: SelectionContext): Promise<SelectionTranslation> {
        const key = JSON.stringify([text, target, context.kind, context.title,
            text.length <= 60 ? context.surrounding.slice(0, 240) : '']);
        const hit = this.cache.get(key);
        if (hit) return hit;
        const job = (async () => {
            const base = await serviceRegistry.getRandomAiReplica();
            if (!base) throw new Error('The translation service is not reachable.');
            return apiService.post<SelectionTranslation>(base, '/api/translate/selection/', {
                text, target, context,
            });
        })();
        this.cache.set(key, job);
        job.catch(() => this.cache.delete(key));
        if (this.cache.size > 300) {
            const first = this.cache.keys().next().value;
            if (first !== undefined) this.cache.delete(first);
        }
        return job;
    }
}

export const selectionTranslateService = new SelectionTranslateService();

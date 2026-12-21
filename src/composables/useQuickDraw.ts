/**
 * src/composables/useQuickDraw.ts - the quick drawing sheet, one per tab.
 *
 * Opened from the top bar's Draw button (a blank sheet) and by the assistant
 * (a sketch it plays step by step). One module-level state so there is ever
 * exactly ONE modal: two would be two canvases racing for one Escape key.
 */
import { reactive } from 'vue';
import type { Sketch } from '@/utils/assistantSketch';

export interface QuickDrawState {
    open: boolean;
    title: string;
    /** A sketch to play, step by step (the assistant); null for a blank sheet. */
    sketch: Sketch | null;
    /** Bumped on every open so the modal resets even when re-opened with the same sketch. */
    nonce: number;
}

export const quickDraw = reactive<QuickDrawState>({ open: false, title: '', sketch: null, nonce: 0 });

/** How the assistant speaks a step's caption. Not reactive: it is a function. */
export let quickDrawSpeaker: ((text: string) => Promise<void>) | null = null;

export function openQuickDraw(opts: { title?: string; sketch?: Sketch | null; speak?: (text: string) => Promise<void> } = {}): void {
    quickDrawSpeaker = opts.speak || null;
    quickDraw.title = opts.title || opts.sketch?.title || '';
    quickDraw.sketch = opts.sketch || null;
    quickDraw.nonce += 1;
    quickDraw.open = true;
}

export function closeQuickDraw(): void {
    quickDraw.open = false;
    quickDraw.sketch = null;
}

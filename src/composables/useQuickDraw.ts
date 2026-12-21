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
    /**
     * 'draw'  - the student's own sheet (editable, can be saved and shared);
     * 'board' - the assistant explaining a concept: READ-ONLY and temporary, nothing to save;
     * 'chart' - the assistant showing a graph of data (results, counts): read-only too.
     */
    mode: 'draw' | 'board' | 'chart';
    /** The board is open and the drawing is still being prepared (the model is answering). */
    pending: boolean;
}

export const quickDraw = reactive<QuickDrawState>({ open: false, title: '', sketch: null, nonce: 0, mode: 'draw', pending: false });

/** Called once when the sheet closes (the assistant continues with a playground or a lesson). */
let onClosed: (() => void) | null = null;

/** How the assistant speaks a step's caption. Not reactive: it is a function. */
export let quickDrawSpeaker: ((text: string) => Promise<void>) | null = null;

export function openQuickDraw(opts: { title?: string; sketch?: Sketch | null; speak?: (text: string) => Promise<void>;
                                      mode?: QuickDrawState['mode']; onClose?: () => void; pending?: boolean } = {}): void {
    quickDraw.pending = !!opts.pending && !opts.sketch;
    quickDrawSpeaker = opts.speak || null;
    onClosed = opts.onClose || null;
    quickDraw.mode = opts.mode || (opts.sketch ? 'board' : 'draw');
    quickDraw.title = opts.title || opts.sketch?.title || '';
    quickDraw.sketch = opts.sketch || null;
    quickDraw.nonce += 1;
    quickDraw.open = true;
}

/**
 * Fill a board that was opened before its drawing was ready. Returns false when the
 * reader has already closed it (the caller then keeps the drawing on its chip).
 */
export function setQuickDrawSketch(sketch: Sketch | null, title = ''): boolean {
    if (!quickDraw.open) return false;
    quickDraw.pending = false;
    if (title) quickDraw.title = title;
    if (sketch) { quickDraw.sketch = sketch; quickDraw.title = title || sketch.title; }
    return true;
}

export function closeQuickDraw(): void {
    quickDraw.pending = false;
    quickDraw.open = false;
    quickDraw.sketch = null;
    const next = onClosed;
    onClosed = null;
    if (next) setTimeout(next, 50);
}

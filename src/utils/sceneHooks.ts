/**
 * src/utils/sceneHooks.ts - the doors the SelfStudyJo Video Editor uses to record this site's
 * REAL tools for a lesson video (its director: selfstudyjo-desktop-video-editor
 * src/shared/livescenes.mjs, recorded by src/main/scenerec in a hidden window).
 *
 *   window.__sfsBoard.open(sketch, times)   the Quick Draw board (the Drawing Papers engine),
 *       read-only, playing an assistant-format sketch (assistantSketch.ts) - a pen traces every
 *       stroke; step i starts at times[i] seconds after open (each step when it is spoken).
 *
 * Nothing here reaches a server or any data: it only opens what the reader could open with the
 * top bar's Draw button, with a drawing the caller supplies. Installed from DefaultLayout.
 */
import { normaliseSketch } from '@/utils/assistantSketch';
import { openQuickDraw, closeQuickDraw, quickDraw } from '@/composables/useQuickDraw';

declare global {
    interface Window { __sfsBoard?: { open(raw: unknown, times?: number[]): boolean; close(): void; isOpen(): boolean } }
}

export function installSceneHooks(): void {
    if (typeof window === 'undefined' || window.__sfsBoard) return;
    window.__sfsBoard = {
        open(raw: unknown, times: number[] = []): boolean {
            const sketch = normaliseSketch(raw);
            if (!sketch) return false;
            const t0 = performance.now();
            let k = 0;
            // the board waits for its "speaker" before the next step: resolve at the next step's time
            const speak = () => {
                const i = k++;
                const next = Number(times[i + 1]);
                const wait = Number.isFinite(next) ? next * 1000 - (performance.now() - t0) : 2400;
                return new Promise<void>((r) => setTimeout(r, Math.max(300, wait)));
            };
            openQuickDraw({ sketch, mode: 'board', speak });
            return true;
        },
        close() { closeQuickDraw(); },
        isOpen() { return !!quickDraw.open; },
    };
}

/**
 * src/utils/sceneStage.ts - lets the SelfStudyJo Video Editor film the Roblox Creator Studio's
 * 3D viewports (World Builder, library, Parts & Animations) for a story video: the newest stage
 * on the page is reachable as window.__sfsStage, to know when its world has loaded and to orbit
 * the camera slowly while it is recorded. Read-only for the page's data; see sceneHooks.ts.
 */
interface StageLike { setAutoRotate(on: boolean): void; hasContent(): boolean; frame(): void; destroy(): void }

declare global {
    interface Window { __sfsStage?: { ready(): boolean; orbit(on: boolean, speed?: number): void; fit(): void } }
}

const live: Array<{ stage: StageLike; speed: (s: number) => void }> = [];

export function registerStage(stage: StageLike, speed: (s: number) => void): void {
    if (typeof window === 'undefined') return;
    live.push({ stage, speed });
    const destroy = stage.destroy.bind(stage);
    stage.destroy = () => { const i = live.findIndex((x) => x.stage === stage); if (i >= 0) live.splice(i, 1); destroy(); };
    // the newest stage with something in it is the one on screen
    const current = () => [...live].reverse().find((x) => x.stage.hasContent()) || live[live.length - 1];
    window.__sfsStage = {
        ready: () => !!current()?.stage.hasContent(),
        orbit(on: boolean, s = 1.6) { const c = current(); if (c) { c.speed(s); c.stage.setAutoRotate(on); } },
        fit() { const c = current(); if (c) c.stage.frame(); },
    };
}

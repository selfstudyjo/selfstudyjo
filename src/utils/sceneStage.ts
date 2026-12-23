/**
 * src/utils/sceneStage.ts - lets the SelfStudyJo Video Editor film the Roblox Creator Studio's
 * 3D viewports (World Builder, library, Parts & Animations) for a story video: the newest stage
 * on the page is reachable as window.__sfsStage, to know when its world has loaded, to orbit the
 * camera while it is recorded, and to act the story out with an avatar in that world (walk to a
 * place, enter a building, ride its elevator to a floor; aerial, follow and interior shots).
 * It changes nothing that is saved: the avatar exists only while the video is recorded.
 */
interface StageLike { setAutoRotate(on: boolean): void; hasContent(): boolean; frame(): void; destroy(): void }
export type AvatarLike = {
    walkTo(x: number, z: number, o?: { run?: boolean; through?: boolean }): Promise<boolean>;
    walkToward(name: string | RegExp, o?: { run?: boolean; through?: boolean; cut?: boolean; tall?: boolean }): Promise<boolean>;
    enterBuilding(tall?: boolean): Promise<boolean>; zoom(k: number): void; elevator(floor: number): Promise<boolean>;
    camera(mode: CamMode): void; toArea(n: number): void; roof(): void;
    areas(): Array<{ label: string; x: number; z: number }>;
    watch(at: { x: number; z: number }, radius?: number): void; finishTravel(): void; getIn(kind?: string): Promise<boolean>; getOut(): void; drive(to: { x: number; z: number } | string, o?: { fast?: boolean }): Promise<boolean>;
    position(): { x: number; y: number; z: number }; setKeys(on: boolean): void; destroy(): void;
};
type CamMode = 'follow' | 'aerial' | 'interior' | 'orbit' | 'side' | 'pov' | 'wide';
export type EventsLike = { play(kind: 'missile' | 'tornado' | 'earthquake' | 'storm' | 'fire', o?: { at?: { x: number; z: number }; seconds?: number; radius?: number }): Promise<void>; crowd(n: number, around: { x: number; z: number }, r?: number): void; destroy(): void };
/** One story action: what the avatar does, and how it is filmed. */
export interface Shot {
    do: 'spawn' | 'walk' | 'run' | 'go' | 'enter' | 'elevator' | 'camera' | 'wander' | 'getin' | 'getout' | 'drive' | 'start' | 'roof' | 'event' | 'crowd' | 'wait' | 'zoom';
    /** an event's timing: after this many seconds, counted from when the hero reaches 'after' (building, skyscraper, vehicle, roof, arrive) */
    delay?: number; after?: string; zoom?: number; tall?: boolean;
    vehicle?: string; to?: string; floor?: number; mode?: CamMode; seconds?: number; area?: number; event?: string; radius?: number; n?: number; wait?: boolean;
}

declare global {
    interface Window {
        __sfsStage?: {
            ready(): boolean; orbit(on: boolean, speed?: number): void; fit(): void;
            /** Act the shots out in order; resolves when done. busy() is true meanwhile. */
            act(shots: Shot[]): Promise<void>; busy(): boolean; log(): string[];
        };
    }
}

interface Entry { stage: StageLike; speed: (s: number) => void; spawn?: () => Promise<AvatarLike>; avatar?: Promise<AvatarLike>; makeEvents?: () => Promise<EventsLike>; events?: Promise<EventsLike> }
const live: Entry[] = [];
let busy = false;
let generation = 0;
const log: string[] = [];

const PLACES: Record<string, RegExp> = {
    building: /^(SlideL|SlideR|FrontDoor|Entrance|Door)/i, door: /^(SlideL|SlideR|Door|FrontDoor)/i,
    car: /^(Body|Chassis|Car|Hood|Seat|DriveSeat|VehicleSeat)/i, tree: /^(Trunk|Leaves|Crown|Canopy)/i,
    road: /^(Road|Street|Lane)/i, park: /^(Grass|Bench|Fountain)/i, house: /^(Wall|Roof|Door)/i, water: /^(Water|Pier|Dock)/i,
};

/**
 * Act shots out with an avatar (the director's stories, and the commands typed or spoken in
 * Studio's Play). alive() turns false when newer shots take the avatar over.
 */
export async function runShots(a: AvatarLike, events: () => Promise<EventsLike> | null, shots: Shot[], alive: () => boolean = () => true, note: (s: string) => void = () => undefined): Promise<void> {
    a.finishTravel();   // a journey the last beat started has arrived by now
    // events tied to a moment of the story ("five seconds after reaching the skyscraper") wait for it
    const pending: Shot[] = shots.filter((s) => s.do === 'event' && !!s.after);   // armed from the start, whatever their place in the sentence
    const fire = (s: Shot) => {
        const go = async () => {
            if (!alive()) return;
            const pe = events(); if (!pe) return;
            const ev = await pe;
            const area = s.area != null ? a.areas()[s.area] : null;
            const p = a.position();
            // near the hero but not on top of him, so the camera sees both
            const at = area ? { x: area.x, z: area.z } : { x: p.x + 45, z: p.z + 45 };
            const radius = s.radius || (s.event === 'tornado' ? 60 : 120);
            a.watch(at, radius);
            note(`event ${s.event}`);
            await ev.play((s.event || 'missile') as 'missile', { at, seconds: s.seconds, radius });
        };
        if (s.delay) setTimeout(() => { void go(); }, s.delay * 1000); else void go();
    };
    const reached = (s: Shot): string[] => s.do === 'go' || s.do === 'run' ? [s.to || '', s.tall ? 'skyscraper' : '', 'arrive'] : s.do === 'enter' ? ['building', 'skyscraper', 'enter'] : s.do === 'roof' ? ['roof'] : s.do === 'elevator' ? ['elevator', s.floor === 99 ? 'top' : ''] : s.do === 'drive' ? ['arrive', 'city', s.to || ''] : s.do === 'getin' ? ['vehicle', 'car'] : [];
    for (const s of shots) {
        if (!alive()) return;
        if (s.do === 'event' && s.after) continue;
        if (s.do === 'event') { fire(s); continue; }
        note(`${s.do}${s.to ? ' ' + s.to : ''}${s.floor ? ' ' + s.floor : ''}`);
        if (s.do === 'camera' && s.mode) a.camera(s.mode);
        else if (s.do === 'zoom') a.zoom(s.zoom || 1);
        else if (s.do === 'go' || s.do === 'walk' || s.do === 'run') {
            const re = PLACES[s.to || ''] || (s.to ? new RegExp(s.to.replace(/[^\w ]/g, ''), 'i') : null);
            const tall = !!s.tall || /skyscraper|tower/.test(s.to || '');
            if (re || tall) await a.walkToward(re || PLACES.building!, { run: s.do === 'run', cut: true, tall });
            else { const p = a.position(); const ang = Math.random() * Math.PI * 2; await a.walkTo(p.x + Math.cos(ang) * 24, p.z + Math.sin(ang) * 24, { run: s.do === 'run' }); }
        } else if (s.do === 'wander') {
            const end = Date.now() + (s.seconds || 4) * 1000;
            while (Date.now() < end && alive()) { const p = a.position(); const ang = Math.random() * Math.PI * 2; await a.walkTo(p.x + Math.cos(ang) * 14, p.z + Math.sin(ang) * 14); }
        } else if (s.do === 'enter') await a.enterBuilding(!!s.tall);
        else if (s.do === 'getin') await a.getIn(s.vehicle);
        else if (s.do === 'getout') a.getOut();
        else if (s.do === 'drive') { await a.getIn(s.vehicle); if (s.to) await a.drive(s.to, { fast: true }); }
        else if (s.do === 'elevator') await a.elevator(s.floor || 2);
        else if (s.do === 'start') a.toArea(s.area || 0);
        else if (s.do === 'roof') a.roof();
        else if (s.do === 'wait') await new Promise((r) => setTimeout(r, (s.seconds || 1) * 1000));
        else if (s.do === 'event' || s.do === 'crowd') {
            const pe = events(); if (!pe) continue;
            const ev = await pe;
            const area = s.area != null ? a.areas()[s.area] : null;
            const p = a.position();
            const at = area ? { x: area.x, z: area.z } : { x: p.x + 50, z: p.z + 50 };
            if (s.do === 'crowd') ev.crowd(s.n || 12, area ? at : { x: p.x, z: p.z }, 45);
            else {
                const radius = s.radius || (s.event === 'tornado' ? 60 : 120);
                a.watch(at, radius);   // the camera looks at the event, not at the hero's back
                const run = ev.play((s.event || 'missile') as 'missile', { at, seconds: s.seconds, radius });
                if (s.wait) await run;
                continue;   // its seconds are the event's own length, not a pause
            }
        }
        { const p = a.position(); note(`  @ ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`); }
        // a moment the story waited for has come: its events start (after their delay)
        const now = reached(s).filter(Boolean);
        for (const e of pending.splice(0).filter((x) => { const hit = now.includes(String(x.after)); if (!hit) pending.push(x); return hit; })) fire(e);
        if (s.seconds && s.do !== 'wander') await new Promise((r) => setTimeout(r, s.seconds! * 1000));
    }
    for (const e of pending) fire(e);   // a moment that never came: the event still happens
}

async function act(e: Entry, shots: Shot[]): Promise<void> {
    if (!e.spawn) return;
    // a new beat takes the avatar over: the previous beat's remaining shots are dropped
    const mine = ++generation;
    busy = true;
    try {
        if (!e.avatar) e.avatar = e.spawn();
        const a = await e.avatar;
        a.setKeys(false);
        const events = () => { if (!e.makeEvents) return null; if (!e.events) e.events = e.makeEvents(); return e.events; };
        await runShots(a, events, shots, () => mine === generation, (x) => log.push(x));
    } finally { if (mine === generation) busy = false; }
}

export function registerStage(stage: StageLike, speed: (s: number) => void, spawn?: () => Promise<AvatarLike>, makeEvents?: () => Promise<EventsLike>): void {
    if (typeof window === 'undefined') return;
    const entry: Entry = { stage, speed, spawn, makeEvents };
    live.push(entry);
    const destroy = stage.destroy.bind(stage);
    stage.destroy = () => {
        const i = live.indexOf(entry); if (i >= 0) live.splice(i, 1);
        entry.avatar?.then((a) => a.destroy()).catch(() => undefined);
        entry.events?.then((x) => x.destroy()).catch(() => undefined);
        destroy();
    };
    // the newest stage with something in it is the one on screen
    const current = () => [...live].reverse().find((x) => x.stage.hasContent()) || live[live.length - 1];
    window.__sfsStage = {
        ready: () => !!current()?.stage.hasContent(),
        orbit(on: boolean, s = 1.6) { const c = current(); if (c) { c.speed(s); c.stage.setAutoRotate(on); } },
        fit() { const c = current(); if (c) c.stage.frame(); },
        act(shots: Shot[]) { const c = current(); return c ? act(c, shots) : Promise.resolve(); },
        busy: () => busy,
        log: () => log.slice(-30),
    };
}

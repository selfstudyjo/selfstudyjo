/**
 * A grid of people, each in their own camera, on ONE canvas.
 *
 * Used by the Toastmasters meeting (six seats) and the Job Interview (one
 * interviewer). Both used to be `<video>` tiles; both are now this.
 *
 * ============================================================
 * WHY ONE CANVAS AND SIX VIEWPORTS, RATHER THAN SIX CANVASES
 * ============================================================
 *
 * A canvas per tile is the obvious shape and it is not survivable. A browser
 * caps live WebGL contexts at around sixteen and, past that, silently kills the
 * OLDEST one rather than refusing the new one — so a meeting of six plus a
 * theme background plus anything else on the platform is close enough to the
 * cap that the failure mode is a tile that goes black minutes into a session,
 * for reasons that look like nothing. Six contexts also means six copies of
 * every shader, six render loops and six sets of GPU state changes per frame.
 *
 * So there is one context, one scene, one render loop, and `scene.activeCameras`
 * holds one camera per tile with its `viewport` set to that tile's rectangle.
 * Babylon renders the frame once and each camera rasterises only inside its own
 * rectangle, which is exactly the thing a viewport is.
 *
 * ============================================================
 * WHY THE VIEWPORTS COME FROM THE DOM
 * ============================================================
 *
 * The alternative is for this module to own the layout — six equal cells in a
 * grid it computes. That works until the page is 380px wide and the meeting
 * grid reflows from six columns to two, which `toastmasters.css` already does
 * and which this module has no business knowing about.
 *
 * So the LAYOUT stays in CSS, where it is already responsive and already
 * translated, and {@link PortraitStage.layout} is handed the tiles' measured
 * rectangles. Anything the stylesheet can do — reflow, wrap, change the aspect
 * ratio, hide a tile — works with no change here.
 *
 * ============================================================
 * WHY THE PODS ARE A HUNDRED METRES APART
 * ============================================================
 *
 * Because that makes the frustum do the culling for free. Each camera sees one
 * figure; the other five are far outside its view and are never submitted. Six
 * figures at ~24 meshes each is 144 draw calls if they share a space, and ~24
 * if they do not.
 */

import type { Scene } from '@babylonjs/core/scene';
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';

import type * as BJS from './babylon';
import { type FigureRig } from './human';
import { buildBlockyFigure } from './blocky';
import { buildOffice, officeFor } from './offices';
import { loadLibrary } from './library/kit';
import { figureById, type FigureSpec } from './figures';
import { loadBabylon, pickQuality, pixelRatio, reducedMotion } from './loader';

/** Metres between one person and the next. Anything over ~20 would do. */
const POD_SPACING = 100;

export interface PortraitTile {
    /** A figure id — see `figures.ts`. */
    id: string;
    /** The element whose rectangle this person is drawn into. */
    el: HTMLElement;
}

export interface PortraitStage {
    /** Point the cameras at the tiles. Call after any layout change. */
    layout(tiles: PortraitTile[]): void;
    /**
     * Who is talking, and how loudly.
     *
     * `energy` is 0…1 and is what drives the mouth. It is a live reading off
     * the audio when the line came from the server engine and a nominal 0.7
     * when it came from `speechSynthesis`, which exposes nothing.
     */
    setSpeaking(id: string | null, energy: number): void;
    /** The canvas has changed size. */
    resize(): void;
    dispose(): void;
}


interface Pod {
    id: string;
    rig: FigureRig;
    camera: UniversalCamera;
    /** Seconds at which this person started speaking; ramps the gestures. */
    startedAt: number;
}

export async function createPortraitStage(
    canvas: HTMLCanvasElement,
    ids: string[],
    options: { hostEl: HTMLElement; offices?: Record<string, string> },
): Promise<PortraitStage> {
    const [B, lib] = await Promise.all([loadBabylon(), loadLibrary()]);
    const quality = pickQuality();
    const motion = reducedMotion() ? 0.35 : 1;

    /*
      `alpha: true` and a fully transparent clear colour.

      The canvas sits UNDER the tile grid and the gaps between tiles have to
      show the page, not a black rectangle — the meeting grid has a 0.6rem
      gutter and rounded tiles, and an opaque canvas would square them all off.
      `premultipliedAlpha: false` because the page composites in straight alpha.
    */
    const engine: Engine = new B.Engine(canvas, quality === 'high', {
        alpha: true,
        premultipliedAlpha: false,
        antialias: quality === 'high',
        // The stage is redrawn every frame and never read back; keeping the
        // drawing buffer costs memory bandwidth for nothing.
        preserveDrawingBuffer: false,
        stencil: false,
        powerPreference: quality === 'high' ? 'high-performance' : 'low-power',
    }, false);
    engine.setHardwareScalingLevel(1 / pixelRatio(quality));

    const scene = new B.Scene(engine);
    scene.clearColor = new B.Color4(0, 0, 0, 0);
    // Nothing here is clickable and the pointer belongs to the page underneath.
    scene.detachControl();
    scene.skipPointerMovePicking = true;
    scene.blockMaterialDirtyMechanism = true;

    /*
      Tone mapping is what stops a lit sphere looking like a lit sphere.

      ACES compresses the highlights the way a camera does, so a specular
      hotspot on a forehead rolls off instead of clipping to flat white — and a
      clipped highlight is one of the two or three things that read instantly as
      "computer graphics". The contrast and the vignette are the other half of
      making it look photographed rather than rendered.
    */
    const ip = scene.imageProcessingConfiguration;
    ip.toneMappingEnabled = true;
    ip.toneMappingType = 1; // ACES
    /*
      ============================================================
      THE THREE NUMBERS THAT MADE THE ROOM DARK
      ============================================================

      Reported as "they don't appear well because of the darkness", and it was
      not the lights — it was the grade on top of them. Three settings were
      each taking brightness away and their effects multiply:

        exposure 1.28    a stop and a bit under where a portrait wants to sit
        contrast 1.35    crushes everything below mid-grey toward black, and a
                         face at tile size is mostly midtones and shadow
        vignette 2.2     Babylon's vignette MULTIPLIES, so at 2.2 with a 0.4
                         stretch the corners are nearly black — and a tile is
                         180px, so "the corners" is most of the picture. A
                         vignette is a subtle cue on a 1200px frame and a
                         blackout on a thumbnail.

      Each looked defensible on its own; together they were about two and a half
      stops of loss. Raising the lights instead would have blown the specular
      highlights on the forehead and cheeks while leaving the shadows just as
      crushed, which is the wrong-looking version of the same fix.
    */
    /*
      ============================================================
      THE LEVEL IS SET BY THE PALEST SKIN IN THE CAST, NOT THE DARKEST
      ============================================================

      There are six skin tones here and they span `#6f4630` to `#f0cbaa` — a
      factor of two in every channel. A level chosen to lift Marcus off the floor
      puts James over the top of the tone curve, and what that looks like is not
      "bright": it is a face that has lost its HUE, because once the brightest
      channel saturates the ratios between the three collapse and the skin
      renders as pale grey. It read as a plastic mask, and it hid the skin-tone
      pass entirely.

      The arithmetic that matters is `albedo x light x exposure` for the palest
      figure, and it wants to land near 1.3, where ACES still has curve left:

        front light  = key 1.55 x 0.421 + fill 0.80 x 0.629 + ambient ~0.21
                     = 1.37
        James        = 0.94 x 1.37 x 1.05 = 1.35  ->  bright, still beige
        Marcus       = 0.55 x 1.37 x 1.05 = 0.79  ->  mid, still brown

      It is well under half of what the first pass at "make them brighter" used,
      and both ends of the cast are legible now instead of one.
    */
    ip.exposure = 1.05;
    // Enough to keep it from looking flat, not enough to lose the shadow side.
    ip.contrast = 1.12;
    ip.vignetteEnabled = true;
    ip.vignetteWeight = 0.85;
    ip.vignetteStretch = 0.7;
    ip.vignetteColor = new B.Color4(0, 0, 0, 0);

    /*
      Three lights for the whole scene, not three per pod.

      A directional light has no position, so one of them lights every pod
      identically however far apart they are — which is what makes six tiles
      look like six seats in one room rather than six separate renders. Per-pod
      spots would be twelve lights, and Babylon compiles every light into every
      material's shader up to `maxSimultaneousLights`; past four the cost is a
      recompile and a much heavier fragment shader for no visible gain at this
      framing.
    */
    const ambient = new B.HemisphericLight('fill', new B.Vector3(0, 1, 0), scene);
    /*
      The ambient is the only thing lighting the underside of a chin, the inside
      of a collar and the shadow half of the hair, and at 0.42 against a
      near-black ground colour there was nothing in any of them. A studio has a
      pale floor and pale flats; the bounce off those is what this term stands
      for, and it is never as dark as this was.
    */
    ambient.intensity = 0.42;
    ambient.diffuse = B.Color3.FromHexString('#9db2d4');
    ambient.groundColor = B.Color3.FromHexString('#4a4152');

    /*
      ============================================================
      A DIRECTION IS WHERE THE LIGHT TRAVELS, NOT WHERE IT COMES FROM
      ============================================================

      Worth writing down, because it cost a whole render pass and it looked like
      something else entirely. Babylon's diffuse term is
      `max(0, dot(N, -direction))`, so a light that ILLUMINATES a forward-facing
      surface must have a direction pointing AWAY from the camera — and the
      portrait camera sits at +Z looking toward -Z, so the key's Z component has
      to be NEGATIVE.

      An attempt to move the key "behind the lens, like a ring light" set it
      positive instead. The arithmetic, for a face whose normal is (0, 0, 1):

        key  (-0.30, -0.55,  0.78)   N.L = 0.000   <- missed the face entirely
        fill ( 0.58, -0.20,  0.62)   N.L = 0.000   <- so did the fill
        rim  ( 0.78, -0.34, -0.52)   N.L = 0.521   <- the RIM lit the face

      So every face was lit by a cool blue backlight at 1.7 and by nothing else.
      It does not look like a bug; it looks like flat, slightly bluish,
      slightly washed-out skin, which is indistinguishable from "the shading is
      too subtle" — and it hid a skin-tone pass that was working perfectly.

      These are the original directions, which were right. What WAS wrong was the
      grade on top of them, and the fill: at 0.95 against a key of 2.6 the shadow
      side of every face was closed up, which is the half of "because of the
      darkness" that raising the exposure cannot fix.
    */
    const key = new B.DirectionalLight('key', new B.Vector3(-0.55, -0.72, -0.42), scene);
    key.intensity = 1.55;
    key.diffuse = B.Color3.FromHexString('#fff1de');
    key.specular = B.Color3.FromHexString('#ffffff');

    /* The rim is what puts a bright edge along the jaw and the shoulder and
       lifts the figure off the backdrop. It is deliberately cool against a warm
       key: the colour contrast does as much separating as the brightness. */
    /* Behind the figure, so it grazes the far edge of the jaw and the shoulder
       rather than lighting the face a second time. POSITIVE Z: it travels away
       from the subject, toward the camera. */
    const rim = new B.DirectionalLight('rim', new B.Vector3(0.72, -0.30, 0.62), scene);
    rim.intensity = 1.15;
    rim.diffuse = B.Color3.FromHexString('#9dc4ff');
    rim.specular = B.Color3.FromHexString('#cfe3ff');

    /*
      A FOURTH light, and it is the one that makes a face read as a face.

      Three-point lighting on paper is key, rim and ambient — and rendered, that
      leaves the shadow side of the head with nothing on it but a flat
      hemispheric term, so the terminator runs straight down the middle of the
      face and one half goes muddy. It reads as a blotch or a texture seam
      rather than as shading, which is exactly how it was first reported to
      itself in the preview.

      A gallery would put a soft fill opposite the key at about a third of its
      strength, and cooler, so the shadow side has colour in it as well as
      light. This is that. Four lights is also the most Babylon compiles into a
      material by default (`maxSimultaneousLights`), so it is the last one that
      is free.
    */
    const fill = new B.DirectionalLight('fill', new B.Vector3(0.62, -0.28, -0.55), scene);
    fill.intensity = 0.80;
    fill.diffuse = B.Color3.FromHexString('#c3d8ff');
    fill.specular = B.Color3.FromHexString('#4a5a72');

    const pods: Pod[] = [];
    let clock = 0;
    let speaking: string | null = null;
    let energy = 0;
    const quietNow = () => !speaking;

    ids.forEach((id, index) => {
        let spec: FigureSpec;
        try {
            spec = figureById(id);
        } catch {
            return;
        }
        const x = index * POD_SPACING;

        const rig = buildBlockyFigure(B, scene, spec, lib, quality);
        rig.root.position.x = x;
        // A few degrees off square: a person at a desk, not a passport photo.
        rig.root.rotation.y = (index % 2 === 0 ? 1 : -1) * 0.10;

        /* Their own office, built from Self-Study Roblox library models. */
        buildOffice(B, scene, lib, officeFor(id, options.offices?.[id]), x, `office-${id}`, quality);

        /*
          A medium shot: head to desk. Blocky avatars carry their character in
          the whole silhouette (and the room behind them is the point), so the
          frame is waist-up on a moderate lens rather than a tight portrait.
        */
        const P = rig.proportions;
        // Head in the upper third, the desk and the room filling the rest.
        const frameH = 1.55;
        const centreY = P.headY - 0.22;
        const fov = 0.66;
        const dist = (frameH / 2) / Math.tan(fov / 2);
        const camera = new B.UniversalCamera(`cam-${id}`, new B.Vector3(x, centreY + 0.12, dist + 0.2), scene);
        camera.setTarget(new B.Vector3(x, centreY, 0));
        camera.fov = fov;
        camera.minZ = 0.1;
        camera.maxZ = 700;
        // No input at all: this is a picture, not a viewer.
        camera.inputs.clear();

        pods.push({ id, rig, camera, startedAt: -999 });
        scene.activeCameras = [...(scene.activeCameras || []), camera];
    });

    /*
      A frame budget rather than "as fast as it can".

      Six portraits at 60 fps on a phone is a warm phone and a throttled tab,
      and the difference between 30 and 60 is invisible on a talking head — the
      motion here is a blink, a breath and a jaw, none of which is fast. On a
      desktop it runs at the display rate.
    */
    // 30 fps while somebody speaks, 15 when the room is quiet: a blink and a breath
    // need no more, and the CPU goes to speech recognition and the AI instead.
    const frameMs = () => (quality === 'high' ? 1000 / 30 : 1000 / 24) * (quietNow() ? 2 : 1);
    let lastFrame = 0;
    let visible = true;

    engine.runRenderLoop(() => {
        const now = performance.now();
        if (!visible) return;
        if (now - lastFrame < frameMs() - 1) return;
        const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0.016;
        lastFrame = now;
        clock += dt;

        for (const pod of pods) {
            const talking = pod.id === speaking;
            if (talking && pod.startedAt < 0) pod.startedAt = clock;
            if (!talking) pod.startedAt = -999;
            pod.rig.update({
                time: clock,
                energy: talking ? energy : 0,
                since: talking ? clock - pod.startedAt : 0,
                // Everybody looks down the barrel of their own camera. In a
                // grid of tiles that is what "making eye contact with the
                // viewer" means, and it is the difference between a room of
                // people and a room of mannequins.
                lookAt: pod.camera.position,
                /*
                  Everybody who is NOT speaking is listening, which is what
                  makes the grid a meeting rather than six portraits: the five
                  silent seats acknowledge the one who is talking with an
                  occasional nod. Zero when nobody is speaking at all -- a room
                  of people nodding at silence is worse than a still one.
                */
                attention: speaking && !talking ? 1 : 0,
                motion,
            });
        }
        scene.render();
        /*
          A flag the screenshot harness waits on.

          `tools/rtl-audit` polls for it rather than sleeping a fixed time,
          because under software rendering the Babylon chunk, the scene build
          and the PBR shader compile take several seconds — and a capture taken
          before the first frame is a black rectangle that reads as a broken
          renderer. One property on the canvas is cheaper than any of the
          alternatives and is invisible to everything else.
        */
        if (!(canvas as any).__sfsPainted) (canvas as any).__sfsPainted = true;
    });

    /*
      Off-screen is not rendered.

      The meeting page scrolls, and a stage that keeps drawing while it is out
      of view is a phone getting hot for pixels nobody is looking at. The
      `document.hidden` half covers a backgrounded tab, which some browsers
      already throttle and some do not.
    */
    const io = typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(entries => {
            visible = entries.some(e => e.isIntersecting) && !document.hidden;
        }, { threshold: 0 })
        : null;
    io?.observe(options.hostEl);

    const onVisibility = () => {
        if (document.hidden) visible = false;
        else if (!io) visible = true;
    };
    document.addEventListener('visibilitychange', onVisibility);

    let tiles: PortraitTile[] = [];

    function applyViewports(): void {
        if (!tiles.length) return;
        const host = options.hostEl.getBoundingClientRect();
        if (!host.width || !host.height) return;
        for (const tile of tiles) {
            const pod = pods.find(p => p.id === tile.id);
            if (!pod || !tile.el) continue;
            const r = tile.el.getBoundingClientRect();
            // Babylon's viewport origin is the BOTTOM-left of the canvas and
            // the DOM's is the top-left, which is the one thing to get wrong
            // here: flipped, every tile shows the mirror row's person.
            pod.camera.viewport = new B.Viewport(
                (r.left - host.left) / host.width,
                1 - (r.top - host.top + r.height) / host.height,
                r.width / host.width,
                r.height / host.height,
            );
        }
    }

    return {
        layout(next) {
            tiles = next.filter(t => t.el);
            applyViewports();
        },
        setSpeaking(id, level) {
            speaking = id;
            energy = Math.max(0, Math.min(1, level));
        },
        resize() {
            engine.resize();
            applyViewports();
        },
        dispose() {
            document.removeEventListener('visibilitychange', onVisibility);
            io?.disconnect();
            engine.stopRenderLoop();
            for (const pod of pods) pod.rig.dispose();
            scene.dispose();
            // Without this the context stays live until the GC gets to it, and
            // a browser that is already near its context cap will kill somebody
            // else's canvas instead of reusing this one.
            engine.dispose();
        },
    };
}

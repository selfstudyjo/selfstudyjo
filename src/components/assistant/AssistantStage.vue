<template>
  <!--
    THE STAGE: the large area beside Noor's panel, where she PRESENTS.

    A lesson (slides she narrates), the student's REAL playground (app 11's
    LabWorkspace in playground mode - its real consoles, editors and product
    portals, running in the student's own environment), the REAL Network
    Simulator canvas, or nothing at all when she operates the page the student
    already has open. A transparent shield covers whatever she is operating, so
    the student watches and cannot change it; "Open it myself" takes them to the
    same playground to try it with their own hands.
  -->
  <section v-if="show.kind !== 'page'" class="sfs-bot-stage" :dir="dir" :aria-label="show.title">
    <header class="sfs-bot-stage__head">
      <span class="sfs-bot-stage__badge">{{ show.kind === 'lesson' ? $t('Lesson') : show.kind === 'example' ? $t('Practical example') : $t('Noor is operating this') }}</span>
      <h3 class="sfs-bot-stage__title">{{ show.title }}</h3>
      <span class="sfs-bot-stage__spacer" />
      <button v-if="show.kind !== 'lesson' && show.kind !== 'example' && !running" type="button" class="sfs-bot-stage__btn" @click="replay">
        <RotateCcw :size="16" /> {{ $t('Replay') }}</button>
      <button v-if="running" type="button" class="sfs-bot-stage__btn" @click="stopRun">
        <Square :size="16" /> {{ $t('Stop') }}</button>
      <button v-if="show.kind === 'playground' && show.script?.playground" type="button" class="sfs-bot-stage__btn" @click="openMyself">
        <ExternalLink :size="16" /> {{ $t('Open it myself') }}</button>
      <router-link v-if="show.kind === 'example'" class="sfs-bot-stage__btn" :to="show.to"><ExternalLink :size="16" /> {{ $t('Open the full page') }}</router-link>
      <button type="button" class="sfs-bot-stage__btn sfs-bot-stage__btn--close" :aria-label="$t('Close')" :title="$t('Close')" @click="$emit('close')"><X :size="18" /></button>
    </header>

    <div ref="bodyEl" class="sfs-bot-stage__body">
      <TeachBoard v-if="show.kind === 'lesson' && show.lesson" :lesson="show.lesson" :speak="speak" :dir="dir" :autoplay="autoplay" @done="$emit('done')" />

      <!-- our own lesson, runbook or lab, solved step by step in the animated player -->
      <div v-else-if="show.kind === 'example'" class="sfs-bot-stage__example">
        <ExplainStory :id="'assistant-' + show.to" :key="show.to" :title="show.title" :blocks="show.blocks" :heading="$t('Practical example')" autoplay="example" @done="$emit('done')" />
      </div>

      <template v-else-if="show.kind === 'playground'">
        <LabWorkspace v-if="canUseLabs && show.script?.playground" :key="show.script.playground + ':' + nonce"
                      :lab-id="show.script.playground" playground class="sfs-bot-stage__ws" />
        <div v-else class="sfs-bot-stage__locked">
          <Lock :size="28" />
          <p>{{ $t('To watch me work in the real playground, sign in with a plan that includes the labs.') }}</p>
          <router-link class="sfs-bot-stage__btn" :to="authStore.isAuthenticated ? '/plans' : '/login'">
            {{ authStore.isAuthenticated ? $t('See plans') : $t('Sign in') }}</router-link>
        </div>
      </template>

      <div v-else-if="show.kind === 'netsim'" class="sfs-bot-stage__net ns-studio ns-studio--embedded">
        <div class="sfs-bot-stage__palette"><DevicePalette /></div>
        <div class="sfs-bot-stage__canvas"><NetworkCanvas ref="canvasRef" /></div>
      </div>

      <!-- the shield: she operates, the student watches -->
      <div v-if="show.kind !== 'lesson' && show.kind !== 'example'" class="sfs-bot-stage__shield" aria-hidden="true" />
    </div>
    <p v-if="status" class="sfs-bot-stage__status" role="status">{{ status }}</p>
  </section>

  <!-- her cursor and her callouts: viewport coordinates, above the stage AND the page -->
  <svg v-if="cursorOn" class="sfs-bot-cursor" :class="{ 'is-press': pressing }" :style="{ transform: `translate(${cx}px, ${cy}px)` }"
       viewBox="0 0 24 24" aria-hidden="true"><path d="M3 2l7 19 2.6-7.4L20 11z" /></svg>
  <p v-if="callout" class="sfs-bot-callout" :style="{ left: Math.min(cx + 18, vw - 260) + 'px', top: (cy + 24) + 'px' }">{{ callout }}</p>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ExternalLink, Lock, RotateCcw, Square, X } from 'lucide-vue-next';
import TeachBoard from './TeachBoard.vue';
import type { Lesson } from '@/utils/teachLesson';
import type { StoryBlock } from '@/utils/labDocs2d/storyBlocks';
import type { DriveScript, DriveStep } from '@/utils/realDemos';
import { UiDriver, findByText, screenSnapshot } from '@/utils/uiDriver';
import { useAuthStore } from '@/store/auth';
import { t } from '@/i18n/runtime';
import '@/assets/css/netsim.css';

const ExplainStory = defineAsyncComponent(() => import('@/components/labs/docs/ExplainStory.vue'));
const LabWorkspace = defineAsyncComponent(() => import('@/views/LabWorkspace.vue'));
const DevicePalette = defineAsyncComponent(() => import('@/components/netsim/DevicePalette.vue'));
const NetworkCanvas = defineAsyncComponent(() => import('@/components/netsim/NetworkCanvas.vue'));

export type StageShow =
    | { kind: 'lesson'; title: string; lesson: Lesson; script?: undefined }
    | { kind: 'example'; title: string; to: string; blocks: StoryBlock[]; script?: undefined; lesson?: undefined }
    | { kind: 'playground' | 'netsim' | 'page'; title: string; script: DriveScript; lesson?: undefined };

export type Plan = { say: string; step: DriveStep | null; done: boolean } | null;
export type Planner = (goal: string, screen: string, history: string[]) => Promise<Plan>;
const props = defineProps<{ show: StageShow; speak: (text: string) => Promise<void>; dir?: string; autoplay?: boolean; planner?: Planner;
    /** Asked before anything is typed: would this line work here? `why` tells the planner what to change. */
    vet?: (step: DriveStep) => Promise<{ ok: boolean; why: string }> }>();
const emit = defineEmits<{ (e: 'close'): void; (e: 'done'): void }>();

const authStore = useAuthStore();
const router = useRouter();
const bodyEl = ref<HTMLElement | null>(null);
const canvasRef = ref<{ fitToView?: () => void } | null>(null);
const running = ref(false);
const status = ref('');
const nonce = ref(0);
const cursorOn = ref(false);
const cx = ref(0); const cy = ref(0);
const pressing = ref(false);
const callout = ref('');
const vw = ref(typeof window !== 'undefined' ? window.innerWidth : 1200);
let run = 0;
let calloutTimer: ReturnType<typeof setTimeout> | null = null;

const canUseLabs = computed(() => authStore.isAuthenticated && authStore.hasLabAccess);

const hooks = (mine: number) => ({
    point: (x: number, y: number) => { cursorOn.value = true; cx.value = x; cy.value = y; vw.value = window.innerWidth; },
    press: () => { pressing.value = true; setTimeout(() => { pressing.value = false; }, 220); },
    note: (text: string) => {
        callout.value = text;
        if (calloutTimer) clearTimeout(calloutTimer);
        calloutTimer = setTimeout(() => { callout.value = ''; }, 2600 + text.length * 30);
    },
    say: (text: string) => props.speak(text),
    alive: () => mine === run,
});

function driverRoot(): HTMLElement | null {
    if (props.show.kind === 'page') {
        return document.querySelector<HTMLElement>('.sl-workspace, .sl-wsbody, main, #app');
    }
    return bodyEl.value;
}

async function runScript() {
    if (props.show.kind === 'lesson' || props.show.kind === 'example') return;
    const script = props.show.script;
    const mine = ++run;
    running.value = true;
    status.value = '';
    try {
        if (props.show.kind === 'netsim') { await runNetwork(script, mine); return; }
        if (!script.steps.length && !script.goal) { status.value = t('Opening the playground and preparing the demonstration…'); return; }
        if (props.show.kind === 'playground' && !canUseLabs.value) { await props.speak(script.intro); return; }
        const driver = new UiDriver(driverRoot, hooks(mine));
        // a cold replica answers the playground's first request in ~20 s: wait for the workbench
        if (props.show.kind === 'playground') {
            const ready = await waitFor(() => bodyEl.value?.querySelector('.sl-bench__tab'), 30000, mine);
            if (!ready) { status.value = t('The playground did not open in time. Try Replay in a moment.'); return; }
        }
        if (script.goal && props.planner) {
            for (const st of script.steps) { if (mine !== run) return; await driver.step(st); }   // open the named tool
            if (await runAgent(script.goal, driver, mine)) return;
            // the planner unreachable: the playground's own verified steps
            for (const st of script.fallback || []) { if (mine !== run) return; await driver.step(st); }
            return;
        }
        if (script.intro) await props.speak(script.intro);
        let missed = 0;
        for (const st of script.steps) {
            if (mine !== run) return;
            // a line a model wrote is checked first; one that would fail is left out, never typed
            if (!script.proven && props.vet) {
                const v = await props.vet(st);
                if (!v.ok) { console.info('[stage] left out', JSON.stringify(st).slice(0, 120), v.why); continue; }
            }
            const ok = await driver.step(st);
            if (!ok) {
                missed++; console.info('[stage] could not show', JSON.stringify(st).slice(0, 120));
                // the screen is not where the path expected it: she reads it and goes on herself
                if (script.rescue && props.planner && await runAgent(script.rescue, driver, mine)) return;
            }
        }
        if (mine === run && missed) status.value = t('{v0} step(s) could not be shown on this screen.', { v0: missed });
    } finally {
        if (mine === run) { running.value = false; setTimeout(() => { if (mine === run) cursorOn.value = false; }, 1500); emit('done'); }
    }
}

/**
 * SCREEN-GROUNDED: she reads what is actually on the screen, chooses ONE action
 * using its real labels, says it WHILE doing it, and plans the next step while
 * she is still talking. Her words and her clicks are the same thing, step by step.
 */
async function runAgent(goal: string, driver: UiDriver, mine: number): Promise<boolean> {
    const history: string[] = [];
    let failures = 0, planned = 0, refused = 0, lastWrite = false, ranAfterWrite = true;
    // in the graphical interface she reads the product's screen, not the tabs around it
    const gui = 'script' in props.show && !!props.show.script?.gui;
    const seen = () => { const r = driverRoot(); const f = gui ? Array.from(r?.querySelectorAll<HTMLElement>('.sl-portal__frame') || []).find(x => x.offsetHeight > 0) : null; return screenSnapshot(f || r); };
    let planP = props.planner!(goal, seen(), history);
    for (let turn = 0; turn < 18 && mine === run; turn++) {
        const plan = await planP.catch(() => null);
        if (mine !== run) return true;
        if (!plan) {
            if (++failures > 1) { if (planned) status.value = t('I could not plan the next step just now. Press Replay to try again.'); return planned > 0; }
            planP = props.planner!(goal, seen(), history);
            continue;
        }
        planned++;
        const tries = plan.step ? history.filter(h => h.startsWith(JSON.stringify(plan.step).slice(0, 160))).length : 0;
        if (plan.step && tries >= 2) {
            // the same action twice already, and the screen did not move: she must choose something else
            history.push(`REFUSED ${JSON.stringify(plan.step).slice(0, 120)} - already tried ${tries} times without effect. Do something different, or finish with a summary.`);
            planP = props.planner!(goal, seen(), history);
            continue;
        }
        // WOULD IT WORK HERE? Checked before she says or types it. A refusal goes back to the
        // planner with the reason, so she corrects herself instead of showing an error.
        if (plan.step && props.vet) {
            const v = await props.vet(plan.step);
            if (mine !== run) return true;
            if (!v.ok) {
                console.info('[stage] refused', JSON.stringify(plan.step).slice(0, 120), v.why.slice(0, 160));
                if (++refused > 4) return false;
                history.push(`REFUSED ${JSON.stringify(plan.step).slice(0, 160)} - it would fail here: ${v.why.slice(0, 260)}. Use a command from the list.`);
                planP = props.planner!(goal, seen(), history);
                continue;
            }
        }
        const speech = plan.say ? props.speak(plan.say) : Promise.resolve();
        if (plan.step) {
            const step = { ...plan.step, say: undefined } as DriveStep;
            const before = seen();
            const ok = await driver.step(step);
            if (step.do === 'write' && ok) { lastWrite = true; ranAfterWrite = false; }
            if ((step.do === 'click' || step.do === 'tab') && /^run\b|execute/i.test(step.text) && ok) ranAfterWrite = true;
            await new Promise(r => setTimeout(r, 500));
            const changed = seen() !== before;
            const key = JSON.stringify(plan.step);
            const repeated = history.some(h => h.startsWith(key.slice(0, 160)));
            history.push(`${key.slice(0, 160)} -> ${!ok ? 'NOT FOUND on the screen (use a label from the screen, or scroll)'
                : changed ? 'done' : repeated ? 'done, but the screen did NOT change again - do not repeat it; explain what is on the screen or finish'
                : 'done (the screen did not visibly change)'}`);
            if (!ok) console.info('[stage] could not show', JSON.stringify(plan.step).slice(0, 120));
        }
        if (plan.done || !plan.step) {
            // Written but never run? Run it, and explain the FRESH result before finishing.
            if (lastWrite && !ranAfterWrite) {
                await speech;
                ranAfterWrite = true;
                await driver.step({ do: 'click', text: 'Run' });
                history.push('{"do":"click","text":"Run"} -> done (the query/code you wrote has now been run; explain the result on the screen)');
                await new Promise(r => setTimeout(r, 900));
                planP = props.planner!(goal, seen(), history);
                continue;
            }
            await speech; return true;
        }
        await new Promise(r => setTimeout(r, 450));
        planP = props.planner!(goal, seen(), history);
        await speech;
    }
    return true;
}

function waitFor<T>(find: () => T | null | undefined, ms: number, mine: number): Promise<T | null> {
    return new Promise(resolve => {
        const end = Date.now() + ms;
        const tick = () => {
            const hit = find();
            if (hit) return resolve(hit);
            if (Date.now() > end || mine !== run) return resolve(null);
            setTimeout(tick, 250);
        };
        tick();
    });
}

/* ------------------------- the real Network Simulator ------------------------- */
let netsimSaved: null | { restore: () => void } = null;
/** Literal `t()` calls, so `check:i18n` can see every sentence she says here. */
const roleSay = (role: string): string => ({
    router: t('A router joins different networks and is each network\'s gateway.'),
    switch: t('A switch connects the devices of one network.'),
    multilayer: t('A multilayer switch both switches and routes.'),
    host: t('A computer needs an IP address, a subnet mask and a default gateway.'),
    server: t('A server offers services such as web, DNS or DHCP.'),
    ap: t('A wireless access point lets laptops and phones join by Wi-Fi.'),
    firewall: t('A firewall decides which traffic may pass.'),
    cloud: t('This cloud stands for the Internet.'),
} as Record<string, string>)[role] || '';

async function runNetwork(script: DriveScript, mine: number) {
    const [{ useNetSimStore }, quick, topo, devices] = await Promise.all([
        import('@/store/netsim'), import('@/netsim/quickBuild'), import('@/netsim/topology'), import('@/netsim/devices'),
    ]);
    const store = useNetSimStore();
    // KEEP THE STUDENT'S OWN DESIGN: nothing here is saved, and it is put back on close.
    if (!netsimSaved) {
        const keep = { topology: topo.cloneTopology(store.topology), project: store.project, dirty: store.dirty };
        netsimSaved = { restore: () => { store.openTopology(keep.topology, keep.project); store.dirty = keep.dirty; store.rebuildSimulator(); } };
    }
    // "two devices" / "3 computers" -> PCs on a switch, which is what a beginner means
    const words: Record<string, string> = { two: '2', three: '3', four: '4', five: '5', six: '6' };
    const ask = (script.net || '').replace(/\b(two|three|four|five|six|\d+)\s+(devices|computers|machines|hosts|pcs)\b/i,
        (_m, n) => `${words[n.toLowerCase()] || n} PCs and a switch`);
    const params = quick.parseNetworkRequest(ask) || quick.parseNetworkRequest('2 PCs and a switch')
        || quick.parseNetworkRequest('2 PCs and a switch connected to a router')!;
    const built = topo.topologyFromAiSpec(quick.buildQuickSpec(params));
    if (!built.ok || !built.topology) { status.value = t('That network could not be built.'); return; }
    const full = built.topology;
    const empty = topo.cloneTopology(full);
    empty.devices = []; empty.links = [];
    store.openTopology(empty, null);
    store.rebuildSimulator();
    await nextTick();
    const canvas = await waitFor(() => bodyEl.value?.querySelector('.ns-canvas'), 8000, mine);
    if (!canvas) return;
    if (script.intro) await props.speak(script.intro);
    const h = hooks(mine);
    const said = new Set<string>();
    const point = async (el: Element | null | undefined) => {
        if (!el) return;
        const r = el.getBoundingClientRect();
        h.point(r.left + r.width / 2, r.top + r.height / 2);
        await new Promise(res => setTimeout(res, 560));
    };
    for (const [i, d] of full.devices.entries()) {
        if (mine !== run) return;
        const def = devices.getDeviceType(d.typeId);
        const palette = bodyEl.value?.querySelector<HTMLElement>('.sfs-bot-stage__palette');
        await point(palette && def ? findByText(palette, def.name) : null);
        h.press();
        store.topology.devices.push(topo.cloneTopology({ ...full, devices: [d], links: [] }).devices[0]);
        store.rebuildSimulator();
        await nextTick();
        if (i < 3 || i === full.devices.length - 1) canvasRef.value?.fitToView?.();
        await new Promise(res => setTimeout(res, 120));
        const node = Array.from(bodyEl.value?.querySelectorAll('.ns-device-name') || []).find(n => n.textContent === d.hostname);
        await point(node);
        const role = def?.role || '';
        const line = roleSay(role);
        if (line && !said.has(role)) { said.add(role); await props.speak(line); }
        else await new Promise(res => setTimeout(res, 350));
    }
    canvasRef.value?.fitToView?.();
    if (full.links.length) await props.speak(t('Now the cables between them.'));
    for (const l of full.links) {
        if (mine !== run) return;
        const name = (id: string) => full.devices.find(d => d.id === id)?.hostname;
        const nodes = Array.from(bodyEl.value?.querySelectorAll('.ns-device-name') || []);
        await point(nodes.find(n => n.textContent === name(l.aDeviceId)));
        h.press();
        await point(nodes.find(n => n.textContent === name(l.bDeviceId)));
        store.topology.links.push({ ...l });
        store.rebuildSimulator();
        await new Promise(res => setTimeout(res, 250));
    }
    // a real ping across it, animated by the simulator itself
    const hosts = full.devices.filter(d => devices.getDeviceType(d.typeId)?.role === 'host');
    const ipOf = (d: typeof hosts[number]) => d.interfaces.find(x => x.ipv4)?.ipv4 || '';
    const a = hosts[0], b = [...hosts].reverse().find(x => x !== a && ipOf(x));
    if (a && b && mine === run) {
        await props.speak(t('Finally, a ping from {v0} to {v1} to prove the network works.', { v0: a.hostname, v1: b.hostname }));
        try { store.sim.ping(a.id, ipOf(b), { count: 2 }); store.syncSimOutputs(); } catch { /* shown as a failed trace */ }
        await new Promise(res => setTimeout(res, 2500));
    }
}

function stopRun() { run++; running.value = false; cursorOn.value = false; }
function replay() { run++; nonce.value++; void nextTick(() => void runScript()); }
function openMyself() {
    const id = props.show.script?.playground;
    if (id) void router.push(`/playground/${id}`);
}

// Keyed on the SCRIPT (or lesson) itself, not on the show object: that is rebuilt
// whenever the transcript changes, and a new message must not restart a demonstration.
watch(() => props.show.script || props.show.lesson, () => { void nextTick(() => void runScript()); }, { immediate: true });
onBeforeUnmount(() => {
    run++;
    if (calloutTimer) clearTimeout(calloutTimer);
    netsimSaved?.restore();
    netsimSaved = null;
});
defineExpose({ stopRun });
</script>

<template>
  <!--
    TELEPORTED OUT OF THE PAGE - to <body>, or into whatever is full screen.

    Half the page wrappers on this platform are positioned boxes with a
    `z-index`, which makes a stacking context — and a `position: fixed`
    descendant cannot escape its ancestor's, so the window would be painted at
    the wrapper's level and land under the sidebar. That is the fault the admin
    console's modals had on nine screens, and the guided tour teleports for the
    same reason. And with the native Fullscreen API only the full-screen element
    is painted, so a window left on <body> while a lab's workbench is full
    screen would be there, focused and invisible - `useTeleportTarget`.

    A CENTRED DIALOG over a scrim, not a panel in a corner: she is a
    conversation the reader chose to have, and a window pinned beside the top
    bar fought the support chat launcher for the same corner and read as a
    notification. A press on the scrim (down AND up on it, so a text selection
    dragged out of the window does not count) closes her, as do the X and
    Escape - and the focus goes back to the button that opened her.
  -->
  <Teleport :to="teleportTo">
    <div
      class="sfs-bot-layer"
      @pointerdown.self="scrimDown = true"
      @click.self="onScrimClick"
    >
    <section
      ref="rootEl"
      class="sfs-bot"
      :class="{ 'sfs-bot--live': live, 'sfs-bot--full': full, 'sfs-bot--staged': !!stageShow }"
      role="dialog"
      aria-modal="false"
      :aria-label="$t(BUTTON_LABEL, { bot: $t(cast.name) })"
      :dir="dir"
      @keydown.tab="trapTab"
    >
      <header class="sfs-bot__head">
        <div class="sfs-bot__stage">
          <!--
            The same renderer the Toastmasters meeting and the Job Interview
            room use — one WebGL canvas, one camera per tile, the person drawn
            underneath and every piece of text as ordinary DOM on top. Reusing
            it rather than writing a second one is why a fix to the cast lands
            in all three places at once.
          -->
          <!--
            THE RENDERER WAITS FOR THE WINDOW. Building a WebGL scene (and
            fetching the 3D engine on a first open) is the heaviest thing here,
            and doing it in the same frame as the opening animation is what made
            the window feel slow. A poster of the same size holds the place, so
            nothing moves when the person arrives a moment later.
          -->
          <PersonStage
            v-if="stageReady"
            :seats="seats"
            :speaking="speaking ? cast.id : null"
            :energy="energy"
            tile-class="sfs-bot__tile"
          />
          <div v-else class="sfs-bot__tile sfs-bot__poster" aria-hidden="true">
            <span>{{ $t(cast.name).slice(0, 1) }}</span>
          </div>
        </div>

        <p class="sfs-bot__plate">
          <span>{{ $t(cast.name) }}</span>
          <span class="sfs-bot__state">· {{ $t(stateLabel) }}</span>
        </p>

        <button
          type="button" class="sfs-bot__close sfs-bot__full"
          :aria-pressed="full"
          :aria-label="full ? $t('Exit full screen') : $t('Full screen')"
          :title="full ? $t('Exit full screen') : $t('Full screen')"
          @click="toggleFull"
        ><component :is="full ? Minimize2 : Maximize2" /></button>
        <button
          type="button" class="sfs-bot__close"
          :aria-label="$t('Close')" :title="$t('Close')"
          @click="close"
        ><X /></button>
      </header>

      <div ref="logEl" class="sfs-bot__log">
        <div
          v-for="message in messages" :key="message.id"
          class="sfs-bot__row"
          :class="message.role === 'user' ? 'sfs-bot__row--user' : ''"
        >
          <div>
            <!--
              `{{ }}`, never `v-html`.

              Two untrusted sources meet in this bubble: text a language model
              wrote, and text the reader dictated. This window is on every page
              of the platform including the ones holding a session, so a reply
              containing `<img src=x onerror=…>` — an ordinary thing for a model
              to produce when somebody asks about HTML on a platform that
              teaches web development — would be script execution. Working rule
              13, and `check:assistant` asserts it.
            -->
            <p
              class="sfs-bot__msg"
              :class="[
                message.role === 'user' ? 'sfs-bot__msg--user' : 'sfs-bot__msg--bot',
                message.failed ? 'sfs-bot__msg--error' : '',
              ]"
            >{{ message.content }}</p>
            <ChatFileCard v-for="(f, k) in message.files || []" :key="k" :file="f.file" :cut="f.open" />
            <audio v-if="message.audio" class="sfs-bot__audio" :src="message.audio" controls preload="metadata" />

            <button
              v-if="message.action"
              type="button" class="sfs-bot__go"
              @click="go(message.action)"
            >
              <ArrowRight />
              <!--
                `$t` on the LABEL as well as on the sentence.

                A destination's label is an English catalogue KEY — the same one
                the sidebar renders through `$t(row.entry.text)` — so passing it
                straight into `{v0}` put "Open My Results" in the middle of an
                otherwise Arabic window. A record title (a course, a lab) is not
                a key, and `$t` answers an unknown key with itself, so those
                render unchanged. One call is right for both.
              -->
              <span>{{ $t('Open {v0}', { v0: $t(message.action.label) }) }}</span>
            </button>
            <button v-if="message.sketch" type="button" class="sfs-bot__show" @click="openSketch(message.sketch)">
              <PenLine :size="16" />
              <span>{{ $t('Show the drawing') }}: {{ message.sketch.title }}</span>
            </button>
            <button v-if="message.lesson || message.drive" type="button" class="sfs-bot__show"
                    :class="{ 'is-on': stageMsgId === message.id }" @click="showOnStage(message.id)">
              <component :is="message.drive ? MousePointerClick : Presentation" :size="16" />
              <span>{{ message.drive ? $t('Show the demonstration') : $t('Show the lesson') }}: {{ message.drive ? message.drive.title : message.lesson?.title }}</span>
            </button>
            <button v-if="message.example" type="button" class="sfs-bot__show" :class="{ 'is-on': stageMsgId === message.id }" @click="showOnStage(message.id)">
              <Presentation :size="16" /><span>{{ $t('Practical example') }}: {{ message.example.title }}</span>
            </button>
            <!-- WHAT NEXT? Built from what really exists for this question, in the reader's language. -->
            <div v-if="message.choices?.length" class="sfs-bot__choices" role="group" :aria-label="$t(questionFor(message.choices))">
              <p v-if="$t(questionFor(message.choices)) !== message.content" class="sfs-bot__choices-q">{{ $t(questionFor(message.choices)) }}</p>
              <button v-for="(c, i) in message.choices" :key="i" type="button" class="sfs-bot__choice" :class="'is-' + c.kind" :disabled="thinking" @click="choose(message, c)">
                <component :is="CHOICE_ICONS[c.kind]" :size="16" /><span>{{ $t(c.label, c.vars || {}) }}</span>
              </button>
            </div>
          </div>
        </div>

        <div v-if="thinking" class="sfs-bot__row">
          <div class="sfs-bot__typing"
               :aria-label="$t(THINKING_LABEL, { bot: $t(cast.name) })">
            <span></span><span></span><span></span>
          </div>
        </div>
      </div>

      <div v-if="!messages.length || (!thinking && messages.length < 3)" class="sfs-bot__chips">
        <button
          v-for="chip in suggestions" :key="chip"
          type="button" class="sfs-bot__chip"
          @click="ask($t(chip))"
        >{{ $t(chip) }}</button>
      </div>

      <!-- LIVE: one press starts a spoken conversation; mute keeps the call open -->
      <div v-if="live" class="sfs-bot__live" role="status" aria-live="polite">
        <span class="sfs-bot__pulse" :class="{ 'is-muted': micMuted, 'is-hearing': hearing }" :style="{ '--lvl': level }" aria-hidden="true" />
        <span class="sfs-bot__live-text">{{ liveStatus }}</span>
        <button type="button" class="sfs-bot__live-btn" :class="{ 'is-muted': micMuted }" :aria-pressed="micMuted" @click="toggleMute">
          <component :is="micMuted ? MicOff : Mic" /> {{ micMuted ? $t('Unmute') : $t('Mute') }}
        </button>
        <button v-if="speaking" type="button" class="sfs-bot__live-btn" @click="stopSpeaking(); stopLessons()">
          <SkipForward /> {{ $t('Skip') }}
        </button>
        <button type="button" class="sfs-bot__live-btn sfs-bot__live-btn--end" @click="endLive">
          <PhoneOff /> {{ $t('End') }}
        </button>
      </div>

      <div class="sfs-bot__composer">
        <textarea
          ref="inputEl"
          v-model="draft"
          class="sfs-bot__input"
          rows="1"
          :placeholder="$t('Ask me anything about Self Study Jo…')"
          :aria-label="$t('Ask me anything about Self Study Jo…')"
          @keydown.enter.exact.prevent="ask(draft)"
        ></textarea>

        <button
          type="button"
          class="sfs-bot__act sfs-bot__act--note"
          :class="noteRecording ? 'is-rec' : ''"
          :disabled="!micSupported || live"
          :aria-pressed="noteRecording"
          :title="noteRecording ? $t('Stop and send the voice message') : $t('Record a voice message')"
          :aria-label="noteRecording ? $t('Stop and send the voice message') : $t('Record a voice message')"
          @click="toggleVoiceNote"
        ><component :is="noteRecording ? Square : Mic" /><span v-if="noteRecording" class="sfs-bot__rec">{{ noteClock }}</span></button>

        <button
          type="button"
          class="sfs-bot__act"
          :class="live ? 'sfs-bot__act--live' : ''"
          :disabled="!micSupported && !recognitionSupported"
          :aria-pressed="live"
          :title="micLabel"
          :aria-label="micLabel"
          @click="live ? endLive() : startLive()"
        ><component :is="live ? PhoneOff : AudioLines" /></button>

        <button
          type="button"
          class="sfs-bot__act sfs-bot__act--send"
          :disabled="thinking || !draft.trim()"
          :title="$t('Send')" :aria-label="$t('Send')"
          @click="ask(draft)"
        ><Send /></button>
      </div>

      <div class="sfs-bot__foot">
        <button
          type="button" class="sfs-bot__toggle"
          :class="speakReplies ? 'is-on' : ''"
          :aria-pressed="speakReplies"
          @click="toggleVoice"
        >
          <component :is="speakReplies ? Volume2 : VolumeX" />
          <span>{{ $t(speakReplies ? VOICE_LABELS.on : VOICE_LABELS.off) }}</span>
        </button>
        <button v-if="authStore.isAuthenticated" type="button" class="sfs-bot__toggle" :title="$t('Your recent activity is kept on this device only and helps me answer. Press to clear it.')" @click="clearMyActivity">
          <History /> <span>{{ $t('Clear my activity') }}</span>
        </button>

        <span v-if="voiceNote" class="sfs-bot__note">{{ voiceNote }}</span>
        <p v-if="warning" class="sfs-bot__warn">{{ warning }}</p>
      </div>
    </section>
    <AssistantStage v-if="stageShow" :show="stageShow" :speak="speakLesson" :dir="dir"
                    :autoplay="autoplayId === stageMsgId" :planner="planStep" :vet="vetStep" @close="closeStage" @done="onLessonDone" />
    </div>
  </Teleport>
</template>

<script setup lang="ts">
/**
 * Noor's window: a rendered person, a transcript, and a microphone.
 *
 * Everything she DECIDES is in `utils/assistantEngine.ts` and everything she
 * FETCHES is in `services/assistant.service.ts`. This file draws, records and
 * plays — the split is what lets `npm run check:assistant` drive the decisions
 * in node, which matters because most of them are invisible in a screenshot.
 *
 * ============================================================
 * THE LAYOUT OF THIS FILE IS LOAD-BEARING
 * ============================================================
 *
 * Declarations first, then the functions, then the calls. Not a style
 * preference: `speak()` in the Job Interview room closed over a `const`
 * declared four lines below it, which is a temporal dead zone — it threw
 * `ReferenceError` inside a deliberately empty `catch`, the promise never
 * settled, and the interview stopped dead after its first Arabic line. `vue-tsc`
 * was clean and the production build succeeded, because a TDZ is a runtime
 * fault and both of those are compile-time tools. `check:actors` now asserts
 * the layout for the two rooms; the same discipline applies here.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowRight, AudioLines, MousePointerClick, PenLine, Presentation, Maximize2, Mic, MicOff, Minimize2, PhoneOff, Send, SkipForward, Square, Volume2, VolumeX, X, BookOpen, Clapperboard, GraduationCap, History, MonitorPlay, SquareTerminal } from 'lucide-vue-next';
import AssistantStage, { type Plan, type StageShow } from './AssistantStage.vue';
import { LINKED_RECORD, genericScript, hardwareScript, localDemo, matchPlayground, wantsDemonstration, wantsVisual, playgroundContext, withPanes, toolFor, normaliseScript, driveFits, STATIC_ROWS, drivingPrompt,
    type DriveScript, type PgRow, type PgTool } from '@/utils/realDemos';
import { labsService } from '@/services/labs.service';
import { courseService } from '@/services/course.service';
import { runbookService } from '@/services/runbook.service';
import { freshNames, interfaceOf, onlyInterface, type Interface } from '@/utils/guiDemo';
import { actionsPrompt, guiPrompt, knownCommand, matchGui, matchTask, taskScript, type ActionTask, type GuiTask, type PlaygroundActions } from '@/utils/playgroundActions';
import { INTERFACE_QUESTION, buildChoices, interfaceChoices, pickChoice, questionFor, type Choice, type ChoiceKind } from '@/utils/assistantChoices';
import { activityPrompt, asksActivity, resumeLinks } from '@/utils/activityLog';
import { forgetActivity, note, recentActivity } from '@/composables/useActivity';
import { blocks as parseBlocks } from '@/utils/lessonContent';
import { blocksFromSections, type StoryBlock } from '@/utils/labDocs2d/storyBlocks';
import type { DriveStep } from '@/utils/realDemos';
import { LINKED as LINKED_PLAYGROUNDS } from '@/utils/playgrounds';
import { familyLabel } from '@/utils/labCatalogue';
import { getLocale } from '@/i18n/locales';
import type { Lesson } from '@/utils/teachLesson';
import { isPersonal, memoryKey, recall, remember, type LearnedAnswer } from '@/utils/assistantMemory';
import { normaliseSketch, resultsSketch, wantsDrawing, wantsResultsChart, type Sketch } from '@/utils/assistantSketch';
import { closeQuickDraw, openQuickDraw, setQuickDrawSketch } from '@/composables/useQuickDraw';
import { formulaSketch, route as routeSkill, skillPrompt, type Route } from '@/utils/skills/router';
import { ssmModel } from '@/services/ssmModel.service';
import { decide, search, stem, summarise, tokens as ssmTokens, type Decision, type PageRef } from '@/utils/ssmModel';
import { aiLanguage } from '@/i18n/runtime';

import PersonStage, { type StageSeat } from '@/components/stage3d/PersonStage.vue';
import { useAssistant } from '@/composables/useAssistant';
import { useAuthStore } from '@/store/auth';
import { dir, localeId, t, td } from '@/i18n/runtime';
import { newsService } from '@/services/news.service';
import { assistantService, isServiceRefusal, type ChatTurn } from '@/services/assistant.service';
import ChatFileCard from '@/components/files/ChatFile.vue';
import { FILE_RULES, rescueFile, splitReply, spokenReply, wantsFile } from '@/utils/chatFiles/model';
import { useTeleportTarget } from '@/composables/useFullscreen';
import { createSpeechAudio } from '@/utils/speechAudio';
import { MicCapture } from '@/utils/micCapture';
import { browserRecognizer } from '@/utils/webSpeech';
import { spokenEnergy } from '@/stage3d/figures';
import {
    NO_SERVER, describe as describeSpeech, planSpeech, serverVoicesFor,
    type ServerVoices,
} from '@/utils/roomSpeech';
import type { VoiceLike } from '@/components/newscast/newscastEngine';
import {
    BUTTON_LABEL, EMPTY_CONTEXT, GREETING_SIGNED_IN, THINKING_LABEL,
    GREETING_SIGNED_OUT, MIC_FAILED, NO_ANSWER, REFUSAL, SERVICE_BUSY,
    SERVICE_UNREACHABLE, STATE_LABELS, SUGGESTIONS_SIGNED_IN, SUGGESTIONS_SIGNED_OUT,
    VOICE_LABELS,
    buildSystemPrompt, buildQuickPrompt, emptySnapshot, historyFor, looksLikeSolveRequest, visibleDestinations,
    bestAttempts, newMessageId, parseReply, resolveAction, seatOf, shouldAutoSend, normalisePassages, lessonsFromPassages,
    type ActionContext, type AssistantMessage, type ResolvedAction,
    type StudentSnapshot,
} from '@/utils/assistantEngine';
import { shapeRatio } from '@/components/newscast/voiceShaper';
import { platformCaster, warmPlatformVoices } from '@/services/platformVoices.service';
import { serverRatio, utteranceTune } from '@/utils/platformVoices';
warmPlatformVoices();

/* ------------------------------ state ------------------------------ */

const { cast, stop: closeAssistant } = useAssistant();
const authStore = useAuthStore();
const route = useRoute();
const router = useRouter();

const rootEl = ref<HTMLElement | null>(null);
/** `<body>`, or the element that is full screen right now. See the template. */
const teleportTo = useTeleportTarget();
/** The 3D stage mounts a moment after the window does. See the template. */
const stageReady = ref(false);
/** A press that STARTED on the scrim. See `onScrimClick`. */
const scrimDown = ref(false);
const logEl = ref<HTMLElement | null>(null);
const inputEl = ref<HTMLTextAreaElement | null>(null);

const messages = ref<AssistantMessage[]>([]);
const draft = ref('');
const thinking = ref(false);
const speaking = ref(false);
const energy = ref(0);
const listening = ref(false);
const speakReplies = ref(true);
const voiceNote = ref('');
const warning = ref('');

const snapshot = ref<StudentSnapshot>(emptySnapshot());
const actionContext = ref<ActionContext>(EMPTY_CONTEXT);
const serverVoices = ref<ServerVoices>(NO_SERVER);
const voices = ref<VoiceLike[]>([]);

/**
 * Web Audio, created once and primed inside a click.
 *
 * A context created outside a user gesture starts `suspended` and every clip on
 * it is silently ignored — no error, no event, an assistant that opens her
 * mouth in complete silence. Every room on this platform primes on the gesture
 * that starts the session; here that is the first press of the button, the mic
 * or a suggestion chip.
 */
const speech = createSpeechAudio();

const seats = computed<StageSeat[]>(() => [
    { key: cast.value.id, figure: cast.value.id, label: t(cast.value.name) },
]);

const micLabel = computed(() => (live.value
    ? t('End live conversation')
    : t('Talk live with {bot}', { bot: t(cast.value.name) })));

const suggestions = computed(() =>
    (authStore.isAuthenticated ? SUGGESTIONS_SIGNED_IN : SUGGESTIONS_SIGNED_OUT));

const stateLabel = computed(() => {
    if (thinking.value) return STATE_LABELS.thinking;
    if (speaking.value) return STATE_LABELS.speaking;
    if (listening.value) return STATE_LABELS.listening;
    return STATE_LABELS.idle;
});

const micSupported = typeof navigator !== 'undefined'
    && !!navigator.mediaDevices?.getUserMedia
    && typeof MediaRecorder !== 'undefined';

/* -------------------------- module plumbing ------------------------- */

let audioStream: MediaStream | null = null;
let recordingLoop = false;
/** Bumped on every cancel, so a stale `onend` cannot start the next thing. */
let speechTurn = 0;
let keepAlive: ReturnType<typeof setInterval> | null = null;
let energyTimer: ReturnType<typeof setInterval> | null = null;
let lastGrowthAt = 0;
let lastHeard = '';
let voicesProbed = false;

/* ------------------------------ helpers ----------------------------- */

function scrollDown() {
    void nextTick(() => {
        const el = logEl.value;
        if (el) el.scrollTop = el.scrollHeight;
    });
}

function push(role: 'user' | 'assistant', content: string,
              action: ResolvedAction | null = null, failed = false,
              lesson: Lesson | null = null): string {
    const id = newMessageId();
    messages.value.push({ id, role, content, action, failed, lesson, at: Date.now() });
    scrollDown();
    return id;
}

async function makeFile(request: string, prior: AssistantMessage[]): Promise<boolean> {
    thinking.value = true;
    try {
        const before = [...prior].reverse().find(m => m.files?.length)?.files?.[0]?.file;
        const reply = await assistantService.ask([
            { role: 'system', content: `You are ${t(cast.value.name)}, the assistant of SelfStudyJo, a learning platform. Answer in the language of the request.\n${FILE_RULES}\nNever write the answers of an exam or a quiz the reader is taking.`
                + (before ? `\n\nTHE LAST FILE YOU MADE (change it when they ask for a change or another format):\n\`\`\`\`file ${before.name}\n${before.source.slice(0, 9000)}\n\`\`\`\`` : '') },
            ...historyFor(prior).slice(-6).map(m => ({ role: m.role as 'user' | 'assistant', content: m.content })),
            { role: 'user', content: request },
        ], 5000, true, 0.4).catch(() => '');
        const parts = splitReply(reply), files = parts.flatMap(p => (p.kind === 'file' ? [{ file: p.file, open: p.open }] : []));
        const saved = files.length ? null : rescueFile(request, reply);
        if (saved) files.push({ file: saved, open: false });
        if (!files.length) return false;      // the ordinary answer takes over
        const words = (saved ? '' : spokenReply(reply)) || t('Here is your file: {v0}', { v0: files[0]!.file.name });
        const id = push('assistant', words), msg = messages.value.find(m => m.id === id);
        if (msg) msg.files = files;
        scrollDown();
        void say(words);
        return true;
    } finally { thinking.value = false; }
}

function stopSpeaking() {
    speechTurn++;
    speaking.value = false;
    energy.value = 0;
    if (keepAlive) { clearInterval(keepAlive); keepAlive = null; }
    if (energyTimer) { clearInterval(energyTimer); energyTimer = null; }
    speech.stop();
    try { window.speechSynthesis?.cancel(); } catch { /* no engine here */ }
}

/**
 * Read the device's voice list.
 *
 * `getVoices()` is empty on its FIRST synchronous call in every browser — the
 * list arrives asynchronously and `voiceschanged` is what fills it in, and it
 * can fire more than once. Casting at mount without this gets a null and the
 * platform's default robotic voice.
 */
function loadVoices() {
    try {
        voices.value = (window.speechSynthesis?.getVoices() || []) as VoiceLike[];
    } catch {
        voices.value = [];
    }
}

/**
 * Ask app 36 what it can say in THIS language, once per language.
 *
 * Re-probed when the reader changes language, because the answer is per
 * language and a session that settled on "no server" for English would keep
 * that answer into Arabic and then ask `speechSynthesis` for a language the
 * machine cannot speak. That is exactly the bug the Job Interview room had: it
 * probed at setup and never again, while the meeting had watched the locale
 * since it was written, so the two behaved differently in the same language on
 * the same machine.
 */
async function probeVoices() {
    loadVoices();
    try {
        serverVoices.value = serverVoicesFor(
            await newsService.speechCapabilities(), localeId.value);
    } catch {
        serverVoices.value = NO_SERVER;
    }
    voicesProbed = true;
}

/**
 * Say one line, and move the mouth while it is being said.
 *
 * The route is `roomSpeech.planSpeech`'s: a device voice in the right language,
 * else app 36's server voice, else `speechSynthesis` with `lang` set and NO
 * voice assigned. A wrong-LANGUAGE device voice is never used at any step —
 * that is not accented speech, it is noise, and the listener cannot tell
 * whether the feature or their own comprehension is at fault.
 *
 * Never rejects. Every caller is a turn that has already been rendered, and a
 * rejection would leave the window in `speaking` for ever.
 */
/** Sentences (any script), packed so no clip is tiny; for pipelined server speech. */
function splitSentences(text: string): string[] {
    const raw = text.match(/[^.!?\u061F\u3002\uFF01\uFF1F\u0964]+[.!?\u061F\u3002\uFF01\uFF1F\u0964]*\s*/g) || [text];
    const out: string[] = [];
    for (const piece of raw) {
        const last = out[out.length - 1];
        if (last && (last.length < 60 || piece.trim().length < 20) && last.length + piece.length < 260) out[out.length - 1] = last + piece;
        else out.push(piece);
    }
    return out.map(x => x.trim()).filter(Boolean);
}

async function say(text: string): Promise<void> {
    if (!speakReplies.value || !text.trim()) return;
    speakingText = text;
    if (!voicesProbed) await probeVoices();

    const turn = ++speechTurn;
    const locale = localeId.value;
    const who = cast.value;
    /*
      THE GENDER ON DUTY, and the seat with it.

      `planSpeech` casts a DIFFERENT device voice per seat, so passing 0 for
      both would give Noor and Omar the same voice on a machine that has two —
      which is the "both anchors are the same woman" failure, one product along.
    */
    const plan = planSpeech(voices.value, locale, who.gender, seatOf(who),
                            serverVoices.value, speech.capable);
    voiceNote.value = describeSpeech(plan, locale);
    speaking.value = true;
    // A published platform voice for this assistant (or null: its own voice), kept per seat.
    const pv = (await platformCaster()).voiceFor('assistant:' + seatOf(who), who.gender as 'male' | 'female', 'assistant');

    // ---- the server route: a real waveform, so the mouth is exact ----
    if (plan.route === 'server' && text.length > 160) {
        // SPEED: one clip for a long answer means waiting for all of it to be
        // synthesised before the first word. Sentence by sentence, the next clip
        // is fetched while this one plays.
        const parts = splitSentences(text);
        const fetchPart = (part: string) => newsService.speech(
            part, locale as 'ar' | 'en' | 'zh', who.gender, pv ? pv.rate : 1, '', plan.allowAnyVoice).catch(() => null);
        let next = fetchPart(parts[0]);
        try {
            for (let i = 0; i < parts.length; i++) {
                const clip = await next;
                if (i + 1 < parts.length) next = fetchPart(parts[i + 1]);
                if (turn !== speechTurn) return;
                if (!clip) continue;
                voiceNote.value = describeSpeech(plan, locale, clip.voice);
                energyTimer = setInterval(() => { energy.value = speech.energy(); }, 40);
                const ratio = serverRatio(plan.shapeTo ? shapeRatio(clip.gender, plan.shapeTo) : 1, pv);
                try { await speech.play(clip.url, ratio); } finally {
                    if (energyTimer) { clearInterval(energyTimer); energyTimer = null; }
                }
            }
        } catch { /* fall through to silence rather than a stuck window */ }
        if (turn === speechTurn) { speaking.value = false; energy.value = 0; }
        return;
    }
    if (plan.route === 'server') {
        try {
            const clip = await newsService.speech(
                text, locale as 'ar' | 'en' | 'zh', who.gender, pv ? pv.rate : 1, '',
                plan.allowAnyVoice);
            if (turn !== speechTurn) return;
            voiceNote.value = describeSpeech(plan, locale, clip.voice);
            energyTimer = setInterval(() => { energy.value = speech.energy(); }, 40);
            /*
              RESHAPE WHAT ACTUALLY ARRIVED, not what was asked for.

              App 36's fallback provider has one voice per language and it is
              female in all three, so with `edge-tts` missing from the replica
              Omar is voiced by a woman — the exact bug the newscast was
              reported for four times. `plan.shapeTo` is the room saying it will
              correct that, and `voiceShaper` does it the way the newscast does:
              192 Hz in, 140 Hz out, same duration.

              The ratio is derived from `clip.gender` — the gender the backend
              MEASURED for the clip it actually returned — rather than from the
              plan's assumption. `shapeRatio` answers 1 for a direction it has
              no honest number for, and `play` skips the whole resynthesis pass
              on 1, so a correctly-voiced clip is never bent. Bending one that
              did not need it only makes it sound synthetic.
            */
            const ratio = serverRatio(plan.shapeTo ? shapeRatio(clip.gender, plan.shapeTo) : 1, pv);
            await speech.play(clip.url, ratio);
        } catch {
            /* fall through to the device engine rather than going silent */
        } finally {
            if (energyTimer) { clearInterval(energyTimer); energyTimer = null; }
        }
        if (turn === speechTurn) { speaking.value = false; energy.value = 0; }
        return;
    }

    // ---- the device / platform route: no audio to measure ----
    //
    // `speechSynthesis` exposes NO audio whatsoever — no node, no buffer, no
    // level — so an analyser would report a steady zero and `jawOpen` returns
    // exactly 0 at zero energy, which is a figure that breathes and blinks and
    // never speaks. `onboundary` fires as the engine crosses each word on most
    // browsers, which is genuine word-level movement; where it never fires the
    // syllable model in `figures.ts` carries it from a nominal level.
    await new Promise<void>(resolve => {
        // EVERY binding this closure reads is declared before the closure is.
        // See the file header: the same shape one line out of order took the
        // interview room down.
        let settled = false;
        let boundaryAt = performance.now();
        const finish = () => {
            if (settled || turn !== speechTurn) { resolve(); return; }
            settled = true;
            if (keepAlive) { clearInterval(keepAlive); keepAlive = null; }
            if (energyTimer) { clearInterval(energyTimer); energyTimer = null; }
            speaking.value = false;
            energy.value = 0;
            resolve();
        };

        let utterance: SpeechSynthesisUtterance;
        try {
            utterance = new SpeechSynthesisUtterance(text);
        } catch {
            finish();
            return;
        }
        utterance.lang = plan.lang;
        utterance.pitch = plan.pitch;
        // A measured teacher's pace: neither rushed nor slow.
        utterance.rate = 0.95;
        { const tune = utteranceTune(utterance.pitch, utterance.rate, pv); utterance.pitch = tune.pitch; utterance.rate = tune.rate; }
        // Left UNSET on the platform route deliberately: an explicitly assigned
        // `utterance.voice` OVERRIDES `utterance.lang`, so leaving it null is
        // what lets the platform match on the language itself and often reach
        // an OS voice `getVoices()` never listed.
        if (plan.voice) utterance.voice = plan.voice as unknown as SpeechSynthesisVoice;
        utterance.onboundary = () => { boundaryAt = performance.now(); };
        utterance.onend = finish;
        utterance.onerror = finish;

        energyTimer = setInterval(() => {
            energy.value = spokenEnergy((performance.now() - boundaryAt) / 1000);
        }, 40);

        // Chrome stops speaking after ~15 seconds and `onend` frequently never
        // arrives, so a long answer is cut off AND the window sits in
        // `speaking` for ever. The pause/resume pair is the documented
        // workaround; the watchdog is sized to the text because "should" is not
        // a guarantee and the cost of being wrong is a stuck window.
        keepAlive = setInterval(() => {
            try {
                window.speechSynthesis.pause();
                window.speechSynthesis.resume();
            } catch { /* engine gone */ }
        }, 9000);
        const watchdog = setTimeout(finish, 4000 + text.length * 90);

        try {
            window.speechSynthesis.speak(utterance);
        } catch {
            clearTimeout(watchdog);
            finish();
        }
    });
}

/* ------------------------------ asking ------------------------------ */

/**
 * Make sure the reader's record is in hand.
 *
 * Started when the window OPENS and awaited here, so by the time somebody has
 * typed a question it is usually already there. Awaited rather than guessed at
 * with a "does this look like a data question" heuristic: an exact answer is
 * the whole point, and a heuristic that guesses wrong answers "you have no
 * certificates" from an empty snapshot.
 */
const CONTEXT_WAIT_MS = 2500;
const KNOWLEDGE_WAIT_MS = 3000;
let contextP: Promise<unknown> | null = null;

async function ensureContext() {
    const user = authStore.user;
    const userId = String(user?.id || '');
    const username = String(user?.username || '');
    const [record, courses, labs, runbooks] = await Promise.all([
        assistantService.snapshot(userId, username,
                                  String(user?.full_name || user?.name || '')),
        assistantService.courses(),
        assistantService.labs(),
        assistantService.runbooks(),
    ]);
    snapshot.value = record;
    actionContext.value = {
        access: {
            auth: authStore.isAuthenticated,
            ai: authStore.hasAiAccess,
            lab: authStore.hasLabAccess,
            runbook: authStore.hasRunbookAccess,
            research: authStore.hasResearchFlowAccess,
            toastmasters: authStore.hasToastmastersAccess,
            exam: authStore.hasExamFeature,
            proctor: authStore.isProctor,
  paidAi: authStore.hasPaidAiAccess, career: authStore.hasCareerAccess, creator: authStore.hasCreatorAccess,
        },
        courses, labs, runbooks,
        // Lessons are not preloaded: 270 of them is a catalogue nobody is
        // asking about by name, and `open_course` lands on the page that lists
        // them. `resolveAction` handles `open_lesson` for the day one is.
        lessons: [],
    };
}

interface AiOut { say: string; action: ResolvedAction | null; lesson: Lesson | null; hadHits: boolean; drive?: DriveScript | null; sketch?: Sketch | null }

/** A provider's stock refusal ("I'm sorry, but I can't help with that") is not an answer. */
const REFUSAL_RE = /^\s*(i['’]?m sorry|sorry)[,.]?\s*(but\s+)?i\s+(can['’]?t|cannot|am unable to)\s+(help|assist|comply)/i;

/**
 * WHAT THE READER IS LOOKING AT, for the model: the page, and - in a lab or a
 * playground - the open tool and the last lines of its console, so "why did
 * this fail?" is answered about THEIR screen. Bounded, and text only.
 */
function pageContext(): string {
    try {
        const ws = document.querySelector<HTMLElement>('.sl-workspace, .sl-wsbody');
        if (!ws) return `\n\nTHE READER'S SCREEN: ${route.path}`;
        const tab = ws.querySelector('.sl-bench__tab.is-active')?.textContent?.trim() || '';
        const title = document.querySelector('.sl-wshead h1, .sl-wshead h2, h1')?.textContent?.trim() || '';
        const lines = Array.from(ws.querySelectorAll<HTMLElement>('.sl-console__line')).slice(-25)
            .map(l => l.innerText).join('\n').slice(-1500);
        return `\n\nTHE READER'S SCREEN (their own application, open beside you; use target "page" to operate it):
  page ${route.path}; ${title ? `title "${title}"; ` : ''}open tool "${tab}".
  Last console lines:\n${lines || '(none)'}`;
    } catch { return ''; }
}

/**
 * THE ONLINE HALF of an answer, as a promise that can be started EARLY.
 *
 * In a live call the recogniser shows the reader's words while they are still
 * talking; once those words have held still for a moment `prefetch` starts this
 * request, and if the turn ends with the same words `ask` reuses it — so the
 * model has usually finished by the time the reader has. Keyed on the words and
 * the transcript length, so a reply written for another moment is never reused.
 */
const pendingAi = new Map<string, Promise<AiOut | null>>();
const aiKey = (q: string, n: number) => `${n}|${ssmTokens(q).join(' ')}`;

function fetchAi(question: string, prior: AssistantMessage[], local: Decision | null): Promise<AiOut | null> {
    const key = aiKey(question, prior.length);
    const known = pendingAi.get(key);
    if (known) return known;
    const job = (async (): Promise<AiOut | null> => {
        const history = [...historyFor(prior).map(m => ({ role: m.role as 'user' | 'assistant', content: m.content })),
                         { role: 'user' as const, content: question }];
        const localHits = local && local.kind === 'ai' ? local.hits : [];
        // FAST: the JSON model found our own material; the AI only words it (~1 s).
        const topic = topicWords(question);
        const relevant = localHits.some(h => {
            const words = new Set(ssmTokens(`${h.doc.t} ${h.doc.x.slice(0, 3000)}`));
            return topic.filter(w => words.has(w)).length >= Math.min(2, topic.length);
        });
        const skill = routed?.skill;
        const grounds = (g: string) => !skill || skill.grounding.includes(g);
        if (localHits.length && relevant && !visualAsked && !drawAsked && !routed?.followUp && grounds('knowledge')
            && local && local.kind === 'ai' && local.reason !== 'work') {
            try {
                const passages = localHits.map(h => ({ kind: h.doc.k, title: h.doc.t, url: h.doc.u, text: h.doc.x }));
                const raw = await assistantService.ask([
                    { role: 'system', content: buildQuickPrompt(t(cast.value.name), passages) },
                    ...history.slice(-5),
                ], 600);
                const reply = parseReply(raw);
                // The "Open ..." button only when that lesson's TITLE is about the question:
                // "radius" in a passage about a car's turning radius is not the lesson they want.
                const titleWords = new Set(ssmTokens(localHits[0].doc.t));
                const onTopic = topic.some(w => titleWords.has(w));
                if (reply.say && !REFUSAL_RE.test(reply.say)) return { say: reply.say, action: onTopic ? sourceAction(localHits[0].doc) : null, lesson: local.lesson || null, hadHits: true };
            } catch { /* fall through to the full path */ }
        }
        const quick = live.value;
        const recentAsks = [...prior.filter(m => m.role === 'user').slice(-1).map(m => m.content), question].join(' ');
        // Only the grounding THIS skill needs: a formula on the board does not wait for a
        // search of every lesson, nor for the reader's record (that wait was most of the delay).
        const knowledgeP = !grounds('knowledge') ? Promise.resolve([])
            : localHits.length && relevant
            ? Promise.resolve(localHits.map(h => ({ kind: h.doc.k, title: h.doc.t, url: h.doc.u, text: h.doc.x })))
            : assistantService.knowledge(recentAsks, quick ? 1200 : KNOWLEDGE_WAIT_MS);
        // A live call never waits long for the reader's record: the model answers
        // in ~1 s, the record keeps loading (cached promise) for the next turn.
        const wantsRecord = grounds('record');
        await Promise.race([contextP || (contextP = ensureContext().catch(() => undefined)),
                            new Promise(done => setTimeout(done, !wantsRecord ? 0 : quick ? 500 : CONTEXT_WAIT_MS))]);
        const passages = normalisePassages(await knowledgeP);
        actionContext.value = { ...actionContext.value, lessons: lessonsFromPassages(passages) };
        const turns: ChatTurn[] = [
            { role: 'system', content: buildSystemPrompt({
                assistant: cast.value, snapshot: snapshot.value, access: actionContext.value.access,
                currentPath: route.path, courses: actionContext.value.courses, labs: actionContext.value.labs,
                runbooks: actionContext.value.runbooks, knowledge: passages }) + pageContext()
                + (wantsDemonstration(question) ? '' : '\n\nTHE READER DID NOT ASK FOR A DEMONSTRATION: answer their question in words only. '
                   + 'Do not open, start or walk through a lab, playground or lesson, do not return "drive", and do not say you are opening one. '
                   + 'Questions about SelfStudyJo itself are about the platform: what it offers, its courses, labs, exams and plans.')
                + (wantsDrawing(question) ? '\n\nTHE READER ASKED FOR A DRAWING, CHART OR DIAGRAM: you MUST include "sketch" (see DRAWING), built in 2-6 steps.' : '')
                + activityPrompt(recentActivity())
                + varietyNote(question, prior)
                + (routed ? skillPrompt(routed) : '') },
            ...history,
        ];
        // Warmer than the 0.25 default: the same question should not get the same
        // paragraph every time. JSON still parses at this temperature.
        const budget = drawAsked ? 2600 : visualAsked || wantsDemonstration(question) ? 3600 : Math.max(1400, routed?.skill.tokens || 1800);
        let reply = parseReply(await assistantService.ask(turns, budget, true, 0.6).catch(() => ''));
        // A busy moment or a stock refusal: one more try after a short pause.
        if (!reply.say || REFUSAL_RE.test(reply.say)) {
            await new Promise(r => setTimeout(r, 1200));
            reply = parseReply(await assistantService.ask(turns, budget));
        }
        if (!reply.say || REFUSAL_RE.test(reply.say)) return null;
        const drive = reply.drive && wantsDemonstration(question) && driveFits(question, reply.drive.playground, lastRows) ? reply.drive : null;
        return { say: reply.say, action: resolveAction(reply.action, actionContext.value), lesson: reply.lesson,
                 hadHits: passages.length > 0, drive, sketch: reply.sketch || null };
    })();
    pendingAi.set(key, job);
    job.catch(() => null).finally(() => setTimeout(() => pendingAi.delete(key), 30000));
    return job;
}

/** Start the online answer while the reader is still finishing the sentence. */
function prefetch(text: string) {
    const q = text.trim();
    if (q.split(/\s+/).length < 3 || thinking.value || looksLikeSolveRequest(q)) return;
    const local = localDecision(q);
    if (local && local.kind !== 'ai') return;
    if (recallLearned(q)) return;
    routed = routeSkill(q, lastResolved);
    if (routed.board || routed.followUp) return;
    void fetchAi(q, messages.value.slice(), local).catch(() => null);
}

function learnedKey(q: string) { return memoryKey(ssmTokens(q)); }
function store(): Storage | null { try { return window.localStorage; } catch { return null; } }
function recallLearned(q: string): LearnedAnswer | null {
    return isPersonal(q) ? null : recall(store(), aiLanguage(), learnedKey(q));
}

/** Answer with a bubble, her voice, and (after the introduction) the lesson. */
async function deliver(text: string, action: ResolvedAction | null, lesson: Lesson | null, drive: DriveScript | null = null,
                       sketch: Sketch | null = null) {
    const id = push('assistant', text, action, false, lesson);
    const msg = messages.value.find(m => m.id === id);
    if (msg && drive) msg.drive = drive;
    if (msg && sketch) msg.sketch = sketch;
    void attachChoices(id, drive ? 'playground' : lesson && visualAsked ? 'explain' : undefined);
    thinking.value = false;
    // A sketch the reader asked for (or any visual request): the board first, then whatever
    // comes next - the slideshow, the demonstration, or the playground she said she would open.
    if (sketch && (drawAsked || visualAsked)) {
        await say(text);
        openSketch(sketch, () => { void continueAfterBoard(id, question_, lesson, drive); });
        return;
    }
    // Not asked for a demonstration or a lesson: answer in words. The lesson or
    // demonstration stays one click away on its "Show" chip, never opened for them.
    if (!visualAsked) { await say(text); return; }
    if (drive) {
        // The stage speaks the demonstration's own introduction; say the reply first only when it differs.
        if (text.trim() && text.trim() !== drive.intro.trim()) await say(text);
        stageMsgId.value = id;
        return;
    }
    if (lesson) { stopLessons(); stageMsgId.value = id; }
    // When the first slide narrates the same sentence, the slideshow IS the
    // introduction: start it at once rather than saying it twice.
    if (lesson && lesson.scenes[0]?.say.trim() === text.trim()) { autoplayId.value = id; return; }
    await say(text);
    if (lesson) autoplayId.value = id;
}

/* --------------------------- the real playgrounds --------------------------- */
const EXPLAIN_FIRST = /\b(explain|teach|learn|what is|what are|tell me about|understand)\b|اشرح|علمني|تعلم|讲解|解释/i;
/** Set per question: did the reader ask to be SHOWN something (demo, lab, lesson, animation)? */
let visualAsked = false;
/** Set per question: did the reader ask her to DRAW (a sketch, diagram, chart, graph)? */
let drawAsked = false;

/** Open a sketch: the read-only explanation board, or the graph view for a chart. Her voice reads each step. */
function openSketch(sketch: Sketch | null | undefined, onClose?: () => void) {
    if (!sketch) return;
    stopLessons();
    openQuickDraw({ sketch, speak: (text: string) => say(text), mode: sketch.chart ? 'chart' : 'board', onClose });
}

/** The question being answered, for what follows the board. */
let question_ = '';
/** The router's decision for the current message (skills.json). */
let routed: Route | null = null;
/** The last question as RESOLVED (a follow-up joined to what it follows), so chains keep their subject. */
let lastResolved = '';

/** After the board closes: the slideshow, the demonstration, or the playground. */
async function continueAfterBoard(id: string, question: string, lesson: Lesson | null, drive: DriveScript | null) {
    if (drive) { stageMsgId.value = id; return; }
    if (lesson) { stopLessons(); stageMsgId.value = id; autoplayId.value = id; return; }
    if (wantsDemonstration(question)) await followThrough(question, messages.value.find(m => m.id === id)?.content || '');
}

/**
 * She said she would open a playground, or the reader asked to be shown one, but no
 * demonstration came back: open it anyway, matching the question and her own words.
 */
async function followThrough(question: string, said: string): Promise<boolean> {
    try { return await openPlayground(`${question} ${said}`); } catch { return false; }
}

/** Was this question (same words, any order) already asked in this conversation? */
function askedBefore(question: string, prior: AssistantMessage[]): boolean {
    const key = learnedKey(question);
    return !!key && prior.some(m => m.role === 'user' && learnedKey(m.content) === key);
}

/**
 * Keeps answers from being the same paragraph every time: a repeated question
 * gets a different angle, and every answer is told to vary its examples.
 */
function varietyNote(question: string, prior: AssistantMessage[]): string {
    const again = askedBefore(question, prior);
    return '\n\nVARY YOUR TEACHING: use a fresh example or analogy, and pick the best tool for this reader - '
        + 'a sketch, a chart, a visual lesson, the real playground or lab, or plain words. '
        + 'Never say our material does not cover a topic and never refuse a normal learning question: teach it from your own knowledge.'
        + (again ? ' The reader asked this before: do NOT repeat your earlier answer; explain it from a different angle, with a new example, more simply.' : '');
}
const SHOW_AFTER = /\b(show|example|demo|simulator|playground|practice|try it|in action)\b|أرني|مثال|محاكي|演示|示例/i;
let pgRowsP: Promise<PgRow[]> | null = null;
let pgToolsP: Promise<Record<string, PgTool>> | null = null;
/** Matching never depends on the list loading: every known playground is always a candidate. */
let lastRows: PgRow[] = STATIC_ROWS;
function withStatic(rows: PgRow[]): PgRow[] {
    const have = new Set(rows.map(r => r.id));
    return [...rows, ...STATIC_ROWS.filter(r => !have.has(r.id))];
}
/** The playground and context the stage's planner is working in. */
let planCtx: { record: string; context: string; onPage: boolean; actions: PlaygroundActions | null; catalogue: Record<string, PgTool>; row: PgRow; openTool: string; via: Interface | '' } | null = null;

/**
 * ONE step at a time, from what is ON the screen: she may only click/type labels
 * that the snapshot lists, and her "say" must describe exactly that action.
 */
async function planStep(goal: string, screen: string, history: string[]): Promise<Plan> {
    const ctx = planCtx;
    if (!ctx) return null;
    const sys = `You are ${t(cast.value.name)}, a patient teacher, operating the student's REAL ${ctx.record} playground on screen while they watch.
Answer in the reader's language. GOAL (the student's request): ${goal}

${ctx.context}

RULES:
- Choose exactly ONE next action, using ONLY labels that appear in THE SCREEN below (exact text).
- To open a tool: {"do":"tab","text":"<tab label>"}. Buttons/links: {"do":"click","text":"<label>"}.
  Fields: {"do":"type","field":"<the quoted field name only>","text":"<value>"}. Dropdowns: {"do":"select","field":"<name>","text":"<option>"}.
  Typing REPLACES what a field holds. For a query or code box, "write" is best: {"do":"write","text":"<query>"}, then click its Run button.
  A console: {"do":"run","text":"<one real command>"}. A code/query editor: {"do":"write","text":"<code>"} then click Run.
  Not visible? {"do":"scroll"} or {"do":"scroll","text":"<label further down>"}.
- "say" = 1-2 short sentences describing exactly THIS action and why, as you do it (never describe a different step).
- If the student names a product or screen (e.g. "Defender XDR", "Kibana", "pgAdmin", "the portal", "GUI"), STAY in
  THAT tool and find the feature through its own menus (e.g. Defender XDR -> Advanced hunting). Do not switch to
  another tool or a console unless they asked for it.
- Never press Clear, Delete, Reset, Remove or Close unless the student asked for it.
- When a form or wizard opens, fill its important fields one by one (name, type, size...) and explain each,
  THEN press the button that submits it (Save, Create, Apply, Launch, OK). Never submit an empty form, and never
  finish while a form you filled is still unsaved.
- After running something, read the result on the screen and explain it before moving on.
- If the previous action was NOT FOUND, pick a label that IS on the screen.
- When the goal has been fully shown, reply with "step": null, "done": true and a short summary in "say".
Reply ONLY JSON: {"say": "...", "step": {...} | null, "done": false}`;
    const user = `DONE SO FAR:
${history.slice(-10).join('\n') || '(nothing yet)'}

THE SCREEN NOW:
${screen}`;
    try {
        const raw = await assistantService.ask([{ role: 'system', content: sys }, { role: 'user', content: user }], 700);
        const blob = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1);
        const j = JSON.parse(blob) as { say?: unknown; step?: unknown; done?: unknown };
        const say = typeof j.say === 'string' ? j.say.trim() : '';
        const one = j.step ? normaliseScript({ target: 'page', steps: [j.step] }) : null;
        let step = one?.steps[0] || null;
        // clicks stay inside the product's screen, and on the dialog that is open there
        if (step && ctx.via === 'gui' && (step.do === 'click' || step.do === 'type' || step.do === 'select')) step = { ...step, in: 'main' };
        console.info('[plan]', JSON.stringify(step || 'done').slice(0, 140), '|', say.slice(0, 90));
        return { say, step, done: !!j.done || !step };
    } catch (error) { console.info('[planner] no plan:', String((error as Error)?.message || error).slice(0, 160)); return null; }
}
function playgroundRows(): Promise<PgRow[]> {
    return pgRowsP || (pgRowsP = labsService.getPlaygrounds()
        .then(rows => withStatic([...(rows as unknown as PgRow[]), ...(LINKED_PLAYGROUNDS as unknown as PgRow[])]))
        .catch(() => { pgRowsP = null; return withStatic(LINKED_PLAYGROUNDS as unknown as PgRow[]); }))
        .then(rows => { lastRows = rows; return rows; });
}
function toolCatalogue(): Promise<Record<string, PgTool>> {
    return pgToolsP || (pgToolsP = labsService.getTools()
        .then(list => Object.fromEntries(list.map(tl => [tl.id, { id: tl.id, label: tl.label, kind: tl.kind, family: tl.family } as PgTool])))
        .catch(() => { pgToolsP = null; return {}; }));
}
const paneLabel = (family: string) => t(familyLabel(family));
/** The lab or playground the reader has open right now, if any. */
function pageLabId(): string {
    return String(route.params.playgroundId || route.params.labId || '');
}

/**
 * Open the playground this question is about (or the one on screen) and work
 * in it. The stage opens AT ONCE (a cold replica takes seconds to open a
 * workspace); the steps arrive a moment later and the stage starts them.
 */
async function openPlayground(question: string, chosen: Interface | '' = ''): Promise<boolean> {
    const via = chosen || interfaceOf(question);
    const [rows, catalogue] = await Promise.all([playgroundRows(), toolCatalogue()]);
    let row = matchPlayground(question, rows);
    let onPage = false;
    if (!row && pageLabId()) {
        // Nothing named: help with the application the reader is working in.
        const id = pageLabId();
        row = rows.find(r => r.id === id) || null;
        if (!row) {
            const lab = await labsService.getLab(id).catch(() => null);
            const tools = ((lab as unknown as { tools?: Array<string | { id: string }> })?.tools || []);
            if (lab) row = { id, title: lab.title, summary: String(lab.brief || '').slice(0, 200), tools: tools.map(tl => ({ id: typeof tl === 'string' ? tl : tl.id })) };
        }
        onPage = !!row;
    } else if (row && pageLabId() === row.id) onPage = true;
    if (!row) return false;

    // The Network Simulator: built on its real canvas.
    if (row.id === 'netsim-studio') {
        const net = localDemo(`build ${question}`) || localDemo('build a small network');
        if (net) { await deliver(net.intro, null, null, net); return true; }
        return false;
    }
    const record = LINKED_RECORD[row.id] || row.id;
    // A linked studio carries no tool list in the playground index: take the
    // workspace record's own (the playground row when there is one, else the lab).
    if (!row.tools.length) {
        const twin = rows.find(r => r.id === record && r.tools.length);
        if (twin) row = { ...twin, title: row.title };
        else {
            const lab = await labsService.getLab(record).catch(() => null);
            const tools = ((lab as unknown as { tools?: Array<string | { id: string }> })?.tools || []);
            row = { ...row, tools: tools.map(tl => ({ id: typeof tl === 'string' ? tl : tl.id })) };
        }
    }
    const ways = waysIn(row, catalogue);
    lastDemo = question;
    // TERMINAL OR GUI? Both exist and neither was named: the learner decides, before anything opens.
    const both = interfaceChoices({ id: row.id, title: row.title, ...ways });
    if (!via && both.length) {
        const line = t(INTERFACE_QUESTION);
        const askId = push('assistant', line);
        const asking = messages.value.find(m => m.id === askId);
        if (asking) asking.choices = both;
        choiceQuestion.set(askId, question);
        await say(line);
        return true;
    }
    const gui = via === 'gui' && !!ways.gui;
    const actionsP = labsService.getPlaygroundActions(record);
    const placeholder: DriveScript = { title: row.title, target: onPage ? 'page' : 'playground',
        playground: onPage ? undefined : record, intro: '', steps: [] };
    const id = push('assistant', t('Opening your {v0} playground…', { v0: row.title }));
    const msg = messages.value.find(m => m.id === id);
    if (!msg) return true;
    msg.drive = placeholder;
    stopLessons();
    stageMsgId.value = id;
    note({ kind: 'demo', text: row.title, to: `/playground/${record}` });
    void attachChoices(id, both.length ? (gui ? 'gui' : 'terminal') : 'playground');

    // A verified, narrated script where one exists; otherwise the model writes the
    // steps for THIS question from the playground's real tools and commands.
    let script: DriveScript | null = null;
    if (!gui && record === 'play-hardware' && /assembl|build|computer|\bpc\b|حاسوب|كمبيوتر/i.test(question)) script = hardwareScript();
    // (portal click-recipes are no longer used here: a pre-written path that misses one label leaves the screen
    // frozen while she keeps talking; the screen-grounded planner below reads the real labels instead)
    const [actions, asked] = await Promise.all([actionsP, inEnglish(question)]);
    // A TASK KNOWN TO WORK ("launch an EC2 instance"): every line was run when the list was
    // built, and is rehearsed now in this student's own playground. Fast, and never an error.
    if (!script && gui) {
        const task = matchGui(asked, actions);
        if (task) script = await clickScript(task, catalogue, record, asked);
    } else if (!script) {
        const task = matchTask(asked, actions);
        if (task && actions) script = await provenScript(task, actions, catalogue, record, onPage, row.title);
    }
    if (gui) planCtx = { record, context: `${playgroundContext({ ...row, tools: row.tools.filter(x => catalogue[x.id]?.kind === 'portal') }, catalogue, paneLabel)}\n\n${guiPrompt(asked, actions)}`, onPage, actions, catalogue, row, openTool: '', via: 'gui' };
    if (messages.value.find(m => m.id === id) !== msg || stageMsgId.value !== id) return true;   // closed meanwhile
    // SCREEN-GROUNDED by default: she reads the real screen before every action.
    if (!script) {
        if (!gui) planCtx = { record, context: `${playgroundContext(row, catalogue, paneLabel)}\n\n${actionsPrompt(asked, actions)}`, onPage, actions, catalogue, row, openTool: '', via };
        // open the tool the question names first (e.g. the Defender XDR portal), then she plans
        const named = toolFor(question, row, catalogue);
        const portal = row.tools.map(x => catalogue[x.id]).find(x => x?.kind === 'portal');
        const tool = gui ? (named?.kind === 'portal' ? named : portal) : named;
        script = { title: tool ? `${row.title}: ${tool.label}` : row.title, target: onPage ? 'page' : 'playground',
                   playground: onPage ? undefined : record, intro: '',
                   steps: tool ? [{ do: 'tab', text: paneLabel(tool.family) }, { do: 'tab', text: tool.label }] : [],
                   // asked for clicks: she never falls back to typing commands
                   gui, fallback: gui ? [] : genericScript(row, catalogue, paneLabel, record).steps, goal: question };
        msg.content = gui ? t('I will show you in the {v0}, click by click.', { v0: ways.gui || row.title })
            : t('I will show you in your {v0} playground, step by step.', { v0: row.title });
        msg.drive = script;
        return true;
    }
    if (!script) script = genericScript(row, catalogue, paneLabel, record);
    if (onPage) { script.target = 'page'; script.playground = undefined; }
    // She SPEAKS the explanation as the stage opens the first tool.
    msg.content = script.intro || msg.content;
    msg.drive = script;
    return true;
}

/** The question of the last demonstration: "now with the GUI" means that one. */
let lastDemo = '';
/** The graphical console and the command line of a playground, by name. */
function waysIn(row: PgRow, catalogue: Record<string, PgTool>): { gui?: string; terminal?: string } {
    const tools = row.tools.map(x => catalogue[x.id]).filter((x): x is PgTool => !!x);
    const cli = tools.find(x => x.kind === 'console' && x.family !== 'shell') || tools.find(x => x.kind === 'query');
    return { gui: tools.find(x => x.kind === 'portal')?.label, terminal: cli?.label };
}
/** A task done by clicks in the product's own screens (played on the real portal when it was listed). */
async function clickScript(task: GuiTask, catalogue: Record<string, PgTool>, record: string, asked: string): Promise<DriveScript | null> {
    const tool = catalogue[task.tool];
    if (!tool) return null;
    const steps: DriveStep[] = freshNames(task.steps, Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(0, 3));
    const script: DriveScript = { title: task.title, target: 'playground', playground: record, steps, proven: true, gui: true, rescue: asked,
        intro: t('I will show you in the {v0}, click by click.', { v0: tool.label }) };
    await narrate(script, task.title, task.steps);
    return script;
}

/** What the reader said, in English: the action list and the playgrounds are named in English. */
const englishCache = new Map<string, Promise<string>>();
const within = <T,>(p: Promise<T>, ms: number, otherwise: T) =>
    Promise.race([p, new Promise<T>(done => setTimeout(() => done(otherwise), ms))]);
async function inEnglish(q: string): Promise<string> {
    if (localeId.value === 'en') return q;
    // the request is shared: one still running when a button is pressed is used, not repeated
    let job = englishCache.get(q);
    if (!job) {
        job = assistantService.translateLines([q], 'en').then(([out]) => {
            if (!out) englishCache.delete(q);
            return out && out !== q ? `${q} ${out}` : q;
        });
        englishCache.set(q, job);
    }
    return within(job, 6000, q);
}

/**
 * A task's title and her sentences in the reader's language, [title, ...one per step].
 * [] when that failed: never English words in another language's voice. Asked for while the
 * reader is still on the answer (prepareDemo), and shared while it is on its way.
 */
const sayingJobs = new Map<string, Promise<string[]>>();
function sayings(task: { title: string; steps: ReadonlyArray<object> }): Promise<string[]> {
    const lang = localeId.value;
    const lines = [task.title, ...task.steps.map(s => (s as { say?: string }).say || '')];
    if (lang === 'en') return Promise.resolve(lines);
    const key = `sfs-demo-say:${lang}:${lines.join('|').slice(0, 300)}`;
    const running = sayingJobs.get(key);
    if (running) return running;
    try { const hit = JSON.parse(localStorage.getItem(key) || 'null'); if (Array.isArray(hit) && hit.length === lines.length) return Promise.resolve(hit); } catch { /* private mode */ }
    const spoken = lines.filter(Boolean);
    const job = assistantService.translateLines(spoken, lang).then(got => {
        if (!got.length) { sayingJobs.delete(key); return []; }
        let at = 0;
        const out = lines.map(x => (x ? got[at++] || '' : ''));
        try { localStorage.setItem(key, JSON.stringify(out)); } catch { /* full */ }
        return out;
    });
    sayingJobs.set(key, job);
    return job;
}
/** The playground button is on screen: fetch what pressing it needs. Nothing is opened or run. */
async function prepareDemo(record: string, asked: string) {
    const actions = await labsService.getPlaygroundActions(record);
    const task = actions && matchTask(asked, actions), clicks = actions && matchGui(asked, actions);
    if (clicks) void sayings(clicks);
    if (task) void sayings(task);
}

/**
 * One known task as a demonstration, rehearsed first in the student's own playground. A
 * step whose object is already there from last time (the bucket exists) gets new names,
 * then is left out if it still cannot run: she never types a line that prints an error.
 */
async function provenScript(task: ActionTask, actions: PlaygroundActions, catalogue: Record<string, PgTool>, record: string,
                            onPage: boolean, title: string): Promise<DriveScript | null> {
    if (task.steps.some(s => s.command.includes('\n') && catalogue[s.tool]?.kind === 'console')) return null;
    const user = String(authStore.user?.username || '');
    let steps = task.steps;
    if (user && authStore.hasLabAccess) {
        const lab = onPage ? pageLabId() : record;
        let tried = await labsService.rehearse(user, lab, steps);
        if (tried && tried.ok === false && /demo/.test(JSON.stringify(steps))) {
            const tag = Math.random().toString(36).slice(2, 5);
            const renamed = steps.map(s => ({ ...s, command: s.command.replace(/demo/g, `demo${tag}`) }));
            const again = await labsService.rehearse(user, lab, renamed);
            if (again?.ok) { steps = renamed; tried = again; }
        }
        for (let i = 0; tried && tried.ok === false && steps.length > 1 && i < 4; i++) {
            const bad = tried.steps.findIndex(r => r.valid === false);
            steps = steps.filter((_s, at) => at !== bad);
            tried = await labsService.rehearse(user, lab, steps);
        }
        if (tried && tried.ok === false) return null;
    }
    const script = taskScript({ ...task, steps }, actions, catalogue, paneLabel, record, {
        intro: t('I will show you in your {v0} playground, step by step.', { v0: title }), portal: t('And here it is in the {v0}.') });
    script.title = task.title;
    script.proven = true;
    await narrate(script, task.title, task.steps);
    return script;
}

/** Her sentences in the reader's language, filled in as they arrive. */
async function narrate(script: DriveScript, title: string, steps: ReadonlyArray<object>) {
    if (localeId.value === 'en') return;
    // The demonstration does not wait for the translation: a sentence that arrives after the
    // start is spoken from the next step on, and a step without one is shown in silence.
    const source = new Map(steps.map((s, i) => [(s as { say?: string }).say || '', i + 1]));
    const slots = script.steps.map(st => st as { say?: string }).map(s => [s, source.get(s.say || '') || 0] as const).filter(([, i]) => i > 0);
    for (const [s] of slots) s.say = '';
    const fill = (out: string[]) => { for (const [s, i] of slots) s.say = out[i] || ''; if (out[0]) script.title = out[0]; };
    await within(sayings({ title, steps }).then(fill), 2000, undefined);
}

/** Before a line she wrote herself is typed: is it one this tool has, and does it work here? */
async function vetStep(step: DriveStep): Promise<{ ok: boolean; why: string }> {
    const ctx = planCtx, fine = { ok: true, why: '' };
    if (!ctx) return fine;
    const tools = ctx.row.tools.map(x => ctx.catalogue[x.id]).filter((x): x is PgTool => !!x);
    // THE INTERFACE THE LEARNER CHOSE is kept to: no commands in the GUI, no portal in the terminal.
    const target = step.do === 'tab' ? tools.find(x => x.label.toLowerCase() === step.text.toLowerCase()) : undefined;
    if (ctx.via === 'gui' && (step.do === 'run' || step.do === 'write' || (target && target.kind !== 'portal'))) return { ok: false, why: 'the learner asked for the GRAPHICAL INTERFACE: use the buttons, menus and fields of the portal, never a command' };
    if (ctx.via === 'terminal' && target?.kind === 'portal') return { ok: false, why: 'the learner asked for the TERMINAL: type commands in the console, do not open the portal' };
    if (step.do === 'tab' || step.do === 'click') {
        const hit = tools.find(x => x.label.toLowerCase() === step.text.toLowerCase());
        if (hit) ctx.openTool = hit.id;
        return fine;
    }
    if (step.do !== 'run' && step.do !== 'write') return fine;
    const fits = (x: PgTool) => (step.do === 'run' ? x.kind === 'console' : x.kind === 'query' || x.kind === 'code');
    const open = tools.find(x => x.id === ctx.openTool);
    const tool = open && fits(open) ? open : tools.find(x => fits(x) && x.family !== 'shell') || tools.find(fits);
    if (!tool) return fine;
    if (step.do === 'run' && !knownCommand(step.text, tool.id, ctx.actions)) {
        const own = ctx.actions?.tools.find(x => x.id === tool.id)?.words.join(', ');
        return { ok: false, why: `"${step.text.split(/\s+/)[0]}" is not a command of the ${tool.label}, which accepts: ${own}` };
    }
    const user = String(authStore.user?.username || '');
    const got = user ? await labsService.rehearse(user, ctx.onPage ? pageLabId() : ctx.record, [{ tool: tool.id, command: step.text }]) : null;
    const row = got?.steps[0];
    return row && row.valid === false ? { ok: false, why: row.error || 'the command is not accepted' } : fine;
}

/* ----------------------------- the choices ------------------------------ */
const CHOICE_ICONS: Record<ChoiceKind, unknown> = { gui: MousePointerClick, terminal: SquareTerminal, playground: MonitorPlay, example: Clapperboard, explain: GraduationCap, open: BookOpen };

/** The buttons under an answer, from what really exists for the question. Never blocks the answer. */
async function attachChoices(id: string, already?: ChoiceKind) {
    const question = question_;
    if (!question || topicWords(question).length < 1) return;
    const [asked, rows] = await Promise.all([inEnglish(question), playgroundRows()]);
    const row = matchPlayground(asked, rows);
    const access = currentAccess();
    // our own material, waited for a moment when it is still loading
    const idx = ssmModel.now(aiLanguage()) || await Promise.race([ssmModel.warm(aiLanguage()).catch(() => null), new Promise<null>(done => setTimeout(() => done(null), 8000))]);
    const hits = search(idx, question, 12).concat(asked !== question ? search(idx, asked, 8) : []);
    const ways = row ? waysIn(row, await toolCatalogue()) : {};
    const list = buildChoices({ playground: row ? { id: row.id, title: row.title, ...ways } : null,
                                hits, canLab: access.lab, canRunbook: access.runbook, already });
    const msg = messages.value.find(m => m.id === id);
    // two answers in a row (the reply, then the demonstration): the buttons stay under the last one
    const at = messages.value.findIndex(m => m.id === id);
    if (messages.value[at + 1]?.role === 'assistant') return;
    if (messages.value[at - 1]?.role === 'assistant' && at > 0) messages.value[at - 1]!.choices = undefined;
    if (msg && list.length) { msg.choices = list; choiceQuestion.set(id, question); scrollDown(); }
    if (row && list.some(c => c.kind === 'playground' || c.kind === 'gui' || c.kind === 'terminal')) void prepareDemo(LINKED_RECORD[row.id] || row.id, asked);
}
const choiceQuestion = new Map<string, string>();

/** The learner pressed a choice (or said it): do exactly that one. */
async function choose(message: AssistantMessage, c: Choice) {
    const question = choiceQuestion.get(message.id) || question_;
    speech.prime();
    stopLessons();
    if (c.kind === 'open' && c.to) { void router.push(c.to); return; }
    question_ = question;
    push('user', t(c.label, c.vars || {}));
    if (c.kind === 'playground' || c.kind === 'gui' || c.kind === 'terminal') {
        thinking.value = true;
        const asked = await inEnglish(question);
        thinking.value = false;
        if (!await openPlayground(asked, c.kind === 'playground' ? '' : c.kind)) push('assistant', t(NO_ANSWER), null, true);
        return;
    }
    if (c.kind === 'example') { await openExample(c); return; }
    await spokenLesson(question);
}

/** Our own lesson, runbook or lab as an animated, narrated example on the stage. */
async function openExample(c: Choice) {
    if (!c.to) return;
    thinking.value = true;
    let blocks: StoryBlock[] = [];
    let title = c.title || '';
    const last = decodeURIComponent(c.to.split('/').pop() || '');
    try {
        if (c.doc === 'lesson') { const l = await courseService.getLesson(last); title = td(l as any) || title; blocks = parseBlocks(td(l as any, 'content')) as StoryBlock[]; }
        else if (c.doc === 'runbook') {
            const r = await runbookService.getRunbookWithSections(Number(last));
            title = td(r as any) || title;
            blocks = blocksFromSections((r.sections || []).map(s => ({ title: td(s as any), content: s.is_code_block ? (s.content || '') : td(s as any, 'content'), code: !!s.is_code_block })));
        } else { const l = await labsService.getLab(last); if (l) { title = td(l as any) || title; blocks = parseBlocks(td(l as any, 'brief')) as StoryBlock[]; } }
    } catch { /* said below */ }
    thinking.value = false;
    if (!blocks.length) { push('assistant', t(NO_ANSWER), null, true); return; }
    const id = push('assistant', t('Here is a practical example from "{v0}".', { v0: title }));
    const msg = messages.value.find(m => m.id === id);
    if (!msg) return;
    msg.example = { title, to: c.to, blocks };
    void attachChoices(id, 'example');
    stageMsgId.value = id;
}

/** A spoken, visual lesson about the question: ours when the local model has one, else written now. */
async function spokenLesson(question: string) {
    visualAsked = true; drawAsked = false;
    routed = routeSkill(question, '');
    const local = localDecision(question);
    const own = local && (local.kind === 'content' || local.kind === 'ai') ? local.lesson : null;
    if (own) { await deliver(own.scenes[0]?.say || question, null, { ...own, scenes: own.scenes.map(sc => ({ ...sc, title: t(sc.title) })) }); return; }
    thinking.value = true;
    try {
        pendingAi.delete(aiKey(question, 0));
        const out = await fetchAi(question, [], null);
        thinking.value = false;
        if (!out) { push('assistant', t(NO_ANSWER), null, true); return; }
        await deliver(out.say, out.action, out.lesson, null, null);
    } catch (error) {
        push('assistant', isServiceRefusal(error) ? t(SERVICE_BUSY) : t(SERVICE_UNREACHABLE), null, true);
    } finally { thinking.value = false; }
}

/** "Where did I stop?" - answered from this device, at once, with links. */
async function answerActivity(): Promise<boolean> {
    const links = resumeLinks(recentActivity(), route.path);
    if (!links.length) return false;
    const line = t('These are the pages you used most recently. Choose one to continue.');
    const id = push('assistant', line);
    const msg = messages.value.find(m => m.id === id);
    if (msg) msg.choices = links.map(r => ({ kind: 'open' as const, label: r.text, to: r.to }));
    await say(line);
    return true;
}
function clearMyActivity() { forgetActivity(); push('assistant', t('Your activity on this device has been cleared.')); }

async function ask(raw: string, opts: { voiceId?: string } = {}) {
    const text = (raw || '').trim();
    if (!text || thinking.value) return;

    // The answer to "What would you like to see?", typed or spoken.
    const offered = [...messages.value].reverse().find(m => m.role === 'assistant');
    const picked = offered?.choices ? pickChoice(text, offered.choices) : null;
    if (offered && picked) { draft.value = ''; await choose(offered, picked); return; }

    // "Now with the GUI": the last demonstration again, in the interface they named.
    if (lastDemo && onlyInterface(text)) {
        speech.prime(); stopSpeaking(); stopLessons(); draft.value = '';
        const again = lastDemo;
        if (!opts.voiceId) push('user', text);
        question_ = again;
        thinking.value = true;
        const asked = await inEnglish(again);
        thinking.value = false;
        if (await openPlayground(asked, interfaceOf(text))) return;
    }
    speech.prime();
    stopSpeaking();
    stopLessons();
    draft.value = '';
    const prior = messages.value.filter(m => m.id !== opts.voiceId);
    // THE SKILLS ROUTER: which of the 50 skills this is, any language, and whether it
    // continues the previous question ("use the draw tool" draws THAT, not a new topic).
    routed = routeSkill(text, lastResolved);
    const question = routed.question;
    lastResolved = question;
    visualAsked = wantsVisual(question) || routed.board;
    drawAsked = routed.board || wantsDrawing(text);
    question_ = question;
    // "how do I create a VM in the Azure portal": an interface named with something to do is a request to be shown
    const way = interfaceOf(text);
    const demoAsked = wantsDemonstration(text) || routed.skill.tool === 'playground'
        || (!!way && /\b(how (do|can|to|would|should)|create|make|launch|deploy|add|set ?up|configure|perform|using|with|via|through)\b|كيف|أنشئ|إنشاء|باستخدام|如何|怎么|创建|使用/i.test(text)
            && !!matchPlayground(text, await playgroundRows()));
    if (!opts.voiceId) push('user', text);

    // Refused before a provider is spent. The commonest phrasings never reach
    // a model at all, which is faster AND cheaper than being told no by one.
    if (looksLikeSolveRequest(question)) {
        push('assistant', t(REFUSAL));
        void say(t(REFUSAL));
        return;
    }
    // A FILE: written in one go by a prompt of its own, since a document does not fit in the
    // JSON of an ordinary reply. Built, previewed and saved in this browser.
    if (wantsFile(text) && await makeFile(text, prior)) return;

    if (asksActivity(text) && await answerActivity()) return;

    // 0. "Teach me" with no subject: ask which subject, rather than guessing one.
    if (!routed.followUp && isVague(question)) {
        await deliver(t('Gladly! What should I teach you? For example Python, SQL, networking, AWS, Docker or building a computer. Say "show me" and I will do it in the real playground.'), null, null);
        return;
    }

    // 1. THE REAL PLAYGROUND: a question about any tool opens that tool's own
    // playground on the stage and she works in it while she explains. Never a
    // drawing of a tool - the student's real environment.
    // "Explain X, then show me on the simulator": the explanation FIRST, then the playground.
    if (demoAsked && EXPLAIN_FIRST.test(question) && SHOW_AFTER.test(question) && matchPlayground(question, await playgroundRows())) {
        thinking.value = true;
        try {
            const out = await fetchAi(question, prior, localDecision(question));
            if (out?.say) await deliver(out.say, out.action, null);
        } catch { /* the demonstration still follows */ }
        thinking.value = false;
        await openPlayground(question);
        return;
    }
    // Only on an EXPLICIT request ("show me", "demonstrate", "walk me through", "in the lab"):
    // a general question - about SelfStudyJo, a product, a concept - never opens a lab by itself.
    if (demoAsked && await openPlayground(question)) return;

    // 1b. "Show my results as a chart": a graph of their REAL record, no model needed.
    if ((wantsResultsChart(question) || routed.skill.id === 'results') && authStore.isAuthenticated) {
        thinking.value = true;
        await (contextP || (contextP = ensureContext().catch(() => undefined)));
        thinking.value = false;
        const exams = /\bexam/i.test(question);
        const rows = bestAttempts((exams ? snapshot.value.exams : snapshot.value.quizzes).rows);
        const sk = resultsSketch(rows, exams ? 'exams' : 'quizzes');
        if (sk) { await deliver(sk.steps[0].say, null, null, null, sk); return; }
        await deliver(t('I could not find any results to chart yet. Take a quiz and ask me again.'), null, null);
        return;
    }

    // 1c. THE BOARD. A formula the offline pack knows is drawn at once, with no model.
    // Anything else: the board opens NOW, and fills in when the model has drawn it.
    if (routed.board) {
        const offline = routed.problem ? normaliseSketch(routed.problem) : routed.formula ? formulaSketch(routed.formula) : null;
        if (offline) {
            const id = push('assistant', routed.problem ? `${routed.problem.title}: ${routed.problem.answer}`
                : `${routed.formula!.title}: ${routed.formula!.formulas.join(',  ')}`, null, false, null);
            const msg = messages.value.find(m => m.id === id);
            if (msg) msg.sketch = offline;
            openSketch(offline);
            return;
        }
        openQuickDraw({ pending: true, mode: 'board', title: t('Preparing the drawing…'), speak: (s: string) => say(s) });
        thinking.value = true;
        try {
            const out = await fetchAi(question, prior, null);
            thinking.value = false;
            if (!out) { setQuickDrawSketch(null); closeQuickDraw(); push('assistant', t(NO_ANSWER), null, true); return; }
            const id = push('assistant', out.say, out.action, false, out.lesson);
            const msg = messages.value.find(m => m.id === id);
            if (msg && out.sketch) msg.sketch = out.sketch;
            if (out.sketch && setQuickDrawSketch(out.sketch)) return;
            closeQuickDraw();
            await say(out.say);
        } catch (error) {
            thinking.value = false;
            closeQuickDraw();
            push('assistant', isServiceRefusal(error) ? t(SERVICE_BUSY) : t(SERVICE_UNREACHABLE), null, true);
        }
        return;
    }

    // 2. THE SELF-STUDY ML JSON MODEL: milliseconds, no network.
    const local = routed.followUp || routed.skill.subject ? { kind: 'ai', hits: [], reason: 'work' } as Decision : localDecision(question);
    if (local && local.kind !== 'ai') {
        await answerLocally(local, question);
        return;
    }

    // 3. WHAT IT HAS LEARNED: an online answer to this question given before.
    // Not for a drawing (a learned answer has none), and not for a question asked
    // again in this conversation - asking twice means the first answer did not land.
    const learned = drawAsked || routed.followUp || askedBefore(question, prior) ? null : recallLearned(question);
    if (learned) {
        await deliver(learned.say, learned.action as ResolvedAction | null, learned.lesson);
        return;
    }

    // 4. THE ONLINE AI (fast path first) - possibly already running (prefetch).
    thinking.value = true;
    warning.value = '';
    try {
        const out = await fetchAi(question, prior, local);
        if (!out) {
            // Nothing usable from the providers: answer from our OWN material when
            // the JSON model found some, rather than an error card.
            const hit = local && local.kind === 'ai' ? local.hits[0] : null;
            if (hit) {
                const text = summarise(hit.doc.x, question, 3);
                if (text) { await deliver(text, sourceAction(hit.doc), local && local.kind === 'ai' ? local.lesson || null : null); return; }
            }
            push('assistant', t(NO_ANSWER), null, true);
            return;
        }
        if (!isPersonal(question) && (out.hadHits || out.lesson)) {
            remember(store(), aiLanguage(), learnedKey(question), {
                say: out.say, lesson: out.lesson,
                action: out.action ? { kind: out.action.kind, to: out.action.to, label: out.action.label } : null,
            });
        }
        await deliver(out.say, out.action, out.lesson, out.drive || null, out.sketch || null);
        // Asked to be shown, but no demonstration came back and no board is in the way:
        // open the playground she named rather than only saying she would.
        if (demoAsked && !out.drive && !(out.sketch && visualAsked)) await followThrough(question, out.say);
    } catch (error) {
        const hit = local && local.kind === 'ai' ? local.hits[0] : null;
        const text = hit ? summarise(hit.doc.x, question, 3) : '';
        if (hit && text) { await deliver(text, sourceAction(hit.doc), null); return; }
        const message = isServiceRefusal(error) ? t(SERVICE_BUSY) : t(SERVICE_UNREACHABLE);
        push('assistant', message, null, true);
    } finally {
        thinking.value = false;
        scrollDown();
    }
}

/* ------------------- the Self-Study ML JSON Model (local) ------------------- */

function currentAccess() {
    return {
        auth: authStore.isAuthenticated, ai: authStore.hasAiAccess, lab: authStore.hasLabAccess,
        runbook: authStore.hasRunbookAccess, research: authStore.hasResearchFlowAccess,
        toastmasters: authStore.hasToastmastersAccess, exam: authStore.hasExamFeature,
        proctor: authStore.isProctor, paidAi: authStore.hasPaidAiAccess, career: authStore.hasCareerAccess, creator: authStore.hasCreatorAccess,
    };
}

/** "continue", "go on", "more", "okay continue": the conversation, not a search. */
const FOLLOW_UP = /^(ok(ay)?|yes|yeah|sure|so|and)?[\s,]*(continue|go on|more|next|keep going|tell me more|and then|what else|اكمل|أكمل|تابع|继续)[\s.!?]*$/i;
/** Words that say what the reader WANTS, not what it is ABOUT: they must not pick a lesson. */
const INTENT_WORDS = new Set(['want', 'teach', 'show', 'see', 'okay', 'ok', 'continue', 'please', 'example', 'real', 'here', 'learn',
    'know', 'tell', 'give', 'make', 'let', 'can', 'could', 'would', 'help', 'like', 'need', 'try', 'more', 'actually', 'just', 'now',
    'start', 'go', 'about', 'something', 'thing', 'things', 'how', 'what', 'some', 'it', 'this', 'that', 'me', 'my', 'you'].map(stem));
function topicWords(q: string): string[] { return ssmTokens(q).filter(w => !INTENT_WORDS.has(w)); }
/** "teach me", "I want to learn", "show me" with no subject at all. */
function isVague(q: string): boolean {
    return q.split(/\s+/).length <= 7 && /\b(teach|learn|explain|show|lesson)\b|علمني|اشرح|教我/i.test(q) && topicWords(q).length === 0;
}

function localDecision(question: string): Decision | null {
    if (FOLLOW_UP.test(question.trim())) return { kind: 'ai', hits: [], reason: 'work' };
    const idx = ssmModel.now(aiLanguage());
    const pages: PageRef[] = visibleDestinations(currentAccess())
        .map(d => ({ id: d.id, to: d.to, label: t(d.label), about: d.about }));
    const d = decide(question, idx, pages);
    // A content answer needs a SUBJECT: "I want to see" matched a stakeholder lab on
    // the word "want". Fewer than two topic words, and the AI answers with the history.
    if (d.kind === 'content' && topicWords(question).length < 2) return { kind: 'ai', hits: [], reason: 'work' };
    // A reader of another language must not be answered in English text the
    // model happened to hold: the online AI explains the same passages in their language.
    if (d.kind === 'content' && !speaksReaderLanguage(d.say)) return { kind: 'ai', hits: d.hits, reason: 'language' };
    return d;
}

/** Is this text in the reader's language? Script for non-Latin locales, English stop words for the rest. */
function speaksReaderLanguage(text: string): boolean {
    const lang = aiLanguage();
    if (lang === 'en') return true;
    const nonLatin: Record<string, RegExp> = { ar: /[\u0600-\u06ff]/g, zh: /[\u4e00-\u9fff]/g, ja: /[\u3040-\u30ff\u4e00-\u9fff]/g,
        ko: /[\uac00-\ud7af]/g, ru: /[\u0400-\u04ff]/g, hi: /[\u0900-\u097f]/g, th: /[\u0e00-\u0e7f]/g };
    if (nonLatin[lang]) return (text.match(nonLatin[lang]) || []).length > text.length * 0.25;
    const words = text.toLowerCase().split(/\s+/);
    const english = words.filter(w => ['the', 'and', 'is', 'of', 'to', 'you', 'with', 'that'].includes(w)).length;
    return english / Math.max(1, words.length) < 0.06;
}

/** The "Open …" button for the lesson, lab, runbook or course an answer came from. */
function sourceAction(src: { k: string; u: string; t: string }): ResolvedAction | null {
    const kind = src.k === 'lesson' ? 'open_lesson' : src.k === 'lab' ? 'open_lab' : src.k === 'runbook' ? 'open_runbook' : 'open_course';
    const allowed = (src.k !== 'lab' || authStore.hasLabAccess) && (src.k !== 'runbook' || authStore.hasRunbookAccess);
    return allowed && src.u.startsWith('/') ? { kind, to: src.u, label: src.t } as ResolvedAction : null;
}

async function answerLocally(d: Decision, question: string) {
    let say = '', action: ResolvedAction | null = null, lesson: Lesson | null = null;
    if (d.kind === 'smalltalk' || d.kind === 'faq') say = t(d.say);
    if (d.kind === 'faq' && d.page) action = { kind: 'navigate', to: d.page.to, label: d.page.label };
    if (d.kind === 'navigate') {
        say = t(d.say, { v0: d.page.label });
        action = { kind: 'navigate', to: d.page.to, label: d.page.label };
        void router.push(d.page.to);
    }
    if (d.kind === 'content') {
        say = d.say;
        lesson = d.lesson ? { ...d.lesson, scenes: d.lesson.scenes.map(sc => ({ ...sc, title: t(sc.title) })) } : null;
        action = sourceAction(d.source);
    }
    const id = push('assistant', say, action, false, lesson);
    if (d.kind === 'content') void attachChoices(id, lesson && visualAsked ? 'explain' : undefined);
    await say_(say, lesson && visualAsked ? id : '');
}

/** Speak, then play the lesson (if any) scene by scene. */
async function say_(text: string, lessonMessageId: string) {
    if (lessonMessageId) stageMsgId.value = lessonMessageId;
    await say(text);
    if (lessonMessageId) { stageMsgId.value = lessonMessageId; autoplayId.value = lessonMessageId; }
}

function go(action: ResolvedAction | null | undefined) {
    if (!action) return;
    // The window stays OPEN across the navigation. She is a guide: taking
    // somebody somewhere and then vanishing means the obvious follow-up ("and
    // where do I click now?") costs another two clicks to ask.
    stopSpeaking();
    void router.push(action.to);
}

/* ---------------------------- the microphone ------------------------ */

function preferredMimeType(): string {
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4',
                   'audio/ogg;codecs=opus', 'audio/ogg'];
    for (const type of types) {
        if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
            return type;
        }
    }
    return '';
}

/** One phrase after another: recordings are cut at the reader's own pauses, never mid-word. */
let capture: MicCapture | null = null;
let micSpeaking = false;
let transcribing = 0;
let dropSegments = false;
/** The reader pressed the microphone to finish: their last phrase still counts. */
let keepLast = false;
let heardChain: Promise<void> = Promise.resolve();

function heard(blob: Blob) {
    if (dropSegments) return;
    transcribing++;
    // Asked for at once, applied in the order they were spoken.
    const words = assistantService.transcribe(blob);
    heardChain = heardChain.then(async () => {
        const text = await words;
        transcribing--;
        if ((!listening.value && !keepLast) || (live.value && micMuted.value)) return;
        if (!text) {
            if (assistantService.transcribeFailed) warning.value = t('Your recording could not be transcribed. You can type your answer instead.');
            return;
        }
        warning.value = '';
        // Appended to the box rather than replacing it, so anything typed by hand
        // survives, and the reader can correct a false start before it is sent.
        draft.value = draft.value ? `${draft.value} ${text}` : text;
        lastGrowthAt = Date.now();
        lastHeard = draft.value;
    });
}

/**
 * Listen until the microphone is switched off; send after a pause.
 *
 * `try/finally`, because `recordingLoop` is a latch: one thrown error would leave it true
 * and every later attempt would be refused in silence.
 */
async function listen() {
    if (recordingLoop || !audioStream) return;
    recordingLoop = true;
    keepLast = false;
    lastGrowthAt = Date.now();
    lastHeard = draft.value;
    const mine = new MicCapture(audioStream, {
        onSegment: segment => heard(segment.blob),
        onLevel: (_level, isSpeaking) => {
            micSpeaking = isSpeaking;
            if (isSpeaking) lastGrowthAt = Date.now();
            if (live.value) hearing.value = isSpeaking;
        },
    });
    capture = mine;
    try {
        while (listening.value) {
            // She must not hear herself: closed while she thinks or speaks.
            const busy = thinking.value || speaking.value;
            if (busy && mine.isRunning) { dropSegments = true; await mine.pause(); micSpeaking = false; dropSegments = false; }
            else if (!busy && !mine.isRunning) { await mine.start(); lastGrowthAt = Date.now(); }
            await new Promise(resolve => setTimeout(resolve, 120));
            if (!listening.value) break;
            if (draft.value !== lastHeard) { lastGrowthAt = Date.now(); lastHeard = draft.value; }
            const quiet = Date.now() - lastGrowthAt;
            const done = !micSpeaking && !transcribing
                && (live.value ? draft.value.trim().length >= 2 && quiet >= 500 : shouldAutoSend(draft.value, quiet));
            if (!thinking.value && !speaking.value && done) {
                const question = draft.value;
                draft.value = '';
                lastHeard = '';
                dropSegments = true; await mine.pause(); dropSegments = false;
                await ask(question);
                lastGrowthAt = Date.now();
            }
        }
    } finally {
        dropSegments = !keepLast;
        await mine.pause();
        mine.dispose();
        dropSegments = false;
        if (capture === mine) capture = null;
        micSpeaking = false;
        recordingLoop = false;
        // Switched off and on again while the last turn was ending.
        if (listening.value && audioStream) void listen();
    }
}

async function startMic() {
    warning.value = '';
    speech.prime();
    try {
        audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
        // Deliberately not "permission denied": `getUserMedia` has at least six
        // distinct failures and only one of them is a refusal, and telling
        // somebody whose microphone is held by another application to grant a
        // permission they already granted sends them to the one place that
        // cannot help. `mediaDevices.ts` makes the same point at length.
        warning.value = t(MIC_FAILED);
        listening.value = false;
        return;
    }
    listening.value = true;
    void listen();
}

function stopMic(finish = false) {
    keepLast = finish;
    listening.value = false;
    audioStream?.getTracks().forEach(track => { try { track.stop(); } catch { /* gone */ } });
    audioStream = null;
}

function toggleMic() {
    if (listening.value) {
        stopMic(true);
        // Send whatever they had said when they switched it off. Somebody who
        // stops the microphone mid-question has finished the question.
        void (async () => {
            for (let i = 0; i < 40 && recordingLoop; i++) await new Promise(resolve => setTimeout(resolve, 50));
            await heardChain;
            keepLast = false;
            const said = draft.value.trim();
            if (said && !listening.value && !thinking.value) { draft.value = ''; void ask(said); }
        })();
        return;
    }
    void startMic();
}

function toggleVoice() {
    speakReplies.value = !speakReplies.value;
    if (!speakReplies.value) stopSpeaking();
    else speech.prime();
}

/* ------------------------- the live conversation ------------------------ *
 * One press opens a spoken conversation that stays open until End. While the
 * microphone is unmuted she listens; a short pause ends the reader's turn and
 * she answers aloud at once. She never listens while she is speaking or
 * thinking (so she cannot hear herself), and while muted nothing is heard.
 *
 * Web Speech continuous recognition in the INTERFACE language is the fast path
 * (words appear as they are said). Where it is missing or cannot reach a
 * recogniser (Firefox; Electron answers 'network'), the Whisper chunk loop
 * above takes over, so the desktop app and every browser can still talk.
 */
const live = ref(false);
const micMuted = ref(false);
const hearing = ref(false);
const level = ref(0);
const autoplayId = ref('');
const LIVE_SILENCE_MS = 1100;
const PREFETCH_STILL_MS = 420;
let prefetchTimer: ReturnType<typeof setTimeout> | null = null;
let speakingText = '';
/** The reader talking over her: 2+ words that are mostly NOT in what she is saying. */
function isBargeIn(heard: string): boolean {
    const h = ssmTokens(heard);
    if (h.length < 2) return false;
    const mine = new Set(ssmTokens(speakingText));
    return h.filter(w => mine.has(w)).length / h.length < 0.5;
}
const RecognitionCtor: any = browserRecognizer();
const recognitionSupported = !!RecognitionCtor;
const hasLesson = computed(() => messages.value.some(m => m.lesson));
let recognition: any = null;
let recognitionRunning = false;
let liveWatchdog: ReturnType<typeof setInterval> | null = null;
let liveEngine: 'browser' | 'whisper' = 'browser';
let liveFinals = '';
let liveSilence: ReturnType<typeof setTimeout> | null = null;
let meterStream: MediaStream | null = null;
let meterCtx: AudioContext | null = null;
let meterRaf = 0;

const liveStatus = computed(() => {
    if (micMuted.value) return t('Muted - {bot} is not listening', { bot: t(cast.value.name) });
    if (thinking.value) return t('Thinking…');
    if (speaking.value) return t('{bot} is speaking…', { bot: t(cast.value.name) });
    if (hearing.value) return t('Listening to you…');
    return t('Listening - just talk');
});

const liveCanHear = () => live.value && !micMuted.value && !thinking.value
    && (!speaking.value || liveEngine === 'browser');

/** A turn that stops on "to", "the", "I want"... is a pause, not the end of a question. */
const DANGLING = /\b(to|a|an|the|and|or|of|for|with|in|on|at|about|want|wanna|i|my|is|are|me|how|what|like|so|but|if|can|could|this|that)\s*$/i;
let danglingWaited = false;
function sendLive() {
    if (liveSilence) { clearTimeout(liveSilence); liveSilence = null; }
    if (DANGLING.test(draft.value.trim()) && !danglingWaited) {
        danglingWaited = true;
        liveSilence = setTimeout(sendLive, 1400);
        return;
    }
    danglingWaited = false;
    const question = draft.value.trim();
    liveFinals = '';
    hearing.value = false;
    if (!question || thinking.value) return;
    stopLessons();
    void ask(question);
}

function startRecognition(): boolean {
    if (!RecognitionCtor) return false;
    try {
        recognition = new RecognitionCtor();
        recognition.lang = getLocale(localeId.value).tag;
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.onresult = (event: any) => {
            if (!liveCanHear()) return;
            let interim = '';
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const text = String(event.results[i][0]?.transcript || '');
                if (event.results[i].isFinal) liveFinals = `${liveFinals} ${text}`.trim();
                else interim += text;
            }
            // FULL DUPLEX: while she speaks, the reader may interrupt. What the
            // microphone hears of HER own voice is ignored (it matches what she is
            // saying); anything else is the reader taking the turn.
            if (speaking.value) {
                const heardNow = `${liveFinals} ${interim}`.trim();
                if (!isBargeIn(heardNow)) { liveFinals = ''; return; }
                stopLessons();
                stopSpeaking();
            }
            draft.value = `${liveFinals} ${interim}`.trim();
            hearing.value = true;
            if (liveSilence) clearTimeout(liveSilence);
            liveSilence = setTimeout(sendLive, LIVE_SILENCE_MS);
            danglingWaited = false;
            // The words have held still: start the answer before the turn ends.
            if (prefetchTimer) clearTimeout(prefetchTimer);
            const said = draft.value;
            prefetchTimer = setTimeout(() => { if (draft.value === said) prefetch(said); }, PREFETCH_STILL_MS);
        };
        recognition.onerror = (event: any) => {
            const code = String(event?.error || '');
            if (code === 'no-speech' || code === 'aborted') return;
            if (['network', 'service-not-allowed', 'language-not-supported', 'audio-capture'].includes(code)) {
                recognition = null;
                liveEngine = 'whisper';
                if (liveCanHear()) void startMic();
            } else if (code === 'not-allowed') {
                warning.value = t(MIC_FAILED);
                endLive();
            }
        };
        recognition.onstart = () => { recognitionRunning = true; };
        recognition.onend = () => {
            recognitionRunning = false;
            hearing.value = false;
            if (recognition && liveCanHear()) {
                setTimeout(() => { try { if (liveCanHear()) recognition?.start(); } catch { /* running */ } }, 200);
            }
        };
        recognition.start();
        return true;
    } catch {
        recognition = null;
        return false;
    }
}

function pauseLive() {
    if (liveSilence) { clearTimeout(liveSilence); liveSilence = null; }
    hearing.value = false;
    if (liveEngine === 'browser') { try { recognition?.stop(); } catch { /* idle */ } }
    else if (listening.value) stopMic();
}

function resumeLive() {
    if (!liveCanHear()) return;
    if (liveEngine === 'browser' && recognition) { try { recognition.start(); } catch { /* running */ } }
    else if (liveEngine === 'whisper' && !listening.value) void startMic();
}

async function openMeter() {
    try {
        meterStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        meterCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const analyser = meterCtx.createAnalyser();
        analyser.fftSize = 512;
        meterCtx.createMediaStreamSource(meterStream).connect(analyser);
        const buf = new Float32Array(analyser.fftSize);
        const loop = () => {
            analyser.getFloatTimeDomainData(buf);
            let sum = 0; for (const v of buf) sum += v * v;
            level.value = liveCanHear() ? Math.min(1, Math.sqrt(sum / buf.length) * 12) : 0;
            meterRaf = requestAnimationFrame(loop);
        };
        meterRaf = requestAnimationFrame(loop);
        return true;
    } catch {
        return false;
    }
}

async function startLive() {
    warning.value = '';
    speech.prime();
    if (!speakReplies.value) speakReplies.value = true;
    const micOk = await openMeter();
    if (!micOk) { warning.value = t(MIC_FAILED); return; }
    live.value = true;
    micMuted.value = false;
    liveEngine = startRecognition() ? 'browser' : 'whisper';
    if (liveEngine === 'whisper') void startMic();
    // Every 3 s: if she should be listening and the recogniser is not running, start it.
    liveWatchdog = setInterval(() => {
        if (!liveCanHear()) return;
        if (liveEngine === 'browser' && recognition && !recognitionRunning) {
            try { recognition.start(); } catch { /* starting */ }
        } else if (liveEngine === 'whisper' && !listening.value) {
            void startMic();
        }
    }, 3000);
    if (!messages.value.some(m => m.role === 'user')) {
        void say(t('I am listening. Ask me anything, or ask me to teach you a topic.'));
    }
}

function endLive() {
    if (liveWatchdog) { clearInterval(liveWatchdog); liveWatchdog = null; }
    live.value = false;
    micMuted.value = false;
    pauseLive();
    if (recognition) { recognition.onend = null; try { recognition.stop(); } catch { /* idle */ } }
    recognition = null;
    stopMic();
    cancelAnimationFrame(meterRaf);
    meterStream?.getTracks().forEach(track => { try { track.stop(); } catch { /* gone */ } });
    meterStream = null;
    try { void meterCtx?.close(); } catch { /* closed */ }
    meterCtx = null;
    level.value = 0;
}

function toggleMute() {
    micMuted.value = !micMuted.value;
    if (micMuted.value) { draft.value = ''; liveFinals = ''; pauseLive(); }
    else resumeLive();
}

// She never listens to herself: pause while speaking or thinking, resume after.
watch([speaking, thinking], ([isSpeaking, isThinking]) => {
    if (!live.value) return;
    // Web Speech keeps listening while she speaks (barge-in); the Whisper
    // fallback cannot tell her voice from the reader's, so it pauses.
    if (isThinking || (isSpeaking && liveEngine !== 'browser')) pauseLive();
    else setTimeout(resumeLive, 250);
});

/* ------------------------------ lessons ------------------------------- */
async function speakLesson(text: string): Promise<void> {
    await say(text);
}
function onLessonDone() { autoplayId.value = ''; }
/** The message whose lesson or demonstration is on the stage. */
const stageMsgId = ref('');
const stageShow = computed<StageShow | null>(() => {
    const m = messages.value.find(x => x.id === stageMsgId.value);
    if (!m) return null;
    if (m.drive) return { kind: m.drive.target, title: m.drive.title, script: m.drive };
    if (m.example) return { kind: 'example', title: m.example.title, to: m.example.to, blocks: m.example.blocks };
    if (m.lesson) return { kind: 'lesson', title: m.lesson.title, lesson: m.lesson };
    return null;
});
function showOnStage(id: string) { stopLessons(); stageMsgId.value = ''; void nextTick(() => { stageMsgId.value = id; }); }
function closeStage() { stopLessons(); stageMsgId.value = ''; }
function stopLessons() { autoplayId.value = ''; stopSpeaking(); }

/* ---------------------------- voice messages ---------------------------- *
 * Distinct from a live call: the reader records a message, it appears in the
 * transcript as audio they can replay, it is transcribed, and she answers it.
 */
const noteRecording = ref(false);
const noteSecs = ref(0);
let noteRecorder: MediaRecorder | null = null;
let noteStream: MediaStream | null = null;
let noteTimer: ReturnType<typeof setInterval> | null = null;
const noteUrls: string[] = [];
const NOTE_MAX_S = 120;

async function toggleVoiceNote() {
    if (noteRecording.value) { stopVoiceNote(); return; }
    warning.value = '';
    speech.prime();
    stopSpeaking();
    try { noteStream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { warning.value = t(MIC_FAILED); return; }
    const mimeType = preferredMimeType();
    try { noteRecorder = mimeType ? new MediaRecorder(noteStream, { mimeType, audioBitsPerSecond: 64000 }) : new MediaRecorder(noteStream); }
    catch { warning.value = t(MIC_FAILED); releaseNoteStream(); return; }
    const parts: Blob[] = [];
    noteRecorder.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
    noteRecorder.onstop = () => {
        const type = noteRecorder?.mimeType || 'audio/webm';
        releaseNoteStream();
        if (parts.length) void sendVoiceNote(new Blob(parts, { type }));
    };
    noteSecs.value = 0;
    noteRecording.value = true;
    noteRecorder.start(1000);
    noteTimer = setInterval(() => { noteSecs.value++; if (noteSecs.value >= NOTE_MAX_S) stopVoiceNote(); }, 1000);
}
function releaseNoteStream() {
    noteStream?.getTracks().forEach(tr => { try { tr.stop(); } catch { /* gone */ } });
    noteStream = null;
}
function stopVoiceNote() {
    if (noteTimer) { clearInterval(noteTimer); noteTimer = null; }
    noteRecording.value = false;
    try { if (noteRecorder?.state === 'recording') noteRecorder.stop(); } catch { /* stopped */ }
}
async function sendVoiceNote(blob: Blob) {
    const url = URL.createObjectURL(blob);
    noteUrls.push(url);
    const id = push('user', t('Voice message - transcribing…'));
    const msg = messages.value.find(m => m.id === id);
    if (msg) msg.audio = url;
    const text = await assistantService.transcribe(blob);
    if (!msg) return;
    if (!text && assistantService.transcribeFailed) { msg.content = t('Your recording could not be transcribed. You can type your answer instead.'); msg.failed = true; return; }
    if (!text) { msg.content = t('Voice message - I could not hear any words in it.'); msg.failed = true; return; }
    msg.content = text;
    await ask(text, { voiceId: id });
}
const noteClock = computed(() => `${Math.floor(noteSecs.value / 60)}:${String(noteSecs.value % 60).padStart(2, '0')}`);

/* ------------------------------ full screen ------------------------------ *
 * The window fills the screen (CSS), and the browser goes full screen on the
 * DOCUMENT where it allows it. Not on the window itself: `useTeleportTarget`
 * would then teleport the window into its own element.
 */
const full = ref(false);
async function toggleFull() {
    full.value = !full.value;
    try {
        if (full.value && !document.fullscreenElement) await document.documentElement.requestFullscreen?.();
        else if (!full.value && document.fullscreenElement === document.documentElement) await document.exitFullscreen?.();
    } catch { /* refused: the CSS full window still applies */ }
}
function onFsChange() { if (!document.fullscreenElement && full.value) full.value = false; }

function close() {
    stopVoiceNote();
    if (full.value) void toggleFull();
    endLive();
    stopMic();
    stopSpeaking();
    closeAssistant();
}

function onKey(event: KeyboardEvent) {
    if (event.key === 'Escape') close();
}

/**
 * Close on a click on the scrim - only when the press began there too. A
 * reader selecting text in a reply often lets go outside the window, and that
 * release must not end the conversation.
 */
function onScrimClick() {
    const started = scrimDown.value;
    scrimDown.value = false;
    if (started) close();
}

/**
 * Keep Tab inside the dialog. `aria-modal` tells a screen reader the page
 * behind is inert; for a keyboard it is only true if Tab cannot walk out into
 * a page the scrim is covering.
 */
function trapTab(event: KeyboardEvent) {
    // NON-MODAL since the panel moved to the side: the reader keeps working in
    // the page (a lab, a playground) while she helps, so Tab may leave her.
    if (!MODAL) return;
    const root = rootEl.value;
    if (!root) return;
    const focusable = Array.from(root.querySelectorAll<HTMLElement>(
        'button:not([disabled]), textarea, input, select, a[href], [tabindex]:not([tabindex="-1"])'))
        .filter(el => el.offsetParent !== null || el === document.activeElement);
    if (!focusable.length) return;
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
    }
}

/**
 * Whatever had the focus when she opened - the button, nearly always - gets it
 * back when she closes, or a keyboard reader is dropped at the top of the page.
 */
let returnFocus: HTMLElement | null = null;
let stageTimer: ReturnType<typeof setTimeout> | null = null;
const LOCK_CLASS = 'sfs-bot-lock';
/** She is a side panel, not a dialog: the page behind stays usable. */
const MODAL = false;

/* ------------------------------- wiring ------------------------------ */

/*
  MOUNTING IS OPENING.

  `DefaultLayout` renders this behind `v-if="assistantOpen"` and a
  `defineAsyncComponent`, so the component does not exist until somebody presses
  the button and stops existing when they close her. That is why the greeting is
  pushed here rather than from a `watch(open)`: the watcher would never fire for
  the FIRST open, because `open` was already true before this component existed.
*/
onMounted(() => {
    const active = document.activeElement;
    returnFocus = active instanceof HTMLElement && active !== document.body ? active : null;
    if (MODAL) document.documentElement.classList.add(LOCK_CLASS);
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFsChange);
    // After the opening animation (220ms), not in its frame. Reduced motion
    // has no animation to wait for, so it is barely a delay at all.
    stageTimer = setTimeout(() => { stageReady.value = true; }, 240);
    speech.prime();
    const name = String(authStore.user?.full_name || authStore.user?.username || '');
    const bot = t(cast.value.name);
    push('assistant', authStore.isAuthenticated
        ? t(GREETING_SIGNED_IN, { name, bot })
        : t(GREETING_SIGNED_OUT, { bot }));
    void nextTick(() => inputEl.value?.focus());
    // Kicked off here and awaited in `ask`, so opening the window costs nothing
    // and the record is usually in hand by the time a question is typed.
    contextP = ensureContext().catch(() => undefined);
    void ssmModel.warm(aiLanguage());
    void playgroundRows(); void toolCatalogue();
    // Warm the knowledge index: its first build on a replica is the slow part.
    void assistantService.knowledge('welcome', 1);
    void probeVoices();
});

// The device's voice list arrives asynchronously and the event can fire more
// than once.
if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.onvoiceschanged = loadVoices;
}

// A language change re-probes: what app 36 can say is per language, and an
// answer cached from English is what leaves an Arabic reader in silence.
watch(localeId, () => {
    voicesProbed = false;
    stopSpeaking();
    void probeVoices();
});

// A cast that changed mid-session would leave a half-spoken line in the other
// voice. It only changes between page loads today, so this is belt and braces —
// and it is what makes the window correct if that ever stops being true.
watch(() => cast.value.id, () => { stopSpeaking(); });

// Signing out must not leave the window holding the previous person's results.
watch(() => authStore.user?.id, () => {
    assistantService.reset();
    snapshot.value = emptySnapshot();
    actionContext.value = EMPTY_CONTEXT;
    messages.value = [];
});

onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKey);
    document.removeEventListener('fullscreenchange', onFsChange);
    stopVoiceNote();
    releaseNoteStream();
    if (prefetchTimer) clearTimeout(prefetchTimer);
    noteUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch { /* gone */ } });
    if (document.fullscreenElement === document.documentElement) void document.exitFullscreen?.().catch(() => undefined);
    if (stageTimer) clearTimeout(stageTimer);
    document.documentElement.classList.remove(LOCK_CLASS);
    // Back to the control that opened her - or, if that has gone (a route
    // change while she was open), to whichever assistant button is on screen.
    const back = returnFocus && returnFocus.isConnected
        ? returnFocus
        : document.querySelector<HTMLElement>('.sfs-bot-btn');
    requestAnimationFrame(() => back?.focus?.({ preventScroll: true }));
    endLive();
    stopMic();
    stopSpeaking();
    // `speechSynthesis` belongs to the WINDOW, not to this component: without
    // this she keeps reading over whatever page the reader opens next.
    speech.dispose();
});
</script>

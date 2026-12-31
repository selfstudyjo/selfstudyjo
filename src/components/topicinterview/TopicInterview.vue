<!--
  "Interview on this topic": a button, and a window that opens where the student
  already is -- inside the lesson, the lab, the quiz or the practice exam -- and
  runs a short job-interview-style check on THAT material only.

  The decisions live in src/utils/topicInterview.ts and on app 27 (`_ji_scope`):
  the scope the page hands over, the question count (2-5, chosen by the planner
  from the size of the material), the strict scope in every prompt, and the
  fallbacks. This file runs the conversation and draws it.

  Three things that are easy to undo and should not be:
    * the LANGUAGE is chosen in the window and sent in every request body, so
      the interview can be Arabic on an English page (app 27 reads the body
      before the header) -- the page's own language is only the default;
    * the session is SAVED as it goes (in_progress, then complete), into the same
      collection as the Job Interviews, so the report is in "My Interviews"
      whatever happens to this tab;
    * the window teleports to the full-screen element when there is one
      (`useTeleportTarget`), or in a full-screen lab it would open invisibly.
-->
<template>
  <button
    type="button"
    class="ti-launch"
    :class="{ 'ti-launch--compact': compact }"
    :disabled="disabled"
    :title="disabled ? (disabledReason || '') : $t('A short interview about this topic only, with a report')"
    @click="openWindow"
  >
    <span class="ti-launch__icon" aria-hidden="true">🎙️</span>
    <span>{{ $t('Interview on this topic') }}</span>
  </button>

  <Teleport :to="teleportTarget">
    <div v-if="open" class="ti-layer" @mousedown.self="onScrimDown" @mouseup.self="onScrimUp">
      <div
        ref="dialog"
        class="ti-dialog"
        :class="{ 'is-full': fs.active.value, 'is-room': phase === 'running' || phase === 'finishing' }"
        role="dialog"
        aria-modal="true"
        :aria-label="$t('Interview on this topic')"
        tabindex="-1"
        @keydown.esc.stop.prevent="requestClose"
        @keydown.tab="trapTab"
      >
        <header class="ti-head">
          <div class="ti-head__text">
            <span class="ti-kind">{{ kindLabel }}</span>
            <h2 class="ti-title" :title="scope.title">{{ scope.title }}</h2>
          </div>
          <button type="button" class="ti-icon-btn" :aria-pressed="fs.active.value"
                  :title="fs.active.value ? $t('Exit full screen') : $t('Full screen')"
                  :aria-label="fs.active.value ? $t('Exit full screen') : $t('Full screen')"
                  @click="fs.toggle()">{{ fs.active.value ? '🗗' : '⛶' }}</button>
          <button type="button" class="ti-close" :aria-label="$t('Close')" @click="requestClose">✕</button>
        </header>

        <!-- Not signed in / no AI access: say so here rather than hiding the button,
             so the feature is discoverable and the way in is one click. -->
        <section v-if="!authStore.isAuthenticated" class="ti-body ti-center">
          <p>{{ $t('Sign in to have a short interview on this topic.') }}</p>
          <router-link class="ti-btn ti-btn--primary" :to="{ path: '/login', query: { redirect: $route.fullPath } }" @click="open = false">
            {{ $t('Sign in') }}
          </router-link>
        </section>
        <section v-else-if="!authStore.hasAiAccess" class="ti-body ti-center">
          <p>{{ $t('Topic interviews are part of the AI feature of a subscription.') }}</p>
          <router-link class="ti-btn ti-btn--primary" to="/plans" @click="open = false">{{ $t('See the plans') }}</router-link>
        </section>

        <!-- 1. Setup -->
        <section v-else-if="phase === 'setup'" class="ti-body">
          <p class="ti-lede">
            {{ $t('A short interview of up to five questions about this {v0} only. The number of questions is chosen from the size of the material. Afterwards you get a report with your strengths, what to improve and the correct answers, saved in My Interviews.', { v0: kindLabel }) }}
          </p>

          <fieldset class="ti-langs">
            <legend>{{ $t('Interview language') }}</legend>
            <label v-for="l in LOCALES" :key="l.id" class="ti-lang" :class="{ 'is-on': lang === l.id }">
              <input v-model="lang" type="radio" name="ti-lang" :value="l.id">
              <span class="ti-lang__native" :lang="l.tag" :dir="l.direction">{{ l.nativeName }}</span>
              <span class="ti-lang__en">{{ l.name }}</span>
            </label>
          </fieldset>

          <label class="ti-check">
            <input v-model="speakAloud" type="checkbox">
            <span>{{ $t('Read the questions aloud') }}</span>
          </label>
          <label v-if="micSupported" class="ti-check">
            <input v-model="handsFree" type="checkbox">
            <span>{{ $t('Open the microphone after each question') }}</span>
          </label>

          <div class="ti-actions">
            <button type="button" class="ti-btn ti-btn--primary" @click="start">{{ $t('Start the interview') }}</button>
            <router-link class="ti-btn ti-btn--ghost" to="/job-interview/results" @click="open = false">{{ $t('My Interviews') }}</router-link>
          </div>
        </section>

        <!-- 2. The conversation -->
        <section v-else-if="phase === 'running' || phase === 'finishing'" class="ti-body ti-room">
          <div class="ti-progress" aria-live="polite">
            <span>{{ $t('Question {v0} of {v1}', { v0: Math.min(qIndex + 1, plan.length || 1), v1: plan.length || '…' }) }}</span>
            <span class="ti-meter" aria-hidden="true">
              <span class="ti-meter__fill" :style="{ width: progressPct + '%' }"></span>
            </span>
          </div>

          <!-- The interviewer: a Roblox avatar in an office, whose mouth follows the voice. -->
          <div class="ti-stage">
            <PersonStage :key="interviewer.id" :seats="seats" :speaking="talking ? 'interviewer' : null" :energy="energy"
                         grid-class="ti-stage__grid" tile-class="ti-stage__tile">
              <template #tile>
                <span class="ti-stage__name">{{ interviewer.name }} · {{ $t('Interviewer') }}</span>
                <span v-if="thinking" class="ti-stage__think" aria-hidden="true"><span class="ti-dots"><i></i><i></i><i></i></span></span>
              </template>
            </PersonStage>
            <p v-if="!currentQuestion" class="ti-stage__said" :dir="langDir" :lang="langTag" aria-hidden="true">{{ lastSaid }}</p>
            <button v-if="currentQuestion && speakAloud" type="button" class="ti-btn ti-btn--ghost ti-stage__again" :disabled="talking || recording" @click="sayAgain">{{ $t('Say it again') }}</button>
          <!-- THE QUESTION, whole and always in view: what is asked, what it is about, and what a
               complete answer contains. A question about a query that nobody can see is not a question. -->
          <section v-if="currentQuestion" class="ti-now" :dir="langDir" :lang="langTag" :aria-label="$t('The question')">
            <p class="ti-now__q"><RichText tag="span" marks :mentions="false" :text="currentQuestion" /></p>
            <ShownExample v-if="currentExample" :example="currentExample" />
            <p v-if="currentRequired" class="ti-now__req"><strong>{{ $t('A complete answer:') }}</strong> <RichText tag="span" marks :mentions="false" :text="currentRequired" /></p>
            <p v-for="(c, i) in clarifications" :key="i" class="ti-now__more"><strong>{{ $t('Interviewer') }}:</strong> <RichText tag="span" marks :mentions="false" :text="c.said" /></p>
            <div class="ti-now__bar" :dir="pageDir" :lang="pageTag">
              <button type="button" class="ti-btn ti-btn--ghost" :disabled="thinking || asking" @click="askAbout('')">{{ asking ? $t('Explaining…') : $t('💡 Explain the question') }}</button>
              <button type="button" class="ti-btn ti-btn--ghost" :disabled="thinking || asking || replacementsLeft < 1" @click="replaceQuestion">
                {{ $t('🔄 Another question ({v0} left)', { v0: replacementsLeft }) }}</button>
            </div>
            <form class="ti-now__ask" :dir="pageDir" :lang="pageTag" @submit.prevent="askAbout(askText)">
              <input v-model="askText" type="text" maxlength="300" dir="auto" :disabled="thinking || asking"
                     :placeholder="$t('Ask the interviewer about this question…')" :aria-label="$t('Ask the interviewer about this question…')">
              <button type="submit" class="ti-btn ti-btn--ghost" :disabled="thinking || asking || !askText.trim()">{{ $t('Ask') }}</button>
            </form>
          </section>
          </div>
          <div class="ti-talk">
          <p v-if="voiceNote" class="ti-note">{{ voiceNote }}</p>
          <ol ref="thread" class="ti-thread" :dir="langDir" :lang="langTag">
            <li v-for="(m, i) in messages" :key="i" class="ti-msg" :class="'ti-msg--' + m.who">
              <span class="ti-msg__who">{{ m.who === 'bot' ? $t('Interviewer') : $t('You') }}</span>
              <p class="ti-msg__text"><RichText tag="span" v-if="m.who === 'bot'" marks :mentions="false" :text="m.text" /><template v-else>{{ m.text }}</template></p>
            </li>
            <li v-if="thinking" class="ti-msg ti-msg--bot ti-msg--typing">
              <span class="ti-msg__who">{{ $t('Interviewer') }}</span>
              <p class="ti-msg__text"><span class="ti-dots"><i></i><i></i><i></i></span></p>
            </li>
          </ol>

          <div v-if="phase === 'running'" class="ti-answer">
            <!-- THE LIVE TRANSCRIPT. Each pause in speech is sent to Whisper and
                 lands here as it comes back, in order, so the student watches
                 their answer appear while they speak -- and it is an ordinary
                 field: type to correct it, select a phrase and speak to replace
                 it, or say "sorry" to take back the last word (once per word). -->
            <div class="ti-live" :class="{ 'is-on': recording }" aria-live="polite">
              <span class="ti-live__dot" aria-hidden="true"></span>
              <span v-if="recording">{{ speaking ? $t('Listening — speaking…') : $t('Listening — pause and your words appear') }}</span>
              <span v-else-if="pending">{{ $t('Transcribing…') }}</span>
              <span v-else>{{ $t('Live transcript') }}</span>
              <span v-if="recording" class="ti-level" aria-hidden="true"><span :style="{ width: Math.round(level * 100) + '%' }"></span></span>
              <span v-if="pending" class="ti-pending">{{ $t('{v0} pending', { v0: pending }) }}</span>
            </div>
            <label class="ti-sr" for="ti-answer-box">{{ $t('Your answer') }}</label>
            <textarea
              id="ti-answer-box"
              ref="answerBox"
              :value="answerState.text"
              class="ti-answer__box"
              :class="{ 'is-live': recording }"
              :dir="answerDir"
              :lang="langTag"
              rows="5"
              :placeholder="$t('Type your answer, or record it with the microphone…')"
              :disabled="thinking || !currentQuestion"
              @input="onTyped"
              @keydown.ctrl.enter.prevent="submitAnswer"
              @keydown.meta.enter.prevent="submitAnswer"
            ></textarea>
            <p v-if="caretNote" class="ti-note">{{ $t('Your next words go here:') }} <bdi>{{ caretNote }}</bdi>
              <button type="button" class="ti-link" @click="answerState = resumeAtEnd(answerState)">{{ $t('Back to the end') }}</button></p>
            <div class="ti-answer__bar">
              <button
                v-if="micSupported"
                type="button"
                class="ti-btn ti-btn--ghost"
                :class="{ 'is-recording': recording }"
                :disabled="thinking || !currentQuestion"
                @click="toggleRecording"
              >
                {{ recording ? $t('⏹ Stop recording') : $t('🎤 Record answer') }}
              </button>
              <button type="button" class="ti-btn ti-btn--ghost" :disabled="!canReplaceSelection"
                      :title="$t('Select words in your answer, then press this and speak the replacement')"
                      @mousedown.prevent @click="replaceWithSpeech">{{ $t('🎙 Replace selection') }}</button>
              <button type="button" class="ti-btn ti-btn--ghost" :disabled="improving || !answerState.text.trim() || recording || pending > 0"
                      @click="improve">{{ improving ? $t('Improving…') : $t('✨ Improve my answer') }}</button>
              <span class="ti-spacer"></span>
              <button type="button" class="ti-btn ti-btn--ghost" :disabled="thinking || !currentQuestion" @click="skip">{{ $t('Skip') }}</button>
              <button type="button" class="ti-btn ti-btn--primary" :disabled="thinking || recording || pending > 0 || !answerState.text.trim()" @click="submitAnswer">
                {{ isLast ? $t('Answer and finish') : $t('Answer') }}
              </button>
            </div>
            <label class="ti-check ti-check--small">
              <input v-model="voiceEditing" type="checkbox">
              <span>{{ $t('Say “sorry” to delete the last word (each “sorry” deletes one more)') }}</span>
            </label>
            <p v-if="micError" class="ti-note ti-note--warn">{{ micError }}</p>

            <!-- The improvement tool: grammar corrected, and a stronger version.
                 Nothing is applied until the student chooses. -->
            <div v-if="improvement" class="ti-improve" :dir="langDir" :lang="langTag">
              <div class="ti-improve__block">
                <h4>{{ $t('Corrected (grammar and wording)') }}</h4>
                <p :dir="dirOf(improvement.corrected)">{{ improvement.corrected }}</p>
                <button type="button" class="ti-btn ti-btn--ghost" @click="useImproved(improvement.corrected)">{{ $t('Use the corrected answer') }}</button>
              </div>
              <div v-if="improvement.improved" class="ti-improve__block">
                <h4>{{ $t('Stronger version') }}</h4>
                <p :dir="dirOf(improvement.improved)">{{ improvement.improved }}</p>
                <button type="button" class="ti-btn ti-btn--ghost" @click="useImproved(improvement.improved)">{{ $t('Use the stronger version') }}</button>
              </div>
              <ul v-if="improvement.notes.length" class="ti-improve__notes">
                <li v-for="(n, i) in improvement.notes" :key="i">
                  <s v-if="n.from"><bdi>{{ n.from }}</bdi></s> <span v-if="n.from && n.to">→</span> <strong><bdi>{{ n.to }}</bdi></strong>
                  <span v-if="n.why"> — {{ n.why }}</span>
                </li>
              </ul>
              <button type="button" class="ti-link" @click="improvement = null">{{ $t('Keep my answer') }}</button>
            </div>
            <p v-if="improveError" class="ti-note ti-note--warn">{{ improveError }}</p>
          </div>
          <p v-else class="ti-note">{{ $t('Writing your report…') }}</p>
          </div>
        </section>

        <!-- 3. The report -->
        <section v-else-if="phase === 'report'" class="ti-body ti-report">
          <div class="ti-score">
            <span class="ti-score__value">{{ evaluation?.score ?? '—' }}</span>
            <span class="ti-score__label">{{ $t('Score') }}</span>
          </div>
          <p v-if="evaluation?.recommendation" class="ti-reco" :dir="langDir">{{ evaluation.recommendation }}</p>

          <div class="ti-sections" :dir="langDir" :lang="langTag">
            <div v-if="evaluation?.summary" class="ti-sec"><h3>{{ $t('📝 Overall Summary') }}</h3><p>{{ evaluation.summary }}</p></div>
            <div v-if="evaluation?.strengths" class="ti-sec ti-sec--good"><h3>{{ $t('💪 Strengths') }}</h3><p>{{ evaluation.strengths }}</p></div>
            <div v-if="evaluation?.improvements" class="ti-sec ti-sec--warn"><h3>{{ $t('🎯 To improve') }}</h3><p>{{ evaluation.improvements }}</p></div>
            <div v-if="evaluation?.action_plan?.length" class="ti-sec">
              <h3>{{ $t('✅ What to do next') }}</h3>
              <ol class="ti-plan"><li v-for="(s, i) in evaluation.action_plan" :key="i">{{ s }}</li></ol>
            </div>
          </div>

          <h3 class="ti-qa-head">{{ $t('Questions, your answers and the correct answers') }}</h3>
          <div class="ti-qa" :dir="langDir" :lang="langTag">
            <QaCoaching v-for="(qa, i) in qaPairs" :key="i" :qa="qa" :index="i" />
          </div>

          <p class="ti-note">{{ saveNote }}</p>
          <div class="ti-actions">
            <button type="button" class="ti-btn ti-btn--primary" @click="reset">{{ $t('Interview again') }}</button>
            <router-link class="ti-btn ti-btn--ghost" to="/job-interview/results" @click="close">{{ $t('Open in My Interviews') }}</router-link>
            <button type="button" class="ti-btn ti-btn--ghost" @click="close">{{ $t('Close') }}</button>
          </div>
        </section>

        <section v-else-if="phase === 'error'" class="ti-body ti-center">
          <p>{{ errorText }}</p>
          <button type="button" class="ti-btn ti-btn--primary" @click="reset">{{ $t('Try again') }}</button>
        </section>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import QaCoaching from '@/components/jobinterview/QaCoaching.vue';
import ShownExample from './ShownExample.vue';
import RichText from '@/components/RichText.vue';
import { jobInterviewService, type QAPair, type EvaluationResult, type ShownExample as Shown } from '@/services/jobinterview.service';
import { useAuthStore } from '@/store/auth';
import { useI18n } from '@/i18n/runtime';
import { LOCALES, getLocale } from '@/i18n/locales';
import { fullscreenHost, useFullscreen } from '@/composables/useFullscreen';
import {
  MAX_REPLACEMENTS, applyTopicChunk, asksInterviewer, clampPlan, extractTerms, fallbackQuestion, planScope, scopeFor, sessionTopic, speechTag,
  type TopicScope,
} from '@/utils/topicInterview';
import {
  caretHint, emptyAnswer, replaceSelection, resumeAtEnd, setTypedText, type AnswerState,
} from '@/utils/answerEditing';
import { OrderedResults, transcriptContext } from '@/utils/speechSegmenter';
import { MicCapture } from '@/utils/micCapture';
import { createSpeechAudio } from '@/utils/speechAudio';
import { newsService, type SpeechClip } from '@/services/news.service';
import { platformCaster } from '@/services/platformVoices.service';
import { serverRatio } from '@/utils/platformVoices';
import { shapeRatio } from '@/components/newscast/voiceShaper';
import { pickInterviewer } from '@/cast/actors';
import { spokenEnergy } from '@/stage3d/figures';
import { askedBefore, rememberAsked, sittingNumber } from '@/utils/topicInterview';
/** Its own chunk: a lesson page must not download the people in it until an interview starts. */
const PersonStage = defineAsyncComponent(() => import('@/components/stage3d/PersonStage.vue'));

const props = defineProps<{
  scope: TopicScope;
  disabled?: boolean;
  disabledReason?: string;
  compact?: boolean;
}>();

const { t, localeId } = useI18n();
const authStore = useAuthStore();
/**
 * Where the window is drawn. Frozen at the moment it opens, NOT the live
 * full-screen host: once the window itself goes full screen it IS the host, and
 * a live target would teleport the window into itself.
 */
const teleportTarget = ref<HTMLElement | string>('body');

type Phase = 'setup' | 'running' | 'finishing' | 'report' | 'error';
interface Message { who: 'bot' | 'me'; text: string }

const open = ref(false);
const phase = ref<Phase>('setup');
const lang = ref<string>(localeId.value);
const speakAloud = ref(true);
/** The microphone opens by itself once the question has been said. Off: it asks for a permission. */
const handsFree = ref(false);
/** Another person each time, in the interview room. */
const interviewer = ref(pickInterviewer());
const seats = computed(() => [{ key: 'interviewer', figure: interviewer.value.id, label: interviewer.value.name, office: 'corporate' }]);
const talking = ref(false);
const energy = ref(0);
const lastSaid = ref('');
const plan = ref<string[]>([]);
const qIndex = ref(0);
const currentQuestion = ref('');
/** What the question is about, on the screen for as long as it is being answered. */
const currentExample = ref<Shown | null>(null);
const currentRequired = ref('');
const clarifications = ref<{ asked: string; said: string }[]>([]);
const askText = ref('');
const asking = ref(false);
const replacementsLeft = ref(MAX_REPLACEMENTS);
/** Examples already shown, and questions that were exchanged: neither comes back in this interview. */
let usedExamples: string[] = [];
let exchanged: string[] = [];
const messages = ref<Message[]>([]);
const qaPairs = ref<QAPair[]>([]);
const answerState = ref<AnswerState>(emptyAnswer());
const voiceEditing = ref(true);
const thinking = ref(false);
const evaluation = ref<EvaluationResult | null>(null);
const errorText = ref('');
const saveNote = ref('');

const dialog = ref<HTMLElement | null>(null);
const fs = useFullscreen(dialog);
const thread = ref<HTMLElement | null>(null);
const answerBox = ref<HTMLTextAreaElement | null>(null);
let opener: HTMLElement | null = null;

let sessionId = '';
let sessionSeed = 0;
/** Questions of earlier sittings on this material, and how many there were. */
let avoid: string[] = [];
let attempt = 1;
let startedAt = 0;
let askedAt = 0;
let runToken = 0;
const coachJobs: Promise<void>[] = [];
let saveChain: Promise<unknown> = Promise.resolve();

const KIND_KEYS = { lesson: 'Lesson', lab: 'Lab', quiz: 'Quiz', exam: 'Exam' } as const;
const kindLabel = computed(() => t(KIND_KEYS[props.scope.kind as keyof typeof KIND_KEYS] || "Lesson"));
const langTag = computed(() => getLocale(lang.value).tag);
const langDir = computed(() => getLocale(lang.value).direction);
const pageTag = computed(() => getLocale(localeId.value).tag);
const pageDir = computed(() => getLocale(localeId.value).direction);
const isLast = computed(() => plan.value.length > 0 && qIndex.value >= plan.value.length - 1);
const progressPct = computed(() =>
  plan.value.length ? Math.round((qaPairs.value.length / plan.value.length) * 100) : 0);

/* ---------------- opening and closing ---------------- */

function openWindow(event: MouseEvent) {
  if (props.disabled) return;
  opener = event.currentTarget as HTMLElement;
  if (phase.value !== 'running' && phase.value !== 'finishing') lang.value = localeId.value;
  teleportTarget.value = fullscreenHost.value || 'body';
  open.value = true;
  nextTick(() => dialog.value?.focus());
}

let scrimDown = false;
function onScrimDown() { scrimDown = true; }
function onScrimUp() { if (scrimDown) requestClose(); scrimDown = false; }

function requestClose() {
  if (phase.value === 'running' && qaPairs.value.length) {
    // Nothing is lost -- every answer is already saved -- but leaving halfway is
    // worth one question, because the report is what the student came for.
    if (!window.confirm(t('Leave the interview? Your answers so far are saved in My Interviews as unfinished.'))) return;
  }
  close();
}

function close() {
  if (fs.active.value) void fs.exit();
  stopSpeaking();
  void stopRecording(true);
  if (phase.value === 'running' || phase.value === 'finishing') {
    runToken++;          // abandons anything still in flight
    phase.value = 'setup';
  }
  open.value = false;
  nextTick(() => opener?.focus());
}

function reset() {
  runToken++;
  stopSpeaking();
  void stopRecording(true);
  phase.value = 'setup';
  messages.value = [];
  qaPairs.value = [];
  plan.value = [];
  evaluation.value = null;
  answerState.value = emptyAnswer();
  improvement.value = null;
  clearQuestion();
}
function clearQuestion() { currentQuestion.value = ''; currentExample.value = null; currentRequired.value = ''; clarifications.value = []; askText.value = ''; }

function trapTab(event: KeyboardEvent) {
  const root = dialog.value;
  if (!root) return;
  const items = Array.from(root.querySelectorAll<HTMLElement>(
    'button:not([disabled]), a[href], textarea:not([disabled]), input:not([disabled])'));
  if (!items.length) return;
  const first = items[0];
  if (!first) return;
  const last = items[items.length - 1] || first;
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}

/* ---------------- the conversation ---------------- */

function common(area = '') {
  return {
    scope: scopeFor(props.scope, area),
    language: lang.value,
    interview_type: 'Technical',
    topic: props.scope.title,
    qualifications: '',
    interviewer_name: interviewer.value.name,
  };
}

function userName(): string {
  return authStore.user?.first_name || authStore.user?.username || t('candidate');
}

/** Resolves when the line has been said (or cut short), so the lines come one after the other. */
let line: Promise<void> = Promise.resolve();
function say(text: string): Promise<void> {
  messages.value.push({ who: 'bot', text });
  scrollThread();
  const mine = speakToken;
  line = line.then(() => { if (mine !== speakToken) return; lastSaid.value = text; return speak(text); });
  return line;
}
function sayAgain() { if (currentQuestion.value) { stopSpeaking(); lastSaid.value = currentQuestion.value; void speak(currentQuestion.value); } }

async function start() {
  const token = ++runToken;
  speechAudio.prime();
  phase.value = 'running';
  messages.value = [];
  qaPairs.value = [];
  coachJobs.length = 0;
  evaluation.value = null;
  saveNote.value = '';
  sessionId = (crypto as any).randomUUID ? crypto.randomUUID() : `ti-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  sessionSeed = Math.floor(Math.random() * 1e9);
  replacementsLeft.value = MAX_REPLACEMENTS; usedExamples = []; exchanged = []; clearQuestion();
  // Never the same person twice running, and never the questions of an earlier sitting
  const before = interviewer.value.id;
  for (let i = 0; i < 6 && interviewer.value.id === before; i++) interviewer.value = pickInterviewer();
  avoid = askedBefore(props.scope, lang.value);
  attempt = sittingNumber(props.scope, lang.value);
  lastSaid.value = '';
  startedAt = Date.now();
  thinking.value = true;

  const [areas, intro] = await Promise.all([
    jobInterviewService.planQuestions({ ...common(), scope: planScope(props.scope), count: 'auto', session_seed: sessionSeed, avoid_questions: avoid, attempt }),
    jobInterviewService.callInterviewer({ ...common(), stage: 'intro', user_name: userName() }),
  ]);
  if (token !== runToken) return;
  plan.value = clampPlan(areas, props.scope, lang.value);
  if (intro) void say(intro);
  qIndex.value = 0;
  queueSave('in_progress');
  await ask(token);
}

async function ask(token: number, replacing = '') {
  thinking.value = true;
  const i = qIndex.value;
  const area = plan.value[i] || '';
  const reply = await jobInterviewService.askInterviewer({
    ...common(area),
    can_show: true,
    used_examples: usedExamples,
    ...(replacing ? { replacing } : {}),
    stage: 'question',
    avoid_questions: avoid,
    attempt,
    user_name: userName(),
    // an exchanged question moves on to another KIND of question too
    question_number: i + 1 + exchanged.length,
    focus: area,
    asked_questions: [...qaPairs.value.map(q => q.question), ...exchanged],
    previous_qa: qaPairs.value.slice(-2),
    session_seed: sessionSeed,
  });
  if (token !== runToken) return;
  const question = (reply?.text || '').trim() || fallbackQuestion(props.scope, area, i + attempt, lang.value);
  rememberAsked(props.scope, lang.value, question, i === 0);
  clearQuestion();
  currentQuestion.value = question;
  currentExample.value = reply?.example || null;
  currentRequired.value = reply?.required || '';
  if (reply?.example?.id) usedExamples.push(reply.example.id);
  thinking.value = false;
  askedAt = Date.now();
  // What the interviewer says about the last answer first, then the question: two bubbles,
  // and only the question itself is kept in the report.
  if (reply?.reaction) void say(reply.reaction);
  const said = say(question);
  nextTick(() => answerBox.value?.focus());
  void said.then(() => {
    if (handsFree.value && micSupported && token === runToken && currentQuestion.value === question && !recording.value && !answerState.value.text) void toggleRecording();
  });
}

/** The student asks, the interviewer explains the QUESTION again another way. Never the answer. */
async function askAbout(message: string) {
  const token = runToken, question = currentQuestion.value;
  if (!question || asking.value || thinking.value) return;
  const asked = message.trim();
  askText.value = '';
  asking.value = true;
  stopSpeaking();
  if (asked) messages.value.push({ who: 'me', text: asked });
  const area = plan.value[qIndex.value] || '';
  const said = await jobInterviewService.callInterviewer({
    ...common(area), stage: 'clarify', user_name: userName(), focus: area, question,
    example: currentExample.value, required: currentRequired.value,
    message: asked, clarifications: clarifications.value,
  });
  if (token !== runToken || currentQuestion.value !== question) { asking.value = false; return; }
  asking.value = false;
  const text = (said || '').trim() || t('I cannot explain it right now. Read the question once more, and answer the part you know.');
  clarifications.value.push({ asked: asked || t('Explain the question'), said: text });
  void say(text);
  nextTick(() => answerBox.value?.focus());
}

/** Another question instead of this one: up to three in one interview. */
async function replaceQuestion() {
  if (replacementsLeft.value < 1 || thinking.value || asking.value || !currentQuestion.value) return;
  replacementsLeft.value--;
  const old = currentQuestion.value;
  exchanged.push(old);
  stopSpeaking();
  void stopRecording(true);
  answerState.value = emptyAnswer();
  improvement.value = null;
  messages.value.push({ who: 'me', text: t('Another question, please.') });
  clearQuestion();
  scrollThread();
  await ask(runToken, old);
}

function skip() { void record(''); }
function submitAnswer() {
  const text = answerState.value.text.trim();
  if (!text || thinking.value || recording.value || pending.value) return;
  // "Could you clarify the question?" said or typed as an answer is not an answer
  if (asksInterviewer(text)) { answerState.value = emptyAnswer(); void askAbout(text); return; }
  void record(text);
}

async function record(text: string) {
  const token = runToken;
  stopSpeaking();
  void stopRecording(true);
  const qa: QAPair = {
    question: currentQuestion.value,
    answer: text,
    example: currentExample.value,
    required: currentRequired.value,
    clarifications: clarifications.value.slice(),
    seconds: Math.max(1, Math.round((Date.now() - askedAt) / 1000)),
    coaching_pending: true,
  };
  messages.value.push({ who: 'me', text: text || t('(skipped)') });
  qaPairs.value.push(qa);
  const index = qaPairs.value.length - 1;
  answerState.value = emptyAnswer();
  improvement.value = null;
  improveError.value = '';
  const area = plan.value[qIndex.value] || '';
  clearQuestion();
  scrollThread();

  // Coached now, while the next question is asked -- the report is ready when
  // the interview ends rather than a minute after.
  coachJobs.push(jobInterviewService.coachOne({ ...common(area), qa: { ...qa } }).then(c => {
    if (token !== runToken) return;
    const row = qaPairs.value[index];
    if (!row) return;
    if (c) { row.coaching = c; row.model_answer = c.model_answer; }
    row.coaching_pending = false;
    queueSave('in_progress');
  }));
  queueSave('in_progress');

  if (qIndex.value + 1 < plan.value.length) {
    qIndex.value++;
    await ask(token);
  } else {
    await finish(token);
  }
}

async function finish(token: number) {
  phase.value = 'finishing';
  thinking.value = true;
  const closing = await jobInterviewService.callInterviewer({ ...common(), stage: 'closing', user_name: userName() });
  if (token !== runToken) return;
  if (closing) void say(closing);

  const [result] = await Promise.all([
    jobInterviewService.evaluate({ ...common(), qa_pairs: qaPairs.value }),
    Promise.allSettled(coachJobs),
  ]);
  if (token !== runToken) return;

  // Anything the per-answer coaching missed gets one more try, all at once.
  const missing = qaPairs.value.map((q, i) => ({ q, i })).filter(r => !r.q.coaching?.model_answer);
  if (missing.length) {
    const extra = await jobInterviewService.getModelAnswers({ ...common(), qa_pairs: missing.map(r => r.q) });
    if (token !== runToken) return;
    missing.forEach((r, k) => {
      if (extra[k]) { r.q.coaching = extra[k]; r.q.model_answer = extra[k].model_answer; }
    });
  }
  qaPairs.value.forEach(q => { q.coaching_pending = false; });

  evaluation.value = result;
  thinking.value = false;
  phase.value = 'report';
  try {
    await queueSave('complete');
    saveNote.value = t('This report is saved in My Interviews.');
  } catch {
    saveNote.value = t('The report could not be saved. It is still shown here.');
  }
}

function queueSave(status: 'in_progress' | 'complete'): Promise<unknown> {
  const ev = evaluation.value || ({} as Partial<EvaluationResult>);
  const body = {
    id: sessionId,
    user_id: authStore.user?.id || '',
    username: authStore.user?.username || '',
    user_full_name: `${authStore.user?.first_name || ''} ${authStore.user?.last_name || ''}`.trim(),
    ...common(),
    topic: sessionTopic(kindLabel.value, props.scope.title),
    planned_questions: plan.value.length,
    status,
    duration_seconds: Math.round((Date.now() - startedAt) / 1000),
    qa_pairs: qaPairs.value.map(q => ({ ...q })),
    transcript: messages.value.map(m => `${m.who === 'bot' ? 'Interviewer' : 'Candidate'}: ${m.text}`).join('\n'),
    score: ev.score ?? 0,
    summary: ev.summary || '',
    strengths: ev.strengths || '',
    improvements: ev.improvements || '',
    technical_assessment: ev.technical_assessment || '',
    communication: ev.communication || '',
    recommendation: ev.recommendation || '',
    action_plan: ev.action_plan || [],
    standout_moment: ev.standout_moment || '',
    red_flags: ev.red_flags || '',
    score_breakdown: ev.score_breakdown || {},
  };
  // Chained, never concurrent: every write carries the whole session, so two in
  // flight is a race whose loser wins.
  const next = saveChain.then(() => jobInterviewService.saveSession(body));
  saveChain = next.catch(() => undefined);
  if (status === 'in_progress') next.catch(e => console.warn('[topic interview] save failed', e));
  return next;
}

function scrollThread() {
  nextTick(() => { if (thread.value) thread.value.scrollTop = thread.value.scrollHeight; });
}

/* ---------------- speech out: the Self Study voice ---------------- */

/*
  QUESTIONS ARE READ BY THE SELF STUDY VOICE (app 36's speech service), the
  same engine the Job Interview room and the Newscast use. `speechSynthesis`
  alone was silent in Arabic on most machines -- a stock Windows install has no
  Arabic voice -- so the server voice comes first in every language, levelled
  through `createSpeechAudio` (the raw clip is far too quiet). The device voice
  is only the fallback, with `lang` set and no voice assigned.
*/
const speechAudio = createSpeechAudio();
let speakToken = 0;
let lastClipUrl = '';
const voiceNote = ref('');

let energyTimer: ReturnType<typeof setInterval> | null = null;
let boundary = 0;
/** The mouth: the real loudness of a clip, or one pulse a word where the engine gives no sound to measure. */
function mouth(on: boolean, measured = true) {
  if (energyTimer) { clearInterval(energyTimer); energyTimer = null; }
  talking.value = on; energy.value = 0; boundary = 0;
  if (!on) return;
  energyTimer = setInterval(() => {
    energy.value = measured && speechAudio.capable ? speechAudio.energy()
      : spokenEnergy(boundary ? (performance.now() - boundary) / 1000 : Infinity);
  }, 40);
}
/** Ends the line being said, whoever is waiting for it. */
let endLine: (() => void) | null = null;

function speak(text: string): Promise<void> {
  text = text.replace(/[`*]/g, '');
  if (!speakAloud.value || !text) return Promise.resolve();
  return new Promise<void>(resolve => {
    const mine = speakToken;
    const done = () => { if (endLine !== done) return; endLine = null; mouth(false); stopKeepAlive(); resolve(); };
    endLine = done;
    void (async () => {
      const gender = interviewer.value.gender as 'male' | 'female';
      let clip: SpeechClip | null = null;
      const voice = (await platformCaster().catch(() => null))?.voiceFor('interviewer', gender, 'interview') || null;
      if (endLine !== done || mine !== speakToken) return;
      try {
        clip = await newsService.speech(text, lang.value as any, gender, voice ? voice.rate : 1, '', true);
      } catch { clip = null; }
      if (endLine !== done || mine !== speakToken) { if (clip) URL.revokeObjectURL(clip.url); return; }
      if (!clip) { speakOnDevice(text, done); return; }
      voiceNote.value = '';
      lastClipUrl = clip.url;
      // a replica with one voice answers with a woman's: brought down for a man
      const ratio = serverRatio(clip.gender && clip.gender !== gender ? shapeRatio(clip.gender, gender) : 1, voice);
      let sounded = false;
      try { await speechAudio.play(clip.url, ratio, () => { sounded = true; if (endLine === done) mouth(true); }); } catch { /* the text is on screen */ }
      if (lastClipUrl === clip.url) { URL.revokeObjectURL(clip.url); lastClipUrl = ''; }
      if (!sounded && endLine === done && mine === speakToken) { speakOnDevice(text, done); return; }
      done();
    })();
  });
}

let keepAlive: ReturnType<typeof setInterval> | null = null;
function speakOnDevice(text: string, done: () => void) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    voiceNote.value = t('The voice is unavailable right now — the question is shown on screen.');
    done();
    return;
  }
  const u = new SpeechSynthesisUtterance(text);
  // `lang` only, never an assigned voice: an explicit voice overrides `lang`,
  // and a wrong-language voice reads Arabic as noise.
  u.lang = speechTag(lang.value);
  let began = false;
  u.onstart = () => { began = true; if (endLine === done) mouth(true, false); };
  u.onboundary = () => { boundary = performance.now(); };
  u.onend = done;
  u.onerror = done;
  window.speechSynthesis.speak(u);
  // an engine that never starts, or never says it has ended, must not hold the interview
  setTimeout(() => {
    if (endLine !== done || began) return;
    voiceNote.value = t('The voice is unavailable right now — the question is shown on screen.');
    window.speechSynthesis.cancel(); done();
  }, 6000);
  setTimeout(() => { if (endLine === done) { window.speechSynthesis.cancel(); done(); } }, 8000 + text.length * 130);
  keepAlive = setInterval(() => { window.speechSynthesis.pause(); window.speechSynthesis.resume(); }, 9000);
}
function stopKeepAlive() { if (keepAlive) { clearInterval(keepAlive); keepAlive = null; } }
function stopSpeaking(bump = true) {
  if (bump) speakToken++;
  stopKeepAlive();
  endLine?.();
  mouth(false);
  speechAudio.stop();
  if (lastClipUrl) { URL.revokeObjectURL(lastClipUrl); lastClipUrl = ''; }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

/* ---------------- the answer field ---------------- */

const answerDir = computed(() => dirOf(answerState.value.text) || langDir.value);
const caretNote = computed(() => caretHint(answerState.value));
const selection = ref<[number, number] | null>(null);
const canReplaceSelection = computed(() =>
  !!selection.value && selection.value[1] > selection.value[0] && !thinking.value && !!currentQuestion.value);

/** The direction a piece of text reads in, from its first strong letter. */
function dirOf(text: string): 'rtl' | 'ltr' | '' {
  const m = String(text || '').match(/[A-Za-z\u0590-\u08FF]/);
  if (!m) return '';
  return /[\u0590-\u08FF]/.test(m[0]) ? 'rtl' : 'ltr';
}

function onTyped(event: Event) {
  answerState.value = setTypedText(answerState.value, (event.target as HTMLTextAreaElement).value);
}

function trackSelection() {
  const box = answerBox.value;
  if (!box || document.activeElement !== box) return;
  selection.value = box.selectionEnd > box.selectionStart ? [box.selectionStart, box.selectionEnd] : null;
}

/** Select a phrase, press, speak: the phrase is removed and the words land in its place. */
function replaceWithSpeech() {
  if (!selection.value) return;
  const [start, end] = selection.value;
  answerState.value = replaceSelection(answerState.value, start, end);
  selection.value = null;
  if (!recording.value) void toggleRecording();
}

/* ---------------- speech in: the live transcript ---------------- */

/*
  The microphone goes through `MicCapture` -- the Job Interview room's own,
  proven pipeline (filtered, levelled, cut at each pause by SpeechSegmenter,
  ONE complete recording per phrase). Each phrase is transcribed while the
  student keeps talking and applied in the order it was spoken.

  The first version of this window ran its own recorder loop and restarted the
  recorder at each pause before the old one had flushed: the last chunk of every
  phrase landed in the NEXT phrase's buffer and the "had speech" flag was reset
  before it was read, so every phrase was thrown away and the transcript stayed
  empty until Stop. That is why there was no live transcript.
*/
const micSupported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
  && typeof window !== 'undefined' && 'MediaRecorder' in window;
const recording = ref(false);
const speaking = ref(false);
const level = ref(0);
const pending = ref(0);
const micError = ref('');

let stream: MediaStream | null = null;
let capture: MicCapture | null = null;
let ordered: OrderedResults | null = null;
let discardTail = false;
const terms = computed(() => extractTerms(props.scope.material || '').join(', '));

async function toggleRecording() {
  if (recording.value) { await stopRecording(false); return; }
  micError.value = '';
  stopSpeaking();
  speechAudio.prime();
  try {
    if (!stream) stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    ordered = ordered || new OrderedResults(text => {
      answerState.value = applyTopicChunk(answerState.value, text, voiceEditing.value);
      nextTick(() => { const box = answerBox.value; if (box) box.scrollTop = box.scrollHeight; });
    });
    discardTail = false;
    capture = new MicCapture(stream, {
      onSegment: segment => { if (!discardTail) void transcribeSegment(segment.blob); },
      onLevel: (value, isSpeaking) => { level.value = value; speaking.value = isSpeaking; },
    });
    await capture.start();
    recording.value = true;
  } catch {
    micError.value = t('The microphone could not be opened. You can type your answer instead.');
    await stopRecording(true);
  }
}

async function stopRecording(discard: boolean) {
  recording.value = false;
  speaking.value = false;
  level.value = 0;
  discardTail = discard;
  const c = capture;
  capture = null;
  if (c) {
    try { await c.pause(); } catch { /* already stopped */ }
    c.dispose();
  }
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
}

async function transcribeSegment(blob: Blob) {
  if (blob.size < 1000 || !ordered) return;
  const results = ordered;
  const seq = results.issue();
  pending.value = results.pending;
  let text = '';
  try {
    const baseUrl = await jobInterviewService.resolveBaseUrl();
    if (!baseUrl) throw new Error('unreachable');
    const form = new FormData();
    form.append('audio', blob, 'audio.webm');
    form.append('language', lang.value);
    form.append('question', currentQuestion.value || '');
    form.append('context', transcriptContext(answerState.value.text));
    // English terms of the topic, so Whisper keeps "Terraform" in Latin inside
    // an Arabic sentence; and, for Arabic and Chinese, a guarded pass on app 27
    // that turns any transliterated term back into its English spelling.
    form.append('terms', terms.value);
    form.append('normalise_terms', lang.value === 'ar' || lang.value === 'zh' ? '1' : '0');
    const response = await fetch(`${baseUrl}/api/jobinterview/transcribe`, {
      method: 'POST',
      headers: { Authorization: `Token ${import.meta.env.VITE_AUTH_TOKEN}`, 'X-SFS-Language': lang.value },
      body: form,
    });
    if (!response.ok) throw new Error(String(response.status));
    text = String((await response.json()).text || '').trim();
    micError.value = '';
  } catch {
    micError.value = t('Your recording could not be transcribed. You can type your answer instead.');
  } finally {
    // Resolved even when empty, or one failed phrase would hold every later one.
    results.resolve(seq, text);
    pending.value = results.pending;
  }
}

/* ---------------- improve my answer ---------------- */

interface Improvement { corrected: string; improved: string; notes: { from: string; to: string; why: string }[] }
const improvement = ref<Improvement | null>(null);
const improving = ref(false);
const improveError = ref('');

async function improve() {
  const text = answerState.value.text.trim();
  if (!text) return;
  improving.value = true;
  improveError.value = '';
  const result = await jobInterviewService.improveAnswer({
    question: currentQuestion.value, answer: text, scope: scopeFor(props.scope, currentQuestion.value), language: lang.value,
  });
  improving.value = false;
  if (!result || !result.corrected) {
    improveError.value = t('The improvement tool is not available right now. Your answer is unchanged.');
    return;
  }
  improvement.value = { corrected: result.corrected, improved: result.improved || '', notes: result.notes || [] };
}

function useImproved(text: string) {
  answerState.value = setTypedText(emptyAnswer(), text);
  improvement.value = null;
  nextTick(() => answerBox.value?.focus());
}

if (typeof document !== 'undefined') document.addEventListener('selectionchange', trackSelection);

watch(open, value => { document.documentElement.classList.toggle('ti-lock', value); });
onBeforeUnmount(() => {
  speechAudio.dispose();
  if (typeof document !== 'undefined') document.removeEventListener('selectionchange', trackSelection);
  runToken++;
  stopSpeaking();
  void stopRecording(true);
  document.documentElement.classList.remove('ti-lock');
});
</script>

<style src="@/assets/css/job-interview.css"></style>
<style>
html.ti-lock { overflow: hidden; }
</style>
<style scoped>
.ti-now { border: 1px solid rgb(var(--sfs-accent-rgb, 102 126 234) / 0.45); border-radius: 12px; padding: 0.8rem 1rem;
  background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.08); display: grid; gap: 0.35rem; }
.ti-now p { margin: 0; }
.ti-now__q { font-size: 1.08rem; font-weight: 600; line-height: 1.5; }
.ti-now__req { font-size: 0.93rem; }
.ti-now__more { font-size: 0.95rem; padding: 0.5rem 0.7rem; border-radius: 8px; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08); }
.ti-now__bar { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.3rem; }
.ti-now__ask { display: flex; gap: 0.5rem; }
.ti-now__ask input { flex: 1; min-width: 0; padding: 0.5rem 0.75rem; border-radius: 9px; font: inherit; font-size: max(0.95rem, 16px);
  border: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.35); background: rgb(var(--sfs-sink-rgb, 0 0 0) / 0.2); color: inherit; }
.ti-launch {
  display: inline-flex; align-items: center; gap: 0.45rem;
  padding: 0.5rem 0.9rem; min-height: max(2.5rem, 40px);
  border-radius: 999px; border: 1px solid rgb(var(--sfs-accent-rgb, 102 126 234) / 0.45);
  background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.14);
  color: var(--sfs-accent-text, #c7d2fe);
  font: inherit; font-weight: 600; font-size: 0.9rem; cursor: pointer;
  white-space: nowrap;
}
.ti-launch:hover:not(:disabled) { background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.24); }
.ti-launch:focus-visible { outline: 2px solid var(--sfs-focus, #a5b4fc); outline-offset: 2px; }
.ti-launch:disabled { opacity: 0.55; cursor: not-allowed; }
.ti-launch--compact { padding: 0.3rem 0.7rem; min-height: 0; font-size: 0.8rem; }

.ti-layer {
  position: fixed; inset: 0; z-index: 10020;
  display: flex; align-items: center; justify-content: center;
  padding: max(0.75rem, env(safe-area-inset-top)) 0.75rem max(0.75rem, env(safe-area-inset-bottom));
  background: var(--sfs-overlay, rgba(8, 10, 24, 0.62));
}
.ti-dialog {
  width: min(46rem, 100%); max-height: min(92dvh, 52rem);
  display: flex; flex-direction: column; overflow: hidden;
  background: var(--sfs-surface, #161a2e); color: var(--sfs-text, #e5e7eb);
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14);
  border-radius: 1rem; box-shadow: 0 1.5rem 3rem rgb(0 0 0 / 0.35);
  outline: none;
}
.ti-head {
  display: flex; align-items: flex-start; gap: 0.75rem;
  padding: 1rem 1.1rem 0.8rem;
  border-bottom: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.1);
}
.ti-head__text { flex: 1; min-width: 0; }
.ti-kind { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--sfs-text-muted, #9ca3af); }
.ti-title { margin: 0.15rem 0 0; font-size: 1.15rem; line-height: 1.3; overflow-wrap: anywhere; unicode-bidi: plaintext; }
.ti-icon-btn {
  flex: none; width: 2.25rem; height: 2.25rem; border-radius: 50%;
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.16); background: transparent;
  color: var(--sfs-text, #e5e7eb); font: inherit; cursor: pointer;
}
.ti-icon-btn:focus-visible, .ti-close:focus-visible { outline: 2px solid var(--sfs-focus, #a5b4fc); outline-offset: 2px; }
.ti-dialog.is-full, .ti-dialog:fullscreen {
  width: 100vw; max-width: none; height: 100dvh; max-height: none; border-radius: 0;
}
.ti-dialog.is-full { position: fixed; inset: 0; z-index: 2147483000; }
.ti-dialog.is-full .ti-thread, .ti-dialog:fullscreen .ti-thread { max-height: 45dvh; }
.ti-close {
  flex: none; width: 2.25rem; height: 2.25rem; border-radius: 50%;
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.16); background: transparent;
  color: var(--sfs-text, #e5e7eb); font: inherit; cursor: pointer;
}
.ti-body { padding: 1rem 1.1rem 1.1rem; overflow-y: auto; min-height: 0; flex: 1; }
.ti-center { display: flex; flex-direction: column; align-items: center; gap: 0.9rem; text-align: center; padding-block: 2rem; }
.ti-lede { margin: 0 0 1rem; color: var(--sfs-text-muted, #9ca3af); line-height: 1.55; }

.ti-langs { border: 0; padding: 0; margin: 0 0 1rem; display: grid; gap: 0.5rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr)); }
.ti-langs legend { font-weight: 600; margin-bottom: 0.5rem; padding: 0; }
.ti-lang {
  display: flex; flex-direction: column; gap: 0.1rem; padding: 0.65rem 0.8rem; cursor: pointer;
  border-radius: 0.7rem; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.16);
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.04);
}
.ti-lang.is-on { border-color: var(--sfs-accent, #667eea); background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.16); }
.ti-lang input { position: absolute; opacity: 0; pointer-events: none; }
.ti-lang:focus-within { outline: 2px solid var(--sfs-focus, #a5b4fc); outline-offset: 2px; }
.ti-lang__native { font-weight: 700; font-size: 1.05rem; }
.ti-lang__en { font-size: 0.8rem; color: var(--sfs-text-muted, #9ca3af); }
.ti-check { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 1rem; cursor: pointer; }

.ti-actions { display: flex; flex-wrap: wrap; gap: 0.6rem; }
.ti-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem;
  min-height: max(2.5rem, 40px); padding: 0.5rem 1rem; border-radius: 0.6rem;
  font: inherit; font-weight: 600; cursor: pointer; text-decoration: none;
  border: 1px solid transparent;
}
.ti-btn--primary { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); }
.ti-btn--ghost { background: transparent; color: var(--sfs-text, #e5e7eb); border-color: rgb(var(--sfs-line-rgb, 255 255 255) / 0.2); }
.ti-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.ti-btn.is-recording { border-color: var(--sfs-danger, #f87171); color: var(--sfs-danger-text, #fca5a5); }
.ti-btn:focus-visible { outline: 2px solid var(--sfs-focus, #a5b4fc); outline-offset: 2px; }

.ti-room { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.75rem; align-content: start; }
.ti-room > .ti-progress { grid-column: 1 / -1; }
.ti-talk { display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; }
.ti-stage { display: flex; flex-direction: column; gap: 0.5rem; min-width: 0; }
.ti-stage :deep(.ti-stage__grid) { display: grid; }
.ti-stage :deep(.ti-stage__tile) { aspect-ratio: 16 / 10; border-radius: 0.9rem; overflow: hidden; border: 2px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.16); transition: border-color 0.2s; }
.ti-stage:has(.ti-now) :deep(.ti-stage__tile) { aspect-ratio: auto; height: clamp(8.5rem, 24dvh, 13rem); }
.ti-stage :deep(.s3d__canvas) { border-radius: 0.9rem; }
.ti-stage :deep(.ti-stage__tile.speaking) { border-color: var(--sfs-accent, #667eea); }
.ti-stage__name { position: absolute; inset-inline-start: 0.5rem; bottom: 0.5rem; padding: 0.2rem 0.6rem; border-radius: 999px; font-size: 0.78rem; font-weight: 700; background: var(--sfs-overlay, rgba(8, 10, 24, 0.7)); color: var(--sfs-on-overlay, #fff); }
.ti-stage__think { position: absolute; inset-inline-end: 0.5rem; bottom: 0.5rem; padding: 0.35rem 0.6rem; border-radius: 999px; background: var(--sfs-overlay, rgba(8, 10, 24, 0.7)); color: var(--sfs-on-overlay, #fff); }
.ti-stage__said { margin: 0; min-height: 1.5em; line-height: 1.5; font-weight: 600; unicode-bidi: plaintext; overflow-wrap: anywhere; }
.ti-stage__again { align-self: flex-start; }
.ti-dialog.is-room { width: min(66rem, 100%); }
/* side by side: the person on one side, the talk on the other */
@media (min-width: 900px) {
  .ti-room { grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); column-gap: 1.1rem; }
  .ti-stage { position: sticky; top: 0; align-self: start; }
}
.ti-progress { display: flex; align-items: center; gap: 0.75rem; font-size: 0.85rem; color: var(--sfs-text-muted, #9ca3af); }
.ti-meter { flex: 1; height: 0.4rem; border-radius: 999px; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.1); overflow: hidden; }
.ti-meter__fill { display: block; height: 100%; background: var(--sfs-accent, #667eea); transition: width 0.3s; }
.ti-thread { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.6rem; overflow-y: auto; min-height: 8rem; max-height: 40dvh; }
.ti-msg { max-width: 88%; padding: 0.6rem 0.8rem; border-radius: 0.8rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); }
.ti-msg--me { align-self: flex-end; background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.18); }
.ti-msg__who { display: block; font-size: 0.72rem; font-weight: 700; color: var(--sfs-text-muted, #9ca3af); margin-bottom: 0.2rem; }
.ti-msg__text { margin: 0; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; unicode-bidi: plaintext; }
.ti-dots { display: inline-flex; gap: 0.25rem; }
.ti-dots i { width: 0.4rem; height: 0.4rem; border-radius: 50%; background: currentColor; opacity: 0.4; animation: ti-blink 1.2s infinite; }
.ti-dots i:nth-child(2) { animation-delay: 0.2s; }
.ti-dots i:nth-child(3) { animation-delay: 0.4s; }
@keyframes ti-blink { 0%, 100% { opacity: 0.25; } 50% { opacity: 0.9; } }
@media (prefers-reduced-motion: reduce) { .ti-dots i { animation: none; } }

.ti-answer { display: flex; flex-direction: column; gap: 0.5rem; }
.ti-answer__box {
  width: 100%; box-sizing: border-box; resize: vertical; min-height: 5.5rem;
  padding: 0.65rem 0.75rem; border-radius: 0.6rem; font: inherit; font-size: max(1rem, 16px);
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.05); color: var(--sfs-text, #e5e7eb);
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.18);
  unicode-bidi: plaintext;
}
.ti-answer__box.is-live { border-color: var(--sfs-accent, #667eea); }
.ti-live { display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; color: var(--sfs-text-muted, #9ca3af); }
.ti-live__dot { width: 0.6rem; height: 0.6rem; border-radius: 50%; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.25); flex: none; }
.ti-live.is-on .ti-live__dot { background: var(--sfs-danger, #f87171); }
.ti-level { flex: 0 1 6rem; height: 0.35rem; border-radius: 999px; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.1); overflow: hidden; }
.ti-level span { display: block; height: 100%; background: var(--sfs-accent, #667eea); }
.ti-pending { margin-inline-start: auto; }
.ti-check--small { font-size: 0.85rem; margin: 0; color: var(--sfs-text-muted, #9ca3af); }
.ti-link { background: none; border: 0; padding: 0 0.25rem; color: var(--sfs-accent-text, #c7d2fe); font: inherit; text-decoration: underline; cursor: pointer; }
.ti-improve { display: grid; gap: 0.6rem; padding: 0.75rem; border-radius: 0.7rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.05); border: 1px solid rgb(var(--sfs-accent-rgb, 102 126 234) / 0.3); }
.ti-improve__block h4 { margin: 0 0 0.25rem; font-size: 0.9rem; }
.ti-improve__block p { margin: 0 0 0.4rem; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.ti-improve__notes { margin: 0; padding-inline-start: 1.1rem; font-size: 0.88rem; line-height: 1.5; }
@media (prefers-reduced-motion: no-preference) { .ti-live.is-on .ti-live__dot { animation: ti-blink 1.2s infinite; } }
.ti-answer__bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.ti-spacer { flex: 1; }
.ti-note { margin: 0.5rem 0 0; font-size: 0.85rem; color: var(--sfs-text-muted, #9ca3af); }
.ti-note--warn { color: var(--sfs-warning-text, #fcd34d); }
.ti-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

.ti-score { display: flex; align-items: baseline; gap: 0.5rem; margin-bottom: 0.4rem; }
.ti-score__value { font-size: 2.4rem; font-weight: 800; color: var(--sfs-accent-text, #c7d2fe); direction: ltr; }
.ti-score__label { color: var(--sfs-text-muted, #9ca3af); }
.ti-reco { margin: 0 0 0.8rem; font-weight: 600; unicode-bidi: plaintext; }
.ti-sections { display: grid; gap: 0.7rem; margin-bottom: 1rem; }
.ti-sec { padding: 0.7rem 0.85rem; border-radius: 0.7rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.05); }
.ti-sec h3 { margin: 0 0 0.3rem; font-size: 0.95rem; }
.ti-sec p { margin: 0; line-height: 1.55; unicode-bidi: plaintext; }
.ti-sec--good { border-inline-start: 3px solid var(--sfs-success, #34d399); }
.ti-sec--warn { border-inline-start: 3px solid var(--sfs-warning, #fbbf24); }
.ti-plan { margin: 0; padding-inline-start: 1.2rem; line-height: 1.55; }
.ti-qa-head { font-size: 1rem; margin: 0.5rem 0; }
.ti-qa { display: grid; gap: 0.6rem; margin-bottom: 0.8rem; }

@media (max-width: 640px) {
  .ti-layer { padding: 0; align-items: stretch; }
  .ti-dialog { max-height: 100dvh; border-radius: 0; width: 100%; }
  .ti-thread { max-height: 34dvh; min-height: 4rem; }
  .ti-stage:not(:has(.ti-now)) { width: min(100%, 22rem); margin-inline: auto; }
  .ti-stage__said { display: none; }
}
</style>

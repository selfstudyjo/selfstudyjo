<template>
  <div class="sla">
    <!-- ───────────── loading / errors ───────────── -->
    <div v-if="phase === 'loading'" class="sla__center">
      <div class="sl-spinner"></div>
      <p>{{ $t('Preparing the assessment...') }}</p>
    </div>
    <div v-else-if="phase === 'error'" class="sla__center">
      <h2>{{ $t('The assessment could not be opened') }}</h2>
      <p class="sla__muted">{{ error }}</p>
      <div class="sla__row">
        <button type="button" class="sl-btn sl-btn--primary" @click="load">{{ $t('Try Again') }}</button>
        <router-link :to="`/lab/${baseId}`" class="sl-btn sl-btn--ghost">{{ $t('Back to the lab') }}</router-link>
      </div>
    </div>

    <!-- ───────────── intro: the scenario and the rules, before anything starts ───────────── -->
    <section v-else-if="phase === 'intro' && info" class="sla__intro">
      <nav class="sl-crumbs" aria-label="Breadcrumb">
        <router-link to="/labs">{{ $t('Labs') }}</router-link><span aria-hidden="true">/</span>
        <router-link :to="`/lab/${baseId}`">{{ $t('Back to the lab') }}</router-link>
      </nav>
      <p class="sla__kicker"><ClipboardCheck class="sl-i" aria-hidden="true" /> {{ $t('Practical assessment') }}</p>
      <h1 class="sla__title" dir="auto">{{ info.title }}</h1>
      <div class="sla__introgrid">
        <article class="sla__card">
          <h2>{{ $t('Scenario') }}</h2>
          <p v-for="(para, i) in scenarioParas" :key="i" class="sla__para" dir="auto">{{ para }}</p>
          <ShownExample v-for="(block, i) in information" :key="'info' + i" :example="block" />
        </article>
        <aside class="sla__card">
          <h2>{{ $t('Questions') }} <span class="sla__muted">· {{ info.total_points }} {{ $t('points') }}</span></h2>
          <ol class="sla__qlist">
            <li v-for="q in info.questions" :key="q.id">
              <span dir="auto">{{ q.title }}<small v-if="q.requirement" class="sla__req">{{ q.requirement }}</small></span>
              <span class="sla__pts">{{ q.points }}</span>
            </li>
          </ol>
          <h2>{{ $t('Rules') }}</h2>
          <ul class="sla__rules">
            <li>{{ $t('AI assistants are not allowed. There is no tutor, no brief and no hints.') }}</li>
            <li>{{ $t('Work it out from the scenario and use the tools provided.') }}</li>
            <li>{{ $t('Leaving this window is recorded with your submission.') }}</li>
            <li>{{ $t('An AI examiner grades your environment and written answers, then writes a report.') }}</li>
          </ul>
          <p class="sla__muted">{{ $t('Suggested time: {v0} minutes', { v0: info.minutes }) }}</p>
          <div v-if="attempts.length" class="sla__prev">
            <strong>{{ $t('Previous attempts') }}</strong>
            <button v-for="a in attempts.slice().reverse()" :key="a.id" type="button" class="sla__prevrow"
                    @click="showAttempt(a)">
              <span>{{ d(a.submitted_at) }}</span>
              <span class="sla__pill" :class="a.result?.passed ? 'is-good' : 'is-bad'">
                {{ Math.round(a.result?.percent || 0) }}% · {{ a.result?.grade }}
              </span>
            </button>
          </div>
          <button type="button" class="sl-btn sl-btn--primary sla__start" :disabled="starting" @click="start">
            <PlayCircle class="sl-i" /> {{ starting ? $t('Preparing the environment...') : $t('Start the assessment') }}
          </button>
        </aside>
      </div>
    </section>

    <!-- ───────────── working: tools only, the questions beside them ───────────── -->
    <section v-else-if="phase === 'working' && info" class="sla__work">
      <header class="sla__bar">
        <div class="sla__bartitle">
          <ClipboardCheck class="sl-i" aria-hidden="true" />
          <strong dir="auto">{{ info.title }}</strong>
        </div>
        <span class="sla__clock" :class="{ 'is-over': elapsedMin > info.minutes }" aria-live="off">
          <Timer class="sl-i" aria-hidden="true" /> {{ clock }} / {{ info.minutes }}:00
        </span>
        <span v-if="leftCount" class="sla__pill is-bad" :title="$t('Times you left this window')">
          {{ $t('Left the window: {v0}', { v0: leftCount }) }}
        </span>
        <!-- The scenario, the facts and every question, whole, at any moment of the assessment. -->
        <button type="button" class="sl-btn sl-btn--primary sl-btn--sm" aria-haspopup="dialog" @click="scenarioOpen = true">
          <FileText class="sl-i" aria-hidden="true" /> {{ $t('Scenario and questions') }}
        </button>
        <StudyHelp ref="help" :page="sheetPage" :lab-id="baseId" :definitions="false" />
        <button type="button" class="sl-btn sl-btn--ghost sl-btn--sm" @click="panelOpen = !panelOpen"
                :aria-expanded="panelOpen">
          <ListChecks class="sl-i" /> {{ panelOpen ? $t('Hide questions') : $t('Show questions') }}
        </button>
        <button type="button" class="sl-btn sl-btn--ghost sl-btn--sm sla__submit" @click="confirmOpen = true">
          <Send class="sl-i" /> {{ $t('Submit') }}
        </button>
      </header>
      <div class="sla__split" :class="{ 'is-closed': !panelOpen }">
        <aside v-show="panelOpen" class="sla__panel">
          <details class="sla__scen" open>
            <summary>{{ $t('Scenario') }}</summary>
            <p v-for="(para, i) in scenarioParas" :key="i" class="sla__para" dir="auto">{{ para }}</p>
          </details>
          <div v-for="q in info.questions" :key="q.id" class="sla__q">
            <div class="sla__qhead">
              <span class="sla__qnum">Q{{ q.number }}</span>
              <span class="sla__pts">{{ q.points }} {{ $t('points') }}</span>
            </div>
            <p class="sla__qtitle" dir="auto">{{ q.title }}</p>
            <p v-if="q.requirement" class="sla__req" dir="auto">{{ q.requirement }}</p>
            <button v-if="q.cheatsheet" type="button" class="sla__sheet" @click="help?.openSheet(q.cheatsheet)">
              {{ $t('A cheat sheet is allowed for this question. Open it') }}
            </button>
            <label class="sla__lbl" :for="`ans-${q.id}`">
              {{ q.kind === 'answer' ? $t('Your answer (the value)') : q.kind === 'written' ? $t('Your answer') : $t('What you did and why (optional, graded)') }}
            </label>
            <input v-if="q.kind === 'answer'" :id="`ans-${q.id}`" v-model="answers[q.id]" class="sla__input" dir="auto" maxlength="80" />
            <textarea v-else :id="`ans-${q.id}`" v-model="answers[q.id]" class="sla__input" dir="auto" rows="3" maxlength="4000" />
          </div>
        </aside>
        <div class="sla__bench">
          <LabWorkspace :lab-id="assessId" assessment />
        </div>
      </div>
    </section>

    <!-- ───────────── grading ───────────── -->
    <div v-else-if="phase === 'grading'" class="sla__center">
      <div class="sl-spinner"></div>
      <p>{{ gradingStep }}</p>
      <p class="sla__muted">{{ $t('This can take a minute. Please keep this page open.') }}</p>
    </div>

    <!-- ───────────── the report ───────────── -->
    <section v-else-if="phase === 'report' && result" class="sla__report">
      <nav class="sl-crumbs" aria-label="Breadcrumb">
        <router-link to="/labs">{{ $t('Labs') }}</router-link><span aria-hidden="true">/</span>
        <router-link :to="`/lab/${baseId}`">{{ $t('Back to the lab') }}</router-link>
      </nav>
      <h1 class="sla__title" dir="auto">{{ info?.title }}</h1>
      <div class="sla__scorecard">
        <div class="sla__ring" :style="{ '--p': `${Math.round(result.percent)}` }" role="img"
             :aria-label="$t('Score {v0} percent', { v0: Math.round(result.percent) })">
          <span>{{ Math.round(result.percent) }}%</span>
        </div>
        <div>
          <p class="sla__big">{{ result.score }} / {{ result.possible }} · {{ $t('Grade') }} {{ result.grade }}</p>
          <p class="sla__pill" :class="result.passed ? 'is-good' : 'is-bad'">
            {{ result.passed ? $t('Passed') : $t('Not passed yet') }}
          </p>
          <p class="sla__muted">
            {{ result.graded_by === 'automatic' ? $t('Graded automatically from the environment; the AI examiner was not available.') : $t('Graded by the AI examiner and bounded by the environment checks.') }}
          </p>
          <p v-if="aiError" class="sla__muted">{{ aiError }}</p>
        </div>
      </div>
      <article v-if="result.summary" class="sla__card">
        <h2>{{ $t('Report') }}</h2>
        <p class="sla__para" dir="auto">{{ result.summary }}</p>
        <div class="sla__twocol">
          <div v-if="result.strengths.length">
            <h3>{{ $t('Strengths') }}</h3>
            <ul><li v-for="(s, i) in result.strengths" :key="i" dir="auto">{{ s }}</li></ul>
          </div>
          <div v-if="result.improvements.length">
            <h3>{{ $t('What to improve') }}</h3>
            <ul><li v-for="(s, i) in result.improvements" :key="i" dir="auto">{{ s }}</li></ul>
          </div>
        </div>
      </article>
      <article v-for="q in result.questions" :key="q.id" class="sla__card sla__qres">
        <div class="sla__qhead">
          <span class="sla__qnum">Q{{ q.number }}</span>
          <span class="sla__pill" :class="q.check_status === 'passed' ? 'is-good' : 'is-bad'">
            {{ q.check_status === 'passed' ? $t('Requirement met') : $t('Requirement not met') }}
          </span>
          <span class="sla__pts">{{ q.score }} / {{ q.points }}</span>
        </div>
        <p class="sla__qtitle" dir="auto">{{ q.title }}</p>
        <div class="sla__meter"><span :style="{ width: `${Math.round(100 * q.score / (q.points || 1))}%` }" /></div>
        <p v-if="q.feedback" class="sla__para" dir="auto">{{ q.feedback }}</p>
        <details v-if="q.model_answer"><summary>{{ $t('Model answer') }}</summary>
          <p class="sla__para" dir="auto">{{ q.model_answer }}</p></details>
      </article>
      <div class="sla__row">
        <button type="button" class="sl-btn sl-btn--primary" @click="phase = 'intro'">
          <RotateCcw class="sl-i" /> {{ $t('Take it again') }}
        </button>
        <router-link :to="`/lab/${baseId}`" class="sl-btn sl-btn--ghost">{{ $t('Back to the lab') }}</router-link>
      </div>
    </section>

    <!-- ───────────── the scenario again, over the work ───────────── -->
    <Teleport :to="teleportTo">
      <div v-if="scenarioOpen && info" class="sla__overlay" role="presentation" @click.self="scenarioOpen = false">
        <div ref="scenarioBox" class="sla__reader" role="dialog" aria-modal="true" :aria-label="$t('Scenario and questions')" tabindex="-1"
             @keydown.esc="scenarioOpen = false">
          <header class="sla__readerhead">
            <h2 dir="auto">{{ info.title }}</h2>
            <button type="button" class="sl-btn sl-btn--primary sl-btn--sm" @click="scenarioOpen = false">{{ $t('Back to the work') }}</button>
          </header>
          <div class="sla__readerbody">
            <h3>{{ $t('Scenario') }}</h3>
            <p v-for="(para, i) in scenarioParas" :key="i" class="sla__para" dir="auto">{{ para }}</p>
            <template v-if="information.length">
              <h3>{{ $t('Information you need') }}</h3>
              <ShownExample v-for="(block, i) in information" :key="i" :example="block" />
            </template>
            <h3>{{ $t('Questions') }} · {{ info.total_points }} {{ $t('points') }}</h3>
            <ol class="sla__readerq">
              <li v-for="q in info.questions" :key="q.id" dir="auto">
                <strong>{{ q.title }}</strong> <span class="sla__pts">{{ q.points }} {{ $t('points') }}</span>
                <p v-if="q.requirement">{{ q.requirement }}</p>
                <p class="sla__muted">{{ q.kind === 'answer' ? $t('Find the value and write it in the answer box.')
                  : q.kind === 'written' ? $t('Explain it in your own words in the answer box.')
                  : $t('Do it in the tools. The environment itself is checked.') }}
                  <template v-if="q.cheatsheet"> {{ $t('A cheat sheet is allowed.') }}</template></p>
                <p v-if="(answers[q.id] || '').trim()" class="sla__muted">{{ $t('Your answer so far:') }} {{ answers[q.id] }}</p>
              </li>
            </ol>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- ───────────── confirm submit ───────────── -->
    <Teleport :to="teleportTo">
      <div v-if="confirmOpen" class="sla__overlay" role="dialog" aria-modal="true" :aria-label="$t('Submit')"
           @keydown.esc="confirmOpen = false">
        <div class="sla__dialog">
          <h2>{{ $t('Submit your assessment?') }}</h2>
          <p>{{ $t('Your environment and answers will be graded now. You cannot change them afterwards.') }}</p>
          <p v-if="unanswered" class="sla__warn">{{ $t('{v0} question(s) have no written answer.', { v0: unanswered }) }}</p>
          <div class="sla__row">
            <button type="button" class="sl-btn sl-btn--primary" @click="submit">{{ $t('Submit') }}</button>
            <button type="button" class="sl-btn sl-btn--ghost" @click="confirmOpen = false">{{ $t('Cancel') }}</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
/**
 * A lab's PRACTICAL ASSESSMENT: a scenario, point-weighted questions, and a
 * fresh environment holding only the tools - no brief, no tasks, no hints, no
 * AI tutor or assistant (see app 11 utils/assessments.py).
 *
 * Submitting is three steps, and only the first and last are trusted:
 *   1. app 11 grades the environment against the lab's own checks and keeps
 *      the attempt with an automatic result;
 *   2. app 27 (a local model on the desktop) grades the evidence and writes a
 *      report, SIGNED with the service token;
 *   3. app 11 verifies the signature and bounds every score by its own check
 *      results before storing the final report.
 * When step 2 fails the automatic result stands and the page says so.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { ClipboardCheck, FileText, ListChecks, PlayCircle, RotateCcw, Send, Timer } from 'lucide-vue-next';
import LabWorkspace from './LabWorkspace.vue';
import StudyHelp from '@/components/study/StudyHelp.vue';
import ShownExample from '@/components/topicinterview/ShownExample.vue';
import { labsService, type AssessmentAttempt, type AssessmentResult, type LabAssessment } from '@/services/labs.service';
import { labAiService } from '@/services/lab-ai.service';
import { useAuthStore } from '@/store/auth';
import { useI18n } from '@/i18n/runtime';
import { useTeleportTarget } from '@/composables/useFullscreen';

const props = defineProps<{ labId: string }>();
const { t, d } = useI18n();
const authStore = useAuthStore();
const teleportTo = useTeleportTarget();

const baseId = computed(() => String(props.labId || '').replace(/--assess$/, ''));
const assessId = computed(() => `${baseId.value}--assess`);
const username = computed(() => String((authStore.user as any)?.username || ''));
const userId = computed(() => String((authStore.user as any)?.user_id || (authStore.user as any)?.id || ''));

type Phase = 'loading' | 'error' | 'intro' | 'working' | 'grading' | 'report';
const phase = ref<Phase>('loading');
const error = ref('');
const info = ref<LabAssessment | null>(null);
const attempts = ref<AssessmentAttempt[]>([]);
const result = ref<AssessmentResult | null>(null);
const aiError = ref('');
const starting = ref(false);
const confirmOpen = ref(false);
/** The scenario window: open over the work, which keeps running underneath. */
const scenarioOpen = ref(false);
const scenarioBox = ref<HTMLElement | null>(null);
watch(scenarioOpen, on => { if (on) void nextTick(() => scenarioBox.value?.focus()); });
const help = ref<InstanceType<typeof StudyHelp> | null>(null);
const sheetPage = computed(() => ({ kind: 'lab' as const, title: info.value?.title || '', text: '' }));
const information = computed(() => String(info.value?.information || '').split(/\n{2,}/).filter(Boolean)
  .map(code => ({ title: t('Information'), lang: 'table', code })));
const panelOpen = ref(true);
const gradingStep = ref('');
const answers = reactive<Record<string, string>>({});
const leftCount = ref(0);
const startedAt = ref(0);
const now = ref(Date.now());
let clockTimer = 0;
let lastLeft = 0;

const scenarioParas = computed(() => String(info.value?.scenario || '').split(/\n{2,}/).filter(Boolean));
const elapsedMin = computed(() => Math.floor((now.value - startedAt.value) / 60000));
const clock = computed(() => {
  const s = Math.max(0, Math.floor((now.value - startedAt.value) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
});
const unanswered = computed(() => (info.value?.questions || [])
  .filter(q => q.kind !== 'environment' && !String(answers[q.id] || '').trim()).length);

const draftKey = computed(() => `sfs-assess:${username.value}:${baseId.value}`);
watch(answers, () => {
  if (phase.value !== 'working') return;
  try { localStorage.setItem(draftKey.value, JSON.stringify({ answers, startedAt: startedAt.value })); } catch { /* private mode */ }
}, { deep: true });

async function load() {
  phase.value = 'loading';
  error.value = '';
  const a = await labsService.getAssessment(baseId.value);
  if (!a) {
    error.value = t('This lab has no assessment, or the lab service is starting up.');
    phase.value = 'error';
    return;
  }
  info.value = a;
  attempts.value = username.value ? await labsService.assessmentAttempts(username.value, baseId.value) : [];
  phase.value = 'intro';
}

async function start() {
  if (!username.value) return;
  starting.value = true;
  try {
    await labsService.startAssessment(username.value, baseId.value, userId.value);
    Object.keys(answers).forEach(k => delete answers[k]);
    startedAt.value = Date.now();
    leftCount.value = 0;
    phase.value = 'working';
    window.clearInterval(clockTimer);
    clockTimer = window.setInterval(() => { now.value = Date.now(); }, 1000);
  } catch (e: any) {
    error.value = e?.message || t('The assessment could not be opened');
    phase.value = 'error';
  } finally {
    starting.value = false;
  }
}

/* Leaving the window is recorded - throttled, because one alt-tab fires
   blur AND visibilitychange, and counting both is unfair. */
function onLeave() {
  if (phase.value !== 'working') return;
  const at = Date.now();
  if (at - lastLeft < 1500) return;
  lastLeft = at;
  leftCount.value += 1;
}
function onVisibility() { if (document.hidden) onLeave(); }

async function submit() {
  if (!info.value || !username.value) return;
  confirmOpen.value = false;
  window.clearInterval(clockTimer);
  phase.value = 'grading';
  aiError.value = '';
  gradingStep.value = t('Checking your environment...');
  const integrity = { window_left: leftCount.value, minutes: elapsedMin.value };
  try {
    const sub = await labsService.submitAssessment(username.value, baseId.value, { ...answers }, integrity, userId.value);
    result.value = sub.result;
    gradingStep.value = t('The AI examiner is writing your report...');
    const ai = await labAiService.gradeAssessment(sub.evidence);
    if (ai.ok && ai.report) {
      try {
        const fin = await labsService.submitAssessmentReport(username.value, baseId.value, sub.submission_id, ai.report);
        if (fin?.result) result.value = fin.result;
      } catch (e: any) {
        aiError.value = e?.body?.error || e?.message || '';
      }
    } else {
      aiError.value = ai.error || '';
    }
    try { localStorage.removeItem(draftKey.value); } catch { /* private mode */ }
    attempts.value = await labsService.assessmentAttempts(username.value, baseId.value);
    phase.value = 'report';
  } catch (e: any) {
    error.value = e?.message || t('Your submission could not be graded. Your work is still in the environment; try submitting again.');
    phase.value = 'working';
    alert(error.value);
  }
}

function showAttempt(a: AssessmentAttempt) {
  result.value = a.result;
  aiError.value = '';
  phase.value = 'report';
}

onMounted(() => {
  window.addEventListener('blur', onLeave);
  document.addEventListener('visibilitychange', onVisibility);
  void load();
});
onBeforeUnmount(() => {
  window.clearInterval(clockTimer);
  window.removeEventListener('blur', onLeave);
  document.removeEventListener('visibilitychange', onVisibility);
});
</script>

<style scoped>
.sla { min-height: 100%; padding: clamp(0.75rem, 2vw, 1.5rem); box-sizing: border-box; color: var(--sfs-text, #e5e7eb); }
.sla__center { display: grid; place-items: center; gap: 0.75rem; min-height: 50vh; text-align: center; }
.sla__row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
.sla__muted { color: var(--sfs-text-muted, #94a3b8); font-size: 0.9rem; }
.sla__kicker { display: flex; align-items: center; gap: 0.4rem; color: var(--sfs-accent-text, #a5b4fc); font-weight: 700; margin: 0.5rem 0 0; }
.sla__title { margin: 0.25rem 0 1rem; font-size: clamp(1.3rem, 2.4vw, 1.9rem); }
.sla__introgrid { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); align-items: start; }
.sla__card { background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); border: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.25);
  border-radius: 14px; padding: 1rem 1.15rem; min-width: 0; margin-bottom: 1rem; }
.sla__card h2 { font-size: 1.05rem; margin: 0 0 0.6rem; }
.sla__card h3 { font-size: 0.95rem; margin: 0.6rem 0 0.3rem; }
.sla__para { line-height: 1.6; margin: 0 0 0.7rem; overflow-wrap: anywhere; unicode-bidi: plaintext; }
.sla__qlist { margin: 0 0 1rem; padding-inline-start: 1.2rem; display: grid; gap: 0.4rem; }
.sla__qlist li { display: flex; justify-content: space-between; gap: 0.75rem; overflow-wrap: anywhere; }
.sla__pts { font-weight: 700; color: var(--sfs-accent-text, #a5b4fc); white-space: nowrap; font-variant-numeric: tabular-nums; }
.sla__rules { margin: 0 0 0.75rem; padding-inline-start: 1.2rem; display: grid; gap: 0.3rem; }
.sla__start { width: 100%; justify-content: center; margin-top: 0.75rem; }
.sla__prev { display: grid; gap: 0.35rem; margin: 0.75rem 0; }
.sla__prevrow { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; padding: 0.45rem 0.6rem; border-radius: 8px;
  border: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.3); background: transparent; color: inherit; cursor: pointer; }
.sla__pill { display: inline-block; padding: 0.15rem 0.6rem; border-radius: 999px; font-size: 0.8rem; font-weight: 700; white-space: nowrap; }
.sla__pill.is-good { background: rgb(var(--sfs-success-rgb, 34 197 94) / 0.2); color: var(--sfs-success-text, #86efac); }
.sla__pill.is-bad { background: rgb(var(--sfs-warning-rgb, 245 158 11) / 0.2); color: var(--sfs-warning-text, #fcd34d); }
.sla__work { display: flex; flex-direction: column; height: calc(100dvh - 2rem); min-height: 0; }
.sla__bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.75rem; padding: 0.5rem 0.75rem; border-radius: 12px; margin-bottom: 0.6rem;
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); border: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.25); }
.sla__bartitle { display: flex; align-items: center; gap: 0.4rem; flex: 1 1 14rem; min-width: 0; }
.sla__bartitle strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sla__clock { display: inline-flex; align-items: center; gap: 0.3rem; font-variant-numeric: tabular-nums; direction: ltr; }
.sla__clock.is-over { color: var(--sfs-warning-text, #fcd34d); }
.sla__split { flex: 1 1 auto; min-height: 0; display: grid; gap: 0.75rem; grid-template-columns: minmax(0, 24rem) minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
.sla__split.is-closed { grid-template-columns: minmax(0, 1fr); }
.sla__panel { min-height: 0; overflow-y: auto; display: grid; gap: 0.65rem; align-content: start; padding-inline-end: 0.25rem; }
.sla__bench { min-width: 0; min-height: 0; overflow: auto; }
.sla__scen { background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.05); border-radius: 10px; padding: 0.6rem 0.8rem; }
.sla__scen summary { cursor: pointer; font-weight: 700; margin-bottom: 0.4rem; }
.sla__q { border: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.25); border-radius: 10px; padding: 0.65rem 0.75rem; display: grid; gap: 0.35rem; }
.sla__qhead { display: flex; align-items: center; gap: 0.5rem; justify-content: space-between; flex-wrap: wrap; }
.sla__qnum { font-weight: 800; color: var(--sfs-accent-text, #a5b4fc); }
.sla__qtitle { margin: 0; font-weight: 600; overflow-wrap: anywhere; unicode-bidi: plaintext; }
.sla__req { margin: 0; font-size: 0.92rem; line-height: 1.5; overflow-wrap: anywhere; unicode-bidi: plaintext; display: block; }
.sla__sheet { justify-self: start; font: inherit; font-size: 0.85rem; padding: 0; border: 0; background: none; cursor: pointer; text-align: start; text-decoration: underline; color: var(--sfs-accent-text, #a5b4fc); }
.sla__reader { width: min(100%, 56rem); max-height: 100%; min-height: 0; display: flex; flex-direction: column; overflow: hidden; border-radius: 14px; outline: none;
  background: var(--sfs-space, #0b1020); color: var(--sfs-text, #e5e7eb); border: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.3); }
.sla__readerhead { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; justify-content: space-between; padding: 0.9rem 1.25rem; border-bottom: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.25); }
.sla__readerhead h2 { margin: 0; font-size: 1.2rem; }
.sla__readerbody { flex: 1; min-height: 0; overflow-y: auto; padding: 0.5rem 1.25rem 1.5rem; font-size: 1.02rem; line-height: 1.65; }
.sla__readerq { padding-inline-start: 1.4rem; display: grid; gap: 0.9rem; }
.sla__readerq p { margin: 0.2rem 0 0; }
.sla__lbl { font-size: 0.8rem; color: var(--sfs-text-muted, #94a3b8); }
.sla__input { width: 100%; box-sizing: border-box; border-radius: 8px; padding: 0.45rem 0.6rem; font: inherit; resize: vertical;
  border: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.4); background: rgb(var(--sfs-sink-rgb, 0 0 0) / 0.25); color: var(--sfs-text, #e5e7eb); }
.sla__scorecard { display: flex; flex-wrap: wrap; gap: 1.25rem; align-items: center; margin-bottom: 1rem; }
.sla__ring { --p: 0; width: 8rem; height: 8rem; border-radius: 50%; display: grid; place-items: center; direction: ltr; position: relative;
  background: conic-gradient(var(--sfs-accent, #667eea) calc(var(--p) * 1%), rgb(var(--sfs-line-rgb, 148 163 184) / 0.25) 0); }
.sla__ring::before { content: ''; position: absolute; inset: 0.75rem; border-radius: 50%; background: var(--sfs-space, #0b1020); }
.sla__ring span { position: relative; font-size: 1.6rem; font-weight: 800; }
.sla__big { font-size: 1.25rem; font-weight: 800; margin: 0 0 0.4rem; }
.sla__twocol { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); }
.sla__meter { height: 0.45rem; border-radius: 999px; background: rgb(var(--sfs-line-rgb, 148 163 184) / 0.3); overflow: hidden; margin: 0.4rem 0 0.6rem; }
.sla__meter span { display: block; height: 100%; background: var(--sfs-accent, #667eea); }
.sla__overlay { position: fixed; inset: 0; z-index: 10020; display: grid; place-items: center; padding: 1rem; background: var(--sfs-overlay, rgba(0, 0, 0, 0.55)); }
.sla__dialog { width: min(100%, 30rem); border-radius: 14px; padding: 1.25rem; background: var(--sfs-space, #0b1020); color: var(--sfs-text, #e5e7eb);
  border: 1px solid rgb(var(--sfs-line-rgb, 148 163 184) / 0.3); }
.sla__warn { color: var(--sfs-warning-text, #fcd34d); }
@media (max-width: 900px) {
  .sla__work { height: auto; }
  .sla__split, .sla__split.is-closed { grid-template-columns: minmax(0, 1fr); }
  .sla__panel { max-height: 50dvh; }
}
</style>

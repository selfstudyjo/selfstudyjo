<template>
  <article class="tr" :class="'tr--' + band">
    <header class="tr__head">
      <div class="tr__ring" :style="{ '--v': report.score }" role="img" :aria-label="$t('Score {v0} out of 100', { v0: report.score })">
        <strong>{{ report.score }}</strong><small>/100</small>
      </div>
      <div class="tr__title">
        <p class="tr__kicker">{{ mode === 'test' ? $t('Speaking test') : $t('Live conversation') }}<template v-if="topic"> · {{ topic }}</template></p>
        <h3>{{ headline }}</h3>
        <p class="tr__meta">
          <span v-if="report.cefr">{{ $t('Level shown') }}: <b>{{ report.cefr }}</b></span>
          <span>{{ $t('{v0} answers', { v0: report.turns }) }}</span>
          <span>{{ $t('{v0} words', { v0: report.words }) }}</span>
          <span v-if="seconds">{{ minutes }}</span>
        </p>
        <p v-if="mode === 'test'" class="tr__verdict" :class="passed ? 'is-pass' : 'is-fail'">
          {{ passed ? $t('Passed - level checkpoint complete') : $t('Not passed yet - you need {v0} to pass', { v0: pass }) }}
        </p>
      </div>
    </header>

    <p v-if="report.source === 'measured'" class="tr__note">{{ $t('The AI examiner was not available, so this score is measured from how much you said. Connect to the internet or install a local model for a full assessment.') }}</p>
    <p v-if="report.summary" class="tr__summary" :dir="dirNative">{{ report.summary }}</p>

    <div v-if="skills.length" class="tr__skills">
      <div v-for="s in skills" :key="s.id" class="tr__skill">
        <span>{{ $t(s.label) }}</span>
        <span class="tr__bar"><span :style="{ inlineSize: s.value + '%' }" /></span>
        <b>{{ s.value }}</b>
      </div>
    </div>

    <div class="tr__cols">
      <section v-if="report.strengths.length" class="tr__box tr__box--good">
        <h4>💪 {{ $t('Strengths') }}</h4>
        <ul><li v-for="(x, i) in report.strengths" :key="i" :dir="dirNative">{{ x }}</li></ul>
      </section>
      <section v-if="report.improvements.length" class="tr__box tr__box--work">
        <h4>🎯 {{ $t('To improve') }}</h4>
        <ul><li v-for="(x, i) in report.improvements" :key="i" :dir="dirNative">{{ x }}</li></ul>
      </section>
    </div>

    <section v-if="report.corrections.length" class="tr__box">
      <h4>✏️ {{ $t('Better ways to say it') }}</h4>
      <ul class="tr__fixes">
        <li v-for="(c, i) in report.corrections" :key="i">
          <s :dir="dirTarget" :lang="target">{{ c.said }}</s>
          <b :dir="dirTarget" :lang="target">{{ c.better }}</b>
          <small v-if="c.why" :dir="dirNative">{{ c.why }}</small>
        </li>
      </ul>
    </section>
    <section v-if="report.next_steps.length" class="tr__box">
      <h4>🧭 {{ $t('Next steps') }}</h4>
      <ul><li v-for="(x, i) in report.next_steps" :key="i" :dir="dirNative">{{ x }}</li></ul>
    </section>

    <details v-if="transcript.length" class="tr__transcript">
      <summary>{{ $t('Transcript') }} ({{ transcript.length }})</summary>
      <p v-for="(m, i) in transcript" :key="i" :class="'tr__line tr__line--' + m.role">
        <b>{{ m.role === 'user' ? $t('You') : $t('AI') }}:</b> <span :dir="dirTarget" :lang="target">{{ m.content }}</span>
      </p>
    </details>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { t } from '@/i18n/runtime';
import { scoreBand, SKILL_LABEL, TEST_PASS, type Report, type TalkMessage } from '@/utils/languagePath';

const props = withDefaults(defineProps<{
    report: Report; mode: 'talk' | 'test'; topic?: string; seconds?: number;
    transcript?: TalkMessage[]; target: string; dirTarget?: string; dirNative?: string;
}>(), { topic: '', seconds: 0, transcript: () => [], dirTarget: 'ltr', dirNative: 'ltr' });

const pass = TEST_PASS;
const band = computed(() => scoreBand(props.report.score));
const passed = computed(() => props.report.score >= TEST_PASS);
const headline = computed(() => (<Record<string, string>>{
    excellent: t('Excellent work!'), good: t('Good job - keep going!'), fair: t('A solid start'), weak: t('Keep practising - you will get there'),
})[band.value]);
const minutes = computed(() => t('{v0} min', { v0: Math.max(1, Math.round(props.seconds / 60)) }));
const skills = computed(() => Object.entries(props.report.breakdown || {})
    .map(([id, value]) => ({ id, label: SKILL_LABEL[id] || id, value: Number(value) || 0 })));
</script>

<style scoped>
.tr { display: grid; gap: 0.9rem; padding: clamp(0.9rem, 2.5vw, 1.4rem); border-radius: 1.1rem;
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08); border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14);
  color: var(--sfs-text, #f1f5f9); --tr-c: var(--sfs-accent, #667eea); }
.tr--excellent, .tr--good { --tr-c: var(--sfs-success, #34d399); }
.tr--fair { --tr-c: var(--sfs-warning, #fbbf24); }
.tr--weak { --tr-c: var(--sfs-danger, #f87171); }
.tr__head { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; }
.tr__ring { position: relative; inline-size: 6.5rem; block-size: 6.5rem; border-radius: 50%; display: grid; place-content: center;
  text-align: center; direction: ltr; flex: 0 0 auto; }
.tr__ring::before { content: ''; position: absolute; inset: 0; border-radius: 50%;
  background: conic-gradient(var(--tr-c) calc(var(--v) * 1%), rgb(var(--sfs-line-rgb, 255 255 255) / 0.15) 0);
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 0.6rem), #000 calc(100% - 0.55rem));
  mask: radial-gradient(farthest-side, transparent calc(100% - 0.6rem), #000 calc(100% - 0.55rem)); }
.tr__ring strong { font-size: 1.9rem; line-height: 1; }
.tr__ring small { color: var(--sfs-text-muted, #94a3b8); }
.tr__title { flex: 1 1 14rem; display: grid; gap: 0.2rem; }
.tr__title h3 { margin: 0; font-size: 1.25rem; }
.tr__kicker, .tr__meta, .tr__note { margin: 0; color: var(--sfs-text-muted, #94a3b8); font-size: 0.88rem; }
.tr__meta { display: flex; flex-wrap: wrap; gap: 0.35rem 0.9rem; }
.tr__verdict { margin: 0.2rem 0 0; font-weight: 700; }
.tr__verdict.is-pass { color: var(--sfs-success-text, #34d399); }
.tr__verdict.is-fail { color: var(--sfs-warning-text, #fbbf24); }
.tr__summary { margin: 0; line-height: 1.6; }
.tr__skills { display: grid; gap: 0.45rem; }
.tr__skill { display: grid; grid-template-columns: minmax(6rem, 9rem) 1fr 2.5rem; gap: 0.6rem; align-items: center; font-size: 0.92rem; }
.tr__bar { block-size: 0.55rem; border-radius: 1rem; background: rgb(var(--sfs-line-rgb, 255 255 255) / 0.14); overflow: hidden; }
.tr__bar span { display: block; block-size: 100%; border-radius: inherit; background: var(--tr-c); transition: inline-size 0.9s cubic-bezier(.2,.8,.2,1); }
.tr__cols { display: grid; gap: 0.9rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); }
.tr__box { padding: 0.8rem 1rem; border-radius: 0.8rem; background: rgb(var(--sfs-sink-rgb, 0 0 0) / 0.18); }
.tr__box--good { border-inline-start: 3px solid var(--sfs-success, #34d399); }
.tr__box--work { border-inline-start: 3px solid var(--sfs-warning, #fbbf24); }
.tr__box h4 { margin: 0 0 0.4rem; font-size: 1rem; }
.tr__box ul { margin: 0; padding-inline-start: 1.1rem; display: grid; gap: 0.3rem; line-height: 1.5; }
.tr__fixes { list-style: none; padding: 0 !important; }
.tr__fixes li { display: grid; gap: 0.1rem; }
.tr__fixes s { color: var(--sfs-text-muted, #94a3b8); }
.tr__fixes b { color: var(--sfs-success-text, #34d399); }
.tr__fixes small { color: var(--sfs-text-muted, #94a3b8); }
.tr__transcript summary { cursor: pointer; color: var(--sfs-text-muted, #94a3b8); }
.tr__line { margin: 0.3rem 0; unicode-bidi: plaintext; }
.tr__line--assistant b { color: var(--sfs-accent-text, #a5b4fc); }
</style>

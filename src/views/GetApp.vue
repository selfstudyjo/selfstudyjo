<template>
  <!-- selfstudyjo.com/app: short enough to type with a TV remote, and open to everybody. Every desktop
       app has its own Android app here; an installed app updates itself. -->
  <div class="ga-page">
    <header class="ga-head">
      <h1>{{ $t('Apps for Android phones, tablets and TV') }}</h1>
      <p>{{ $t('Each Self-Study program has its own app. All are free, and each one updates itself.') }}</p>
    </header>

    <section v-if="iphone" class="ga-card">
      <h2>{{ $t('iPhone and iPad') }}</h2>
      <p>{{ $t('Apple does not allow apps to be installed from a website, so there is no file for iPhone. Use the website instead: in Safari press Share, then Add to Home Screen.') }}</p>
    </section>
    <p v-else-if="!android" class="ga-note">{{ $t('These files are for Android. Open selfstudyjo.com/app on the phone, tablet or TV itself.') }}</p>

    <p v-if="state === 'loading'" class="ga-muted" role="status">{{ $t('Loading…') }}</p>
    <section v-else-if="state === 'failed'" class="ga-card" role="alert">
      <p>{{ $t('The apps could not be loaded. Try again in a minute.') }}</p>
      <button type="button" class="ga-btn" @click="load">{{ $t('Try again') }}</button>
    </section>
    <p v-if="error" class="ga-error" role="alert">{{ error }}</p>

    <ul class="ga-grid">
      <li v-for="a in shown" :id="'app-' + a.id" :key="a.id" class="ga-app" :class="{ 'is-asked': a.id === asked }">
        <img :src="icon(a.id)" alt="" width="60" height="60" loading="lazy">
        <div class="ga-app__text">
          <h2>{{ a.name }}</h2>
          <p>{{ a.about }}</p>
          <small v-if="a.best" dir="ltr">{{ a.version }} · {{ formatSize(a.best.size) }}</small>
          <small v-else-if="state === 'ready'">{{ $t('Coming soon') }}</small>
        </div>
        <button v-if="a.best && !iphone" type="button" class="ga-btn" :disabled="busy !== ''" :aria-label="$t('Download {v0}', { v0: a.name })" @click="get(a.id, a.best)">
          {{ busy === a.id ? $t('Preparing the file…') : $t('Download') }}
        </button>
        <details v-if="a.files.length > 1 && !iphone" class="ga-more">
          <summary>{{ $t('Smaller files') }}</summary>
          <button v-for="f in a.files" :key="f.id" type="button" class="ga-link" :disabled="busy !== ''" @click="get(a.id, f)">{{ apkLabel(f) }} <span dir="ltr">· {{ formatSize(f.size) }}</span></button>
        </details>
      </li>
    </ul>

    <router-link v-if="auth.user?.is_admin" class="ga-link" :to="{ path: '/products', query: { tab: 'mobile-admin' } }">{{ $t('The admin app for administrators') }}</router-link>

    <section v-if="!iphone" class="ga-card">
      <h2>{{ $t('How to install it') }}</h2>
      <h3>{{ $t('Phone or tablet') }}</h3>
      <ol><li v-for="s in phoneSteps" :key="s">{{ s }}</li></ol>
      <h3>{{ $t('Android TV, Google TV or a TV box') }}</h3>
      <ol><li v-for="s in tvSteps" :key="s">{{ s }}</li></ol>
      <h3>{{ $t('If Android does not let you install it') }}</h3>
      <ul class="ga-help"><li v-for="s in helpSteps" :key="s">{{ s }}</li></ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from '@/i18n/runtime';
import { useAuthStore } from '@/store/auth';
import { productsService } from '@/services/products.service';
import { detectOs, formatSize, pickAssets, type DownloadAsset, type ProductInfo } from '@/utils/products';

const { t } = useI18n();
const auth = useAuthStore();
const route = useRoute();
const asked = String(route.query.app || '');
const icon = (id: string) => import.meta.env.BASE_URL + 'products/' + id + '.png?v=2';
const detected = detectOs(navigator.userAgent, navigator.platform || '', '', navigator.maxTouchPoints || 0);
const android = detected.os === 'android';
const iphone = detected.mobile && !android;
const state = ref<'loading' | 'ready' | 'failed'>('loading');
const found = ref<Record<string, ProductInfo>>({});
const busy = ref('');
const error = ref('');
// The store first: with it, every other app is one press away, also on a TV.
const APPS = computed(() => [
  { id: 'app-store', name: 'SelfStudy Store', about: t('Install this one first: it gets every other app and its updates') },
  { id: 'elearning', name: 'Self-Study', about: t('Courses, labs, quizzes and a tutor') },
  { id: 'selfstudycode', name: 'SelfStudyCode', about: t('Say what to build and an AI agent writes the code') },
  { id: 'office', name: 'SelfStudy Office', about: t('Sheets, documents and slides') },
  { id: 'studio-db', name: 'Studio DB', about: t('Databases and SQL') },
  { id: 'editor', name: 'Text Editor', about: t('Notes, Markdown and code') },
  { id: 'interview-helper', name: 'Interview Helper', about: t('Hears the question and shows a short answer') },
  { id: 'jobs-helper', name: 'Jobs Helper', about: t('One profile for 18 job sites') },
  { id: 'video-editor', name: 'Video Editor', about: t('Cut, caption and export videos') },
  { id: 'sound', name: 'Sound Studio', about: t('Songs, beats and sound effects') },
  { id: 'football', name: 'Self-Study Football', about: t('11 against 11, with a cup and a league') },
  { id: 'browser', name: 'SelfStudy Browser', about: t('A browser that blocks harmful sites and ads') },
  { id: 'vpn', name: 'SelfStudy VPN', about: t('A private connection through many countries') },
  { id: 'wifi', name: 'WiFi Connect', about: t('Chat and files with no internet') },
  { id: 'protection', name: 'Protection', about: t('Finds risky apps and settings on the device') },
  { id: 'mobile-os-helper', name: 'Mobile OS Helper', about: t('Help to repair phones and TV boxes') },
  { id: 'usb-tool', name: 'USB Tool', about: t('Downloads and checks system images') },
]);
// On a computer the universal file is offered: it runs on whatever it is copied to.
const shown = computed(() => APPS.value.map((a) => {
  const m = found.value[a.id]?.mobile, files = m?.available ? m.assets : [];
  return { ...a, files, version: m?.version || '', best: pickAssets(files, { os: 'android', arch: android ? detected.arch : null, mobile: true }).gui };
}));

async function load() {
  state.value = 'loading';
  error.value = '';
  try {
    found.value = Object.fromEntries((await productsService.publicList()).map((p) => [p.id, p]));
    state.value = 'ready';
  } catch { state.value = 'failed'; }
  if (asked) { await nextTick(); document.getElementById('app-' + asked)?.scrollIntoView({ block: 'center' }); }
}
async function get(id: string, f: DownloadAsset) {
  busy.value = id;
  error.value = '';
  try { window.location.assign(await productsService.publicDownloadUrl(id, f.id, true)); } catch { error.value = t('The download could not be reached. Try again in a minute.'); }
  busy.value = '';
}
function apkLabel(a: DownloadAsset): string {
  if (a.arch === 'arm64') return t('Most phones and tablets (64-bit)');
  if (a.arch === 'armv7') return t('Older phones and most TV boxes (32-bit)');
  return t('Any Android device (larger file)');
}
const phoneSteps = computed(() => [
  t('Press Download and open the file when it is finished.'),
  t('Android asks once to allow your browser to install apps. Allow it, go back, and press Install.'),
  t('Open the app. Later versions install from inside it.'),
]);
const tvSteps = computed(() => [
  t('Open the web browser of the TV (or install the free Downloader app) and go to selfstudyjo.com/app.'),
  t('Download SelfStudy Store, open the file, and allow that browser to install apps when the TV asks.'),
  t('Open SelfStudy Store and get the other apps with the arrows and OK on the remote.'),
]);
const helpSteps = computed(() => [
  t('Samsung: open Settings, Security and privacy, Auto Blocker, and turn it off. Install the app, then turn it on again.'),
  t('"Not allowed to install unknown apps": press Settings in that message, turn on Allow from this source, and go back.'),
  t('Play Protect message: press More details, then Install anyway.'),
  t('Use Chrome. The browser inside WhatsApp, Facebook or Instagram cannot install apps.'),
]);
onMounted(load);
</script>

<style scoped>
.ga-page { display: grid; gap: 20px; width: min(100%, 1120px); margin-inline: auto; padding: clamp(14px, 3vw, 32px); min-width: 0; color: var(--sfs-text, #e2e8f0); }
.ga-head h1 { margin: 0; font-size: clamp(1.5rem, 4vw, 2.2rem); }
.ga-head p, .ga-muted, .ga-note { margin: 6px 0 0; color: var(--sfs-text-muted, #94a3b8); line-height: 1.6; }
.ga-grid { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); }
.ga-app, .ga-card { border-radius: 18px; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08); min-width: 0; }
.ga-app { display: grid; grid-template-columns: 60px minmax(0, 1fr); gap: 12px 14px; align-items: start; align-content: start; padding: 16px; }
.ga-app.is-asked { border: 2px solid var(--sfs-accent, #667eea); }
.ga-app img { border-radius: 15px; }
.ga-app h2 { margin: 0; font-size: 1.08rem; }
.ga-app p { margin: 3px 0 4px; line-height: 1.45; color: var(--sfs-text-muted, #94a3b8); }
.ga-app small { color: var(--sfs-text-muted, #94a3b8); }
.ga-app .ga-btn, .ga-more { grid-column: 1 / -1; }
.ga-card { padding: clamp(16px, 3vw, 26px); }
.ga-card h2 { margin: 0 0 10px; font-size: 1.2rem; }
.ga-card h3 { margin: 16px 0 6px; font-size: 1rem; }
.ga-card p { line-height: 1.6; overflow-wrap: anywhere; }
.ga-help { margin: 0; padding-inline-start: 1.3em; display: grid; gap: 6px; line-height: 1.6; }
.ga-card ol { margin: 0; padding-inline-start: 1.3em; display: grid; gap: 6px; line-height: 1.6; }
.ga-btn { min-height: 46px; padding: 8px 22px; border: 0; border-radius: 23px; background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); font: inherit; font-weight: 700; cursor: pointer; }
.ga-btn:disabled, .ga-link:disabled { opacity: 0.6; cursor: default; }
.ga-btn:focus-visible, .ga-link:focus-visible, .ga-more summary:focus-visible { outline: 3px solid var(--sfs-accent-text, #a5b4fc); outline-offset: 3px; }
.ga-more summary { min-height: 32px; cursor: pointer; font-size: 0.9rem; color: var(--sfs-text-muted, #94a3b8); }
.ga-error { margin: 0; color: var(--sfs-danger-text, #f87171); }
.ga-link { display: block; min-height: 40px; padding: 0; border: 0; background: none; font: inherit; font-size: 0.92rem; text-align: start; color: var(--sfs-accent-text, #a5b4fc); cursor: pointer; text-decoration: underline; }
</style>

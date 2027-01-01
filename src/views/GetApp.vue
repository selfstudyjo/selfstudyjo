<template>
  <!-- selfstudyjo.com/app: short enough to type with a TV remote, and open to everybody. The installed
       app updates itself, so this page is needed once per device. -->
  <div class="ga-page">
    <header class="ga-head">
      <img class="ga-icon" :src="icon" alt="" width="72" height="72">
      <div>
        <h1>{{ $t('Self-Study for phones, tablets and TV') }}</h1>
        <p>{{ $t('Every Self-Study tool in one Android app. Free, and it updates itself.') }}</p>
      </div>
    </header>

    <section class="ga-card" aria-live="polite">
      <template v-if="iphone">
        <h2>{{ $t('iPhone and iPad') }}</h2>
        <p>{{ $t('Apple does not allow apps to be installed from a website, so there is no file for iPhone. Use the website instead: in Safari press Share, then Add to Home Screen.') }}</p>
      </template>
      <p v-else-if="state === 'loading'">{{ $t('Loading…') }}</p>
      <template v-else-if="best">
        <button type="button" class="ga-btn" :disabled="busy !== 0" @click="get(best)">
          <span>{{ busy === best.id ? $t('Preparing the file…') : $t('Download the app') }}</span>
          <small dir="ltr">{{ version }} · {{ formatSize(best.size) }} · .apk</small>
        </button>
        <p v-if="!android" class="ga-muted">{{ $t('This file is for Android. Open selfstudyjo.com/app on the phone, tablet or TV itself.') }}</p>
      </template>
      <template v-else>
        <p>{{ $t('The download could not be reached. Try again in a minute.') }}</p>
        <button type="button" class="ga-btn" @click="load"><span>{{ $t('Try again') }}</span></button>
      </template>
      <p v-if="error" class="ga-error" role="alert">{{ error }}</p>
    </section>

    <section v-if="!iphone" class="ga-card">
      <h2>{{ $t('How to install it') }}</h2>
      <h3>{{ $t('Phone or tablet') }}</h3>
      <ol>
        <li v-for="s in phoneSteps" :key="s">{{ s }}</li>
      </ol>
      <h3>{{ $t('Android TV, Google TV or a TV box') }}</h3>
      <ol>
        <li v-for="s in tvSteps" :key="s">{{ s }}</li>
      </ol>
    </section>

    <section v-if="!iphone && assets.length" class="ga-card">
      <h2>{{ $t('All downloads') }}</h2>
      <ul class="ga-files">
        <li v-for="a in assets" :key="a.id">
          <button type="button" class="ga-link" :disabled="busy !== 0" @click="get(a)">{{ apkLabel(a) }}</button>
          <span dir="ltr">{{ a.name }} · {{ formatSize(a.size) }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from '@/i18n/runtime';
import { productsService } from '@/services/products.service';
import { detectOs, formatSize, pickAssets, type DownloadAsset } from '@/utils/products';

const { t } = useI18n();
const icon = import.meta.env.BASE_URL + 'products/mobile.png?v=1';
const detected = detectOs(navigator.userAgent, navigator.platform || '', '', navigator.maxTouchPoints || 0);
const android = detected.os === 'android';
const iphone = detected.mobile && !android;
const state = ref<'loading' | 'ready'>('loading');
const assets = ref<DownloadAsset[]>([]);
const version = ref('');
const busy = ref(0);
const error = ref('');
// On a computer the universal file is offered: it runs on whatever it is copied to.
const best = computed(() => pickAssets(assets.value, { os: 'android', arch: detected.os === 'android' ? detected.arch : null, mobile: true }).gui);

async function load() {
  state.value = 'loading';
  error.value = '';
  try {
    const p = (await productsService.publicList()).find((x) => x.id === 'mobile');
    assets.value = p?.available ? p.assets : [];
    version.value = p?.version || '';
  } catch { assets.value = []; }
  state.value = 'ready';
}
async function get(a: DownloadAsset) {
  busy.value = a.id;
  error.value = '';
  try { window.location.assign(await productsService.publicDownloadUrl('mobile', a.id)); } catch { error.value = t('The download could not be reached. Try again in a minute.'); }
  busy.value = 0;
}
function apkLabel(a: DownloadAsset): string {
  if (a.arch === 'arm64') return t('Most phones and tablets (64-bit)');
  if (a.arch === 'armv7') return t('Older phones and most TV boxes (32-bit)');
  return t('Any Android device (larger file)');
}
const phoneSteps = computed(() => [
  t('Press Download the app and open the file when it is finished.'),
  t('Android asks once to allow your browser to install apps. Allow it, go back, and press Install.'),
  t('Open Self-Study. Later versions install from inside the app.'),
]);
const tvSteps = computed(() => [
  t('Open the web browser of the TV (or install the free Downloader app) and go to selfstudyjo.com/app.'),
  t('Download the app, open the file, and allow that browser to install apps when the TV asks.'),
  t('Self-Study appears with your other TV apps. Use the arrows and OK on the remote.'),
]);
onMounted(load);
</script>

<style scoped>
.ga-page { display: grid; gap: 18px; width: min(100%, 860px); margin-inline: auto; padding: clamp(14px, 3vw, 32px); min-width: 0; color: var(--sfs-text, #e2e8f0); }
.ga-head { display: flex; flex-wrap: wrap; gap: 18px; align-items: center; }
.ga-head > div { flex: 1 1 240px; min-width: 0; }
.ga-icon { border-radius: 18px; }
.ga-head h1 { margin: 0; font-size: clamp(1.5rem, 4vw, 2.2rem); }
.ga-head p, .ga-muted { margin: 6px 0 0; color: var(--sfs-text-muted, #94a3b8); }
.ga-card { padding: clamp(16px, 3vw, 26px); border-radius: 18px; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08); min-width: 0; }
.ga-card h2 { margin: 0 0 10px; font-size: 1.2rem; }
.ga-card h3 { margin: 16px 0 6px; font-size: 1rem; }
.ga-card p { line-height: 1.6; overflow-wrap: anywhere; }
.ga-card ol { margin: 0; padding-inline-start: 1.3em; display: grid; gap: 6px; line-height: 1.6; }
.ga-btn { display: grid; gap: 2px; justify-items: center; width: min(100%, 360px); min-height: 64px; padding: 12px 24px; border: 0; border-radius: 14px; background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); font: inherit; font-weight: 750; font-size: 1.1rem; cursor: pointer; }
.ga-btn:disabled, .ga-link:disabled { opacity: 0.6; cursor: default; }
.ga-btn:focus-visible, .ga-link:focus-visible { outline: 3px solid var(--sfs-accent-text, #a5b4fc); outline-offset: 3px; }
.ga-error { color: var(--sfs-danger-text, #f87171); }
.ga-files { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.ga-files li { display: grid; gap: 2px; min-width: 0; }
.ga-files span { font-size: 0.85rem; color: var(--sfs-text-muted, #94a3b8); overflow-wrap: anywhere; }
.ga-link { justify-self: start; min-height: 44px; padding: 0; border: 0; background: none; font: inherit; font-weight: 650; text-align: start; color: var(--sfs-accent-text, #a5b4fc); cursor: pointer; text-decoration: underline; }
</style>

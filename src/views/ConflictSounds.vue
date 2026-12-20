<template>
  <section class="cs" :aria-label="$t('Celebration sounds')">
    <header class="cs-head">
      <p class="cs-kicker">THE CONFLICT · ROBLOX</p>
      <h1 class="cs-title">{{ $t('Upload a celebration sound') }}</h1>
      <p class="cs-lead">
        {{ $t('Record your own voice here (with an effect if you like) or upload an audio file (MP3, WAV, OGG). It is sent to Roblox, checked by Roblox, and you get a sound ID. In the game open Celebrations (T) > Create your own > ADD A SOUND, paste the ID, test it and use it as the voice or the music.') }}
      </p>
    </header>

    <div class="cs-card">
      <p v-if="config && !config.configured" class="cs-msg cs-msg--warn">{{ $t('Uploads to Roblox are not connected yet: the game owner has to add the Roblox Open Cloud key on the server. You can already record and listen; uploading works once it is connected.') }}</p>

      <!-- record your own voice -->
      <div class="cs-rec">
        <button type="button" class="cs-btn" :class="{ 'cs-btn--rec': recording }" @click="recording ? stopRec() : startRec()">
          {{ recording ? $t('■ Stop') + ' (' + recLeft + 's)' : $t('● Record my voice') }}
        </button>
        <label class="cs-field cs-field--inline">
          <span>{{ $t('Effect') }}</span>
          <select v-model="effect" :disabled="!raw" @change="render">
            <option v-for="e in VOICE_EFFECTS" :key="e" :value="e">{{ effectNames[e] }}</option>
          </select>
        </label>
      </div>
      <p class="cs-note">{{ $t('Say your phrase (15 seconds at most). Listen below, try the effects, then upload.') }}</p>

      <label class="cs-field">
        <span>{{ $t('Name') }}</span>
        <input v-model="name" type="text" maxlength="40" :placeholder="$t('My victory shout')" />
      </label>

      <label class="cs-drop" :class="{ 'cs-drop--on': file }">
        <input ref="picker" type="file" accept=".mp3,.wav,.ogg,.flac,audio/*" @change="pick" />
        <span class="cs-drop__icon" aria-hidden="true">🎵</span>
        <span>{{ file ? file.name : $t('…or choose an audio file: MP3, WAV, OGG (7 MB at most)') }}</span>
      </label>

      <audio v-if="previewUrl" class="cs-audio" :src="previewUrl" controls />

      <button type="button" class="cs-btn" :disabled="!file || busy || (config !== null && !config.configured)" @click="upload">
        {{ busy ? $t('Uploading to Roblox…') : $t('Upload to Roblox') }}
      </button>

      <p v-if="error" class="cs-msg cs-msg--bad" role="alert">{{ error }}</p>
      <p v-if="pending" class="cs-msg">{{ $t('Roblox is still checking the sound. This page asks again by itself.') }}</p>

      <div v-if="assetId" class="cs-result">
        <p class="cs-result__label">{{ $t('Your sound ID') }}</p>
        <div class="cs-result__row">
          <code class="cs-id">{{ assetId }}</code>
          <button type="button" class="cs-btn cs-btn--small" @click="copy">{{ copied ? $t('Copied') : $t('Copy') }}</button>
        </div>
        <p class="cs-note">{{ $t('Paste it into the game: Celebrations (T) > Create your own > ADD A SOUND.') }}</p>
      </div>

      <p class="cs-note">{{ $t('Up to 5 uploads a day. Only upload sounds you made or may use; Roblox removes sounds that break its rules.') }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { robloxKit as robloxKitService } from '@/services/robloxKit.service';
import { useI18n } from '@/i18n/runtime';
import { VOICE_EFFECTS, applyEffect, decodeClip, encodeWav, type VoiceEffect } from '@/utils/audioClip';

const { t } = useI18n();
const name = ref('');
const file = ref<File | null>(null);
const previewUrl = ref('');
const busy = ref(false);
const error = ref('');
const pending = ref('');
const assetId = ref('');
const copied = ref(false);
const config = ref<{ configured: boolean; max_bytes: number; per_day: number } | null>(null);
let timer: number | undefined;
// recording (MediaRecorder -> samples -> effect -> WAV)
const recording = ref(false);
const recLeft = ref(15);
const raw = ref<AudioBuffer | null>(null);
const effect = ref<VoiceEffect>('none');
const effectNames: Record<VoiceEffect, string> = { none: t('No effect'), echo: t('Echo'), stadium: t('Stadium'), deep: t('Deep voice'), chipmunk: t('Chipmunk'), robot: t('Robot') };
let rec: MediaRecorder | null = null;
let recTimer: number | undefined;

async function startRec() {
  error.value = '';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks: Blob[] = [];
    rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      stream.getTracks().forEach((tr) => tr.stop());
      try {
        raw.value = await decodeClip(new Blob(chunks, { type: rec?.mimeType || 'audio/webm' }));
        if (!name.value) name.value = t('My voice');
        await render();
      } catch { error.value = t('The recording could not be read. Try again.'); }
    };
    rec.start();
    recording.value = true;
    recLeft.value = 15;
    recTimer = window.setInterval(() => { recLeft.value -= 1; if (recLeft.value <= 0) stopRec(); }, 1000);
  } catch {
    error.value = t('The microphone is blocked. Allow it in the browser (the icon in the address bar) and try again.');
  }
}
function stopRec() {
  if (recTimer) window.clearInterval(recTimer);
  recording.value = false;
  if (rec && rec.state !== 'inactive') rec.stop();
}
// the recording with the chosen effect becomes the file to upload (and to listen to)
async function render() {
  if (!raw.value) return;
  const out = await applyEffect(raw.value, effect.value);
  const wav = encodeWav(out);
  file.value = new File([wav], 'voice.wav', { type: 'audio/wav' });
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = URL.createObjectURL(wav);
  assetId.value = '';
}

onMounted(async () => {
  try { config.value = await robloxKitService.conflictSoundConfig(); } catch { config.value = null; }
});
onBeforeUnmount(() => {
  stopRec();
  if (timer) window.clearTimeout(timer);
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
});

function pick(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0] || null;
  error.value = '';
  assetId.value = '';
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = '';
  if (f && !/\.(mp3|wav|ogg|flac)$/i.test(f.name)) { error.value = t('Choose an MP3, WAV or OGG file.'); file.value = null; return; }
  raw.value = null;
  if (f && f.size > (config.value?.max_bytes || 7 * 1024 * 1024)) { error.value = t('The file is too big (7 MB at most).'); file.value = null; return; }
  file.value = f;
  if (f) {
    previewUrl.value = URL.createObjectURL(f);
    if (!name.value) name.value = f.name.replace(/\.(mp3|wav|ogg|flac)$/i, '').slice(0, 40);
  }
}

function errorText(e: unknown): string {
  const any = e as { data?: { error?: string }; message?: string };
  return any?.data?.error || any?.message || t('The upload did not work. Try again.');
}

async function poll(op: string) {
  try {
    const r = await robloxKitService.conflictSoundStatus(op);
    if (r.state === 'done' && r.asset_id) { assetId.value = r.asset_id; pending.value = ''; return; }
    if (r.state === 'error') { error.value = r.error || t('Roblox did not accept the sound.'); pending.value = ''; return; }
  } catch (e) { /* a cold server: ask again */ }
  timer = window.setTimeout(() => poll(op), 6000);
}

async function upload() {
  if (!file.value) return;
  busy.value = true;
  error.value = '';
  assetId.value = '';
  pending.value = '';
  try {
    const r = await robloxKitService.conflictSoundUpload(file.value, name.value);
    if (r.state === 'done' && r.asset_id) assetId.value = r.asset_id;
    else if (r.state === 'pending' && r.operation) { pending.value = r.operation; poll(r.operation); }
    else error.value = r.error || t('Roblox did not accept the sound.');
  } catch (e) {
    error.value = errorText(e);
  } finally {
    busy.value = false;
  }
}

async function copy() {
  try { await navigator.clipboard.writeText(assetId.value); copied.value = true; setTimeout(() => (copied.value = false), 1800); } catch { /* no clipboard */ }
}
</script>

<style scoped>
.cs { max-width: 46rem; margin: 0 auto; padding: clamp(1rem, 3vw, 2rem); display: grid; gap: 1.25rem; }
.cs-kicker { font-size: 0.8rem; letter-spacing: 0.12em; color: var(--sfs-accent-text, #a5b4fc); margin: 0; }
.cs-title { margin: 0.25rem 0; font-size: clamp(1.5rem, 4vw, 2.2rem); color: var(--sfs-text, #f1f5f9); }
.cs-lead { margin: 0; color: var(--sfs-text-muted, #cbd5e1); line-height: 1.55; }
.cs-card { display: grid; gap: 1rem; padding: clamp(1rem, 3vw, 1.5rem); border-radius: 1rem;
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08); border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14); }
.cs-field { display: grid; gap: 0.35rem; color: var(--sfs-text, #f1f5f9); }
.cs-field input { min-width: 0; padding: 0.65rem 0.8rem; border-radius: 0.6rem; font-size: 1rem;
  background: rgb(var(--sfs-sink-rgb, 0 0 0) / 0.3); color: var(--sfs-text, #f1f5f9); border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.2); }
.cs-drop { display: flex; align-items: center; gap: 0.75rem; padding: 1.2rem; border-radius: 0.8rem; cursor: pointer; min-width: 0;
  border: 2px dashed rgb(var(--sfs-line-rgb, 255 255 255) / 0.3); color: var(--sfs-text, #f1f5f9); overflow-wrap: anywhere; }
.cs-drop--on { border-color: var(--sfs-accent, #667eea); }
.cs-drop input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.cs-drop__icon { font-size: 1.6rem; }
.cs-audio { width: 100%; }
.cs-rec { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: end; }
.cs-field--inline select { padding: 0.6rem; border-radius: 0.6rem; font-size: 1rem; background: rgb(var(--sfs-sink-rgb, 0 0 0) / 0.3);
  color: var(--sfs-text, #f1f5f9); border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.2); }
.cs-btn--rec { background: var(--sfs-danger, #ef4444); color: var(--sfs-on-danger, #ffffff); }
.cs-btn { justify-self: start; padding: 0.7rem 1.3rem; border: 0; border-radius: 0.7rem; font-weight: 700; cursor: pointer; min-height: max(2.75rem, 44px);
  background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #ffffff); }
.cs-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.cs-btn--small { min-height: 2.25rem; padding: 0.4rem 0.9rem; }
.cs-msg { margin: 0; color: var(--sfs-text-muted, #cbd5e1); }
.cs-msg--bad { color: var(--sfs-danger-text, #fca5a5); }
.cs-msg--warn { color: var(--sfs-warning-text, #fcd34d); }
.cs-result { display: grid; gap: 0.4rem; padding: 1rem; border-radius: 0.8rem; background: rgb(var(--sfs-success-rgb, 34 197 94) / 0.12); }
.cs-result__label { margin: 0; color: var(--sfs-text, #f1f5f9); font-weight: 700; }
.cs-result__row { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; }
.cs-id { font-size: 1.3rem; direction: ltr; unicode-bidi: isolate; color: var(--sfs-text, #f1f5f9); overflow-wrap: anywhere; }
.cs-note { margin: 0; font-size: 0.9rem; color: var(--sfs-text-muted, #cbd5e1); }
</style>

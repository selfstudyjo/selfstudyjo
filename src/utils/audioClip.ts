/**
 * A short voice clip recorded in the browser, an effect applied to it, and the result as a WAV file - for
 * The Conflict's celebration sounds (uploaded to Roblox by app 31). Plain Web Audio, no dependency.
 */
export type VoiceEffect = 'none' | 'echo' | 'stadium' | 'deep' | 'chipmunk' | 'robot';

export const VOICE_EFFECTS: VoiceEffect[] = ['none', 'echo', 'stadium', 'deep', 'chipmunk', 'robot'];

/** Turn recorded bytes (webm / ogg / mp4 from MediaRecorder, or any file) into samples. */
export async function decodeClip(blob: Blob): Promise<AudioBuffer> {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    return await ctx.decodeAudioData(await blob.arrayBuffer());
  } finally {
    void ctx.close();
  }
}

/** A decaying noise burst: the impulse response of a big, echoing hall. */
function hall(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return ir;
}

/** The clip with an effect, rendered offline (mono, the recording's sample rate). */
export async function applyEffect(src: AudioBuffer, effect: VoiceEffect): Promise<AudioBuffer> {
  if (effect === 'none') return src;
  const rate = effect === 'deep' ? 0.8 : effect === 'chipmunk' ? 1.35 : 1;
  const tail = effect === 'echo' ? 1.6 : effect === 'stadium' ? 2.6 : 0.1;
  const length = Math.ceil((src.duration / rate + tail) * src.sampleRate);
  const ctx = new OfflineAudioContext(1, length, src.sampleRate);
  const node = ctx.createBufferSource();
  node.buffer = src;
  node.playbackRate.value = rate;
  const out = ctx.createGain();
  out.gain.value = 0.9;
  out.connect(ctx.destination);
  if (effect === 'echo') {
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.28;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.42;
    node.connect(out);
    node.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(out);
  } else if (effect === 'stadium') {
    const conv = ctx.createConvolver();
    conv.buffer = hall(ctx, 2.4);
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    node.connect(out);
    node.connect(conv);
    conv.connect(wet);
    wet.connect(out);
  } else if (effect === 'robot') {
    // ring modulation: the voice multiplied by a low tone
    const ring = ctx.createGain();
    ring.gain.value = 0;
    const osc = ctx.createOscillator();
    osc.frequency.value = 55;
    osc.connect(ring.gain);
    osc.start();
    node.connect(ring);
    ring.connect(out);
  } else {
    node.connect(out);
  }
  node.start();
  return ctx.startRendering();
}

/** 16-bit PCM WAV, mono (channels are mixed), peak-normalised to -1 dBFS. */
export function encodeWav(buf: AudioBuffer): Blob {
  const n = buf.length;
  const mono = new Float32Array(n);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < n; i++) mono[i] += d[i] / buf.numberOfChannels;
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(mono[i]));
  const gain = peak > 0 ? 0.89 / peak : 1;
  const bytes = new ArrayBuffer(44 + n * 2);
  const v = new DataView(bytes);
  const text = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); text(8, 'WAVE');
  text(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  text(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const x = Math.max(-1, Math.min(1, mono[i] * gain));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Blob([bytes], { type: 'audio/wav' });
}

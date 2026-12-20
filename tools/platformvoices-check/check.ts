// npm run check:platformvoices - the selection rules for published platform voices.
import { VoiceCaster, cleanSettings, cleanVoices, pickVoice, serverRatio, utteranceTune, DEFAULT_SETTINGS, settingsForBot } from '../../src/utils/platformVoices';

let pass = 0, fail = 0;
const check = (name: string, ok: boolean) => { if (ok) pass++; else { fail++; console.log('FAIL ' + name); } };

const raw = [
  { id: 'pv_a', name: 'Ali', gender: 'male', pitch: 0.9, rate: 1.05 },
  { id: 'pv_b', name: 'Huda', gender: 'female', pitch: 1.2, rate: 0.95 },
  { id: 'pv_c', name: 'Off', gender: 'female', pitch: 1, rate: 1, active: false },
  { id: 'pv_d', name: 'Bad', gender: 'robot', pitch: 1, rate: 1 },
  { id: 'pv_e', name: 'Wild', gender: 'male', pitch: 99, rate: -3 },
  null, 'x',
];
const voices = cleanVoices(raw);
check('inactive, unknown gender and junk dropped', voices.map((v) => v.id).join() === 'pv_a,pv_b,pv_e');
check('values clamped to the backend range', voices[2].pitch === 1.6 && voices[2].rate === 0.7);
check('a non-list is no voices', cleanVoices({}).length === 0);

const s = cleanSettings({ mode: 'fixed', fixed: { male: 'pv_a', female: 'pv_missing' } });
check('settings cleaned', s.mode === 'fixed' && s.fixed.male === 'pv_a' && s.include_builtin === true);
check('unknown mode is random', cleanSettings({ mode: 'x' }).mode === 'random');

check('fixed choice wins', pickVoice(voices, s, 'male', () => 0.99)?.id === 'pv_a');
// fixed id not published -> random among female + builtin
const f0 = pickVoice(voices, s, 'female', () => 0), f1 = pickVoice(voices, s, 'female', () => 0.99);
check('fixed but missing falls back to random', f0?.id === 'pv_b' && f1 === null);
check('never a voice of the other gender', [0, 0.3, 0.6, 0.99].every((r) => { const v = pickVoice(voices, DEFAULT_SETTINGS, 'female', () => r); return v === null || v.gender === 'female'; }));
check('builtin excluded when asked', [0, 0.5, 0.99].every((r) => pickVoice(voices, { ...DEFAULT_SETTINGS, include_builtin: false }, 'male', () => r) !== null));
check('no voices of a gender -> the room default', pickVoice([], { ...DEFAULT_SETTINGS, include_builtin: false }, 'male', () => 0.5) === null);
check('random reaches every voice', new Set([0, 0.34, 0.67].map((r) => pickVoice(voices, DEFAULT_SETTINGS, 'male', () => r)?.id ?? 'builtin')).size === 3);

let n = 0;
const c = new VoiceCaster(voices, DEFAULT_SETTINGS, () => (n++ % 3) / 3);
const first = c.voiceFor('toastmasters:timer', 'male');
check('a speaker keeps its voice', [1, 2, 3, 4].every(() => c.voiceFor('toastmasters:timer', 'male') === first));
c.update(voices, { ...s, fixed: { male: 'pv_e', female: '' } });
check('an update re-casts', c.voiceFor('toastmasters:timer', 'male')?.id === 'pv_e');

check('server ratio multiplies', serverRatio(0.7, voices[0]) === 0.63 && serverRatio(1, null) === 1);
check('server ratio of ~1 is exactly 1 (no resynthesis)', serverRatio(1, { ...voices[0], pitch: 1.005 }) === 1);
check('bad room ratio treated as 1', serverRatio(NaN, voices[1]) === 1.2);
const t = utteranceTune(1, 1, voices[1]);
check('utterance tuned', t.pitch === 1.2 && t.rate === 0.95);
check('utterance clamps', utteranceTune(1.9, 1, { ...voices[1], pitch: 1.6 }).pitch === 2);
check('no voice leaves the utterance alone', JSON.stringify(utteranceTune(0.8, 0.95, null)) === JSON.stringify({ pitch: 0.8, rate: 0.95 }));


// per-bot assignment (Voice Management in the admin console)
{
  const s = cleanSettings({ mode: 'random', fixed: {}, bots: { newscast: { mode: 'fixed', male: 'pv_a' }, reader: { mode: 'default' }, junk: { mode: 'fixed' } } });
  check('unknown bots are dropped, known bots default to inherit', !('junk' in (s.bots || {})) && s.bots?.toastmasters?.mode === 'inherit');
  check('inherit uses the global settings', settingsForBot(s, 'toastmasters') === s);
  check('default = the room\'s own built-in voice', settingsForBot(s, 'reader') === null && new VoiceCaster(voices, s, () => 0).voiceFor('x', 'male', 'reader') === null);
  check('fixed per bot picks that voice', new VoiceCaster(voices, s, () => 0.99).voiceFor('anchor', 'male', 'newscast')?.id === 'pv_a');
  check('a bot-less caller is unaffected', settingsForBot(s) === s);
}
console.log(`platform voices: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);

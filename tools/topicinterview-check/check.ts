// npm run check:topicinterview — the plain half of "Interview on this topic".
import {
  applyTopicChunk, extractTerms, normaliseCommands, removeLastWords,
  buildScope, clampPlan, fallbackQuestion, joinMaterial, scopeQuestionCount,
  MAX_TOPIC_QUESTIONS, MATERIAL_CHARS, MAX_REPLACEMENTS, asksInterviewer, extractExamples, planScope, scopeFor,
} from '../../src/utils/topicInterview';

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${label}`);
  if (!ok) { failures++; if (detail !== undefined) console.log('        ', detail); }
}

const lab = buildScope({ kind: 'lab', title: '  Linux permissions ', size: 6,
  parts: ['## chmod\nchmod changes modes', null, '', '## chown\nchown changes owners'] });
check('title is trimmed', lab.title === 'Linux permissions');
check('empty parts are dropped and headings kept', lab.material.startsWith('## chmod') && !lab.material.includes('\n\n\n'));
check('material is clipped to the limit', joinMaterial(['x'.repeat(MATERIAL_CHARS * 2)]).length <= MATERIAL_CHARS);
check('a 40-question exam asks at most five', scopeQuestionCount({ size: 40, material: '' }) === 5);
check('a 3-question quiz asks two', scopeQuestionCount({ size: 3, material: '' }) === 2);
check('a long lesson asks more than a short one',
  scopeQuestionCount({ material: 'w '.repeat(1200) }) > scopeQuestionCount({ material: 'w '.repeat(50) }));
const many = clampPlan(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'A'], lab, 'en');
check('a plan never exceeds five', many.length === MAX_TOPIC_QUESTIONS, many);
check('a plan is deduplicated case-insensitively', new Set(many.map(s => s.toLowerCase())).size === many.length);
const thin = clampPlan([], lab, 'en');
check('an empty plan is filled from the material headings', thin[0] === 'chmod' && thin.length >= 2, thin);
const ar = fallbackQuestion(lab, 'chmod', 0, 'ar');
check('the fallback question is in the chosen language and names the area', ar.includes('chmod') && /[؀-ۿ]/.test(ar), ar);
check('an unknown language falls back to English', fallbackQuestion(lab, 'x', 1, 'xx').startsWith('Walk me'));

// The live transcript: one word per "sorry", in three languages.
const empty = { text: '', caret: null, anchor: null };
let st = applyTopicChunk(empty, 'I use Terraform to deploy cloud');
check('a chunk is appended', st.text === 'I use Terraform to deploy cloud', st.text);
st = applyTopicChunk(st, 'sorry');
check('one "sorry" removes one word', st.text === 'I use Terraform to deploy', st.text);
st = applyTopicChunk(st, 'sorry sorry servers');
check('each further "sorry" removes one more, and the words after it are kept', st.text === 'I use Terraform servers', st.text);
st = applyTopicChunk({ text: 'استخدمت Terraform مع AWS', caret: null, anchor: null }, 'آسف');
check('Arabic "sorry" removes one word', st.text === 'استخدمت Terraform مع', st.text);
check('Chinese "sorry" is a command', normaliseCommands('我用对不起').includes('sorry'));
check('a Chinese word is one character', removeLastWords('我用云', 1) === '我用');
check('a sorry is literal when voice editing is off', applyTopicChunk(empty, 'I am sorry', false).text === 'I am sorry');
const terms = extractTerms('Use `terraform plan` with AWS and S3. The Cloud is AWS.');
check('terms are extracted, most frequent first', terms[0] === 'AWS' && terms.includes('terraform plan') && terms.includes('S3'), terms);
check('ordinary capitalised words are not terms', !terms.includes('The') && !terms.includes('Use'), terms);

// What the interviewer can show. The reported case: a question about a KQL query nobody could see.
const kql = 'SigninLogs\n| where ResultType != 0\n| extend ip = IPAddress\n    | summarize count() by ip';
const long = ['## Start', 'word '.repeat(1500), '## Failed sign-ins', '```kql\n' + kql + '\n```',
  '## Event IDs', '| ID | Meaning |\n|---|---|\n| 4625 | Failed logon |', '## Film', '```animation\ntitle x || y\n```'].join('\n');
const shown = extractExamples(long);
check('a query and a table are examples, a film script is not', shown.length === 2 && shown[1]!.lang === 'table', shown);
check('a query keeps its lines and its indentation', shown[0]!.code === kql, shown[0]);
check('an example carries the heading it stands under', shown[0]!.title === 'Failed sign-ins');
const soc = buildScope({ kind: 'lesson', title: 'KQL', parts: [long] });
const sent = scopeFor(soc, 'failed sign-ins query');
check('an example past the first 6000 letters is still sent', !soc.material.includes('SigninLogs') && !!sent.examples?.some(e => e.code === kql));
check('the material sent is the part the question is about', sent.material.includes('Failed sign-ins') && sent.material.length <= MATERIAL_CHARS);
check('the whole text is never sent', !('full' in sent) && !('full' in planScope(soc)));
check('the plan sees every heading of a long page', ['Start', 'Failed sign-ins', 'Event IDs'].every(h => planScope(soc).material.includes(h)));
for (const said of ['Could you clarify the question further?', 'I do not understand', 'Can you rephrase that?', 'لم أفهم السؤال', '可以换一种说法吗？'])
  check('asks the interviewer: ' + said, asksInterviewer(said));
for (const said of ['It filters the failed sign-ins and counts them by address.', 'I would clarify the scope with the team, then isolate the device and collect the logs, because the first step is always to stop the spread of the attack to other machines.'])
  check('is an answer: ' + said.slice(0, 40), !asksInterviewer(said));
check('three replacements in one interview', MAX_REPLACEMENTS === 3);

if (failures) { console.log(`\n${failures} check(s) failed`); process.exit(1); }
console.log('\nAll topic interview checks passed.');

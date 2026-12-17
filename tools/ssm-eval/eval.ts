// Runs the local engine against the REAL model file (app 27) with realistic
// student questions; prints the decision, the time it took and the answer.
// Needs AUTH_TOKEN in the environment. Not part of `npm run check` (network).
import { buildIndex, decide, validModel, type PageRef } from '@/utils/ssmModel';

const lang = process.argv[2] || 'en';
const QUESTIONS: Record<string, string[]> = {
    en: ['hello', 'what is a docker volume', 'how do I create a kubernetes deployment', 'explain git branches',
        'what is an azure resource group', 'how does terraform state work', 'what is a python list comprehension',
        'what is SQL join', 'how much do the plans cost', 'how do I get my certificate', 'open the labs',
        'what is a virtual network in azure', 'how do I book an exam', 'what is CI/CD with jenkins',
        'write a bash script that backs up my home folder', 'explain quantum entanglement', 'thanks'],
    tr: ['merhaba', 'docker volume nedir', 'kubernetes pod nedir', 'git dalı nedir', 'teşekkürler'],
};
const pages: PageRef[] = [
    { id: 'labs', to: '/labs', label: 'Labs', about: 'Hands-on labs' }, { id: 'plans', to: '/plans', label: 'Plans', about: 'Subscription plans' },
    { id: 'exams', to: '/exams', label: 'Exams', about: 'Book and take exams' }, { id: 'courses', to: '/courses', label: 'Courses', about: 'All courses' },
];
const host = process.env.SSM_HOST || 'https://selfai2.pythonanywhere.com';
let t = Date.now();
const r = await fetch(`${host}/api/assistant/model/?lang=${lang}`, { headers: { Authorization: 'Token ' + process.env.AUTH_TOKEN } });
const model = await r.json();
if (!validModel(model)) { console.log('no model yet:', r.status, JSON.stringify(model).slice(0, 120)); process.exit(1); }
console.log(`model ${model.version}: ${model.docs.length} passages, downloaded+parsed in ${Date.now() - t} ms`);
t = Date.now();
const idx = await buildIndex(model.docs);
console.log(`index built in ${Date.now() - t} ms (${idx.postings.size} terms)\n`);
for (const q of QUESTIONS[lang] || QUESTIONS.en) {
    const t0 = performance.now();
    const d = decide(q, idx, pages);
    const ms = (performance.now() - t0).toFixed(1);
    const extra = d.kind === 'content' ? `${d.source.k}: ${d.source.t.slice(0, 60)} | scenes ${d.lesson?.scenes.length}` : d.kind === 'navigate' ? d.page.to
        : d.kind === 'ai' ? `${d.reason} (top: ${d.hits[0]?.doc.t.slice(0, 50) || '-'} cov ${d.hits[0]?.coverage.toFixed(2)} norm ${d.hits[0]?.norm.toFixed(2)})` : '';
    const say = 'say' in d ? d.say.slice(0, 150) : '';
    console.log(`[${d.kind.padEnd(9)}] ${ms.padStart(5)} ms  ${q}\n    ${extra}\n    ${say}`);
}

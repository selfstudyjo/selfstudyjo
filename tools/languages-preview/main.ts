// A browser preview of /languages with the network stubbed (the page needs an
// account and app 27). The view, its components, the theme system and the
// real content pack are used; only the service and the auth store are stubs.
//
//   npx vite --config tools/languages-preview/vite.config.ts
//   ?tool=talk|test|reports|log   ?state=new|progress   ?theme=<id>   ?lang=ar
import { createApp, h } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';
import LanguageLearning from '@/views/LanguageLearning.vue';
import AnimatedBackground from '@/components/AnimatedBackground.vue';
import '@/assets/css/theme.css';
import '@/assets/css/responsive.css';
import '@/style.css';
import '@/assets/css/ui.css';
import '@/assets/css/rtl.css';
import { THEMES, applyTheme } from '@/theme/apply';
import { i18n, initLocale } from '@/i18n/runtime';
import type { LocaleId } from '@/i18n/locales';

const params = new URLSearchParams(location.search);
applyTheme(THEMES.find(t => t.id === params.get('theme')) ?? THEMES[0]);
// initLocale, not setLocale: setLocale RELOADS the page on a change, by design.
localStorage.setItem('sfs-locale', (params.get('lang') || 'en') as LocaleId);

for (const k of Object.keys(localStorage)) if (k.startsWith('sfs-lang-')) localStorage.removeItem(k);
if (params.get('state') !== 'new') {
    const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
    localStorage.setItem('sfs-lang-current', JSON.stringify({ target: 'tr', native: 'en' }));
    localStorage.setItem('sfs-lang-progress:tr', JSON.stringify({
        target: 'tr', native: 'en', level: 'A1', xp: 640, days: [day(3), day(2), day(1), day(0)],
        cards: Object.fromEntries(['apple', 'banana', 'grapes', 'bread', 'cheese', 'egg', 'milk', 'water', 'coffee', 'rice']
            .map(id => [id, { box: 2, due: Date.now() + 1e8, seen: 3, right: 3 }])),
        done: { 'A1:grammar:a1-greetings': 1 },
    }));
    localStorage.setItem('sfs-lang-progress:ja', JSON.stringify({ target: 'ja', native: 'en', level: 'A1', xp: 120, days: [day(9)], cards: {}, done: {} }));
    localStorage.setItem('sfs-lang-plan', JSON.stringify(['fr']));
    localStorage.setItem('sfs-lang-sessions:tr', JSON.stringify([
        { id: 's1', at: Date.now() - 4e7, mode: 'test', level: 'A1', topic: 'Food & drink', seconds: 410,
          report: { schema: 1, mode: 'test', source: 'ai', turns: 6, words: 58, score: 72, cefr: 'A2', breakdown: { fluency: 68, grammar: 61, vocabulary: 80, interaction: 79 },
            summary: 'Solid answers with good vocabulary.', strengths: ['Good food vocabulary'], improvements: ['Verb endings'], corrections: [], next_steps: [] },
          transcript: [{ role: 'assistant', content: 'Ne yemeyi seversin?' }, { role: 'user', content: 'Elma ve ekmek severim.' }] },
        { id: 's2', at: Date.now() - 9e7, mode: 'talk', level: 'A1', topic: 'Travel', seconds: 300,
          report: { schema: 1, mode: 'talk', source: 'measured', turns: 4, words: 22, score: 44, cefr: '', breakdown: {}, summary: '', strengths: [], improvements: [], corrections: [], next_steps: [] },
          transcript: [] },
    ]));
}

const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/languages/:tool?', component: LanguageLearning }, { path: '/:all(.*)', component: { render: () => h('div') } }],
});
const app = createApp({ render: () => [h(AnimatedBackground), h('div', { class: 'main-content', style: 'position:relative;z-index:1' }, [h(RouterView)])] });
app.use(i18n);
app.use(router);
router.push('/languages' + (params.get('tool') ? '/' + params.get('tool') : ''));
Promise.all([router.isReady(), initLocale()]).then(() => app.mount('#app'));

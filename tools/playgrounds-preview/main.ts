import { createApp, h } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';
import { createPinia } from 'pinia';
import TopBar from '@/components/TopBar.vue';
import Playgrounds from '@/views/Playgrounds.vue';
import Playground from '@/views/Playground.vue';
import AnimatedBackground from '@/components/AnimatedBackground.vue';
import '@/assets/css/theme.css';
import '@/assets/css/responsive.css';
import '@/style.css';
import '@/assets/css/ui.css';
import '@/assets/css/labs.css';
import '@/assets/css/tour.css';
import '@/assets/css/assistant.css';
import '@/assets/css/rtl.css';
import { THEMES, applyTheme } from '@/theme/apply';
import { i18n, setLocale } from '@/i18n/runtime';
import type { LocaleId } from '@/i18n/locales';

const params = new URLSearchParams(location.search);
applyTheme(THEMES.find(t => t.id === params.get('theme')) ?? THEMES[0]);
setLocale((params.get('lang') || 'en') as LocaleId);
try { sessionStorage.removeItem('sfs-playgrounds'); } catch { /* fresh list each load */ }

const router = createRouter({
    history: createMemoryHistory(),
    routes: [
        { path: '/playgrounds', component: Playgrounds },
        { path: '/playground/:playgroundId', component: Playground, props: true },
        { path: '/:all(.*)', component: { render: () => h('div', { class: 'pp-blank' }, 'page') } },
    ],
});

const app = createApp({
    render: () => [
        h(AnimatedBackground),
        h('div', { class: 'app-container' }, [
            h('div', { class: 'main-content', style: 'padding:0' }, [h(TopBar), h(RouterView)]),
        ]),
    ],
});
app.use(createPinia());
app.use(i18n);
app.use(router);

const view = params.get('view') || 'index';
const start = view === 'play' ? `/playground/${params.get('id') || 'play-aws'}`
    : view === 'menu' ? '/home' : '/playgrounds';
router.replace(start).then(() => router.isReady()).then(() => {
    app.mount('#app');
    (window as any).__router = router;
});

/*
  `?drive=<question>` - run the ASSISTANT's demonstration for that question
  against this real playground, with the real driver (uiDriver.ts), and log
  every step's result. Proves her cursor operates the real interface.
*/
const driveQ = params.get('drive');
if (driveQ) {
    setTimeout(async () => {
        const [{ localDemo }, { UiDriver }] = await Promise.all([import('@/utils/realDemos'), import('@/utils/uiDriver')]);
        const script = localDemo(driveQ);
        if (!script) { console.log('[drive] no demo for', driveQ); return; }
        const dot = Object.assign(document.createElement('div'), { id: 'drive-dot' });
        dot.style.cssText = 'position:fixed;z-index:99999;width:14px;height:14px;border-radius:50%;background:#f43f5e;pointer-events:none;transition:all .5s';
        document.body.appendChild(dot);
        const d = new UiDriver(() => document.querySelector<HTMLElement>('#app'), {
            point: (x, y) => { dot.style.left = `${x}px`; dot.style.top = `${y}px`; },
            press: () => {}, note: (t) => console.log('[drive] note', t), say: async () => {}, alive: () => true,
        });
        let ok = 0, miss = 0;
        for (const st of script.steps) {
            const r = await d.step(st);
            if (r) ok++; else miss++;
            console.log('[drive]', r ? 'ok  ' : 'MISS', JSON.stringify(st).slice(0, 110));
        }
        console.log('[drive] done', ok, 'ok', miss, 'missed');
        document.title = `drive done ${ok}/${ok + miss}`;
    }, 4000);
}

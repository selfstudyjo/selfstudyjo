// Mounts the real RobloxTool.vue. See vite.config.ts.
import { createApp, h } from 'vue';
import { createWebHashHistory, createRouter, RouterView } from 'vue-router';
import RobloxTool from '@/views/RobloxTool.vue';
import AnimatedBackground from '@/components/AnimatedBackground.vue';
import '@/assets/css/theme.css';
import '@/assets/css/responsive.css';
import '@/style.css';
import '@/assets/css/ui.css';
import '@/assets/css/rtl.css';
import { THEMES, applyTheme } from '@/theme/apply';
import { i18n, setLocale } from '@/i18n/runtime';
import type { LocaleId } from '@/i18n/locales';

(window as any).__errors = [];
const params = new URLSearchParams(location.search);
applyTheme(THEMES.find((t) => t.id === params.get('theme')) ?? THEMES[0]);
setLocale((params.get('lang') || 'en') as LocaleId);

const router = createRouter({ history: createWebHashHistory(), routes: [{ path: '/', component: RobloxTool }] });
const tab = params.get('tab');
const app = createApp({ render: () => [h(AnimatedBackground), h('div', { class: 'main-content', style: 'height:100dvh;overflow-y:auto' }, [h(RouterView)])] });
app.use(i18n);
app.use(router);
router.replace({ path: '/', query: tab ? { tab } : {} }).then(() => app.mount('#app'));
window.addEventListener('error', (e) => (window as any).__errors.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => (window as any).__errors.push(String((e as PromiseRejectionEvent).reason)));

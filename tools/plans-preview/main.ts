// The real Plans.vue with app 22, app 23 and the session stubbed.
//   npx vite --config tools/plans-preview/vite.config.ts     ?offer=full|part|off &user=1 &need=1 &theme= &lang=
import { createApp, h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import AnimatedBackground from '@/components/AnimatedBackground.vue';
import '@/assets/css/theme.css'; import '@/assets/css/responsive.css'; import '@/style.css'; import '@/assets/css/ui.css'; import '@/assets/css/rtl.css';
import { THEMES, applyTheme } from '@/theme/apply';
import { i18n, initLocale } from '@/i18n/runtime';
const q = new URLSearchParams(location.search);
applyTheme(THEMES.find(t => t.id === q.get('theme')) ?? THEMES[0]);
localStorage.setItem('sfs-locale', q.get('lang') || 'en');
initLocale();
if (q.get('need')) sessionStorage.setItem('subscriptionRedirect', JSON.stringify({ requiredFeatures: ['career_feature'], from: '/cv-builder' }));
const { default: Plans } = await import('@/views/Plans.vue');
const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:all(.*)', component: { render: () => h('div') } }] });
const app = createApp({ render: () => [h(AnimatedBackground), h('div', { class: 'main-content' }, [h(Plans)])] });
app.use(i18n); app.use(router);
router.isReady().then(() => app.mount('#app'));

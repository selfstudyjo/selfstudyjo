// The assistant's lesson board on its own: ?scene=<n> ?theme=<id>. Not part of the app.
import { createApp, h } from 'vue';
import TeachBoard from '@/components/assistant/TeachBoard.vue';
import '@/assets/css/theme.css';
import '@/style.css';
import '@/assets/css/ui.css';
import { THEMES, applyTheme } from '@/theme/apply';
import { i18n } from '@/i18n/runtime';
import { normaliseLesson } from '@/utils/teachLesson';

const params = new URLSearchParams(location.search);
applyTheme(THEMES.find(t => t.id === params.get('theme')) ?? THEMES[0]);
const lesson = normaliseLesson({
    title: 'Microsoft Azure in five minutes',
    scenes: [
        { layout: 'hub', title: 'What is Azure?', say: 'Azure is Microsoft cloud: computers, storage and services you rent by the minute.',
          items: [{ icon: 'cloud', label: 'Azure' }, { icon: 'server', label: 'Virtual machines' }, { icon: 'database', label: 'SQL Database' },
                  { icon: 'hard-drive', label: 'Blob storage' }, { icon: 'network', label: 'Virtual network' }, { icon: 'shield', label: 'Defender' }] },
        { layout: 'flow', title: 'From code to cloud', say: 'You push code, a pipeline builds it and Azure runs it.',
          items: [{ icon: 'laptop', label: 'Your code' }, { icon: 'git-branch', label: 'GitHub' }, { icon: 'workflow', label: 'Pipeline' }, { icon: 'rocket', label: 'App Service' }] },
        { layout: 'stack', title: 'How it is organised', say: 'A tenant holds subscriptions, which hold resource groups, which hold resources.',
          items: [{ icon: 'building', label: 'Tenant (Entra ID)' }, { icon: 'credit-card', label: 'Subscription' }, { icon: 'folder', label: 'Resource group' }, { icon: 'box', label: 'Resources' }] },
        { layout: 'compare', title: 'IaaS vs PaaS', say: 'With IaaS you manage the machine; with PaaS Azure manages it for you.',
          items: [{ icon: 'server', label: 'VM' }, { icon: 'wrench', label: 'You patch' }, { icon: 'app-window', label: 'App Service' }, { icon: 'sparkles', label: 'Azure patches' }] },
        { layout: 'code', title: 'Try it', say: 'Create a resource group with the Azure CLI.', code: 'az login\naz group create --name demo-rg --location westeurope' },
    ],
    tips: ['Always put related resources in one resource group so you can delete them together.', 'Set a budget alert on day one.'],
    docs: [{ id: 'azure', query: 'resource groups' }, 'wikipedia'],
})!;
const app = createApp({ render: () => h(TeachBoard, { lesson, speak: () => new Promise(r => setTimeout(r, 400)), dir: 'ltr' }) });
app.use(i18n);
app.mount('#app');
const n = Number(params.get('scene') || 0);
setTimeout(() => { for (let i = 0; i < n; i++) (document.querySelector('[aria-label="Next"]') as HTMLElement)?.click(); }, 50);

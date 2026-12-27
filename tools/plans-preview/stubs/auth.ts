import { reactive } from 'vue';
const q = new URLSearchParams(location.search), offer = q.get('offer') || 'full';
const s = reactive({
    isAuthenticated: !!q.get('user'), user: q.get('user') ? { id: 'u', username: 'lina' } : null,
    freeMode: { active: offer !== 'off', enabled: true, ends_at: '2028-11-21T23:59:59Z', title: offer === 'part' ? 'Hands-on winter' : '', note: offer === 'part' ? '' : 'Unlock ALL our e-learning tools 100% FREE for 2 full years—get started now!', features: offer === 'part' ? ['lab_feature', 'exam_feature', 'runbook_feature'] : [] },
    refreshFreeMode: async () => s.freeMode, loadUserFeatures: async () => [], loadActiveSubscriptions: async () => [],
}) as any;
export const useAuthStore = () => s;

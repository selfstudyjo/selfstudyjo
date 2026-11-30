// Stand-in auth store: a signed-in, non-admin learner.
import { reactive } from 'vue';
const state = reactive({ user: { id: 'preview-user', user_id: 'preview-user', username: 'preview', is_admin: false }, isAuthenticated: true });
export function useAuthStore() { return state as any; }

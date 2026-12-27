/**
 * The browser half of utils/activityLog.ts: WHO is signed in, WHERE it is kept, and the page
 * visits. One small listener on the router; everything it records stays on this device.
 */
import type { Router } from 'vue-router';
import { clearActivity, logActivity, readActivity, type Activity } from '@/utils/activityLog';

let who: () => string = () => '';
const store = (): Storage | null => { try { return window.localStorage; } catch { return null; } };

export const note = (row: Omit<Activity, 'at'>): void => logActivity(store(), who(), row);
export const recentActivity = (): Activity[] => readActivity(store(), who());
export const forgetActivity = (): void => clearActivity(store(), who());

/** Called once from main.ts. `user` answers the signed-in account's id, or ''. */
export function installActivity(router: Router, user: () => string): void {
    who = user;
    let timer: ReturnType<typeof setTimeout> | null = null;
    router.afterEach((to) => {
        if (timer) clearTimeout(timer);
        // A page's own title arrives with its data. Under two seconds is passing through.
        timer = setTimeout(() => {
            if (router.currentRoute.value.path !== to.path) return;
            const h1 = document.querySelector('main h1, .main-content h1, h1')?.textContent?.trim();
            note({ kind: 'page', text: h1 || document.title.split('|')[0]!.trim() || to.path, to: to.path });
        }, 2500);
    });
}

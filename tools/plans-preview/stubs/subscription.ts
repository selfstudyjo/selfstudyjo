import cat from '../../../../selfstudysubscriptions/_plans_catalogue.json';
import tr from '../../../../selfstudysubscriptions/_plans_translations.json';
const T = tr as any;
const text = (r: any, keys: string[]) => { const o: any = {}; for (const k of keys) for (const [l, v] of Object.entries(T[r[k]] || {})) (o[l] ||= {})[k] = v; return o; };
const features = cat.features.map((f: any) => ({ external_id: f.name, ...f, translations: text(f, ['description']) }));
export const FREE_TRIAL_PLAN_ID = 'sfs-free-trial-7', FREE_TRIAL_DAYS = 7, FREE_TRIAL_PLAN_TITLE = 'Free Trial';
export const FREE_TRIAL_PLAN_DESCRIPTION = 'Every feature on the platform, free for 7 days. One trial per account — no card, no payment.';
export const isFreeTrialSubscription = () => false;
export const subscriptionService = {
    getFeatures: async () => features,
    getSubscriptionTypes: async () => cat.plans.map((p: any) => ({ ...p, translations: text(p, ['title', 'description']), features: p.features.map((n: string) => features.find((f: any) => f.name === n)) })),
    getUserSubscriptions: async () => [],
};

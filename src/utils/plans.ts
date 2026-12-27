/**
 * src/utils/plans.ts - what each plan sells, what the free offer opens, and which
 * plan to suggest. A plain module (no Vue, no DOM) so `npm run check:plans` drives it.
 *
 * Four facts here decide whether a student gets in, and every one fails silently:
 *
 *  - A FEATURE NAME IS AN IDENTIFIER. App 22 stores `lab_feature`, the router
 *    matches it, and the reader must never see it: the words are in
 *    `composables/planLabels.ts`.
 *  - `ai_feature` INCLUDES the career tools, the creator studio and the desktop apps.
 *    They were one feature until 2026-12-27; splitting them without this would have
 *    taken them away from everybody who had already paid.
 *  - THE OFFER IS NOT A SUBSCRIPTION. While it is active, its benefits need no
 *    subscription and never lead to the payment page; an offer with no list opens
 *    everything. `active` is app 22's word, and a remembered offer is trusted only
 *    until its own end date.
 *  - THE PRICE CEILING is 50 US dollars a year. Prices are stored in Jordanian
 *    dinars, which are pegged to the dollar, so the conversion is a constant.
 */

export type FeatureName =
    | 'runbook_feature' | 'exam_feature' | 'lab_feature' | 'ai_feature' | 'career_feature'
    | 'creator_feature' | 'research_flow_feature' | 'toastmasters_feature' | 'desktop_feature';

export interface FeatureInfo {
    name: FeatureName;
    icon: string;
    /** Where a student with this feature goes to use it. */
    to: string;
}

/** Every feature the platform sells, in the order the comparison table lists them. */
export const FEATURES: FeatureInfo[] = [
    { name: 'runbook_feature', icon: '📘', to: '/runbooks' },
    { name: 'exam_feature', icon: '🎓', to: '/exams' },
    { name: 'lab_feature', icon: '🧪', to: '/labs' },
    { name: 'career_feature', icon: '💼', to: '/job-interview' },
    { name: 'toastmasters_feature', icon: '🎤', to: '/toastmasters' },
    { name: 'ai_feature', icon: '🤖', to: '/ai-chat' },
    { name: 'creator_feature', icon: '🎮', to: '/roblox-tool' },
    { name: 'desktop_feature', icon: '🖥️', to: '/products' },
    { name: 'research_flow_feature', icon: '🔬', to: '/research' },
];

export const FEATURE_NAMES: string[] = FEATURES.map((f) => f.name);

const INCLUDES: Record<string, string[]> = {
    ai_feature: ['career_feature', 'creator_feature', 'desktop_feature'],
};

/** The features held, plus what they include. */
export function expandFeatures(names: Iterable<string>): string[] {
    const out = new Set<string>();
    for (const n of names) {
        if (!n) continue;
        out.add(n);
        for (const m of INCLUDES[n] || []) out.add(m);
    }
    return [...out];
}

/* ------------------------------------------------------------------ the offer */

export interface OfferLike {
    active: boolean;
    ends_at: string;
    features?: string[];
}

/** What the offer opens. No list = everything the platform sells. */
export function offerFeatures(offer: OfferLike | null | undefined): string[] {
    if (!offer?.active) return [];
    const listed = (offer.features || []).filter(Boolean);
    return listed.length ? expandFeatures(listed) : [...FEATURE_NAMES];
}

export function offerIsFull(offer: OfferLike | null | undefined): boolean {
    return !!offer?.active && !(offer.features || []).filter(Boolean).length;
}

/** True when the offer alone opens a page that needs all of these. */
export function offerCovers(offer: OfferLike | null | undefined, needed: string[]): boolean {
    if (!offer?.active) return false;
    if (offerIsFull(offer)) return true;
    const open = new Set(offerFeatures(offer));
    return needed.length > 0 && needed.every((n) => open.has(n));
}

/**
 * An offer read earlier, for when app 22 does not answer. A cold replica must not
 * send a student to the payment page in the middle of a free year. Its own end date
 * still ends it; a missing or unreadable date does not count as "for ever".
 */
export function rememberedOffer<T extends OfferLike>(saved: T | null | undefined, now: number): T | null {
    if (!saved?.active) return null;
    const ends = Date.parse(String(saved.ends_at || ''));
    return Number.isFinite(ends) && ends > now ? saved : null;
}

/* ------------------------------------------------------------------ the plans */

export interface PlanLike {
    external_id: string;
    title?: string;
    price: string | number;
    features?: { name?: string }[];
}

export const MAX_USD_PER_YEAR = 50;
/** The dinar has been pegged at 0.709 to the dollar since 1995. */
export const USD_PER_JOD = 1 / 0.709;

/** app 22 renders money as a string; an unreadable price sorts last. */
export function priceOf(plan: PlanLike): number {
    const v = Number.parseFloat(String(plan.price ?? ''));
    return Number.isFinite(v) ? v : Number.POSITIVE_INFINITY;
}

export function usdOf(jod: number): number {
    return Math.round(jod * USD_PER_JOD * 100) / 100;
}

export function planFeatures(plan: PlanLike): string[] {
    const held = new Set(expandFeatures((plan.features || []).map((f) => String(f?.name || ''))));
    const known = FEATURE_NAMES.filter((n) => held.has(n));
    // A feature added in the console before this build knows it is still shown.
    return [...known, ...[...held].filter((n) => !FEATURE_NAMES.includes(n))];
}

/** The plan with everything: it lacks nothing this platform sells. */
export function isFullPlan(plan: PlanLike): boolean {
    const held = new Set(planFeatures(plan));
    return FEATURE_NAMES.every((n) => held.has(n));
}

/** The cheapest paid plan that opens all of these, or null. */
export function cheapestPlanFor<T extends PlanLike>(needed: string[], plans: T[]): T | null {
    return plans
        .filter((p) => priceOf(p) > 0 && Number.isFinite(priceOf(p)))
        .filter((p) => { const held = new Set(planFeatures(p)); return needed.every((n) => held.has(n)); })
        .sort((a, b) => priceOf(a) - priceOf(b) || String(a.external_id).localeCompare(String(b.external_id)))[0] || null;
}

/** The paid plan most people should look at first: the cheapest one with the labs and the AI. */
export function popularPlanId(plans: PlanLike[]): string {
    return cheapestPlanFor(['lab_feature', 'ai_feature'], plans)?.external_id || '';
}

export function priceProblems(plans: PlanLike[]): string[] {
    return plans.filter((p) => Number.isFinite(priceOf(p)) && usdOf(priceOf(p)) > MAX_USD_PER_YEAR).map((p) => String(p.title || p.external_id));
}

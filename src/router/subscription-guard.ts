import { IS_DESKTOP } from '@/utils/desktop';
import type { NavigationGuardNext, RouteLocationNormalized } from 'vue-router';
import { useAuthStore } from '@/store/auth';
import { subscriptionService } from '@/services/subscription.service';
import { hasPaidAiPlan } from '@/utils/products';
import { offerCovers } from '@/utils/plans';

export async function subscriptionGuard(
    to: RouteLocationNormalized,
    from: RouteLocationNormalized,
    next: NavigationGuardNext
): Promise<void> {
    // The desktop app (utils/desktop.ts): every feature is included, always - no request.
    if (IS_DESKTOP) { next(); return; }
    const authStore = useAuthStore();

    const requiresSubscription = to.meta.requiresSubscription === true;
    const requiredFeatures = to.meta.requiredFeatures as string[] || [];

    /*
      ANY ACTIVE SUBSCRIPTION, no particular feature. Practice exams use it:
      anybody who is paying may practise. Checked before the "no features means
      no gate" early return below, which would otherwise wave it through.
    */
    if (requiresSubscription && to.meta.anySubscription === true) {
        if (!authStore.isAuthenticated || !authStore.user?.id) {
            next('/login');
            return;
        }
        // Practice papers are part of the exams benefit, so an offer with it is enough.
        if (offerCovers(await authStore.refreshFreeMode(), ['exam_feature'])) { next(); return; }
        const subs = await authStore.loadActiveSubscriptions();
        if (subs.length === 0 && !authStore.hasActiveSubscription) {
            sessionStorage.setItem('subscriptionRedirect', JSON.stringify({
                requiredFeatures: [],
                from: to.path,
            }));
            next('/plans');
            return;
        }
        next();
        return;
    }

    if (!requiresSubscription || requiredFeatures.length === 0) {
        next();
        return;
    }

    // SelfStudy E-Learning Desktop is free with an ACCOUNT (requiresAuth already ran):
    // its tab on the Products page needs no subscription. App 27 lists and signs only the
    // free products for an account without a paid plan, so the other tabs stay closed.
    if (to.path === '/products' && (to.query.tab === 'elearning' || to.query.tab === 'football'
        || (authStore.user?.is_admin === true && /^(mobile-admin|admin-desktop)$/.test(String(to.query.tab))))) {
        next();
        return;
    }

    if (!authStore.isAuthenticated || !authStore.user?.id) {
        next('/login');
        return;
    }

    // A FREE OFFER THAT INCLUDES THIS PAGE IS ENOUGH. Decided before any subscription is
    // read, so no other service being slow can send a student to the payment page for
    // something that is free today. When the offer ends app 22 says so and the plans apply.
    const offer = await authStore.refreshFreeMode();
    const needed = to.meta.paidPlanOnly === true ? ['desktop_feature'] : requiredFeatures;
    if (offerCovers(offer, needed)) {
        authStore.loadUserFeatures().catch(() => { /* the sidebar catches up later */ });
        next();
        return;
    }

    // Always refresh the union of features from ALL active (non-expired) subscriptions.
    // This ensures features added/removed by switching plans or activating a new
    // subscription are reflected immediately on navigation.
    await authStore.loadUserFeatures();

    const userFeatures = authStore.userFeatures;
    const missingFeatures = requiredFeatures.filter(f => !userFeatures.includes(f));

    if (missingFeatures.length > 0) {
        const redirectData = {
            requiredFeatures: missingFeatures,
            from: to.path
        };
        sessionStorage.setItem('subscriptionRedirect', JSON.stringify(redirectData));
        next('/plans');
        return;
    }

    // A PAID plan only (the desktop products): the free 7-day trial carries
    // ai_feature but must not reach this page.
    if (to.meta.paidPlanOnly === true) {
        const subs = await authStore.loadActiveSubscriptions();
        if (!hasPaidAiPlan(subs)) {
            sessionStorage.setItem('subscriptionRedirect', JSON.stringify({
                requiredFeatures: requiredFeatures,
                paidPlanOnly: true,
                from: to.path,
            }));
            next('/plans');
            return;
        }
    }

    next();
}

/**
 * Check if the user has access to a particular feature.
 * Considers features from ALL non-expired active subscriptions (union).
 */
export async function checkFeatureAccess(featureName: string): Promise<boolean> {
    const authStore = useAuthStore();
    if (!authStore.isAuthenticated || !authStore.user?.id) {
        return false;
    }
    // Always pull a fresh union so this matches the current state of all subs
    try {
        const features = await subscriptionService.getAllUserFeatures(authStore.user.id);
        // Keep the store in sync as well
        authStore.userFeatures = features;
        return features.includes(featureName);
    } catch (error) {
        console.error('Feature access check error:', error);
        return authStore.userFeatures.includes(featureName);
    }
}

export async function getActiveSubscription() {
    const authStore = useAuthStore();
    if (!authStore.isAuthenticated || !authStore.user?.id) {
        return null;
    }
    try {
        return await subscriptionService.getActiveUserSubscription(authStore.user.id);
    } catch (error) {
        console.error('Get active subscription error:', error);
        return null;
    }
}

/**
 * Get ALL non-expired active subscriptions for the user.
 */
export async function getAllActiveSubscriptions() {
    const authStore = useAuthStore();
    if (!authStore.isAuthenticated || !authStore.user?.id) {
        return [];
    }
    try {
        return await subscriptionService.getUsableSubscriptions(authStore.user.id);
    } catch (error) {
        console.error('Get all active subscriptions error:', error);
        return [];
    }
}
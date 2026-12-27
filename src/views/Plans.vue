<template>
  <div class="plans-container">
    <!-- Header -->
    <header class="header">
      <h1 class="title">{{ $t('Choose Your Plan') }}</h1>
      <p class="subtitle">{{ $t('Unlock your learning potential with the perfect plan tailored for your journey') }}</p>
    </header>

    <!-- Why the reader is here: a page they could not open sent them. -->
    <div v-if="needed" class="pl-need" role="status">
      <span aria-hidden="true">🔒</span>
      <p>
        {{ $t('That page needs: {v0}.', { v0: needed.labels }) }}
        <template v-if="needed.plan">{{ $t('The lowest-priced plan with it is {v0}.', { v0: td(needed.plan, 'title') }) }}</template>
      </p>
    </div>

    <!-- The free offer (app 22 /free-mode/): what is in it, until when, and that no
         subscription is needed for it. -->
    <section v-if="offer.active" class="pl-offer" aria-labelledby="pl-offer-title">
      <div class="pl-offer__main">
        <p class="pl-offer__tag">🎁 {{ $t('Free offer, active now') }}</p>
        <h2 id="pl-offer-title">{{ offer.title || (fullOffer ? $t('Everything on SelfStudyJo is free right now') : $t('These benefits are free right now')) }}</h2>
        <p v-if="offer.note" class="pl-offer__note">{{ offer.note }}</p>
        <p>{{ $t('Create an account, sign in and start. No subscription and no payment are needed until {v0}.', { v0: day(offer.ends_at) }) }}</p>
        <p class="pl-offer__after">{{ $t('After that date you need a plan to keep using them, unless you already have one.') }}</p>
        <div class="pl-offer__actions">
          <router-link v-if="!authStore.isAuthenticated" class="btn select-btn pl-offer__go" to="/register">{{ $t('Create a free account') }}</router-link>
          <router-link v-if="!authStore.isAuthenticated" class="pl-link" :to="{ path: '/login', query: { redirect: '/plans' } }">{{ $t('I already have an account') }}</router-link>
          <router-link v-else class="btn select-btn pl-offer__go" to="/">{{ $t('Start learning') }}</router-link>
        </div>
      </div>
      <div class="pl-offer__list">
        <h3>{{ $t('Included in the offer') }}</h3>
        <ul>
          <li v-for="f in offered" :key="f.name">
            <span class="pl-ico" aria-hidden="true">{{ f.icon }}</span>
            <component :is="authStore.isAuthenticated ? 'router-link' : 'span'" :to="authStore.isAuthenticated ? f.to : undefined" class="pl-offer__name">{{ featureLabel(f.name) }}</component>
          </li>
        </ul>
      </div>
    </section>

    <!-- Pending Payment Banner -->
    <div v-if="hasPendingPayment" class="pending-payment-banner" role="alert">
      <div class="banner-content">
        <div class="banner-icon" aria-hidden="true">⏳</div>
        <div class="banner-text">
          <h3>{{ $t('Payment Pending') }}</h3>
          <p>{{ $t('You have a pending payment for the') }} <strong>{{ pendingPaymentPlan?.title }}</strong> {{ $t('plan.') }}</p>
          <div class="banner-details">
            <span class="detail-item">
              {{ $t('Amount:') }} <strong>{{ $t('JOD {v0}', { v0: pendingPayment?.amount }) }}</strong>
            </span>
            <span class="detail-item">
              {{ $t('Status:') }} <span class="status pending">{{ pendingPayment?.status }}</span>
            </span>
            <span class="detail-item">
              {{ $t('Created: {v0}', { v0: formatDate(pendingPayment?.created_at || '') }) }}
            </span>
          </div>
        </div>
        <div class="banner-actions">
          <button @click="viewPaymentDetails" class="btn view-payment-btn" type="button">
            <span class="btn-icon" aria-hidden="true">🔍</span>
            <span>{{ $t('View Details') }}</span>
          </button>
          <button
            @click="cancelPayment(pendingPayment?.external_id || '')"
            class="btn cancel-payment-btn"
            :disabled="!!cancellingPayment"
            type="button"
          >
            <span class="btn-icon" aria-hidden="true">{{ cancellingPayment ? '⏳' : '✕' }}</span>
            <span>{{ cancellingPayment ? 'Cancelling...' : 'Cancel' }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading-container" role="status" aria-live="polite">
      <div class="loading-spinner" aria-hidden="true"></div>
      <p class="loading-text">{{ $t('Loading plans...') }}</p>
    </div>

    <!-- Error -->
    <div v-else-if="error" class="error-container" role="alert">
      <div class="error-icon" aria-hidden="true">⚠️</div>
      <h3 class="error-title">{{ $t('Unable to load plans') }}</h3>
      <p class="error-message">{{ error }}</p>
      <button @click="fetchPlans" class="btn retry-btn" type="button">
        <span class="btn-icon" aria-hidden="true">🔄</span>
        <span>{{ $t('Try Again') }}</span>
      </button>
    </div>

    <!-- Plans Grid -->
    <div v-else class="plans-grid">
      <article
        v-for="plan in sortedPlans"
        :key="plan.external_id"
        :class="['plan-card', {
          'disabled': !canSelectPlan(plan.external_id),
          'pending': hasPendingPaymentForPlan(plan.external_id),
          'free': isFreePlan(plan.external_id),
          'pl-full': !isFreePlan(plan.external_id) && isFullPlan(plan),
          'pl-wanted': needed?.plan?.external_id === plan.external_id
        }]"
        @mousemove="handleCardMove"
      >
        <div v-if="hasPendingPaymentForPlan(plan.external_id)" class="pending-badge">
          {{ $t('⏳ Pending') }}
        </div>
        <div v-else-if="isFreePlan(plan.external_id)" class="free-badge">
          {{ $t('✨ {v0} days free', { v0: FREE_TRIAL_DAYS }) }}
        </div>

        <div v-else-if="isFullPlan(plan)" class="free-badge pl-badge--full">{{ $t('Everything included') }}</div>
        <div v-else-if="plan.external_id === popularId" class="free-badge pl-badge--popular">{{ $t('Most popular') }}</div>

        <div class="plan-header">
          <h3 class="plan-title">{{ $td(plan) }}</h3>
          <div class="price">
            <span v-if="!isFreePlan(plan.external_id)" class="currency">JOD</span>
            <span class="amount">{{ isFreePlan(plan.external_id) ? $t('Free') : wholePrice(plan) }}</span>
            <span class="period">{{ periodLabel(plan.external_id) }}</span>
          </div>
          <p v-if="!isFreePlan(plan.external_id)" class="pl-usd">{{ $t('About {v0} a year, billed once a year', { v0: usd(plan) }) }}</p>
        </div>

        <div class="plan-description">
          <p>{{ $td(plan, 'description') }}</p>
        </div>

        <div class="plan-features">
          <h4 class="features-title">{{ $t('What\'s included') }}</h4>
          <ul class="features-list">
            <li v-for="name in planFeatures(plan)" :key="name" class="feature-item">
              <span class="feature-icon" aria-hidden="true">✓</span>
              <span>
                <span class="feature-name">{{ featureLabel(name, recordOf(plan, name)) }}</span>
              </span>
            </li>
          </ul>
        </div>

        <div class="plan-actions">
          <div v-if="!canSelectPlan(plan.external_id)" class="disabled-reason">
            <div class="reason-icon" aria-hidden="true">ⓘ</div>
            <div class="reason-text">{{ getDisabledReason(plan.external_id) }}</div>
          </div>

          <template v-else-if="freeNow(plan)">
            <p class="pl-now">{{ $t('Everything in this plan is free until {v0}.', { v0: day(offer.ends_at) }) }}</p>
            <router-link class="btn select-btn" :to="authStore.isAuthenticated ? '/' : '/register'">
              {{ authStore.isAuthenticated ? $t('Use it free') : $t('Create a free account') }}
            </router-link>
            <button v-if="!isFreePlan(plan.external_id)" type="button" class="pl-link" @click="selectPlan(plan)">{{ $t('Subscribe anyway (the year starts today)') }}</button>
          </template>

          <button
            v-else
            class="btn select-btn"
            @click="selectPlan(plan)"
            :disabled="isFreePlan(plan.external_id) && activatingFreeTrial"
            type="button"
          >
            <span class="btn-icon" aria-hidden="true">
              {{ isFreePlan(plan.external_id) ? (activatingFreeTrial ? '⏳' : '🎁') : '🚀' }}
            </span>
            <span>
              {{ isFreePlan(plan.external_id)
                ? (activatingFreeTrial ? $t('Starting...') : $t('Start Free Trial'))
                : $t('Select Plan') }}
            </span>
          </button>
        </div>
      </article>
    </div>

    <!-- The same facts side by side. Scrolls inside its own box on a phone. -->
    <section v-if="!loading && !error && paidPlans.length" class="pl-compare" aria-labelledby="pl-compare-title">
      <h2 id="pl-compare-title">{{ $t('Compare the plans') }}</h2>
      <div class="pl-compare__scroll" tabindex="0" role="region" :aria-label="$t('Compare the plans')">
        <table>
          <thead>
            <tr>
              <th scope="col">{{ $t('Benefit') }}</th>
              <th v-for="plan in paidPlans" :key="plan.external_id" scope="col" :class="{ 'is-full': isFullPlan(plan) }">
                {{ $td(plan) }}<small dir="ltr">JOD {{ wholePrice(plan) }}</small>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="f in FEATURES" :key="f.name">
              <th scope="row"><span class="pl-ico" aria-hidden="true">{{ f.icon }}</span> {{ featureLabel(f.name) }}<small>{{ featureDetail(f.name) }}</small></th>
              <td v-for="plan in paidPlans" :key="plan.external_id" :class="{ 'is-full': isFullPlan(plan) }">
                <span v-if="planFeatures(plan).includes(f.name)" class="pl-yes" :aria-label="$t('Included')">✓</span>
                <span v-else class="pl-no" :aria-label="$t('Not included')">–</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="pl-foot">{{ $t('Free with any account, no plan needed: every course and lesson, languages, roadmaps, drawing papers, messages and the newscast.') }}</p>
    </section>

    <!-- Current Subscriptions -->
    <section v-if="userSubscriptions.length > 0" class="current-subscriptions">
      <h3 class="subscriptions-title">{{ $t('Your Current Subscriptions') }}</h3>
      <div class="subscriptions-list">
        <div
          v-for="subscription in userSubscriptions"
          :key="subscription.external_id"
          class="subscription-item"
        >
          <div class="subscription-info">
            <h4 class="subscription-name">{{ $td(subscription.subscription_type) || subscription.title }}</h4>
            <p class="subscription-status">
              <span>{{ $t('Status:') }}</span>
              <span :class="['status', subscription.is_active ? 'active' : 'inactive']">
                {{ subscription.is_active ? 'Active' : 'Inactive' }}
              </span>
            </p>
            <p class="subscription-expiry">
              <span>{{ $t('Expires:') }}</span>
              <span>{{ formatDate(subscription.expire_date) }}</span>
            </p>
          </div>
          <div class="subscription-actions">
            <router-link :to="`/my-plans`" class="btn view-details-btn">
              <span class="btn-icon" aria-hidden="true">📄</span>
              <span>{{ $t('View Details') }}</span>
            </router-link>
          </div>
        </div>
      </div>
    </section>

    <!-- Payment History -->
    <section v-if="allPayments.length > 0" class="all-payments-section">
      <h3 class="payments-title">{{ $t('Payment History') }}</h3>
      <div class="payments-table" role="table">
        <div class="table-header" role="row">
          <div class="header-cell" role="columnheader">{{ $t('Payment ID') }}</div>
          <div class="header-cell" role="columnheader">{{ $t('Plan') }}</div>
          <div class="header-cell" role="columnheader">{{ $t('Amount') }}</div>
          <div class="header-cell" role="columnheader">{{ $t('Method') }}</div>
          <div class="header-cell" role="columnheader">{{ $t('Status') }}</div>
          <div class="header-cell" role="columnheader">{{ $t('Date') }}</div>
          <div class="header-cell" role="columnheader">{{ $t('Actions') }}</div>
        </div>

        <div class="table-body">
          <div
            v-for="payment in allPayments"
            :key="payment.external_id"
            class="table-row"
            :class="getPaymentRowClass(payment.status)"
            role="row"
          >
            <div class="table-cell" role="cell">
              <span class="cell-label">{{ $t('Payment ID') }}</span>
              <span class="cell-value payment-id">{{ truncateId(payment.external_id) }}</span>
            </div>
            <div class="table-cell" role="cell">
              <span class="cell-label">{{ $t('Plan') }}</span>
              <span class="cell-value plan-name">{{ getPlanTitle(payment.subscription_id) }}</span>
            </div>
            <div class="table-cell" role="cell">
              <span class="cell-label">{{ $t('Amount') }}</span>
              <span class="cell-value payment-amount">{{ $t('JOD {v0}', { v0: payment.amount }) }}</span>
            </div>
            <div class="table-cell" role="cell">
              <span class="cell-label">{{ $t('Method') }}</span>
              <span class="cell-value payment-method">{{ payment.payment_method }}</span>
            </div>
            <div class="table-cell" role="cell">
              <span class="cell-label">{{ $t('Status') }}</span>
              <span :class="['status', payment.status.toLowerCase()]">
                {{ payment.status }}
              </span>
            </div>
            <div class="table-cell" role="cell">
              <span class="cell-label">{{ $t('Date') }}</span>
              <span class="cell-value payment-date">{{ formatDate(payment.created_at) }}</span>
            </div>
            <div class="table-cell actions" role="cell">
              <span class="cell-label">{{ $t('Actions') }}</span>
              <button
                class="btn view-details-btn"
                @click="viewPaymentDetailsById(payment.external_id)"
                type="button"
                :aria-label="$t('View payment details')"
              >
                <span class="btn-icon" aria-hidden="true">👁️</span>
                <span>{{ $t('View') }}</span>
              </button>
              <button
                v-if="payment.status === 'PENDING'"
                @click="cancelPayment(payment.external_id)"
                class="btn cancel-btn-small"
                :disabled="cancellingPayment === payment.external_id"
                :title="cancellingPayment === payment.external_id ? 'Cancelling...' : 'Cancel payment'"
                type="button"
                :aria-label="$t('Cancel payment')"
              >
                {{ cancellingPayment === payment.external_id ? '⏳' : '✕' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '@/store/auth';
import {
  subscriptionService,
  isFreeTrialSubscription,
  FREE_TRIAL_PLAN_ID,
  FREE_TRIAL_DAYS,
  FREE_TRIAL_PLAN_TITLE,
  FREE_TRIAL_PLAN_DESCRIPTION,
  type SubscriptionType,
  type Subscription,
  type Feature,
} from '@/services/subscription.service';
import { paymentService, type Payment } from '@/services/payment.service';
import { d, t, td } from '@/i18n/runtime';
import { featureDetail, featureLabel } from '@/composables/planLabels';
import {
  FEATURES, cheapestPlanFor, isFullPlan, offerFeatures, offerIsFull, planFeatures, popularPlanId, priceOf as planPrice, usdOf,
} from '@/utils/plans';

const router = useRouter();
const authStore = useAuthStore();

const plans = ref<SubscriptionType[]>([]);
const allFeatures = ref<Feature[]>([]);
const userSubscriptions = ref<Subscription[]>([]);
const allPayments = ref<Payment[]>([]);
const pendingPayments = ref<Payment[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const cancellingPayment = ref<string | null>(null);
const activatingFreeTrial = ref(false);

/* ---- the free offer, and what brought the reader here ---- */
const offer = computed(() => authStore.freeMode);
const fullOffer = computed(() => offerIsFull(offer.value));
const offered = computed(() => { const open = new Set(offerFeatures(offer.value)); return FEATURES.filter(f => open.has(f.name)); });
/** Every benefit of this plan is in the running offer, so there is nothing to pay for. */
const freeNow = (plan: SubscriptionType): boolean => {
  if (!offer.value.active) return false;
  const open = new Set(offerFeatures(offer.value));
  const held = planFeatures(plan);
  return held.length > 0 && held.every(n => open.has(n));
};
const redirectNote = ref<{ requiredFeatures?: string[]; paidPlanOnly?: boolean } | null>(null);
const needed = computed(() => {
  const names = redirectNote.value?.paidPlanOnly ? ['desktop_feature'] : redirectNote.value?.requiredFeatures || [];
  if (!names.length) return null;
  return { labels: names.map(n => featureLabel(n)).join(', '), plan: cheapestPlanFor(names, plans.value) };
});
const paidPlans = computed(() => sortedPlans.value.filter(p => !isFreePlan(p.external_id)));
const popularId = computed(() => popularPlanId(plans.value));
const recordOf = (plan: SubscriptionType, name: string) => plan.features?.find(f => f.name === name);
const wholePrice = (plan: SubscriptionType) => { const p = planPrice(plan); return Number.isInteger(p) ? String(p) : Number.isFinite(p) ? p.toFixed(2) : plan.price; };
const usd = (plan: SubscriptionType) => `$${usdOf(planPrice(plan)).toFixed(0)}`;
const day = (iso: string) => (iso ? d(iso, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : '');

const fetchPlans = async () => {
  loading.value = true;
  error.value = null;

  try {
    const subscriptionTypes = await subscriptionService.getSubscriptionTypes();
    plans.value = subscriptionTypes;

    // The free card lists every feature on the platform, so it needs the
    // catalogue rather than a plan's slice of it. A failure here costs the
    // bullet list and nothing else, so it must not fail the page — and this
    // runs again after every cancel and every activation, so it is fetched
    // once rather than on each pass.
    if (allFeatures.value.length === 0) {
      subscriptionService.getFeatures()
        .then(features => { allFeatures.value = features; })
        .catch(err => console.warn('Could not load the feature list:', err));
    }

    if (authStore.user?.id) {
      const [subscriptions, payments] = await Promise.all([
        subscriptionService.getUserSubscriptions(authStore.user.id),
        paymentService.getUserPayments(authStore.user.id)
      ]);

      userSubscriptions.value = subscriptions;
      allPayments.value = payments;
      pendingPayments.value = payments.filter(payment => payment.status === 'PENDING');
    }
  } catch (err: any) {
    error.value = err.message || 'Failed to load plans';
    console.error('Error fetching plans:', err);
  } finally {
    loading.value = false;
  }
};

const isFreePlan = (planExternalId: string): boolean =>
  planExternalId === FREE_TRIAL_PLAN_ID;

/** `/ year` on a paid plan; the trial is not a year of anything. */
const periodLabel = (planExternalId: string): string =>
  isFreePlan(planExternalId) ? t('for {v0} days', { v0: FREE_TRIAL_DAYS }) : t('a year');

/**
 * The free card is built here rather than read from app 22.
 *
 * It is always on the page — including before anybody has ever activated one,
 * which is the moment the plan record does not exist yet
 * (`ensureFreeTrialPlan()` mints it on first use). Rendering it from the
 * catalogue would mean the offer appearing only after somebody had already
 * taken it.
 */
const freePlanCard = computed<SubscriptionType>(() => ({
  external_id: FREE_TRIAL_PLAN_ID,
  title: FREE_TRIAL_PLAN_TITLE,
  description: FREE_TRIAL_PLAN_DESCRIPTION,
  translations: plans.value.find(plan => isFreePlan(plan.external_id))?.translations,
  price: '0.00',
  features: allFeatures.value,
}));

const priceOf = (plan: SubscriptionType): number => {
  // Prices arrive as strings — app 22 renders a DecimalField the way DRF did,
  // so this is "19.90" and not 19.9. An unparseable one sorts last rather than
  // to the front, where a NaN would otherwise put it.
  const amount = Number.parseFloat(String(plan.price ?? ''));
  return Number.isFinite(amount) ? amount : Number.POSITIVE_INFINITY;
};

/** Cheapest first, free at the head. */
const sortedPlans = computed<SubscriptionType[]>(() => {
  // Filter the real free-trial record out of the catalogue: once anybody has
  // activated a trial the plan exists in app 22 and would otherwise render
  // twice, beside the static card.
  const paid = plans.value.filter(plan => !isFreePlan(plan.external_id));
  // While everything is free there is nothing to try out.
  return [...(fullOffer.value ? [] : [freePlanCard.value]), ...paid].sort((a, b) => {
    const byPrice = priceOf(a) - priceOf(b);
    if (byPrice !== 0) return byPrice;
    // A paid plan can also be 0.00, so the trial is pinned ahead of one.
    if (isFreePlan(a.external_id)) return -1;
    if (isFreePlan(b.external_id)) return 1;
    return String(a.title || '').localeCompare(String(b.title || ''));
  });
});

/** One trial per account, for the life of the account — expired still counts. */
const hasUsedFreeTrial = computed(() =>
  userSubscriptions.value.some(isFreeTrialSubscription));

const hasPendingPayment = computed(() => pendingPayments.value.length > 0);
const pendingPayment = computed(() => pendingPayments.value[0] || null);
const pendingPaymentPlan = computed(() => {
  if (!pendingPayment.value) return null;
  return plans.value.find(plan => plan.external_id === pendingPayment.value?.subscription_id);
});

const hasPendingPaymentForPlan = (planExternalId: string): boolean => {
  return pendingPayments.value.some(payment => payment.subscription_id === planExternalId);
};

const canSelectPlan = (planExternalId: string): boolean => {
  // If user is NOT authenticated, allow selecting the plan.
  // The click handler will redirect them to the login page.
  if (!authStore.isAuthenticated || !authStore.user?.id) {
    return true;
  }

  // The trial is governed by one question only. A pending payment on a paid
  // plan does not block it — there is nothing to pay here, so "finish paying
  // for the other one first" would be about a transaction that does not exist.
  if (isFreePlan(planExternalId)) {
    return !hasUsedFreeTrial.value;
  }

  const now = new Date();
  const hasActive = userSubscriptions.value.some(subscription => {
    const expireDate = new Date(subscription.expire_date);
    return subscription.subscription_type.external_id === planExternalId &&
           subscription.is_active &&
           expireDate > now;
  });

  if (hasActive) return false;
  if (hasPendingPaymentForPlan(planExternalId)) return false;
  if (pendingPayments.value.length > 0 && !hasPendingPaymentForPlan(planExternalId)) return false;

  return true;
};

const getDisabledReason = (planExternalId: string): string => {
  // Only authenticated users can ever see this reason now.
  if (isFreePlan(planExternalId)) {
    return `You have already used your ${FREE_TRIAL_DAYS}-day free trial — it is one per account.`;
  }

  const now = new Date();
  const hasActive = userSubscriptions.value.some(subscription => {
    const expireDate = new Date(subscription.expire_date);
    return subscription.subscription_type.external_id === planExternalId &&
           subscription.is_active &&
           expireDate > now;
  });

  if (hasActive) return 'You already have an active subscription for this plan';
  if (hasPendingPaymentForPlan(planExternalId)) return 'You have a pending payment for this plan';
  if (pendingPayments.value.length > 0 && !hasPendingPaymentForPlan(planExternalId)) {
    return 'Complete your pending payment on another plan first';
  }

  return 'Cannot select this plan';
};

const getPlanTitle = (planExternalId: string): string => {
  const plan = plans.value.find(p => p.external_id === planExternalId);
  return plan?.title || `Plan ${planExternalId.substring(0, 8)}...`;
};

const truncateId = (id: string): string => {
  if (!id) return '';
  return id.length > 12 ? `${id.substring(0, 8)}...` : id;
};

const getPaymentRowClass = (status: string): string => {
  switch (status) {
    case 'PENDING': return 'pending-row';
    case 'PAID': return 'paid-row';
    case 'VERIFIED': return 'verified-row';
    case 'REJECTED': return 'rejected-row';
    case 'EXPIRED': return 'expired-row';
    default: return '';
  }
};

/**
 * The free plan does not go to /payment, because there is nothing to pay.
 *
 * A visitor goes to `/register` rather than to `/login`: the offer is for a new
 * account, and sending somebody who has none to a sign-in form is a dead end.
 * The trial itself is created at email verification, for every new account —
 * see `VerifyEmail.vue`. Activating from here is the path for somebody who
 * already has an account and never got one (or whose activation failed at
 * verification, which is best effort by design).
 */
const selectFreePlan = async () => {
  if (!authStore.isAuthenticated || !authStore.user?.id) {
    router.push({ path: '/register', query: { plan: 'free' } });
    return;
  }

  if (hasUsedFreeTrial.value || activatingFreeTrial.value) return;

  activatingFreeTrial.value = true;
  try {
    const created = await subscriptionService.activateFreeTrial(
      authStore.user.id, authStore.user.username);

    if (created) {
      // The gates read the store's copy of the feature list, so refresh it
      // before navigating or the tools stay locked until the next reload.
      await Promise.allSettled([
        authStore.loadUserFeatures(),
        authStore.loadActiveSubscriptions(),
      ]);
      await fetchPlans();
      alert(`Your ${FREE_TRIAL_DAYS}-day free trial is active. Every feature is unlocked until `
        + `${new Date(created.expire_date).toLocaleDateString()}.`);
      router.push('/my-plans');
      return;
    }

    // `null` is the service refusing a second one. Re-read so the card
    // disables itself rather than staying clickable and refusing again.
    await fetchPlans();
    alert(`You have already used your ${FREE_TRIAL_DAYS}-day free trial.`);
  } catch (err: any) {
    console.error('Failed to activate the free trial:', err);
    alert(err?.message || 'Could not start your free trial. Please try again.');
  } finally {
    activatingFreeTrial.value = false;
  }
};

const selectPlan = (plan: SubscriptionType) => {
  if (isFreePlan(plan.external_id)) {
    selectFreePlan();
    return;
  }

  // If the user is NOT authenticated, redirect to login page with a redirect
  // back to /plans so they return here after signing in.
  if (!authStore.isAuthenticated || !authStore.user?.id) {
    router.push({
      path: '/login',
      query: {
        redirect: '/plans',
        message: 'You need to login first to select a plan.'
      }
    });
    return;
  }

  if (!canSelectPlan(plan.external_id)) return;

  router.push({
    path: '/payment',
    query: {
      plan: plan.external_id,
      title: plan.title,
      price: plan.price,
      description: plan.description
    }
  });
};

const formatDate = (dateString: string) => {
  if (!dateString) return '';
  return new Date(dateString).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const viewPaymentDetails = () => {
  if (pendingPayment.value) {
    router.push(`/my-plans#payment-${pendingPayment.value.external_id}`);
  }
};

const viewPaymentDetailsById = (paymentExternalId: string) => {
  router.push(`/my-plans#payment-${paymentExternalId}`);
};

const cancelPayment = async (paymentExternalId: string) => {
  if (!paymentExternalId || !authStore.user?.id) return;

  if (!confirm('Are you sure you want to cancel this payment? This action cannot be undone.')) {
    return;
  }

  cancellingPayment.value = paymentExternalId;

  try {
    await paymentService.cancelPayment(paymentExternalId, `Cancelled by user on ${new Date().toLocaleDateString()}`);
    alert('Payment cancelled successfully!');
    await fetchPlans();
  } catch (err: any) {
    console.error('Error cancelling payment:', err);

    if (err.status === 400) {
      try {
        if (confirm('Update failed. Would you like to try deleting the payment instead?')) {
          await paymentService.deletePayment(paymentExternalId);
          alert('Payment deleted successfully!');
          await fetchPlans();
        }
      } catch (deleteErr) {
        alert('Failed to cancel payment. Please try again or contact support.');
      }
    } else {
      alert('Failed to cancel payment. Please try again or contact support.');
    }
  } finally {
    cancellingPayment.value = null;
  }
};

/** Interactive hover spotlight */
const handleCardMove = (e: MouseEvent) => {
  const target = e.currentTarget as HTMLElement;
  if (!target) return;
  const rect = target.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * 100;
  const y = ((e.clientY - rect.top) / rect.height) * 100;
  target.style.setProperty('--mx', `${x}%`);
  target.style.setProperty('--my', `${y}%`);
};

onMounted(() => {
  // Left by the route guard; read once, so a later visit to this page is not told it again.
  try {
    redirectNote.value = JSON.parse(sessionStorage.getItem('subscriptionRedirect') || 'null');
    sessionStorage.removeItem('subscriptionRedirect');
  } catch { /* nothing to explain */ }
  fetchPlans();
  authStore.refreshFreeMode(true).catch(() => { /* off */ });
});
</script>

<style src="@/assets/css/plans.css"></style>

<style scoped>
/* Everything here is `pl-` and scoped: plans.css is loaded globally. */
.pl-need, .pl-offer, .pl-compare { max-width: 1440px; margin-inline: auto; }
.pl-need { display: flex; gap: 0.75rem; align-items: center; padding: 0.85rem 1.1rem; border-radius: 0.9rem; color: var(--sfs-text, #fff);
  background: rgb(var(--sfs-warning-rgb, 251 191 36) / 0.14); border: 1px solid rgb(var(--sfs-warning-rgb, 251 191 36) / 0.45); }
.pl-need p { margin: 0; }
.pl-offer { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: clamp(1rem, 3vw, 2.5rem); margin-block: 1.25rem; padding: clamp(1.1rem, 3vw, 2.25rem);
  border-radius: 1.4rem; color: var(--sfs-text, #fff); background: rgb(var(--sfs-success-rgb, 16 185 129) / 0.1); border: 1px solid rgb(var(--sfs-success-rgb, 16 185 129) / 0.45); }
.pl-offer h2 { margin: 0.35rem 0 0.6rem; font-size: clamp(1.4rem, 1.1rem + 1.4vw, 2.1rem); line-height: 1.2; color: var(--sfs-text, #fff); text-wrap: balance; }
.pl-offer h3 { margin: 0 0 0.6rem; font-size: 1rem; color: var(--sfs-text, #fff); }
.pl-offer p { margin: 0 0 0.5rem; }
.pl-offer__tag { display: inline-block; padding: 0.3rem 0.8rem; border-radius: 99px; font-weight: 700; font-size: 0.85rem; color: var(--sfs-on-success, #04210f); background: var(--sfs-success, #10b981); }
.pl-offer__note { font-weight: 600; unicode-bidi: plaintext; }
.pl-offer__after { color: var(--sfs-text-muted, #cbd5e1); font-size: 0.92rem; }
.pl-offer__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem; margin-top: 1rem; }
.pl-offer__go { width: auto; }
.pl-offer__list ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
.pl-offer__list li { display: flex; gap: 0.6rem; align-items: center; min-width: 0; }
.pl-offer__name { color: var(--sfs-text, #fff); overflow-wrap: anywhere; }
a.pl-offer__name { text-decoration: underline; text-underline-offset: 3px; text-decoration-color: rgb(var(--sfs-success-rgb, 16 185 129) / 0.7); }
.pl-ico { flex: none; }
.pl-usd { margin: 0.3rem 0 0; color: var(--sfs-text-muted, #cbd5e1); font-size: 0.88rem; }
.pl-full { border-color: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.75) !important; border-width: 2px; }
.pl-wanted { outline: 3px solid var(--sfs-warning, #f59e0b); outline-offset: 3px; }
.pl-badge--full { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); text-transform: none; letter-spacing: 0; }
.pl-badge--popular { background: var(--sfs-info, #4ecdc4); color: var(--sfs-on-info, #06262a); text-transform: none; letter-spacing: 0; }
.plan-header { padding-top: 2.4rem; }
.pl-compare tbody th small { display: block; margin-top: 0.15rem; font-weight: 400; font-size: 0.84rem; color: var(--sfs-text-muted, #cbd5e1); max-width: 34rem; }
.pl-now { margin: 0 0 0.6rem; color: var(--sfs-success-text, #6ee7b7); font-weight: 600; font-size: 0.92rem; }
.pl-link { background: none; border: 0; padding: 0.6rem 0.25rem; min-height: 44px; display: inline-flex; align-items: center; font: inherit; font-size: 0.9rem; cursor: pointer; color: var(--sfs-accent-text, #a5b4fc); text-decoration: underline; text-underline-offset: 3px; }
.pl-compare { margin-block: 2.5rem; color: var(--sfs-text, #fff); }
.pl-compare h2 { margin: 0 0 1rem; font-size: clamp(1.25rem, 1rem + 1vw, 1.7rem); color: var(--sfs-text, #fff); }
.pl-compare__scroll { overflow-x: auto; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.16); border-radius: 1rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); }
.pl-compare table { width: 100%; min-width: 56rem; border-collapse: collapse; }
.pl-compare th, .pl-compare td { padding: 0.7rem 0.8rem; border-bottom: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.12); text-align: center; }
.pl-compare th:first-child { text-align: start; font-weight: 600; }
.pl-compare thead th { font-size: 0.92rem; vertical-align: bottom; }
.pl-compare thead small { display: block; margin-top: 0.2rem; font-weight: 500; color: var(--sfs-text-muted, #cbd5e1); }
.pl-compare tr:last-child th, .pl-compare tr:last-child td { border-bottom: 0; }
.pl-compare .is-full { background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.14); }
.pl-yes { color: var(--sfs-success-text, #6ee7b7); font-weight: 800; font-size: 1.1rem; }
.pl-no { color: var(--sfs-text-muted, #94a3b8); }
.pl-foot { margin: 0.9rem 0 0; color: var(--sfs-text-muted, #cbd5e1); }
@media (max-width: 820px) { .pl-offer { grid-template-columns: minmax(0, 1fr); } }
</style>

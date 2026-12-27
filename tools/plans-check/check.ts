/**
 * npm run check:plans - who gets in, what the offer opens, and the price ceiling.
 * Reads the catalogue app 22 is seeded from when that repo is checked out beside this one.
 */
import fs from 'node:fs';
import {
    FEATURE_NAMES, cheapestPlanFor, expandFeatures, isFullPlan, offerCovers, offerFeatures, offerIsFull,
    planFeatures, popularPlanId, priceOf, priceProblems, rememberedOffer, usdOf,
} from '@/utils/plans';
import { hasPaidAiPlan } from '@/utils/products';

let passed = 0, failed = 0;
const check = (name: string, ok: unknown, got?: unknown) => { if (ok) passed++; else { failed++; console.log(`  FAIL ${name}`, got === undefined ? '' : JSON.stringify(got)); } };
const plan = (id: string, price: string, names: string[]) => ({ external_id: id, title: id, price, features: names.map(name => ({ name })) });

// ---- the split must not take anything away from people who already paid
const pro = plan('pro', '20.00', ['ai_feature', 'exam_feature', 'lab_feature', 'runbook_feature']);
for (const f of ['career_feature', 'creator_feature', 'desktop_feature']) check(`ai_feature still includes ${f}`, planFeatures(pro).includes(f));
check('a career plan does not open the AI', !expandFeatures(['career_feature']).includes('ai_feature'));
check('expanding twice changes nothing', expandFeatures(expandFeatures(['ai_feature'])).length === expandFeatures(['ai_feature']).length);

// ---- the offer
const full = { active: true, ends_at: '2099-01-01T00:00:00Z' };
check('an offer with no list opens every feature', FEATURE_NAMES.every(f => offerCovers(full, [f])) && offerIsFull(full));
check('...and a page needing a feature this build does not know', offerCovers(full, ['next_year_feature']));
const labs = { ...full, features: ['lab_feature'] };
check('an offer of the labs opens the labs', offerCovers(labs, ['lab_feature']));
check('...and nothing else', !offerCovers(labs, ['ai_feature']) && !offerCovers(labs, ['lab_feature', 'exam_feature']) && !offerIsFull(labs));
check('a page with no named feature is not opened by a partial offer', !offerCovers(labs, []));
check('an offer that is off opens nothing', !offerCovers({ ...full, active: false }, ['lab_feature']) && offerFeatures({ ...full, active: false }).length === 0);
check('no offer at all opens nothing', !offerCovers(null, ['lab_feature']) && offerFeatures(undefined).length === 0);
check('an offer of the AI includes what the AI includes', offerCovers({ ...full, features: ['ai_feature'] }, ['desktop_feature']));

// ---- when app 22 does not answer
const now = Date.parse('2027-01-01T00:00:00Z');
check('a remembered offer stands until its own end date', rememberedOffer({ active: true, ends_at: '2027-02-01T00:00:00Z' }, now) !== null);
check('...and not after it', rememberedOffer({ active: true, ends_at: '2026-12-31T23:59:59Z' }, now) === null);
check('one with no readable end is not for ever', rememberedOffer({ active: true, ends_at: '' }, now) === null && rememberedOffer({ active: true, ends_at: 'soon' }, now) === null);
check('one that was off stays off', rememberedOffer({ active: false, ends_at: '2099-01-01T00:00:00Z' }, now) === null && rememberedOffer(null, now) === null);

// ---- suggesting a plan
const starter = plan('starter', '10.00', ['exam_feature', 'runbook_feature']), all = plan('all', '30.00', FEATURE_NAMES), trial = plan('trial', '0.00', FEATURE_NAMES);
check('the cheapest plan with the feature is suggested', cheapestPlanFor(['exam_feature'], [all, pro, starter])?.external_id === 'starter');
check('the free trial is never the suggestion', cheapestPlanFor(['research_flow_feature'], [trial, all])?.external_id === 'all');
check('no plan with it: no suggestion', cheapestPlanFor(['nothing_feature'], [all]) === null);
check('the popular plan has labs and AI at the lowest price', popularPlanId([all, starter, pro]) === 'pro');
check('only the plan with everything is the full one', isFullPlan(all) && !isFullPlan(pro));
check('an unreadable price sorts last', priceOf(plan('x', 'abc', [])) === Infinity);
check('a price over $50 a year is reported', priceProblems([plan('dear', '36.00', [])]).length === 1 && priceProblems([plan('ok', '35.00', [])]).length === 0, usdOf(35));

// ---- the desktop applications
const sub = (p: any) => ({ subscription_type: p });
check('a plan with the desktop apps alone opens Products', hasPaidAiPlan([sub(plan('d', '9.00', ['desktop_feature']))]));
check('the free trial does not', !hasPaidAiPlan([sub({ ...trial, external_id: 'sfs-free-trial-7' })]));

// ---- the guard: the offer is decided BEFORE any subscription is read
const src = (f: string) => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const guard = src('src/router/subscription-guard.ts');
const at = guard.indexOf('offerCovers(offer, needed)');
check('the guard asks the offer first', at > 0 && at < guard.indexOf('await authStore.loadUserFeatures()'));
const service = src('src/services/subscription.service.ts');
check('every replica is asked about the offer', /withReplicas\(22,[\s\S]{0,160}\/free-mode\//.test(service));
check('an outage falls back to the remembered offer', /rememberedOffer\(/.test(service));
check('no page prints a feature identifier', !/\{\{\s*(feature|f)\.name\s*\}\}/.test(src('src/views/Plans.vue')));
const router = src('src/router/index.ts');
for (const m of router.matchAll(/requiredFeatures: \[([^\]]*)\]/g)) for (const n of m[1].split(',').map(x => x.trim().replace(/'/g, '')).filter(Boolean)) {
    if (!FEATURE_NAMES.includes(n)) check(`the router's ${n} is sold by a plan`, false);
}

// ---- the catalogue app 22 is seeded from
const file = '../selfstudysubscriptions/_plans_catalogue.json';
if (fs.existsSync(file)) {
    const cat = JSON.parse(fs.readFileSync(file, 'utf8'));
    const plans = cat.plans.map((p: any) => plan(p.title, p.price, p.features));
    check('it sells exactly the features this build knows', JSON.stringify(cat.features.map((f: any) => f.name).sort()) === JSON.stringify([...FEATURE_NAMES].sort()));
    check('there are several plans, all different', plans.length >= 5 && new Set(cat.plans.map((p: any) => [...p.features].sort().join())).size === plans.length);
    check('exactly one plan has everything', plans.filter(isFullPlan).length === 1);
    check('and it is the dearest', plans.every((p: any) => priceOf(p) <= priceOf(plans.find(isFullPlan))));
    check('no plan is over $50 a year', priceProblems(plans).length === 0, priceProblems(plans));
    check('a plan never costs more than one that includes all of it', plans.every((a: any) => plans.every((b: any) => a === b || !planFeatures(a).every(f => planFeatures(b).includes(f)) || priceOf(a) < priceOf(b))));
} else console.log('  skip  the app 22 catalogue (../selfstudysubscriptions is not checked out)');
console.log(`\ncheck:plans  ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

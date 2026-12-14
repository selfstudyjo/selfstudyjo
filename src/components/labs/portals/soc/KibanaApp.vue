<template>
  <div class="kb" dir="ltr">
    <header class="kb-top">
      <span class="kb-logo" aria-hidden="true">◆</span>
      <span class="kb-brand">elastic</span>
      <span class="kb-crumbs">{{ crumb }}</span>
      <span class="kb-top__spacer"></span>
      <span class="kb-space" title="Kibana space">Space: SOC</span>
      <span class="kb-avatar" title="SOC analyst">SA</span>
    </header>

    <div class="kb-body">
      <nav class="kb-nav" aria-label="Kibana">
        <div class="kb-nav__group">Analytics</div>
        <button type="button" class="kb-nav__item" :class="{ 'is-active': page === 'discover' }" @click="go('discover')">Discover</button>
        <div class="kb-nav__group">Security</div>
        <button v-for="p in SEC" :key="p.id" type="button" class="kb-nav__item" :class="{ 'is-active': page === p.id }" @click="go(p.id)">{{ p.label }}</button>
      </nav>

      <main class="kb-main">
        <!-- ===== Discover ===== -->
        <section v-if="page === 'discover'">
          <div class="kb-bar">
            <select v-model="index" class="kb-dv" aria-label="Data view">
              <option v-for="i in indices" :key="i" :value="i">{{ i }}</option>
            </select>
            <input v-model="lucene" class="kb-query" type="search" placeholder="Search with Lucene, e.g. process.name:powershell.exe AND NOT user.name:svc_*"
                   aria-label="Lucene query" @keydown.enter="search" />
            <span class="kb-lang" title="Query language">Lucene</span>
            <button type="button" class="kb-btn kb-btn--fill" :disabled="busy" @click="search">Refresh</button>
          </div>
          <div class="kb-samples">
            <span class="kb-muted">Examples:</span>
            <button v-for="s in LUCENE_SAMPLES" :key="s.q" type="button" class="kb-chip" @click="index = s.i; lucene = s.q">{{ s.label }}</button>
          </div>
          <p v-if="error" class="kb-error" role="alert">{{ error }}</p>
          <div class="kb-discover">
            <aside class="kb-fields" aria-label="Fields">
              <h3>Available fields</h3>
              <p v-if="!luceneResult" class="kb-muted">Run a search to list the fields.</p>
              <button v-for="f in (luceneResult ? luceneResult.columns : [])" :key="f" type="button" class="kb-field" :title="'Add ' + f + ' to the query'" @click="addField(f)">
                <span class="kb-field__t" aria-hidden="true">t</span>{{ f }}
              </button>
            </aside>
            <div class="kb-results">
              <div v-if="luceneResult" class="kb-hits"><b>{{ luceneResult.total }}</b> hits</div>
              <div v-if="luceneResult" class="kb-tablewrap">
                <table class="kb-table">
                  <thead><tr><th v-for="c in luceneResult.columns" :key="c">{{ c }}</th></tr></thead>
                  <tbody><tr v-for="(r, ri) in luceneResult.rows" :key="ri"><td v-for="(v, ci) in r" :key="ci">{{ v }}</td></tr></tbody>
                </table>
              </div>
              <p v-else class="kb-empty">Choose a data view, type a Lucene query and press Refresh.</p>
            </div>
          </div>
        </section>

        <!-- ===== Timelines: EQL ===== -->
        <section v-else-if="page === 'eql'">
          <h1>Timelines — Correlation (EQL)</h1>
          <p class="kb-muted">Event Query Language over the endpoint and network indices. A <code>sequence by host.name</code> query finds ordered events on one host.</p>
          <textarea v-model="eql" class="kb-code" rows="6" spellcheck="false" aria-label="EQL query"></textarea>
          <div class="kb-row">
            <button type="button" class="kb-btn kb-btn--fill" :disabled="busy" @click="runEql">Run</button>
            <button v-for="s in EQL_SAMPLES" :key="s.label" type="button" class="kb-chip" @click="eql = s.q">{{ s.label }}</button>
          </div>
          <p v-if="error" class="kb-error" role="alert">{{ error }}</p>
          <div v-if="eqlResult" class="kb-tablewrap">
            <div class="kb-hits"><b>{{ eqlResult.total }}</b> events</div>
            <table class="kb-table">
              <thead><tr><th v-for="c in eqlResult.columns" :key="c">{{ c }}</th></tr></thead>
              <tbody><tr v-for="(r, ri) in eqlResult.rows" :key="ri"><td v-for="(v, ci) in r" :key="ci">{{ v }}</td></tr></tbody>
            </table>
          </div>
        </section>

        <!-- ===== Rules ===== -->
        <section v-else-if="page === 'rules'">
          <h1>Detection rules (SIEM)</h1>
          <table class="kb-table kb-table--wide">
            <thead><tr><th>Rule</th><th>Type</th><th>Severity</th><th>MITRE ATT&amp;CK</th><th>Hits (7d)</th><th>Precision</th><th>Enabled</th><th></th></tr></thead>
            <tbody>
              <tr v-for="r in rules" :key="r.name">
                <td><b>{{ r.name }}</b><div class="kb-muted kb-mono">{{ r.query }}</div></td>
                <td>{{ TYPE[r.lang] || r.lang }}</td>
                <td><span class="kb-sev" :class="'is-' + String(r.severity).toLowerCase()">{{ r.severity }}</span></td>
                <td class="kb-mono">{{ r.mitre || '—' }}</td>
                <td>{{ r.hits }}</td>
                <td>{{ r.tested ? r.precision + '%' : 'not tested' }}</td>
                <td>
                  <button type="button" class="kb-switch" :class="{ 'is-on': r.enabled }" role="switch" :aria-checked="r.enabled ? 'true' : 'false'" :aria-label="'Enable ' + r.name" :disabled="busy"
                          @click="run(cli(['rule', r.enabled ? 'disable' : 'enable', r.name]), r.enabled ? 'Rule disabled' : 'Rule enabled')"></button>
                </td>
                <td><button type="button" class="kb-btn" :disabled="busy" @click="run(cli(['rule', 'test', r.name]), 'Preview complete')">Preview</button></td>
              </tr>
              <tr v-if="!rules.length"><td colspan="8" class="kb-empty">No custom rules yet.</td></tr>
            </tbody>
          </table>

          <h2>Create new rule</h2>
          <form class="kb-form" @submit.prevent="createRule">
            <label>Rule type
              <select v-model="form.lang"><option value="lucene">Custom query (Lucene)</option><option value="eql">Event correlation (EQL)</option></select>
            </label>
            <label v-if="form.lang === 'lucene'">Index patterns
              <select v-model="form.index"><option v-for="i in indices" :key="i" :value="i">{{ i }}</option></select>
            </label>
            <label class="kb-form__wide">{{ form.lang === 'eql' ? 'EQL query' : 'Custom query' }}
              <textarea v-model="form.query" rows="3" spellcheck="false" :placeholder="form.lang === 'eql' ? 'sequence by host.name [...] [...]' : 'process.command_line:*lsass*'"></textarea>
            </label>
            <label>Name<input v-model="form.name" placeholder="Lsass-Dump" /></label>
            <label>Severity
              <select v-model="form.severity"><option v-for="s in SEVERITIES" :key="s">{{ s }}</option></select>
            </label>
            <label>MITRE ATT&amp;CK technique<input v-model="form.mitre" placeholder="T1003.001" /></label>
            <div class="kb-form__wide"><button type="submit" class="kb-btn kb-btn--fill" :disabled="busy || !form.name.trim() || !form.query.trim()">Create rule</button></div>
          </form>
        </section>

        <!-- ===== Alerts ===== -->
        <section v-else-if="page === 'alerts'">
          <h1>Alerts</h1>
          <table class="kb-table kb-table--wide">
            <thead><tr><th>Rule</th><th>Severity</th><th>Status</th><th>Host / user</th><th>@timestamp</th></tr></thead>
            <tbody>
              <tr v-for="a in alerts" :key="a.id">
                <td><b>{{ a.title }}</b><div class="kb-muted">{{ a.id }}</div></td>
                <td><span class="kb-sev" :class="'is-' + String(a.severity).toLowerCase()">{{ a.severity }}</span></td>
                <td>{{ a.status }}<span v-if="a.classification" class="kb-muted"> · {{ a.classification }}</span></td>
                <td class="kb-mono">{{ a.entities.host || a.entities.user || a.entities.ip || '—' }}</td>
                <td class="kb-mono">{{ String(a.time).replace('T', ' ').replace('Z', '') }}</td>
              </tr>
            </tbody>
          </table>
          <p class="kb-muted">Triage and classify alerts in the SOC console or the Defender portal; this list is the same queue.</p>
        </section>

        <pre v-if="output" class="kb-out">{{ output }}</pre>
      </main>
    </div>

    <div class="kb-toasts" aria-live="polite">
      <div v-for="f in api.flashes.value" :key="f.id" class="kb-toast" :class="'is-' + f.type"><b>{{ f.title }}</b><span v-if="f.detail"> {{ f.detail }}</span><button type="button" class="kb-toast__x" aria-label="Dismiss" @click="api.dismiss(f.id)">×</button></div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Elastic Security (Kibana) over the AeroNova SOC engine: Discover with data
 * views and Lucene, the EQL correlation editor, and SIEM detection rules. Every
 * action runs the command the SOC console accepts (`lucene`, `eql`, `rule ...`).
 */
import { computed, reactive, ref } from 'vue';
import { cli, pick, rows } from '@/utils/portalKit';

const props = defineProps<{ view: Record<string, any>; api: any; tool: any; busy?: boolean }>();
const emit = defineEmits<{ (e: 'location', url: string): void; (e: 'refresh'): void }>();
const api = props.api;

const SEC = [{ id: 'alerts', label: 'Alerts' }, { id: 'rules', label: 'Rules' }, { id: 'eql', label: 'Timelines (EQL)' }];
const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];
const TYPE: Record<string, string> = { lucene: 'Custom query', eql: 'Event correlation', kql: 'KQL (Sentinel)', sigma: 'Sigma' };
const LUCENE_SAMPLES = [
    { label: 'Office spawning PowerShell', i: 'logs-endpoint*', q: 'process.name:powershell.exe AND process.parent.name:WINWORD.EXE' },
    { label: 'LSASS access', i: 'logs-endpoint*', q: 'process.command_line:*lsass*' },
    { label: 'Uploads ≥ 100 MB', i: 'logs-network*', q: 'SentBytes:>=100000000' },
    { label: 'Group changes', i: 'winlogbeat*', q: 'event.code:4728' },
];
const EQL_SAMPLES = [
    { label: 'Single event', q: 'process where process.name == "procdump64.exe"' },
    { label: 'Macro → C2 sequence', q: 'sequence by host.name with maxspan=5m\n  [process where process.parent.name : "WINWORD.EXE" and process.name : "powershell.exe"]\n  [network where destination.ip == "45.137.21.9"]' },
];
const LOCATIONS: Record<string, string> = {
    discover: 'https://kibana.aeronova.local/app/discover', alerts: 'https://kibana.aeronova.local/app/security/alerts',
    rules: 'https://kibana.aeronova.local/app/security/rules', eql: 'https://kibana.aeronova.local/app/security/timelines',
};
const CRUMBS: Record<string, string> = { discover: 'Discover', alerts: 'Security / Alerts', rules: 'Security / Rules', eql: 'Security / Timelines' };

const page = ref('discover');
const index = ref('logs-endpoint*');
const lucene = ref(LUCENE_SAMPLES[0].q);
const eql = ref(EQL_SAMPLES[1].q);
const error = ref('');
const output = ref('');
const form = reactive({ lang: 'lucene', index: 'logs-endpoint*', query: '', name: '', severity: 'High', mitre: '' });

const busy = computed(() => Boolean(props.busy));
const crumb = computed(() => CRUMBS[page.value] || '');
const indices = computed(() => pick<string[]>(props.view, 'indices', ['logs-endpoint*']));
const rules = computed(() => rows<any>(props.view, 'rules').filter(r => r.lang === 'lucene' || r.lang === 'eql'));
const alerts = computed(() => rows<any>(props.view, 'alerts'));
const last = computed(() => pick<any>(props.view, 'last', null));
const luceneResult = computed(() => (last.value && last.value.lang === 'lucene' && !last.value.error ? last.value : null));
const eqlResult = computed(() => (last.value && last.value.lang === 'eql' && !last.value.error ? last.value : null));

function go(id: string) { page.value = id; error.value = ''; output.value = ''; emit('location', LOCATIONS[id] || LOCATIONS.discover); }

async function run(command: string, success: string) {
    const result = await api.exec(command, { success });
    output.value = result?.ok ? String(result.output || '') : '';
    return result;
}
async function search() {
    error.value = '';
    const q = lucene.value.trim();
    const result = await api.exec(cli(['lucene', q ? `${index.value}: ${q}` : `${index.value}: *`]), { quiet: true });
    if (!result?.ok) error.value = String(result?.error || 'The search failed');
}
async function runEql() {
    error.value = '';
    const result = await api.exec(cli(['eql', eql.value.trim().replace(/\s*\n\s*/g, ' ')]), { quiet: true });
    if (!result?.ok) error.value = String(result?.error || 'The query failed');
}
function addField(field: string) {
    const term = `${field}:*`;
    lucene.value = lucene.value.trim() ? `${lucene.value.trim()} AND ${term}` : term;
}
async function createRule() {
    const flags: Record<string, string> = { '--lang': form.lang, '--query': form.query.trim().replace(/\s*\n\s*/g, ' '), '--severity': form.severity };
    if (form.lang === 'lucene') flags['--index'] = form.index;
    if (form.mitre.trim()) flags['--mitre'] = form.mitre.trim();
    const r = await run(cli(['rule', 'create', form.name.trim()], flags), 'Rule created');
    if (r?.ok) { form.name = ''; form.query = ''; form.mitre = ''; }
}
</script>

<style scoped>
.kb { position: relative; --kb-primary: #0b64dd; --kb-text: #343741; --kb-muted: #69707d; --kb-line: #d3dae6; --kb-bg: #f7f8fc; --kb-nav: #ffffff;
  display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--kb-bg); color: var(--kb-text);
  font: 14px/1.45 Inter, 'Segoe UI', system-ui, sans-serif; }
.kb-top { display: flex; align-items: center; gap: 0.75rem; padding: 0 1rem; height: 48px; background: #fff; border-bottom: 1px solid var(--kb-line); flex-wrap: wrap; }
.kb-logo { color: #f04e98; font-size: 18px; }
.kb-brand { font-weight: 700; letter-spacing: 0.02em; }
.kb-crumbs { color: var(--kb-muted); }
.kb-top__spacer { flex: 1; }
.kb-space { font-size: 12px; padding: 2px 8px; border: 1px solid var(--kb-line); border-radius: 4px; }
.kb-avatar { width: 28px; height: 28px; border-radius: 50%; background: #e7664c; color: #fff; display: grid; place-items: center; font-size: 12px; font-weight: 600; }
.kb-body { flex: 1; min-height: 0; display: grid; grid-template-columns: 210px minmax(0, 1fr); }
.kb-nav { background: var(--kb-nav); border-right: 1px solid var(--kb-line); padding: 0.75rem 0.5rem; overflow-y: auto; min-height: 0; }
.kb-nav__group { font-size: 11px; text-transform: uppercase; color: var(--kb-muted); padding: 0.75rem 0.5rem 0.25rem; letter-spacing: 0.04em; }
.kb-nav__item { display: block; width: 100%; text-align: left; background: none; border: 0; padding: 6px 10px; border-radius: 4px; color: var(--kb-text); cursor: pointer; font: inherit; }
.kb-nav__item:hover { background: #eef2f7; }
.kb-nav__item.is-active { background: #e6f0ff; color: var(--kb-primary); font-weight: 600; }
.kb-main { overflow: auto; min-height: 0; padding: 1rem 1.25rem; }
h1 { font-size: 22px; font-weight: 600; margin: 0 0 0.75rem; color: var(--kb-text); }
h2 { font-size: 17px; margin: 1.5rem 0 0.5rem; color: var(--kb-text); }
h3 { font-size: 13px; margin: 0 0 0.5rem; color: var(--kb-text); }
.kb-bar { display: flex; gap: 0.5rem; align-items: stretch; flex-wrap: wrap; }
.kb-dv, .kb-query, .kb-form input, .kb-form select, .kb-form textarea, .kb-code { font: inherit; color: var(--kb-text); background: #fbfcfd; border: 1px solid var(--kb-line); border-radius: 6px; padding: 6px 10px; }
.kb-dv { min-width: 10rem; }
.kb-query { flex: 1 1 18rem; min-width: 0; font-family: Menlo, Consolas, monospace; font-size: 13px; }
.kb-lang { align-self: center; font-size: 12px; color: var(--kb-muted); border: 1px solid var(--kb-line); border-radius: 4px; padding: 2px 6px; }
.kb-btn { font: inherit; border: 1px solid var(--kb-line); background: #fff; color: var(--kb-primary); border-radius: 6px; padding: 6px 12px; cursor: pointer; }
.kb-btn--fill { background: var(--kb-primary); border-color: var(--kb-primary); color: #fff; font-weight: 600; }
.kb-btn:disabled { opacity: 0.55; cursor: default; }
.kb-chip { font: inherit; font-size: 12px; border: 1px solid var(--kb-line); background: #fff; color: var(--kb-text); border-radius: 12px; padding: 2px 10px; cursor: pointer; }
.kb-samples, .kb-row { display: flex; gap: 0.4rem; flex-wrap: wrap; align-items: center; margin: 0.6rem 0; }
.kb-muted { color: var(--kb-muted); font-size: 12px; }
.kb-mono { font-family: Menlo, Consolas, monospace; font-size: 12px; overflow-wrap: anywhere; }
.kb-error { color: #bd271e; background: #f8e9e9; border-radius: 6px; padding: 6px 10px; }
.kb-discover { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 1rem; margin-top: 0.5rem; min-height: 0; }
.kb-fields { background: #fff; border: 1px solid var(--kb-line); border-radius: 6px; padding: 0.6rem; max-height: 60vh; overflow-y: auto; }
.kb-field { display: flex; gap: 6px; align-items: center; width: 100%; background: none; border: 0; padding: 3px 4px; text-align: left; font: inherit; font-size: 12px; color: var(--kb-text); cursor: pointer; border-radius: 4px; overflow-wrap: anywhere; }
.kb-field:hover { background: #eef2f7; }
.kb-field__t { width: 16px; height: 16px; border-radius: 3px; background: #e0e5ee; display: grid; place-items: center; font-size: 10px; flex: 0 0 auto; }
.kb-results { min-width: 0; }
.kb-hits { margin-bottom: 0.4rem; }
.kb-tablewrap { overflow: auto; max-width: 100%; background: #fff; border: 1px solid var(--kb-line); border-radius: 6px; }
.kb-table { border-collapse: collapse; width: 100%; font-size: 12px; background: #fff; }
.kb-table th { text-align: left; font-weight: 600; padding: 6px 8px; border-bottom: 1px solid var(--kb-line); white-space: nowrap; background: #f5f7fa; }
.kb-table td { padding: 6px 8px; border-bottom: 1px solid #edf0f5; vertical-align: top; min-width: 7rem; max-width: 32rem; overflow-wrap: anywhere; }
.kb-table--wide { border: 1px solid var(--kb-line); border-radius: 6px; }
.kb-empty { color: var(--kb-muted); padding: 1rem; text-align: center; }
.kb-code { width: 100%; box-sizing: border-box; font-family: Menlo, Consolas, monospace; font-size: 13px; }
.kb-sev { font-size: 11px; border-radius: 4px; padding: 1px 6px; background: #e0e5ee; }
.kb-sev.is-high { background: #f8d9cf; color: #8a2c13; } .kb-sev.is-critical { background: #bd271e; color: #fff; }
.kb-sev.is-medium { background: #fdeccb; color: #6b4b00; } .kb-sev.is-low { background: #d6efe9; color: #1f5f50; }
.kb-switch { width: 36px; height: 20px; border-radius: 10px; border: 0; background: #98a2b3; position: relative; cursor: pointer; }
.kb-switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: left 0.15s; }
.kb-switch.is-on { background: var(--kb-primary); } .kb-switch.is-on::after { left: 18px; }
.kb-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: 0.75rem; background: #fff; border: 1px solid var(--kb-line); border-radius: 6px; padding: 1rem; }
.kb-form label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; min-width: 0; }
.kb-form__wide { grid-column: 1 / -1; }
.kb-form textarea { font-family: Menlo, Consolas, monospace; font-size: 13px; }
.kb-out { white-space: pre-wrap; background: #fff; border: 1px solid var(--kb-line); border-radius: 6px; padding: 0.75rem; font-size: 12px; margin-top: 1rem; color: var(--kb-text); overflow-wrap: anywhere; }
code { font-family: Menlo, Consolas, monospace; background: #eef2f7; color: var(--kb-text); padding: 0 4px; border-radius: 3px; }
.kb-toasts { position: absolute; right: 12px; bottom: 12px; display: grid; gap: 6px; z-index: 5; max-width: min(24rem, 90%); }
.kb-toast { background: #fff; border: 1px solid var(--kb-line); border-left: 4px solid var(--kb-primary); border-radius: 6px; padding: 8px 28px 8px 10px; font-size: 13px; position: relative; color: var(--kb-text); box-shadow: 0 2px 8px rgba(0,0,0,0.12); }
.kb-toast.is-error { border-left-color: #bd271e; } .kb-toast.is-success { border-left-color: #00726b; }
.kb-toast__x { position: absolute; top: 4px; right: 6px; border: 0; background: none; font-size: 16px; cursor: pointer; color: var(--kb-muted); }
@media (max-width: 820px) {
  .kb-body { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .kb-nav { display: flex; flex-wrap: wrap; gap: 4px; border-right: 0; border-bottom: 1px solid var(--kb-line); padding: 0.4rem; }
  .kb-nav__group { display: none; }
  .kb-nav__item { width: auto; }
  .kb-discover { grid-template-columns: minmax(0, 1fr); }
  .kb-fields { max-height: 10rem; }
}
</style>

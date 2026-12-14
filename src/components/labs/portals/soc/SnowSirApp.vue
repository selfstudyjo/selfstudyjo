<template>
  <div class="sn" dir="ltr">
    <header class="sn-top">
      <span class="sn-logo">servicenow</span>
      <nav class="sn-menu" aria-label="ServiceNow">
        <span>All</span><span>Favorites</span><span>History</span><span class="is-on">Security Operations</span>
      </nav>
      <span class="sn-top__spacer"></span>
      <span class="sn-scope">Security Incident Response</span>
      <span class="sn-avatar" title="SOC analyst">SA</span>
    </header>

    <div class="sn-body">
      <aside class="sn-side" aria-label="Security Incident navigation">
        <p class="sn-side__title">Security Incident</p>
        <button type="button" class="sn-side__item" :class="{ 'is-on': page === 'list' && filter === 'open' }" @click="list('open')">Open incidents</button>
        <button type="button" class="sn-side__item" :class="{ 'is-on': page === 'list' && filter === 'mine' }" @click="list('mine')">Assigned to my groups</button>
        <button type="button" class="sn-side__item" :class="{ 'is-on': page === 'list' && filter === 'all' }" @click="list('all')">All</button>
        <button type="button" class="sn-side__item" :class="{ 'is-on': page === 'new' }" @click="openNew">Create New</button>
        <p class="sn-side__title">SOC</p>
        <p class="sn-side__note">SOC incidents escalated from Defender XDR / Sentinel arrive here with their alerts and evidence as observables.</p>
      </aside>

      <main class="sn-main">
        <!-- ===== List ===== -->
        <section v-if="page === 'list'">
          <div class="sn-listhead">
            <h1>Security Incidents</h1>
            <span class="sn-crumb">All &gt; {{ filterLabel }}</span>
            <span class="sn-top__spacer"></span>
            <button type="button" class="sn-btn sn-btn--primary" @click="openNew">New</button>
          </div>
          <table class="sn-table">
            <thead><tr><th>Number</th><th>Short description</th><th>Priority</th><th>State</th><th>Category</th><th>Assignment group</th><th>Assigned to</th><th>SOC incident</th></tr></thead>
            <tbody>
              <tr v-for="s in shown" :key="s.number">
                <td><button type="button" class="sn-link" @click="open(s.number)">{{ s.number }}</button></td>
                <td>{{ s.short }}</td>
                <td><span class="sn-prio" :class="'is-p' + s.priority">{{ s.priority_name }}</span></td>
                <td>{{ s.state }}</td><td>{{ s.category }}</td><td>{{ s.group }}</td>
                <td>{{ s.assigned_to || '(empty)' }}</td><td>{{ s.incident || '' }}</td>
              </tr>
              <tr v-if="!shown.length"><td colspan="8" class="sn-empty">No records to display</td></tr>
            </tbody>
          </table>
        </section>

        <!-- ===== New record ===== -->
        <section v-else-if="page === 'new'" class="sn-form">
          <div class="sn-formhead"><button type="button" class="sn-back" @click="list(filter)" aria-label="Back">‹</button>
            <h1>Security Incident <span class="sn-muted">New record</span></h1>
            <span class="sn-top__spacer"></span>
            <button type="button" class="sn-btn sn-btn--primary" :disabled="busy" @click="submitNew">Submit</button></div>
          <div class="sn-grid">
            <label class="sn-wide">* Short description<input v-model="draft.short" /></label>
            <label>Category<select v-model="draft.category"><option v-for="c in categories" :key="c">{{ c }}</option></select></label>
            <label>Assignment group<select v-model="draft.group"><option v-for="g in groups" :key="g">{{ g }}</option></select></label>
            <label>Impact<select v-model.number="draft.impact"><option :value="1">1 - High</option><option :value="2">2 - Medium</option><option :value="3">3 - Low</option></select></label>
            <label>Urgency<select v-model.number="draft.urgency"><option :value="1">1 - High</option><option :value="2">2 - Medium</option><option :value="3">3 - Low</option></select></label>
            <label>Priority<input :value="PRIORITY[matrix(draft.impact, draft.urgency)]" readonly /></label>
            <label>Related alerts<input v-model="draft.alerts" placeholder="A-1001" /></label>
            <label>SOC incident<input v-model="draft.incident" placeholder="INC-1" /></label>
            <label class="sn-wide">Description<textarea v-model="draft.description" rows="3"></textarea></label>
          </div>
          <p v-if="error" class="sn-error">{{ error }}</p>
          <p class="sn-muted">Priority is calculated from Impact and Urgency (data lookup), it is not typed.</p>
        </section>

        <!-- ===== Record ===== -->
        <section v-else-if="page === 'record' && rec" class="sn-form">
          <div class="sn-formhead"><button type="button" class="sn-back" @click="list(filter)" aria-label="Back">‹</button>
            <h1>Security Incident <span class="sn-muted">{{ rec.number }}</span></h1>
            <span class="sn-top__spacer"></span>
            <button type="button" class="sn-btn" :disabled="busy || rec.state === 'Closed'" @click="save">Update</button></div>

          <ol class="sn-flow" aria-label="Phases">
            <li v-for="s in phases" :key="s" :class="{ 'is-done': phaseIndex(s) < phaseIndex(rec.state), 'is-now': s === rec.state }">{{ s }}</li>
          </ol>

          <div class="sn-grid">
            <label>Number<input :value="rec.number" readonly /></label>
            <label>Opened<input :value="rec.opened" readonly /></label>
            <label class="sn-wide">Short description<input :value="rec.short" readonly /></label>
            <label>Category<input :value="rec.category" readonly /></label>
            <label>State<select v-model="edit.state" :disabled="rec.state === 'Closed'"><option v-for="s in phases.slice(0, -1)" :key="s">{{ s }}</option></select></label>
            <label>Impact<select v-model.number="edit.impact" :disabled="rec.state === 'Closed'"><option :value="1">1 - High</option><option :value="2">2 - Medium</option><option :value="3">3 - Low</option></select></label>
            <label>Urgency<select v-model.number="edit.urgency" :disabled="rec.state === 'Closed'"><option :value="1">1 - High</option><option :value="2">2 - Medium</option><option :value="3">3 - Low</option></select></label>
            <label>Priority<input :value="PRIORITY[matrix(edit.impact, edit.urgency)]" readonly /></label>
            <label>Assignment group<select v-model="edit.group" :disabled="rec.state === 'Closed'"><option v-for="g in groups" :key="g">{{ g }}</option></select></label>
            <label>Assigned to<input v-model="edit.assign" :disabled="rec.state === 'Closed'" placeholder="you" /></label>
            <label>SOC incident<input :value="rec.incident || ''" readonly /></label>
            <label>Alerts<input :value="(rec.alerts || []).join(', ')" readonly /></label>
          </div>

          <div class="sn-tabs" role="tablist">
            <button v-for="t in TABS" :key="t.id" type="button" role="tab" class="sn-tab" :class="{ 'is-on': tab === t.id }" @click="tab = t.id">{{ t.label }}<span class="sn-count">{{ tabCount(t.id) }}</span></button>
          </div>

          <div v-if="tab === 'notes'" class="sn-panel">
            <label class="sn-wide">Work notes<textarea v-model="edit.note" rows="3" :disabled="rec.state === 'Closed'" placeholder="Visible to the security team"></textarea></label>
            <button type="button" class="sn-btn" :disabled="busy || !edit.note.trim()" @click="postNote">Post</button>
            <ul class="sn-stream"><li v-for="(n, i) in [...rec.work_notes].reverse()" :key="i"><b>Work notes</b> · SOC analyst<div>{{ n }}</div></li></ul>
          </div>
          <div v-else-if="tab === 'obs'" class="sn-panel">
            <table class="sn-table"><thead><tr><th>Type</th><th>Value</th></tr></thead>
              <tbody><tr v-for="(o, i) in rec.observables" :key="i"><td>{{ o.type }}</td><td class="sn-mono">{{ o.value }}</td></tr>
                <tr v-if="!rec.observables.length"><td colspan="2" class="sn-empty">No observables</td></tr></tbody></table>
            <div class="sn-inline">
              <select v-model="obs.type" aria-label="Observable type"><option v-for="t in OBS" :key="t">{{ t }}</option></select>
              <input v-model="obs.value" placeholder="Value" class="sn-mono" aria-label="Observable value" />
              <button type="button" class="sn-btn" :disabled="busy || !obs.value.trim()" @click="addObs">Add observable</button>
            </div>
          </div>
          <div v-else-if="tab === 'tasks'" class="sn-panel">
            <table class="sn-table"><thead><tr><th>Number</th><th>Short description</th><th>Assignment group</th><th>State</th></tr></thead>
              <tbody><tr v-for="t in rec.tasks" :key="t.number"><td>{{ t.number }}</td><td>{{ t.short }}</td><td>{{ t.group }}</td><td>{{ t.state }}</td></tr>
                <tr v-if="!rec.tasks.length"><td colspan="4" class="sn-empty">No response tasks</td></tr></tbody></table>
            <div class="sn-inline">
              <input v-model="task.short" placeholder="Isolate WS-OPS-07" aria-label="Task" />
              <select v-model="task.group" aria-label="Task group"><option v-for="g in groups" :key="g">{{ g }}</option></select>
              <button type="button" class="sn-btn" :disabled="busy || !task.short.trim()" @click="addTask">Add response task</button>
            </div>
          </div>
          <div v-else class="sn-panel">
            <p v-if="rec.state === 'Closed'"><b>{{ rec.close_code }}</b> — {{ rec.close_notes }}</p>
            <template v-else>
              <label>Close code<select v-model="close.code"><option v-for="c in closeCodes" :key="c">{{ c }}</option></select></label>
              <label class="sn-wide">Close notes<textarea v-model="close.notes" rows="3" placeholder="Root cause, scope, actions taken"></textarea></label>
              <button type="button" class="sn-btn sn-btn--primary" :disabled="busy" @click="closeRec">Close incident</button>
            </template>
          </div>
        </section>
      </main>
    </div>

    <div class="sn-toasts" aria-live="polite">
      <div v-for="f in api.flashes.value" :key="f.id" class="sn-toast" :class="'is-' + f.type"><b>{{ f.title }}</b><span v-if="f.detail"> {{ f.detail }}</span><button type="button" class="sn-toast__x" aria-label="Dismiss" @click="api.dismiss(f.id)">×</button></div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * ServiceNow Security Operations - Security Incident Response (SIR) - over the
 * AeroNova SOC engine. Records are the ones `snow sir` creates; every button
 * runs that command, so console and portal share one set of rules (the
 * priority matrix, the phase order, closure requirements).
 */
import { computed, reactive, ref, watch } from 'vue';
import { cli, pick, rows } from '@/utils/portalKit';

const props = defineProps<{ view: Record<string, any>; api: any; tool: any; busy?: boolean }>();
const emit = defineEmits<{ (e: 'location', url: string): void; (e: 'refresh'): void }>();
const api = props.api;

const PRIORITY: Record<number, string> = { 1: '1 - Critical', 2: '2 - High', 3: '3 - Moderate', 4: '4 - Low', 5: '5 - Planning' };
const TABS = [{ id: 'notes', label: 'Activity' }, { id: 'obs', label: 'Observables' }, { id: 'tasks', label: 'Response Tasks' }, { id: 'close', label: 'Closure Information' }];
const OBS = ['ip', 'domain', 'url', 'sha256', 'host', 'user', 'email'];

const page = ref('list');
const filter = ref('open');
const selected = ref('');
const tab = ref('notes');
const error = ref('');
const draft = reactive({ short: '', category: 'Malware', group: 'SOC L2', impact: 2, urgency: 2, alerts: '', incident: '', description: '' });
const edit = reactive({ state: 'Analysis', impact: 2, urgency: 2, group: 'SOC L2', assign: '', note: '' });
const obs = reactive({ type: 'ip', value: '' });
const task = reactive({ short: '', group: 'IT Operations' });
const close = reactive({ code: 'Resolved - true positive', notes: '' });

const busy = computed(() => Boolean(props.busy));
const sirs = computed(() => rows<any>(props.view, 'sir'));
const categories = computed(() => pick<string[]>(props.view, 'sir_categories', ['Other']));
const groups = computed(() => pick<string[]>(props.view, 'groups', ['SOC L2']));
const phases = computed(() => pick<string[]>(props.view, 'sir_states', ['Analysis', 'Closed']));
const closeCodes = computed(() => pick<string[]>(props.view, 'close_codes', []));
const rec = computed(() => sirs.value.find(s => s.number === selected.value) || null);
const shown = computed(() => sirs.value.filter(s => filter.value === 'all' ? true
    : filter.value === 'mine' ? ['SOC L2', 'SIRT'].includes(s.group) && s.state !== 'Closed' : s.state !== 'Closed'));
const filterLabel = computed(() => ({ open: 'State != Closed', mine: 'Assignment group is SOC L2 or SIRT', all: 'All' } as Record<string, string>)[filter.value]);

function matrix(i: number, u: number) {
    const t: Record<string, number> = { '1,1': 1, '1,2': 2, '2,1': 2, '1,3': 3, '2,2': 3, '3,1': 3, '2,3': 4, '3,2': 4, '3,3': 5 };
    return t[i + ',' + u] || 4;
}
function phaseIndex(s: string) { return phases.value.indexOf(s); }
function tabCount(id: string) {
    if (!rec.value) return '';
    return id === 'notes' ? rec.value.work_note_count : id === 'obs' ? rec.value.observables.length : id === 'tasks' ? rec.value.task_count : '';
}
function loc(path: string) { emit('location', 'https://aeronova.service-now.com/now/sir/' + path); }
function list(f: string) { filter.value = f; page.value = 'list'; loc('list/sn_si_incident'); }
function openNew() { error.value = ''; page.value = 'new'; loc('record/sn_si_incident/-1'); }
function open(number: string) { selected.value = number; tab.value = 'notes'; page.value = 'record'; loc('record/sn_si_incident/' + number); }
watch(rec, r => {
    if (!r) return;
    edit.state = r.state === 'Closed' ? 'Review' : r.state; edit.impact = r.impact; edit.urgency = r.urgency;
    edit.group = r.group; edit.assign = r.assigned_to || ''; edit.note = '';
}, { immediate: true });

async function submitNew() {
    error.value = '';
    const result = await api.exec(cli(['snow', 'sir', 'create'], {
        '--short': draft.short.trim(), '--category': draft.category, '--impact': draft.impact, '--urgency': draft.urgency,
        '--group': draft.group, '--alert': draft.alerts.trim(), '--incident': draft.incident.trim(), '--description': draft.description.trim(),
    }), { success: 'Security incident created' });
    if (!result?.ok) { error.value = String(result?.error || ''); return; }
    const created = sirs.value[sirs.value.length - 1];
    draft.short = ''; draft.description = ''; draft.alerts = ''; draft.incident = '';
    if (created) open(created.number);
}
function save() {
    if (!rec.value) return;
    const flags: Record<string, string | number> = {};
    if (edit.state !== rec.value.state) flags['--state'] = edit.state;
    if (edit.impact !== rec.value.impact) flags['--impact'] = edit.impact;
    if (edit.urgency !== rec.value.urgency) flags['--urgency'] = edit.urgency;
    if (edit.group !== rec.value.group) flags['--group'] = edit.group;
    if (edit.assign.trim() && edit.assign.trim() !== rec.value.assigned_to) flags['--assign-to'] = edit.assign.trim();
    if (edit.note.trim()) flags['--work-note'] = edit.note.trim();
    api.exec(cli(['snow', 'sir', 'update', rec.value.number], flags), { success: rec.value.number + ' updated' });
}
async function postNote() {
    if (!rec.value) return;
    const r = await api.exec(cli(['snow', 'sir', 'update', rec.value.number], { '--work-note': edit.note.trim() }), { success: 'Work note posted' });
    if (r?.ok) edit.note = '';
}
async function addObs() {
    if (!rec.value) return;
    const r = await api.exec(cli(['snow', 'sir', 'observable', 'add', rec.value.number], { '--type': obs.type, '--value': obs.value.trim() }), { success: 'Observable added' });
    if (r?.ok) obs.value = '';
}
async function addTask() {
    if (!rec.value) return;
    const r = await api.exec(cli(['snow', 'sir', 'task', 'add', rec.value.number], { '--short': task.short.trim(), '--group': task.group }), { success: 'Response task added' });
    if (r?.ok) task.short = '';
}
function closeRec() {
    if (!rec.value) return;
    api.exec(cli(['snow', 'sir', 'close', rec.value.number], { '--code': close.code, '--notes': close.notes.trim() }), { success: rec.value.number + ' closed' });
}

list('open');
</script>

<style scoped>
.sn {
  --sn-dark: #032d42; --sn-green: #62d84e; --sn-blue: #1f8476; --sn-ink: #1d2733; --sn-muted: #5f6b7a;
  --sn-line: #d6dbe1; --sn-bg: #f2f4f6;
  font-family: 'Lato', 'Segoe UI', system-ui, sans-serif; font-size: 13px; color: var(--sn-ink); background: var(--sn-bg);
  height: 100%; min-height: 0; display: grid; grid-template-rows: auto minmax(0, 1fr); position: relative;
}
.sn-top { display: flex; align-items: center; gap: 16px; padding: 0 16px; height: 48px; background: var(--sn-dark); color: #fff; }
.sn-logo { font-weight: 700; letter-spacing: .3px; color: var(--sn-green); font-size: 16px; }
.sn-menu { display: flex; gap: 14px; color: #c9d4dc; font-size: 13px; overflow: hidden; }
.sn-menu .is-on { color: #fff; border-bottom: 2px solid var(--sn-green); padding-bottom: 2px; }
.sn-top__spacer { flex: 1; }
.sn-scope { color: #c9d4dc; font-size: 12px; }
.sn-avatar { width: 28px; height: 28px; border-radius: 50%; background: var(--sn-blue); display: grid; place-items: center; font-size: 11px; font-weight: 700; }
.sn-body { display: grid; grid-template-columns: 210px minmax(0, 1fr); min-height: 0; }
.sn-side { background: #fff; border-right: 1px solid var(--sn-line); padding: 10px 0; overflow-y: auto; }
.sn-side__title { margin: 10px 14px 4px; font-weight: 700; font-size: 12px; color: var(--sn-muted); text-transform: uppercase; }
.sn-side__item { display: block; width: 100%; text-align: left; padding: 7px 14px 7px 22px; background: none; border: 0; font: inherit; color: var(--sn-ink); cursor: pointer; }
.sn-side__item:hover { background: #eef2f5; } .sn-side__item.is-on { background: #e1eef0; font-weight: 700; }
.sn-side__note { margin: 4px 14px; color: var(--sn-muted); font-size: 12px; line-height: 1.4; }
.sn-main { overflow: auto; padding: 14px 18px 40px; min-height: 0; }
.sn-listhead, .sn-formhead { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 10px; }
.sn h1 { font-size: 18px; margin: 0; font-weight: 700; }
.sn-crumb { color: var(--sn-muted); font-size: 12px; }
.sn-muted { color: var(--sn-muted); font-weight: 400; font-size: 13px; }
.sn-btn { font: inherit; background: #fff; border: 1px solid #b8c1cb; color: var(--sn-ink); border-radius: 4px; padding: 5px 14px; cursor: pointer; }
.sn-btn:disabled { opacity: .5; cursor: default; }
.sn-btn--primary { background: var(--sn-blue); border-color: var(--sn-blue); color: #fff; }
.sn-back { font: inherit; font-size: 20px; line-height: 1; background: none; border: 0; cursor: pointer; color: var(--sn-ink); }
.sn-table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid var(--sn-line); }
.sn-table th { text-align: left; padding: 8px; background: #f7f9fa; border-bottom: 1px solid var(--sn-line); font-weight: 700; white-space: nowrap; }
.sn-table td { padding: 7px 8px; border-bottom: 1px solid #eef1f4; }
.sn-link { background: none; border: 0; padding: 0; color: #0b6aa8; cursor: pointer; font: inherit; text-decoration: underline; }
.sn-empty { text-align: center; color: var(--sn-muted); padding: 18px; }
.sn-mono { font-family: Consolas, monospace; font-size: 12px; }
.sn-prio { display: inline-block; padding: 1px 6px; border-radius: 3px; font-size: 12px; font-weight: 700; }
.sn-prio.is-p1 { background: #fde3e3; color: #a3001f; } .sn-prio.is-p2 { background: #ffe9d6; color: #9a3d00; }
.sn-prio.is-p3 { background: #fff4c2; color: #6b5400; } .sn-prio.is-p4, .sn-prio.is-p5 { background: #e6edf3; color: #3d4b5c; }
.sn-form { background: #fff; border: 1px solid var(--sn-line); padding: 14px; }
.sn-flow { display: flex; flex-wrap: wrap; list-style: none; padding: 0; margin: 4px 0 14px; gap: 2px; }
.sn-flow li { flex: 1 1 90px; text-align: center; padding: 6px 4px; background: #e6edf3; color: var(--sn-muted); font-size: 12px; clip-path: polygon(0 0, calc(100% - 8px) 0, 100% 50%, calc(100% - 8px) 100%, 0 100%, 8px 50%); }
.sn-flow li.is-done { background: #c7e7cf; color: #1b5e2b; } .sn-flow li.is-now { background: var(--sn-blue); color: #fff; font-weight: 700; }
.sn-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 10px 18px; }
.sn-grid label, .sn-panel label { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--sn-muted); min-width: 0; }
.sn-grid .sn-wide { grid-column: 1 / -1; }
.sn input, .sn select, .sn textarea { font: inherit; color: var(--sn-ink); border: 1px solid #b8c1cb; border-radius: 3px; padding: 5px 7px; background: #fff; min-width: 0; }
.sn input[readonly] { background: #f2f4f6; }
.sn textarea { resize: vertical; }
.sn-tabs { display: flex; flex-wrap: wrap; gap: 2px; margin-top: 16px; border-bottom: 1px solid var(--sn-line); }
.sn-tab { font: inherit; background: none; border: 0; padding: 8px 14px; cursor: pointer; color: var(--sn-muted); border-bottom: 3px solid transparent; }
.sn-tab.is-on { color: var(--sn-ink); border-bottom-color: var(--sn-blue); font-weight: 700; }
.sn-count { margin-left: 6px; background: #e6edf3; border-radius: 8px; padding: 0 6px; font-size: 11px; }
.sn-panel { padding: 12px 0; display: grid; gap: 10px; }
.sn-inline { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.sn-inline input { flex: 1 1 200px; }
.sn-stream { list-style: none; padding: 0; margin: 0; } .sn-stream li { border-left: 3px solid #f5b400; background: #fffbea; padding: 6px 10px; margin-bottom: 6px; }
.sn-error { color: #a3001f; background: #fde3e3; padding: 8px; border-radius: 3px; }
.sn-toasts { position: absolute; right: 14px; bottom: 14px; display: grid; gap: 6px; z-index: 5; }
.sn-toast { background: #fff; border-left: 4px solid var(--sn-blue); padding: 8px 12px; box-shadow: 0 2px 10px rgba(0,0,0,.2); max-width: 360px; }
.sn-toast__x { margin-left: 10px; background: none; border: 0; cursor: pointer; font-size: 15px; }
.sn-toast.is-error { border-left-color: #a3001f; }
@media (max-width: 860px) {
  .sn-body { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .sn-side { display: flex; overflow-x: auto; padding: 0; border-right: 0; border-bottom: 1px solid var(--sn-line); }
  .sn-side__title, .sn-side__note { display: none; }
  .sn-side__item { width: auto; white-space: nowrap; padding: 8px 12px; }
  .sn-menu, .sn-scope { display: none; }
}
</style>

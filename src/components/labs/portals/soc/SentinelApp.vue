<template>
  <div class="mdx" dir="ltr">
    <header class="mdx-top">
      <span class="mdx-waffle" aria-hidden="true">⋮⋮⋮</span>
      <span class="mdx-brand">Microsoft Defender</span>
      <span class="mdx-search">🔍 Search alerts, incidents, devices, users</span>
      <span class="mdx-top__spacer"></span>
      <span class="mdx-ws" title="Microsoft Sentinel workspace">Sentinel · {{ workspace }}</span>
      <span class="mdx-avatar" title="SOC analyst">SA</span>
    </header>

    <div class="mdx-body">
      <nav class="mdx-nav" aria-label="Defender">
        <button v-for="p in PAGES" :key="p.id" type="button" class="mdx-nav__item"
                :class="{ 'is-active': page === p.id || (p.id === 'incidents' && page === 'incident') || (p.id === 'devices' && page === 'device') }"
                @click="go(p.id)">
          <span class="mdx-nav__icon" aria-hidden="true">{{ p.icon }}</span>{{ p.label }}
          <span v-if="p.id === 'alerts' && counts.alerts_new" class="mdx-badge">{{ counts.alerts_new }}</span>
        </button>
      </nav>

      <main class="mdx-main">
        <!-- ===== Alert queue ===== -->
        <section v-if="page === 'alerts'">
          <div class="mdx-head">
            <h1>Alerts</h1>
            <div class="mdx-head__tools">
              <select v-model="alertStatus" aria-label="Status filter">
                <option value="">All statuses</option><option>New</option><option>Active</option><option>Closed</option>
              </select>
              <input v-model="alertSearch" type="search" placeholder="Filter by title, entity" aria-label="Filter alerts" />
              <button type="button" class="mdx-btn mdx-btn--primary" :disabled="!picked.length || busy" @click="incidentOpen = true">Link to new incident</button>
            </div>
          </div>
          <div class="mdx-split" :class="{ 'has-pane': alert }">
            <table class="mdx-table">
              <thead><tr><th></th><th>Alert name</th><th>Severity</th><th>Status</th><th>Classification</th><th>Product</th><th>First activity</th></tr></thead>
              <tbody>
                <tr v-for="a in filteredAlerts" :key="a.id" class="is-link" :class="{ 'is-selected': selectedAlert === a.id }" @click="selectedAlert = a.id">
                  <td @click.stop><input v-model="picked" type="checkbox" :value="a.id" :aria-label="'Select ' + a.id" /></td>
                  <td><b>{{ a.title }}</b><div class="mdx-muted">{{ a.id }}<span v-if="a.incident"> · {{ a.incident }}</span></div></td>
                  <td><span class="mdx-sev" :class="'is-' + low(a.severity)">{{ a.severity }}</span></td>
                  <td>{{ a.status }}</td>
                  <td>{{ a.classification || '—' }}</td>
                  <td class="mdx-muted">{{ a.product }}</td>
                  <td class="mdx-nowrap">{{ when(a.time) }}</td>
                </tr>
              </tbody>
            </table>
            <aside v-if="alert" class="mdx-pane" aria-label="Alert details">
              <h2>{{ alert.title }}</h2>
              <p><span class="mdx-sev" :class="'is-' + low(alert.severity)">{{ alert.severity }}</span> · {{ alert.status }} · {{ alert.product }}</p>
              <dl class="mdx-dl">
                <dt>Alert ID</dt><dd>{{ alert.id }}</dd>
                <dt>First activity</dt><dd>{{ when(alert.time) }} UTC</dd>
                <dt>MITRE tactics</dt><dd>{{ alert.tactics.join(', ') }}</dd>
                <dt>Assigned to</dt><dd>{{ alert.owner || 'Unassigned' }}</dd>
                <dt>Incident</dt><dd>{{ alert.incident || '—' }}</dd>
              </dl>
              <h3>Impacted entities</h3>
              <ul class="mdx-entities">
                <li v-for="(v, k) in alert.entities" :key="k"><span class="mdx-chip">{{ k }}</span> {{ v }}
                  <button v-if="k === 'host'" type="button" class="mdx-link" @click="openDevice(String(v))">Open device</button>
                  <button v-if="k === 'ip'" type="button" class="mdx-link" @click="tiValue = String(v); go('ti'); lookup()">Threat intel</button>
                </li>
              </ul>
              <div class="mdx-actions">
                <button type="button" class="mdx-btn" :disabled="busy" @click="run(cli(['alert', 'assign', alert.id]), 'Assigned to you')">Assign to me</button>
                <button type="button" class="mdx-btn" :disabled="busy" @click="huntFor(alert)">Go hunt</button>
              </div>
              <h3>Classify</h3>
              <div class="mdx-form">
                <label>Classification
                  <select v-model="cls.as"><option v-for="c in CLASSES" :key="c" :value="c">{{ c }}</option></select>
                </label>
                <label>Assessed severity
                  <select v-model="cls.severity"><option v-for="s in SEVERITIES" :key="s">{{ s }}</option></select>
                </label>
                <label class="mdx-wide">Comment (why)
                  <textarea v-model="cls.comment" rows="2" placeholder="Evidence for the decision"></textarea>
                </label>
                <button type="button" class="mdx-btn mdx-btn--primary" :disabled="busy" @click="classify">Save classification</button>
                <button type="button" class="mdx-btn" :disabled="busy || !alert.classification" @click="run(cli(['alert', 'close', alert.id]), 'Alert resolved')">Resolve alert</button>
              </div>
              <div v-if="alert.comments.length">
                <h3>Comments</h3>
                <p v-for="(c, i) in alert.comments" :key="i" class="mdx-comment">{{ c }}</p>
              </div>
            </aside>
          </div>
        </section>

        <!-- ===== Incidents ===== -->
        <section v-else-if="page === 'incidents'">
          <div class="mdx-head"><h1>Incidents</h1>
            <button type="button" class="mdx-btn mdx-btn--primary" @click="incidentOpen = true">＋ Create incident</button></div>
          <table class="mdx-table">
            <thead><tr><th>Incident</th><th>Severity</th><th>Status</th><th>Alerts</th><th>Evidence</th><th>Escalated to</th><th>ServiceNow</th></tr></thead>
            <tbody>
              <tr v-for="i in incidents" :key="i.id" class="is-link" @click="openIncident(i.id)">
                <td><b>{{ i.title }}</b><div class="mdx-muted">{{ i.id }}</div></td>
                <td><span class="mdx-sev" :class="'is-' + low(i.severity)">{{ i.severity }}</span></td>
                <td>{{ i.status }}</td><td>{{ i.alerts.join(', ') }}</td><td>{{ i.evidence_count }}</td>
                <td>{{ i.escalated_to || '—' }}</td><td>{{ i.sir || '—' }}</td>
              </tr>
              <tr v-if="!incidents.length"><td colspan="7" class="mdx-empty">No incidents yet. Select alerts in the queue and link them to a new incident.</td></tr>
            </tbody>
          </table>
        </section>

        <section v-else-if="page === 'incident' && inc">
          <button type="button" class="mdx-back" @click="go('incidents')">← Incidents</button>
          <div class="mdx-head"><h1>{{ inc.title }}</h1>
            <span class="mdx-sev" :class="'is-' + low(inc.severity)">{{ inc.severity }}</span></div>
          <p class="mdx-muted">{{ inc.id }} · {{ inc.status }} · owner {{ inc.owner }} · alerts {{ inc.alerts.join(', ') }}<span v-if="inc.sir"> · ServiceNow {{ inc.sir }}</span></p>
          <div class="mdx-cols">
            <div class="mdx-card">
              <h2>Attack story (timeline)</h2>
              <ol class="mdx-timeline"><li v-for="(e, n) in inc.timeline" :key="n"><span class="mdx-mono">{{ e.time }}</span> {{ e.event }}</li></ol>
              <p v-if="!inc.timeline.length" class="mdx-muted">No events yet.</p>
              <div class="mdx-form">
                <label>Time (UTC)<input v-model="tl.time" placeholder="2025-11-30T08:00:41Z" /></label>
                <label class="mdx-wide">Event<input v-model="tl.event" placeholder="What happened, on which entity" /></label>
                <button type="button" class="mdx-btn" :disabled="busy" @click="addTimeline">Add event</button>
              </div>
            </div>
            <div class="mdx-card">
              <h2>Evidence and response</h2>
              <ul class="mdx-entities"><li v-for="(e, n) in inc.evidence" :key="n"><span class="mdx-chip">{{ e.type }}</span> {{ e.value }}</li></ul>
              <div class="mdx-form">
                <label>Type<select v-model="ev.type"><option v-for="t in EVIDENCE" :key="t">{{ t }}</option></select></label>
                <label class="mdx-wide">Value<input v-model="ev.value" placeholder="WS-OPS-07, 45.137.21.9, ..." /></label>
                <button type="button" class="mdx-btn" :disabled="busy" @click="addEvidence">Add evidence</button>
              </div>
              <h3>Escalate</h3>
              <div class="mdx-form">
                <label>To<select v-model="esc.to"><option v-for="g in groups" :key="g">{{ g }}</option></select></label>
                <label class="mdx-wide">Reason<input v-model="esc.reason" placeholder="Confirmed compromise; containment needed" /></label>
                <button type="button" class="mdx-btn mdx-btn--primary" :disabled="busy || inc.status === 'Closed'" @click="escalate">Escalate (creates ServiceNow SIR)</button>
              </div>
              <h3>Close</h3>
              <div class="mdx-form">
                <label class="mdx-wide">Summary<textarea v-model="closeSummary" rows="2" placeholder="What happened, scope, what was done"></textarea></label>
                <button type="button" class="mdx-btn" :disabled="busy || inc.status === 'Closed'" @click="closeIncident">Close incident</button>
              </div>
            </div>
          </div>
        </section>

        <!-- ===== Advanced hunting ===== -->
        <section v-else-if="page === 'hunting'" class="mdx-hunt">
          <aside class="mdx-schema" aria-label="Schema">
            <h2>Schema</h2>
            <details v-for="(cols, table) in schema" :key="table">
              <summary><button type="button" class="mdx-link" @click.prevent="insert(String(table))">{{ table }}</button></summary>
              <ul><li v-for="col in cols" :key="col"><button type="button" class="mdx-link mdx-mono" @click="insert(col)">{{ col }}</button></li></ul>
            </details>
          </aside>
          <div class="mdx-huntmain">
            <div class="mdx-head"><h1>Advanced hunting</h1>
              <select v-model="sample" aria-label="Sample queries" @change="useSample">
                <option value="">Sample queries…</option>
                <option v-for="s in SAMPLES" :key="s.label" :value="s.query">{{ s.label }}</option>
              </select></div>
            <textarea v-model="query" class="mdx-editor" rows="7" spellcheck="false" aria-label="KQL query" @keydown.ctrl.enter.prevent="hunt" @keydown.shift.enter.prevent="hunt"></textarea>
            <div class="mdx-actions">
              <button type="button" class="mdx-btn mdx-btn--primary" :disabled="busy || !query.trim()" @click="hunt">▶ Run query</button>
              <span class="mdx-muted">Shift+Enter runs. Last 7 days.</span>
            </div>
            <p v-if="huntError" class="mdx-error">{{ huntError }}</p>
            <div v-if="last && last.columns && last.columns.length" class="mdx-results">
              <p class="mdx-muted">{{ last.total }} result(s){{ last.total > last.rows.length ? ' – showing ' + last.rows.length : '' }}<span v-if="last.chart"> · chart: {{ last.chart }}</span></p>
              <div class="mdx-gridwrap">
                <table class="mdx-table mdx-grid">
                  <thead><tr><th v-for="c in last.columns" :key="c">{{ c }}</th></tr></thead>
                  <tbody><tr v-for="(r, n) in last.rows" :key="n"><td v-for="c in last.columns" :key="c" :title="r[c]">{{ r[c] }}</td></tr></tbody>
                </table>
              </div>
            </div>
            <p v-else-if="last && !huntError && last.text === query.trim()" class="mdx-muted">No results.</p>
          </div>
        </section>

        <!-- ===== Detection rules ===== -->
        <section v-else-if="page === 'rules'">
          <div class="mdx-head"><h1>Custom detection rules</h1></div>
          <table class="mdx-table">
            <thead><tr><th>Name</th><th>Language</th><th>Severity</th><th>MITRE</th><th>Matches (7d)</th><th>Precision</th><th>Status</th><th></th></tr></thead>
            <tbody>
              <tr v-for="r in rules" :key="r.name">
                <td><b>{{ r.name }}</b><div v-if="r.exclusions.length" class="mdx-muted">{{ r.exclusions.length }} exclusion(s)</div></td>
                <td>{{ r.lang }}</td><td><span class="mdx-sev" :class="'is-' + low(r.severity)">{{ r.severity }}</span></td>
                <td class="mdx-mono">{{ r.mitre || '—' }}</td><td>{{ r.hits }}</td>
                <td><span class="mdx-bar" :title="r.precision + '%'"><span :style="{ width: Math.min(100, r.precision) + '%' }" :class="r.precision >= 90 ? 'is-good' : 'is-bad'"></span></span> {{ r.precision }}%</td>
                <td>{{ r.enabled ? 'On' : 'Off' }}</td>
                <td class="mdx-nowrap">
                  <button type="button" class="mdx-btn mdx-btn--sm" :disabled="busy" @click="run(cli(['rule', 'test', r.name]), 'Backtest finished')">Test</button>
                  <button type="button" class="mdx-btn mdx-btn--sm" :disabled="busy" @click="run(cli(['rule', r.enabled ? 'disable' : 'enable', r.name]), r.enabled ? 'Rule turned off' : 'Rule turned on')">{{ r.enabled ? 'Turn off' : 'Turn on' }}</button>
                  <button type="button" class="mdx-btn mdx-btn--sm" :disabled="busy" @click="tuneName = r.name">Tune</button>
                  <button type="button" class="mdx-btn mdx-btn--sm" :disabled="busy" @click="run(cli(['rule', 'delete', r.name]), 'Rule deleted')">Delete</button>
                </td>
              </tr>
              <tr v-if="!rules.length"><td colspan="8" class="mdx-empty">No custom rules yet.</td></tr>
            </tbody>
          </table>
          <div v-if="tuneName" class="mdx-card">
            <h2>Tune {{ tuneName }}</h2>
            <div class="mdx-form">
              <label class="mdx-wide">Exclude (KQL condition)<input v-model="tuneExclude" class="mdx-mono" placeholder="InitiatingProcessFileName =~ 'CcmExec.exe'" /></label>
              <button type="button" class="mdx-btn mdx-btn--primary" :disabled="busy || !tuneExclude.trim()" @click="tune">Add exclusion</button>
              <button type="button" class="mdx-btn" @click="tuneName = ''">Cancel</button>
            </div>
          </div>
          <div class="mdx-card">
            <h2>Create detection rule</h2>
            <div class="mdx-form">
              <label>Name<input v-model="rule.name" placeholder="Office-Spawns-PowerShell" /></label>
              <label>Language<select v-model="rule.lang"><option>kql</option><option>lucene</option><option>eql</option><option>sigma</option></select></label>
              <label>Severity<select v-model="rule.severity"><option v-for="s in SEVERITIES" :key="s">{{ s }}</option></select></label>
              <label>MITRE technique<input v-model="rule.mitre" placeholder="T1059.001" /></label>
              <label v-if="rule.lang === 'sigma'" class="mdx-wide">Sigma file (workspace)<input v-model="rule.file" placeholder="rules/my_rule.yml" /></label>
              <label v-else class="mdx-wide">Query<textarea v-model="rule.query" rows="4" class="mdx-mono"></textarea></label>
              <button type="button" class="mdx-btn mdx-btn--primary" :disabled="busy" @click="createRule">Create</button>
            </div>
          </div>
          <pre v-if="output" class="mdx-out">{{ output }}</pre>
        </section>

        <!-- ===== Devices ===== -->
        <section v-else-if="page === 'devices'">
          <div class="mdx-head"><h1>Device inventory</h1></div>
          <table class="mdx-table">
            <thead><tr><th>Device name</th><th>IP</th><th>OS</th><th>Owner</th><th>Risk level</th><th>Alerts</th><th>Status</th></tr></thead>
            <tbody>
              <tr v-for="h in hosts" :key="h.name" class="is-link" @click="openDevice(h.name)">
                <td><b>{{ h.name }}</b></td><td class="mdx-mono">{{ h.ip }}</td><td>{{ h.os }}</td><td>{{ h.owner }}</td>
                <td><span class="mdx-sev" :class="'is-' + low(h.risk)">{{ h.risk }}</span></td><td>{{ h.alerts.join(', ') || '—' }}</td>
                <td>{{ h.isolated ? 'Isolated' : 'Active' }}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section v-else-if="page === 'device' && device">
          <button type="button" class="mdx-back" @click="go('devices')">← Devices</button>
          <div class="mdx-head"><h1>{{ device.name }}</h1>
            <span class="mdx-sev" :class="'is-' + low(device.risk)">Risk {{ device.risk }}</span>
            <span v-if="device.isolated" class="mdx-chip is-warn">Isolated</span></div>
          <p class="mdx-muted">{{ device.os }} · {{ device.ip }} · owner {{ device.owner }}</p>
          <div class="mdx-actions">
            <button type="button" class="mdx-btn" :disabled="busy" @click="showTree">Process tree</button>
            <button v-if="!device.isolated" type="button" class="mdx-btn mdx-btn--danger" :disabled="busy" @click="isolateOpen = true">Isolate device</button>
            <button v-else type="button" class="mdx-btn" :disabled="busy" @click="run(cli(['edr', 'release', device.name]), 'Device released')">Release from isolation</button>
            <button type="button" class="mdx-btn" :disabled="busy" @click="run(cli(['edr', 'collect', device.name]), 'Investigation package collected')">Collect investigation package</button>
          </div>
          <div v-if="isolateOpen" class="mdx-card">
            <h2>Isolate {{ device.name }}</h2>
            <div class="mdx-form">
              <label class="mdx-wide">Reason (audited)<input v-model="isolateReason" placeholder="Active C2 beacon" /></label>
              <button type="button" class="mdx-btn mdx-btn--danger" :disabled="busy || !isolateReason.trim()" @click="isolate">Confirm isolation</button>
              <button type="button" class="mdx-btn" @click="isolateOpen = false">Cancel</button>
            </div>
          </div>
          <div class="mdx-card">
            <h2>Block an indicator</h2>
            <div class="mdx-form">
              <label>Type<select v-model="block.type"><option>sha256</option><option>domain</option><option>ip</option></select></label>
              <label class="mdx-wide">Value<input v-model="block.value" class="mdx-mono" /></label>
              <button type="button" class="mdx-btn" :disabled="busy || !block.value.trim()" @click="blockIoc">Block tenant-wide</button>
            </div>
            <p class="mdx-muted">Blocked: {{ blocked.map(b => b.type + ' ' + b.value).join(' · ') || 'nothing yet' }}</p>
          </div>
          <pre v-if="output" class="mdx-out">{{ output }}</pre>
        </section>

        <!-- ===== Threat intel & MITRE ===== -->
        <section v-else-if="page === 'ti'">
          <div class="mdx-head"><h1>Threat intelligence</h1></div>
          <div class="mdx-form">
            <label class="mdx-wide">Indicator (IP, domain, SHA256, email)<input v-model="tiValue" class="mdx-mono" @keydown.enter="lookup" /></label>
            <button type="button" class="mdx-btn mdx-btn--primary" :disabled="busy || !tiValue.trim()" @click="lookup">Look up</button>
          </div>
          <div class="mdx-form">
            <label class="mdx-wide">MITRE ATT&amp;CK technique<input v-model="mitreId" class="mdx-mono" placeholder="T1059.001" @keydown.enter="mitre" /></label>
            <button type="button" class="mdx-btn" :disabled="busy || !mitreId.trim()" @click="mitre">Show technique</button>
          </div>
          <pre v-if="output" class="mdx-out">{{ output }}</pre>
        </section>
      </main>
    </div>

    <div v-if="incidentOpen" class="mdx-modal" role="dialog" aria-modal="true" aria-label="Create incident">
      <div class="mdx-modal__card">
        <h2>Create incident</h2>
        <div class="mdx-form">
          <label class="mdx-wide">Title<input v-model="newInc.title" placeholder="Phishing to C2 on WS-OPS-07" /></label>
          <label>Severity<select v-model="newInc.severity"><option v-for="s in SEVERITIES" :key="s">{{ s }}</option></select></label>
          <label class="mdx-wide">Alerts<input v-model="newInc.alerts" placeholder="A-1002,A-1005" /></label>
        </div>
        <p v-if="incError" class="mdx-error">{{ incError }}</p>
        <div class="mdx-actions">
          <button type="button" class="mdx-btn mdx-btn--primary" :disabled="busy" @click="createIncident">Create</button>
          <button type="button" class="mdx-btn" @click="incidentOpen = false">Cancel</button>
        </div>
      </div>
    </div>

    <div class="mdx-toasts" aria-live="polite">
      <div v-for="f in api.flashes.value" :key="f.id" class="mdx-toast" :class="'is-' + f.type"><b>{{ f.title }}</b><span v-if="f.detail"> {{ f.detail }}</span><button type="button" class="mdx-toast__x" aria-label="Dismiss" @click="api.dismiss(f.id)">×</button></div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Microsoft Defender XDR with Microsoft Sentinel (the unified SOC portal) over
 * the AeroNova SOC engine. Every action runs the command the SOC console
 * accepts - `alert classify`, `incident escalate`, `kql`, `rule test`,
 * `edr isolate` - so console and portal can never disagree.
 */
import { computed, reactive, ref, watch } from 'vue';
import { cli, pick, rows } from '@/utils/portalKit';

const props = defineProps<{ view: Record<string, any>; api: any; tool: any; busy?: boolean }>();
const emit = defineEmits<{ (e: 'location', url: string): void; (e: 'refresh'): void }>();
const api = props.api;

const PAGES = [
    { id: 'alerts', label: 'Alerts', icon: '🔔' }, { id: 'incidents', label: 'Incidents', icon: '🗂' },
    { id: 'hunting', label: 'Advanced hunting', icon: '🔎' }, { id: 'rules', label: 'Detection rules', icon: '📐' },
    { id: 'devices', label: 'Devices', icon: '💻' }, { id: 'ti', label: 'Threat intelligence', icon: '🛡' },
];
const CLASSES = ['TruePositive', 'BenignPositive', 'FalsePositive'];
const SEVERITIES = ['Informational', 'Low', 'Medium', 'High', 'Critical'];
const EVIDENCE = ['host', 'user', 'ip', 'domain', 'url', 'sha256', 'file', 'process', 'email', 'azure-resource'];
const SAMPLES = [
    { label: 'Failed sign-ins by source IP', query: 'SigninLogs\n| where ResultType == 50126\n| summarize Failures=count(), Accounts=dcount(UserPrincipalName) by IPAddress\n| sort by Failures desc' },
    { label: 'Office apps spawning scripts', query: "DeviceProcessEvents\n| where InitiatingProcessFileName in~ ('winword.exe', 'excel.exe', 'outlook.exe')\n| where FileName in~ ('powershell.exe', 'cmd.exe', 'wscript.exe', 'mshta.exe')\n| project TimeGenerated, DeviceName, AccountName, FileName, ProcessCommandLine" },
    { label: 'AD changes and log clearing', query: 'SecurityEvent\n| where EventID in (4720, 4728, 4732, 7045, 1102)\n| project TimeGenerated, Computer, EventID, SubjectUserName, TargetUserName, MemberName, ServiceName\n| sort by TimeGenerated asc' },
    { label: 'Azure role assignments', query: "AzureActivity\n| where OperationNameValue has 'roleAssignments'\n| extend Role = tostring(parse_json(Properties).roleDefinitionName)\n| project TimeGenerated, Caller, CallerIpAddress, Role" },
    { label: 'Top uploads through the proxy', query: 'CommonSecurityLog\n| summarize SentMB = sum(SentBytes) / 1048576 by SourceUserName, RequestURL\n| top 10 by SentMB' },
];

const page = ref('alerts');
const selectedAlert = ref('');
const selectedInc = ref('');
const selectedDevice = ref('');
const picked = ref<string[]>([]);
const alertStatus = ref('');
const alertSearch = ref('');
const output = ref('');
const query = ref(SAMPLES[0].query);
const sample = ref('');
const huntError = ref('');
const tiValue = ref('');
const mitreId = ref('');
const incidentOpen = ref(false);
const incError = ref('');
const isolateOpen = ref(false);
const isolateReason = ref('');
const closeSummary = ref('');
const tuneName = ref('');
const tuneExclude = ref('');
const cls = reactive({ as: 'TruePositive', severity: 'High', comment: '' });
const tl = reactive({ time: '', event: '' });
const ev = reactive({ type: 'host', value: '' });
const esc = reactive({ to: 'SIRT', reason: '' });
const newInc = reactive({ title: '', severity: 'High', alerts: '' });
const rule = reactive({ name: '', lang: 'kql', severity: 'High', mitre: '', query: '', file: '' });
const block = reactive({ type: 'sha256', value: '' });

const busy = computed(() => Boolean(props.busy));
const workspace = computed(() => String(pick(props.view, 'workspace', 'law-soc')));
const counts = computed(() => pick<Record<string, number>>(props.view, 'counts', {}));
const alerts = computed(() => rows<any>(props.view, 'alerts'));
const incidents = computed(() => rows<any>(props.view, 'incidents'));
const rules = computed(() => rows<any>(props.view, 'rules'));
const hosts = computed(() => rows<any>(props.view, 'hosts'));
const groups = computed(() => pick<string[]>(props.view, 'groups', ['SIRT']));
const schema = computed(() => pick<Record<string, string[]>>(props.view, 'schema', {}));
const blocked = computed(() => rows<any>(props.view, 'edr.blocked'));
const last = computed(() => pick<any>(props.view, 'last', null));
const alert = computed(() => alerts.value.find(a => a.id === selectedAlert.value) || null);
const inc = computed(() => incidents.value.find(i => i.id === selectedInc.value) || null);
const device = computed(() => hosts.value.find(h => h.name === selectedDevice.value) || null);
const filteredAlerts = computed(() => {
    const needle = alertSearch.value.trim().toLowerCase();
    return alerts.value.filter(a => (!alertStatus.value || a.status === alertStatus.value)
        && (!needle || (a.title + ' ' + a.id + ' ' + JSON.stringify(a.entities)).toLowerCase().includes(needle)));
});

function low(s: unknown) { return String(s || '').toLowerCase(); }
function when(t: string) { return String(t || '').replace('T', ' ').replace('Z', ''); }

const LOCATIONS: Record<string, string> = {
    alerts: 'https://security.microsoft.com/alerts', incidents: 'https://security.microsoft.com/incidents',
    incident: 'https://security.microsoft.com/incidents', hunting: 'https://security.microsoft.com/v2/advanced-hunting',
    rules: 'https://security.microsoft.com/custom_detection', devices: 'https://security.microsoft.com/machines',
    device: 'https://security.microsoft.com/machines', ti: 'https://security.microsoft.com/threatintelligence',
};
function go(id: string) { page.value = id; output.value = ''; emit('location', LOCATIONS[id] || LOCATIONS.alerts); }
watch(alert, a => { if (a) { cls.as = a.classification || 'TruePositive'; cls.severity = a.assessed_severity || 'High'; cls.comment = ''; } });

async function run(command: string, success: string) {
    const result = await api.exec(command, { success });
    output.value = result?.ok ? String(result.output || '') : '';
    return result;
}
function classify() {
    if (!alert.value) return;
    run(cli(['alert', 'classify', alert.value.id], { '--as': cls.as, '--severity': cls.severity, '--comment': cls.comment.trim() }), 'Classification saved');
}
async function createIncident() {
    incError.value = '';
    const ids = (newInc.alerts.trim() || picked.value.join(','));
    const result = await api.exec(cli(['incident', 'create'], { '--title': newInc.title.trim(), '--alerts': ids, '--severity': newInc.severity }), { success: 'Incident created' });
    if (!result?.ok) { incError.value = String(result?.error || ''); return; }
    incidentOpen.value = false;
    picked.value = [];
    newInc.title = ''; newInc.alerts = '';
    const created = incidents.value[incidents.value.length - 1];
    if (created) openIncident(created.id);
}
function openIncident(id: string) { selectedInc.value = id; go('incident'); }
function openDevice(name: string) { selectedDevice.value = name; isolateOpen.value = false; go('device'); }
async function addTimeline() {
    if (!inc.value) return;
    const r = await run(cli(['incident', 'timeline', 'add', inc.value.id], { '--time': tl.time.trim(), '--event': tl.event.trim() }), 'Event added');
    if (r?.ok) { tl.time = ''; tl.event = ''; }
}
async function addEvidence() {
    if (!inc.value) return;
    const r = await run(cli(['incident', 'evidence', 'add', inc.value.id], { '--type': ev.type, '--value': ev.value.trim() }), 'Evidence added');
    if (r?.ok) ev.value = '';
}
function escalate() {
    if (!inc.value) return;
    run(cli(['incident', 'escalate', inc.value.id], { '--to': esc.to, '--reason': esc.reason.trim() }), 'Escalated');
}
function closeIncident() {
    if (!inc.value) return;
    run(cli(['incident', 'close', inc.value.id], { '--summary': closeSummary.value.trim() }), 'Incident closed');
}
async function hunt() {
    huntError.value = '';
    const result = await api.exec(cli(['kql', query.value.trim()]), { quiet: true });
    if (!result?.ok) huntError.value = String(result?.error || 'The query failed');
}
function useSample() { if (sample.value) query.value = sample.value; sample.value = ''; }
function insert(word: string) { query.value = (query.value.trimEnd() + (query.value.trim() ? ' ' : '') + word); }
function huntFor(a: any) {
    const e = a.entities || {};
    if (e.host) query.value = `DeviceProcessEvents\n| where DeviceName == '${e.host}'\n| project TimeGenerated, AccountName, FileName, ProcessCommandLine, InitiatingProcessFileName\n| sort by TimeGenerated asc`;
    else if (e.ip) query.value = `search '${e.ip}'\n| summarize count() by $table`;
    else if (e.user) query.value = `SigninLogs\n| where UserPrincipalName startswith '${e.user}'\n| project TimeGenerated, IPAddress, Location, AppDisplayName, ResultType`;
    go('hunting');
}
async function createRule() {
    const flags: Record<string, string> = { '--lang': rule.lang, '--severity': rule.severity, '--mitre': rule.mitre.trim() };
    if (rule.lang === 'sigma') flags['--file'] = rule.file.trim();
    else flags['--query'] = rule.query.trim();
    const r = await run(cli(['rule', 'create', rule.name.trim()], flags), 'Rule created');
    if (r?.ok) { rule.name = ''; rule.query = ''; rule.file = ''; }
}
async function tune() {
    const r = await run(cli(['rule', 'tune', tuneName.value], { '--exclude': tuneExclude.value.trim() }), 'Exclusion added');
    if (r?.ok) { tuneName.value = ''; tuneExclude.value = ''; }
}
function showTree() { if (device.value) run(cli(['edr', 'tree', device.value.name]), 'Process tree loaded'); }
async function isolate() {
    if (!device.value) return;
    const r = await run(cli(['edr', 'isolate', device.value.name], { '--reason': isolateReason.value.trim() }), 'Device isolated');
    if (r?.ok) { isolateOpen.value = false; isolateReason.value = ''; }
}
async function blockIoc() {
    const r = await run(cli(['edr', 'block'], { ['--' + block.type]: block.value.trim() }), 'Indicator blocked');
    if (r?.ok) block.value = '';
}
function lookup() { if (tiValue.value.trim()) run(cli(['ti', 'lookup', tiValue.value.trim()]), 'Lookup complete'); }
function mitre() { if (mitreId.value.trim()) run(cli(['mitre', 'show', mitreId.value.trim()]), 'Technique loaded'); }

go('alerts');
</script>

<style scoped>
.mdx {
  --mdx-blue: #0f6cbd; --mdx-blue-dark: #115ea3; --mdx-ink: #242424; --mdx-muted: #616161;
  --mdx-line: #e0e0e0; --mdx-bg: #fafafa; --mdx-panel: #ffffff; --mdx-nav: #f0f0f0;
  font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; font-size: 13px;
  color: var(--mdx-ink); background: var(--mdx-bg); height: 100%; min-height: 0;
  display: grid; grid-template-rows: auto minmax(0, 1fr); position: relative;
}
.mdx-top { display: flex; align-items: center; gap: 12px; padding: 0 14px; height: 44px; background: #1b1a19; color: #fff; }
.mdx-waffle { letter-spacing: -2px; opacity: .8; }
.mdx-brand { font-weight: 600; font-size: 14px; }
.mdx-search { margin-left: 18px; background: #323130; border-radius: 4px; padding: 5px 12px; color: #c8c6c4; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.mdx-top__spacer { flex: 1; }
.mdx-ws { color: #c8c6c4; font-size: 12px; }
.mdx-avatar { width: 28px; height: 28px; border-radius: 50%; background: #0f6cbd; display: grid; place-items: center; font-size: 11px; font-weight: 600; }
.mdx-body { display: grid; grid-template-columns: 200px minmax(0, 1fr); min-height: 0; }
.mdx-nav { background: var(--mdx-nav); border-right: 1px solid var(--mdx-line); padding: 8px 0; overflow-y: auto; }
.mdx-nav__item { display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px 16px; background: none; border: 0; text-align: left; font: inherit; color: var(--mdx-ink); cursor: pointer; border-left: 3px solid transparent; }
.mdx-nav__item:hover { background: #e6e6e6; }
.mdx-nav__item.is-active { background: #fff; border-left-color: var(--mdx-blue); font-weight: 600; }
.mdx-nav__icon { width: 18px; text-align: center; }
.mdx-badge { margin-left: auto; background: #c50f1f; color: #fff; border-radius: 10px; padding: 0 7px; font-size: 11px; }
.mdx-main { overflow: auto; padding: 16px 20px 40px; min-height: 0; }
.mdx-head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 12px; }
.mdx-head h1 { font-size: 20px; font-weight: 600; margin: 0; margin-right: auto; }
.mdx-head__tools { display: flex; flex-wrap: wrap; gap: 8px; }
.mdx h2 { font-size: 15px; margin: 0 0 8px; } .mdx h3 { font-size: 13px; margin: 14px 0 6px; }
.mdx select, .mdx input, .mdx textarea { font: inherit; color: var(--mdx-ink); background: #fff; border: 1px solid #d1d1d1; border-radius: 4px; padding: 5px 8px; min-width: 0; }
.mdx textarea { resize: vertical; width: 100%; box-sizing: border-box; }
.mdx-btn { font: inherit; border: 1px solid #d1d1d1; background: #fff; color: var(--mdx-ink); border-radius: 4px; padding: 5px 12px; cursor: pointer; white-space: nowrap; }
.mdx-btn:hover:not(:disabled) { background: #f5f5f5; }
.mdx-btn:disabled { opacity: .5; cursor: default; }
.mdx-btn--primary { background: var(--mdx-blue); border-color: var(--mdx-blue); color: #fff; }
.mdx-btn--primary:hover:not(:disabled) { background: var(--mdx-blue-dark); }
.mdx-btn--danger { background: #c50f1f; border-color: #c50f1f; color: #fff; }
.mdx-btn--sm { padding: 2px 8px; font-size: 12px; }
.mdx-link { background: none; border: 0; padding: 0 4px; color: var(--mdx-blue); cursor: pointer; font: inherit; }
.mdx-back { background: none; border: 0; color: var(--mdx-blue); cursor: pointer; padding: 0; margin-bottom: 8px; font: inherit; }
.mdx-split { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; align-items: start; }
.mdx-split.has-pane { grid-template-columns: minmax(0, 1fr) minmax(280px, 380px); }
.mdx-table { width: 100%; border-collapse: collapse; background: var(--mdx-panel); border: 1px solid var(--mdx-line); }
.mdx-table th { text-align: left; font-weight: 600; padding: 8px; border-bottom: 1px solid var(--mdx-line); background: #f5f5f5; white-space: nowrap; }
.mdx-table td { padding: 7px 8px; border-bottom: 1px solid #f0f0f0; vertical-align: top; }
.mdx-table tr.is-link { cursor: pointer; } .mdx-table tr.is-link:hover td { background: #f5f9ff; }
.mdx-table tr.is-selected td { background: #ebf3fc; }
.mdx-muted { color: var(--mdx-muted); font-size: 12px; }
.mdx-nowrap { white-space: nowrap; }
.mdx-mono { font-family: Consolas, 'Cascadia Mono', monospace; font-size: 12px; }
.mdx-empty { text-align: center; color: var(--mdx-muted); padding: 20px; }
.mdx-sev { display: inline-block; border-radius: 3px; padding: 1px 7px; font-size: 12px; font-weight: 600; background: #f0f0f0; }
.mdx-sev.is-high, .mdx-sev.is-critical { background: #fde7e9; color: #a4262c; }
.mdx-sev.is-medium { background: #fff4ce; color: #8a5300; }
.mdx-sev.is-low { background: #e5f1fb; color: #0f548c; }
.mdx-sev.is-informational { background: #f0f0f0; color: #424242; }
.mdx-pane { background: var(--mdx-panel); border: 1px solid var(--mdx-line); padding: 14px; position: sticky; top: 0; }
.mdx-dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 8px 0; }
.mdx-dl dt { color: var(--mdx-muted); } .mdx-dl dd { margin: 0; }
.mdx-entities { list-style: none; padding: 0; margin: 0; } .mdx-entities li { padding: 3px 0; }
.mdx-chip { display: inline-block; background: #ebebeb; border-radius: 10px; padding: 0 8px; font-size: 11px; margin-right: 4px; }
.mdx-chip.is-warn { background: #fde7e9; color: #a4262c; }
.mdx-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; align-items: center; }
.mdx-form { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: flex-end; margin: 8px 0; }
.mdx-form label { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--mdx-muted); min-width: 0; }
.mdx-form .mdx-wide { flex: 1 1 260px; }
.mdx-comment { background: #f5f5f5; padding: 6px 8px; border-radius: 4px; margin: 4px 0; }
.mdx-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); gap: 14px; }
.mdx-card { background: var(--mdx-panel); border: 1px solid var(--mdx-line); padding: 14px; margin-top: 12px; }
.mdx-timeline { padding-left: 18px; margin: 0; } .mdx-timeline li { margin: 4px 0; }
.mdx-hunt { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 14px; }
.mdx-schema { background: var(--mdx-panel); border: 1px solid var(--mdx-line); padding: 10px; max-height: 70vh; overflow: auto; }
.mdx-schema ul { list-style: none; margin: 2px 0 6px 10px; padding: 0; }
.mdx-huntmain { min-width: 0; }
.mdx-editor { font-family: Consolas, 'Cascadia Mono', monospace; font-size: 13px; background: #fff; border: 1px solid #c7c7c7; }
.mdx-error { color: #a4262c; background: #fde7e9; padding: 8px; border-radius: 4px; white-space: pre-wrap; }
.mdx-gridwrap { overflow: auto; max-height: 50vh; border: 1px solid var(--mdx-line); }
.mdx-grid td { white-space: nowrap; max-width: 360px; overflow: hidden; text-overflow: ellipsis; font-family: Consolas, monospace; font-size: 12px; }
.mdx-bar { display: inline-block; width: 60px; height: 6px; background: #eee; border-radius: 3px; vertical-align: middle; overflow: hidden; }
.mdx-bar span { display: block; height: 100%; } .mdx-bar .is-good { background: #107c10; } .mdx-bar .is-bad { background: #c50f1f; }
.mdx-out { background: #1e1e1e; color: #e8e8e8; padding: 10px; border-radius: 4px; overflow: auto; white-space: pre; font-family: Consolas, monospace; font-size: 12px; max-height: 50vh; }
.mdx-modal { position: absolute; inset: 0; background: rgba(0, 0, 0, .35); display: grid; place-items: center; z-index: 5; padding: 12px; }
.mdx-modal__card { background: #fff; border-radius: 6px; padding: 18px; width: min(560px, 100%); box-shadow: 0 8px 30px rgba(0,0,0,.25); }
.mdx-toasts { position: absolute; right: 14px; bottom: 14px; display: grid; gap: 6px; z-index: 6; }
.mdx-toast { background: #fff; border-left: 4px solid #107c10; padding: 8px 12px; box-shadow: 0 2px 10px rgba(0,0,0,.2); border-radius: 3px; max-width: 360px; }
.mdx-toast__x { margin-left: 10px; background: none; border: 0; cursor: pointer; font-size: 15px; }
.mdx-toast.is-error { border-left-color: #c50f1f; }
@media (max-width: 900px) {
  .mdx-body { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .mdx-nav { display: flex; overflow-x: auto; padding: 0; border-right: 0; border-bottom: 1px solid var(--mdx-line); }
  .mdx-nav__item { width: auto; border-left: 0; border-bottom: 3px solid transparent; white-space: nowrap; }
  .mdx-nav__item.is-active { border-bottom-color: var(--mdx-blue); }
  .mdx-split, .mdx-hunt { grid-template-columns: minmax(0, 1fr); }
  .mdx-search, .mdx-ws { display: none; }
}
</style>

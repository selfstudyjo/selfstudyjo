<template>
  <div class="cl" :class="{ 'is-console': mode === 'console', 'nav-open': navOpen }" dir="ltr">
    <aside class="cl-side" aria-label="Claude">
      <div class="cl-brand">
        <ClaudeMark :size="20" /><b>Claude</b><span class="cl-sim">Simulator</span>
      </div>
      <div class="cl-switch" role="tablist">
        <button type="button" role="tab" :aria-selected="mode === 'app'" :class="{ on: mode === 'app' }" @click="go('chat')">App</button>
        <button type="button" role="tab" :aria-selected="mode === 'console'" :class="{ on: mode === 'console' }" @click="go('workbench')">Console</button>
      </div>
      <template v-if="mode === 'app'">
        <button type="button" class="cl-new" @click="newChat()"><span aria-hidden="true">＋</span> New chat</button>
        <button v-for="p in APP" :key="p.id" type="button" class="cl-nav" :class="{ on: page === p.id }" @click="go(p.id)">
          <span class="cl-nav__i" aria-hidden="true">{{ p.icon }}</span>{{ p.label }}
          <span v-if="p.id === 'connectors' && connectors.length" class="cl-count">{{ connectors.length }}</span>
        </button>
        <h3 class="cl-h">Recents</h3>
        <button v-for="c in chats" :key="c.id" type="button" class="cl-recent" :class="{ on: page === 'chat' && c.id === chatId }" :title="c.title" @click="openChat(c.id)">
          <span v-if="c.star" aria-label="Starred">★ </span>{{ c.title }}
        </button>
        <p v-if="!chats.length" class="cl-dim">Your chats appear here.</p>
      </template>
      <template v-else>
        <button v-for="p in CONSOLE" :key="p.id" type="button" class="cl-nav" :class="{ on: page === p.id }" @click="go(p.id)">
          <span class="cl-nav__i" aria-hidden="true">{{ p.icon }}</span>{{ p.label }}
        </button>
      </template>
      <div class="cl-user"><span class="cl-avatar">{{ String(view.user || 'S').slice(0, 1) }}</span>{{ view.user || 'Student' }}</div>
    </aside>

    <main class="cl-main">
      <div class="cl-top">
        <button type="button" class="cl-burger" aria-label="Menu" @click="navOpen = !navOpen">☰</button>
        <span class="cl-top__title">{{ title }}</span>
        <template v-if="page === 'chat' && chat">
          <button type="button" class="cl-ghost" @click="exec(['chat', 'set', chat.id], { '--star': chat.star ? 'no' : 'yes' })">{{ chat.star ? '★ Starred' : '☆ Star' }}</button>
          <button type="button" class="cl-ghost" @click="removeChat">Delete</button>
        </template>
      </div>
      <p v-for="f in api.flashes.value.slice(0, 2)" :key="f.id" class="cl-flash" :class="'is-' + f.type" role="status">
        <span><b>{{ f.title }}</b> {{ f.detail }}</span>
        <button type="button" aria-label="Dismiss" @click="api.dismiss(f.id)">✕</button>
      </p>

      <!-- ================= chat ================= -->
      <section v-if="page === 'chat'" class="cl-chat" :class="{ 'has-art': !!art }">
        <div class="cl-col">
          <div ref="scroller" class="cl-thread">
            <div v-if="!turns.length" class="cl-hello">
              <h1><ClaudeMark :size="30" /> {{ greeting }}</h1>
              <p v-if="project" class="cl-dim">In project <b>{{ project.name }}</b>. Its instructions and knowledge are used in this chat.</p>
              <div class="cl-ideas">
                <button v-for="i in ideas" :key="i" type="button" @click="draft = i">{{ i }}</button>
              </div>
            </div>
            <template v-for="(t, i) in turns" :key="i">
              <div v-if="t.role === 'user'" class="cl-msg cl-msg--user"><RichText :text="t.text" /></div>
              <details v-else-if="t.role === 'tool'" class="cl-tool" :class="{ bad: !t.ok }">
                <summary><span class="cl-tool__dot" aria-hidden="true"></span> Used <b>{{ t.tool }}</b> from {{ t.connector }} <span class="cl-dim">({{ t.decision }})</span></summary>
                <pre class="cl-code">$ {{ t.input }}
{{ t.output }}</pre>
              </details>
              <div v-else class="cl-msg cl-msg--bot">
                <ClaudeMark :size="18" class="cl-msg__mark" />
                <div class="cl-md">
                  <template v-for="(b, j) in renderMarkdown(t.text)" :key="j">
                    <pre v-if="b.kind === 'code'" class="cl-code">{{ b.text }}</pre>
                    <h4 v-else-if="b.kind === 'heading'">{{ b.text }}</h4>
                    <ul v-else-if="b.kind === 'list'"><li v-for="(x, k) in b.items" :key="k"><TutorInline :text="x" /></li></ul>
                    <ol v-else-if="b.kind === 'ordered'" :start="b.start"><li v-for="(x, k) in b.items" :key="k"><TutorInline :text="x" /></li></ol>
                    <p v-else><TutorInline :text="b.text" /></p>
                  </template>
                  <p class="cl-by">{{ t.by === 'rules' ? 'Built-in rules' : 'Self Study AI' }} · about {{ t.tokens }} tokens</p>
                </div>
              </div>
            </template>
            <div v-if="pendingText" class="cl-msg cl-msg--user"><RichText :text="pendingText" /></div>
            <div v-if="approval" class="cl-approve" role="alertdialog" aria-label="Tool approval">
              <p><b>{{ approval.connectorName }}</b> wants to run <code>{{ approval.name }}</code></p>
              <pre class="cl-code">{{ approval.command }}</pre>
              <p class="cl-dim">It runs in your own playground and can change it. Read the command first.</p>
              <div class="cl-row">
                <button type="button" class="cl-btn" @click="answer('once')">Allow once</button>
                <button type="button" class="cl-btn cl-btn--line" @click="answer('always')">Always allow</button>
                <button type="button" class="cl-btn cl-btn--line" @click="answer('no')">Deny</button>
              </div>
            </div>
            <p v-if="working && !approval" class="cl-think" role="status"><ClaudeMark :size="18" class="cl-spin" /> {{ working }}</p>
          </div>
          <form class="cl-compose" @submit.prevent="send">
            <textarea v-model="draft" rows="2" placeholder="How can I help you today?" aria-label="Message" @keydown.enter.exact.prevent="send"></textarea>
            <div class="cl-compose__bar">
              <button type="button" class="cl-chip" title="Connectors" @click="go('connectors')">⚲ {{ connectors.length ? connectors.map(c => c.name).join(', ') : 'Connect a playground' }}</button>
              <span class="cl-grow"></span>
              <select :value="chat?.style || 'Normal'" aria-label="Style" @change="setChat('--style', $event)"><option v-for="s in view.styles || []" :key="s">{{ s }}</option></select>
              <select :value="chat?.effort || 'medium'" aria-label="Effort" @change="setChat('--effort', $event)"><option v-for="s in view.efforts || []" :key="s">{{ s }}</option></select>
              <select :value="chat?.model || models[0]?.id" aria-label="Model" @change="setChat('--model', $event)"><option v-for="m in models" :key="m.id" :value="m.id">{{ m.label }}</option></select>
              <button v-if="working" type="button" class="cl-send" aria-label="Stop" @click="stop">■</button>
              <button v-else type="submit" class="cl-send" aria-label="Send" :disabled="!draft.trim()">↑</button>
            </div>
          </form>
          <p class="cl-foot">A simulator, not a service of Anthropic. Answers can be wrong. The model you pick changes the cost figures only.</p>
        </div>
        <aside v-if="art" class="cl-art" aria-label="Artifact">
          <header><b>{{ art.title }}</b><span class="cl-dim">v{{ art.version }} · {{ art.type }}</span><button type="button" aria-label="Close artifact" @click="artId = ''">✕</button></header>
          <div v-if="art.type === 'html'" class="cl-tabs"><button type="button" :class="{ on: artTab === 'view' }" @click="artTab = 'view'">Preview</button><button type="button" :class="{ on: artTab === 'code' }" @click="artTab = 'code'">Code</button></div>
          <iframe v-if="art.type === 'html' && artTab === 'view'" class="cl-frame" sandbox="allow-scripts" :srcdoc="art.content" title="Artifact preview"></iframe>
          <pre v-else class="cl-code cl-art__code">{{ art.content }}</pre>
        </aside>
      </section>

      <!-- ================= lists ================= -->
      <section v-else-if="page === 'projects'" class="cl-page">
        <div class="cl-head"><h1>Projects</h1><button type="button" class="cl-btn" @click="form = form === 'project' ? '' : 'project'">New project</button></div>
        <form v-if="form === 'project'" class="cl-form" @submit.prevent="saveProject">
          <label>Name<input v-model="f.name" required /></label>
          <label>Instructions<textarea v-model="f.instructions" rows="4" placeholder="Rules every chat in this project follows"></textarea></label>
          <button class="cl-btn">Create project</button>
        </form>
        <p v-if="!projects.length && form !== 'project'" class="cl-empty">A project keeps chats, instructions and files together. Create one to start.</p>
        <article v-for="p in projects" :key="p.id" class="cl-card">
          <header><h2>{{ p.name }}</h2><button type="button" class="cl-btn cl-btn--sm" @click="newChat(p.id)">New chat</button></header>
          <label>Instructions<textarea :value="p.instructions" rows="3" @change="exec(['project', 'instructions', p.id, ($event.target as HTMLTextAreaElement).value], {}, 'Instructions saved')"></textarea></label>
          <h3>Knowledge</h3>
          <p v-for="k in p.knowledge" :key="k.name" class="cl-file"><b>{{ k.name }}</b> <span class="cl-dim">{{ k.text.length }} characters</span></p>
          <p v-if="!p.knowledge.length" class="cl-dim">No files yet.</p>
          <form v-if="form === 'k' + p.id" class="cl-form" @submit.prevent="saveKnowledge(p.id)">
            <label>File name<input v-model="f.name" required placeholder="policy.md" /></label>
            <label>Text<textarea v-model="f.text" rows="4" required></textarea></label>
            <button class="cl-btn cl-btn--sm">Add</button>
          </form>
          <div class="cl-row"><button type="button" class="cl-ghost" @click="form = 'k' + p.id">Add knowledge</button><button type="button" class="cl-ghost" @click="exec(['project', 'delete', p.id], {}, 'Project deleted')">Delete project</button></div>
        </article>
      </section>

      <section v-else-if="page === 'artifacts'" class="cl-page">
        <div class="cl-head"><h1>Artifacts</h1></div>
        <p v-if="!artifacts.length" class="cl-empty">Ask for a page, a script or a document. The result is kept here as an artifact.</p>
        <div class="cl-grid"><button v-for="a in artifacts" :key="a.id" type="button" class="cl-card cl-card--btn" @click="openArtifact(a)"><h2>{{ a.title }}</h2><p class="cl-dim">{{ a.type }} · version {{ a.version }}</p><pre class="cl-code cl-code--mini">{{ a.content.slice(0, 220) }}</pre></button></div>
      </section>

      <section v-else-if="page === 'connectors'" class="cl-page">
        <div class="cl-head"><h1>Connectors</h1><button type="button" class="cl-btn cl-btn--line" @click="form = form === 'custom' ? '' : 'custom'">Add custom connector</button></div>
        <p class="cl-dim">A connector is an MCP server. Every Self Study playground can be one: Claude then runs commands in it, with your approval.</p>
        <form v-if="form === 'custom'" class="cl-form" @submit.prevent="saveCustom">
          <label>Name<input v-model="f.name" required /></label>
          <label>Remote MCP server URL<input v-model="f.url" required placeholder="https://playgrounds.selfstudyjo.com/play-docker/mcp" /></label>
          <button class="cl-btn">Add</button>
        </form>
        <article v-for="c in connectors" :key="c.id" class="cl-card">
          <header><h2>{{ c.name }}</h2><span class="cl-badge" :class="c.status === 'connected' ? 'ok' : 'bad'">{{ c.status }}</span></header>
          <p class="cl-url">{{ c.url }}</p>
          <ul class="cl-tools"><li v-for="x in c.tools" :key="x.name"><code>{{ x.name }}</code> <span class="cl-dim">{{ x.description }}</span></li></ul>
          <div class="cl-row"><label class="cl-inline">Permission
            <select :value="c.permission" @change="exec(['connector', 'permission', c.id, ($event.target as HTMLSelectElement).value], {}, 'Permission saved')"><option value="ask">Ask every time</option><option value="always">Always allow</option><option value="never">Never</option></select></label>
            <span class="cl-dim">{{ c.calls }} call(s)</span><span class="cl-grow"></span>
            <button type="button" class="cl-ghost" @click="exec(['connector', 'remove', c.id], {}, 'Disconnected')">Disconnect</button></div>
        </article>
        <h2 class="cl-sub">Browse playgrounds</h2>
        <input v-model="search" class="cl-search" type="search" placeholder="Search: docker, aws, sql, kubernetes..." aria-label="Search playgrounds" />
        <p v-if="loadingList" class="cl-dim">Loading the list...</p>
        <div class="cl-grid">
          <article v-for="p in browse" :key="p.id" class="cl-card"><header><h2>{{ p.title }}</h2></header><p class="cl-dim">{{ p.tools.map((x: any) => x.label).join(', ') }}</p>
            <button type="button" class="cl-btn cl-btn--sm" :disabled="busy" @click="connect(p.id)">Connect</button></article>
        </div>
      </section>

      <!-- ================= console ================= -->
      <section v-else-if="page === 'workbench'" class="cl-page cl-bench">
        <div class="cl-head"><h1>Workbench</h1><button type="button" class="cl-btn" :disabled="busy || !w.prompt.trim()" @click="runBench">Run</button></div>
        <div class="cl-two">
          <div class="cl-form">
            <div class="cl-row"><label class="cl-inline">Model<select v-model="w.model"><option v-for="m in models" :key="m.id" :value="m.id">{{ m.label }}</option></select></label>
              <label class="cl-inline">Effort<select v-model="w.effort"><option v-for="s in view.efforts || []" :key="s">{{ s }}</option></select></label>
              <label class="cl-inline">max_tokens<input v-model="w.max" type="number" min="1" /></label></div>
            <label>System prompt<textarea v-model="w.system" rows="4"></textarea></label>
            <label>User<textarea v-model="w.prompt" rows="6" placeholder="<message>...</message>"></textarea></label>
            <details><summary>Get code (Python)</summary><pre class="cl-code">{{ code }}</pre></details>
          </div>
          <div>
            <p v-if="!runs.length" class="cl-empty">Run a prompt. Each run is kept, so you can compare two versions.</p>
            <article v-for="r in runs" :key="r.n" class="cl-card"><header><h2>Run {{ r.n }}</h2><span class="cl-badge" :class="r.stop_reason === 'end_turn' ? 'ok' : 'bad'">{{ r.stop_reason }}</span></header>
              <p class="cl-dim">System: {{ r.system || '(none)' }}</p><p class="cl-out">{{ r.text || '(no text)' }}</p>
              <p class="cl-dim">{{ r.model }} · {{ r.effort }} · in {{ r.input_tokens }} · out {{ r.output_tokens }} · ${{ r.cost_usd }}</p></article>
          </div>
        </div>
      </section>

      <section v-else-if="page === 'keys'" class="cl-page">
        <div class="cl-head"><h1>API keys</h1><span><button type="button" class="cl-btn cl-btn--line" @click="form = 'space'">New workspace</button> <button type="button" class="cl-btn" @click="form = 'key'">Create key</button></span></div>
        <p v-if="secret" class="cl-secret">Copy this key now. It is shown once: <code>{{ secret }}</code> <button type="button" class="cl-ghost" @click="secret = ''">Done</button></p>
        <form v-if="form === 'key'" class="cl-form" @submit.prevent="saveKey"><label>Name (what uses it)<input v-model="f.name" required /></label>
          <label>Workspace<select v-model="f.space"><option v-for="s in spaces" :key="s.id" :value="s.name">{{ s.name }}</option></select></label><button class="cl-btn">Create key</button></form>
        <form v-if="form === 'space'" class="cl-form" @submit.prevent="saveSpace"><label>Name<input v-model="f.name" required /></label><label>Monthly limit in dollars<input v-model="f.limit" type="number" min="0" /></label><button class="cl-btn">Create workspace</button></form>
        <div class="cl-table"><table><thead><tr><th>Name</th><th>Key</th><th>Workspace</th><th>Status</th><th></th></tr></thead><tbody>
          <tr v-for="k in keys" :key="k.id"><td>{{ k.name }}</td><td><code>{{ k.hint }}</code></td><td>{{ k.workspace }}</td><td><span class="cl-badge" :class="k.status === 'active' ? 'ok' : 'bad'">{{ k.status }}</span></td>
            <td><button v-if="k.status === 'active'" type="button" class="cl-ghost" @click="exec(['key', 'disable', k.id], {}, 'Key disabled')">Disable</button><button v-else type="button" class="cl-ghost" @click="exec(['key', 'delete', k.id], {}, 'Key deleted')">Delete</button></td></tr>
          <tr v-if="!keys.length"><td colspan="5" class="cl-dim">No keys yet. One key per application and per environment.</td></tr></tbody></table></div>
        <h2 class="cl-sub">Workspaces</h2>
        <p v-for="s in spaces" :key="s.id" class="cl-file"><b>{{ s.name }}</b> <span class="cl-dim">{{ s.limit ? '$' + s.limit + ' a month' : 'no limit' }}</span></p>
      </section>

      <section v-else-if="page === 'usage'" class="cl-page">
        <div class="cl-head"><h1>Usage and cost</h1></div>
        <p class="cl-dim">From the requests your Python scripts sent in this lab (logs/requests.jsonl).</p>
        <div class="cl-stats"><div v-for="s in stats" :key="s.k"><b>{{ s.v }}</b><span>{{ s.k }}</span></div></div>
        <h2 class="cl-sub">Tokens per request</h2>
        <p v-if="!requests.length" class="cl-empty">Run a script with the anthropic package in the Terminal tab first.</p>
        <div v-for="r in requests.slice(0, 20)" :key="r.n" class="cl-bar" :title="`#${r.n}: ${r.input_tokens || 0} new, ${r.cache_read_input_tokens || 0} from cache, ${r.output_tokens || 0} out`">
          <span class="cl-bar__n">#{{ r.n }}</span><span class="cl-bar__t"><i class="a" :style="{ width: pct(r.input_tokens) }"></i><i class="b" :style="{ width: pct(r.cache_creation_input_tokens) }"></i><i class="c" :style="{ width: pct(r.cache_read_input_tokens) }"></i><i class="d" :style="{ width: pct(r.output_tokens) }"></i></span><span class="cl-bar__v">{{ total(r) }}</span></div>
        <p v-if="requests.length" class="cl-legend"><i class="a"></i> new input <i class="b"></i> cache write <i class="c"></i> cache read <i class="d"></i> output</p>
      </section>

      <section v-else-if="page === 'logs'" class="cl-page">
        <div class="cl-head"><h1>Request logs</h1><button type="button" class="cl-ghost" @click="$emit('refresh')">Refresh</button></div>
        <div class="cl-table"><table><thead><tr><th>#</th><th>Status</th><th>Call</th><th>Model</th><th>Stop reason</th><th>Tools asked</th><th>In</th><th>Cached</th><th>Out</th><th>Retries</th><th>Cost</th></tr></thead><tbody>
          <tr v-for="r in requests" :key="r.n"><td>{{ r.n }}</td><td><span class="cl-badge" :class="r.status === 200 ? 'ok' : 'bad'">{{ r.status }}</span></td><td>{{ r.label }}</td><td>{{ r.model }}</td><td>{{ r.stop_reason || '-' }}</td><td>{{ (r.tool_use || []).join(', ') || '-' }}</td><td>{{ r.input_tokens ?? '-' }}</td><td>{{ r.cache_read_input_tokens ?? '-' }}</td><td>{{ r.output_tokens ?? '-' }}</td><td>{{ r.retries }}</td><td>{{ r.cost_usd ?? '-' }}</td></tr>
          <tr v-if="!requests.length"><td colspan="11" class="cl-dim">No requests yet. Run a script that imports anthropic.</td></tr></tbody></table></div>
      </section>

      <section v-else class="cl-page">
        <div class="cl-head"><h1>MCP inspector</h1></div>
        <p class="cl-dim">Every message between Claude (the client) and the connected servers.</p>
        <p v-if="!frames.length" class="cl-empty">Connect a playground to see the handshake.</p>
        <div v-for="(m, i) in frames" :key="i" class="cl-msgrow"><span class="cl-dir" :class="{ back: String(m.dir).startsWith('server') }">{{ String(m.dir).startsWith('server') ? '←' : '→' }}</span><span class="cl-badge">{{ m.connector }}</span><b>{{ m.method }}</b><code>{{ m.body }}</code></div>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
/**
 * The Claude app and the developer Console, as a simulator.
 *
 * Every action sends the `claudeapp ...` line it stands for (README.md beside
 * the portals). The reply itself comes from Self Study's own AI through
 * `labAiService.complete`; when that is not reachable, the engine's built-in
 * rules answer. A tool call never runs from here: the lab service checks the
 * connector's permission and runs it in the student's other playground.
 */
import { computed, h, nextTick, reactive, ref, watch, type FunctionalComponent } from 'vue';
import RichText from '@/components/RichText.vue';
import TutorInline from '@/components/labs/TutorInline.vue';
import { renderMarkdown } from '@/utils/aichatMarkdown';
import { cli, rows as listOf, type PortalFlagValue, type PortalValue } from '@/utils/portalKit';
import { labAiService } from '@/services/lab-ai.service';
import type { LabTool } from '@/utils/labCatalogue';
import type { PortalApi } from '../usePortal';
import { MAX_STEPS, parseReply, systemPrompt, toMessages, type ClaudeConnector, type ClaudeProject, type ClaudeTurn, type ToolRequest } from './claudeAgent';

const props = defineProps<{ view: Record<string, any>; api: PortalApi; tool: LabTool; busy?: boolean }>();
const emit = defineEmits<{ (e: 'location', url: string): void; (e: 'refresh'): void }>();

const ClaudeMark: FunctionalComponent<{ size?: number }> = (p) => h('svg', { width: p.size || 20, height: p.size || 20, viewBox: '0 0 24 24', 'aria-hidden': 'true' },
  Array.from({ length: 6 }, (_, i) => h('path', { d: 'M12 12V2.5', stroke: '#d97757', 'stroke-width': 2.6, 'stroke-linecap': 'round', transform: `rotate(${i * 60 + 15} 12 12)` })));
ClaudeMark.props = ['size'];

const APP = [{ id: 'chat', label: 'Chat', icon: '💬' }, { id: 'projects', label: 'Projects', icon: '🗂' }, { id: 'artifacts', label: 'Artifacts', icon: '◫' }, { id: 'connectors', label: 'Connectors', icon: '⚲' }];
const CONSOLE = [{ id: 'workbench', label: 'Workbench', icon: '⌨' }, { id: 'keys', label: 'API keys', icon: '⚿' }, { id: 'usage', label: 'Usage and cost', icon: '▥' }, { id: 'logs', label: 'Logs', icon: '☰' }, { id: 'mcp', label: 'MCP inspector', icon: '⇄' }];

const page = ref('chat');
const mode = computed(() => (CONSOLE.some(p => p.id === page.value) ? 'console' : 'app'));
const navOpen = ref(false);
const form = ref('');
const f = reactive({ name: '', instructions: '', text: '', url: '', space: 'Default', limit: '' });
const search = ref('');
const chatId = ref('');
const draft = ref('');
const pendingText = ref('');
const working = ref('');
const secret = ref('');
const artId = ref('');
const artTab = ref<'view' | 'code'>('view');
const loadingList = ref(false);
const scroller = ref<HTMLElement | null>(null);
const w = reactive({ model: 'claude-opus-5-6', effort: 'medium', max: '1024', system: '', prompt: '' });
const approval = ref<(ToolRequest & { connectorName: string }) | null>(null);
let decide: ((v: 'once' | 'always' | 'no') => void) | null = null;
let stopped = false;

const list = (key: string) => listOf(props.view, key) as any[];
const models = computed(() => list('models'));
const chats = computed(() => list('chats'));
const projects = computed(() => list('projects') as ClaudeProject[]);
const connectors = computed(() => list('connectors') as ClaudeConnector[]);
const artifacts = computed(() => list('artifacts'));
const keys = computed(() => list('keys'));
const spaces = computed(() => list('workspaces'));
const runs = computed(() => list('runs'));
const requests = computed(() => list('requests'));
const frames = computed(() => [...list('frames')].reverse());
const chat = computed(() => chats.value.find(c => c.id === chatId.value) || null);
const project = computed(() => projects.value.find(p => p.id === chat.value?.project) || null);
const turns = computed(() => (chat.value?.turns || []) as ClaudeTurn[]);
const art = computed(() => artifacts.value.find(a => a.id === artId.value) || null);
const title = computed(() => page.value === 'chat' ? chat.value?.title || 'New chat' : [...APP, ...CONSOLE].find(p => p.id === page.value)?.label || '');
const greeting = computed(() => { const hour = new Date().getHours(); return `Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}`; });
const ideas = computed(() => connectors.value.length
  ? connectors.value.slice(0, 3).map(c => `Use ${c.name} to run \`${c.try?.[0]?.line || 'ls'}\` and explain the result`)
  : ['Explain the agentic loop with a small example', 'Write a system prompt for a store support assistant', 'Make an HTML page that shows a token budget']);
const browse = computed(() => {
  const q = search.value.trim().toLowerCase();
  return list('available').filter(p => !connectors.value.some(c => c.playground === p.id)
    && (!q || `${p.id} ${p.title} ${p.group} ${p.tools.map((x: any) => x.label).join(' ')}`.toLowerCase().includes(q)));
});
const stats = computed(() => {
  const s = props.view.stats || {};
  return [['Requests', s.requests], ['Errors', s.errors], ['Input tokens', s.input_tokens], ['From cache', s.cache_read], ['Output tokens', s.output_tokens], ['Cost', '$' + (s.cost_usd ?? 0)]].map(([k, v]) => ({ k: String(k), v: v ?? 0 }));
});
const total = (r: any) => (r.input_tokens || 0) + (r.cache_creation_input_tokens || 0) + (r.cache_read_input_tokens || 0) + (r.output_tokens || 0);
const biggest = computed(() => Math.max(1, ...requests.value.slice(0, 20).map(total)));
const pct = (n: number | undefined) => `${(100 * (n || 0)) / biggest.value}%`;
const code = computed(() => `import anthropic

client = anthropic.Anthropic()
response = client.messages.create(
    model=${JSON.stringify(w.model)},
    max_tokens=${Number(w.max) || 1024},
    output_config={"effort": ${JSON.stringify(w.effort)}},
    system=${JSON.stringify(w.system)},
    messages=[{"role": "user", "content": ${JSON.stringify(w.prompt)}}],
)`);

const URLS: Record<string, string> = { projects: 'https://claude.ai/projects', artifacts: 'https://claude.ai/artifacts', connectors: 'https://claude.ai/settings/connectors', workbench: 'https://platform.claude.com/workbench', keys: 'https://platform.claude.com/settings/keys', usage: 'https://platform.claude.com/usage', logs: 'https://platform.claude.com/logs', mcp: 'mcp-inspector://localhost' };
function go(id: string) {
  page.value = id; form.value = ''; navOpen.value = false;
  emit('location', URLS[id] || (chatId.value ? `https://claude.ai/chat/${chatId.value}` : 'https://claude.ai/new'));
  if (id === 'connectors' && !list('available').length) { loadingList.value = true; void exec(['connector', 'available'], {}, '', true).finally(() => { loadingList.value = false; }); }
}
const exec = (words: PortalValue[], flags: Record<string, PortalFlagValue> = {}, success = '', unlogged = false) => props.api.exec(cli(['claudeapp', ...words], flags), { success, unlogged });

// ------------------------------------------------------------------ forms ---
async function submit(words: PortalValue[], flags: Record<string, PortalFlagValue>, success: string) {
  const r = await exec(words, flags, success);
  if (r.ok) { form.value = ''; Object.assign(f, { name: '', instructions: '', text: '', url: '', limit: '' }); }
  return r;
}
const saveProject = () => submit(['project', 'new', f.name], { '--instructions': f.instructions }, 'Project created');
const saveKnowledge = (id: string) => submit(['project', 'add-file', id, f.name, f.text], {}, 'Added to knowledge');
const saveCustom = () => submit(['connector', 'custom', f.name, f.url], {}, 'Connector added');
const saveSpace = () => submit(['workspace', 'new', f.name], { '--limit': f.limit }, 'Workspace created');
async function saveKey() { const r = await submit(['key', 'new', f.name], { '--workspace': f.space }, 'Key created'); secret.value = String((r.data as any)?.secret || ''); }
const connect = (id: string) => exec(['connector', 'add', id], {}, 'Connected. It asks before every call.');
const runBench = () => exec(['workbench', 'run'], { '--prompt': w.prompt, '--system': w.system, '--model': w.model, '--effort': w.effort, '--max-tokens': w.max });
function openArtifact(a: any) { artId.value = a.id; if (chats.value.some(c => c.id === a.chat)) chatId.value = a.chat; go('chat'); }

// ------------------------------------------------------------------- chat ---
async function newChat(projectId = '') {
  const r = await exec(['chat', 'new'], { '--project': projectId });
  chatId.value = String((r.data as any)?.id || ''); artId.value = ''; go('chat');
}
function openChat(id: string) { chatId.value = id; artId.value = ''; go('chat'); }
async function removeChat() { if (chat.value) { await exec(['chat', 'delete', chat.value.id], {}, 'Chat deleted'); chatId.value = ''; } }
async function setChat(flag: string, e: Event) {
  const value = (e.target as HTMLSelectElement).value;
  if (!chat.value) await newChat();
  await exec(['chat', 'set', chatId.value], { [flag]: value });
}
function answer(v: 'once' | 'always' | 'no') { const d = decide; decide = null; approval.value = null; d?.(v); }
function stop() { stopped = true; if (decide) answer('no'); working.value = ''; }

async function send() {
  const text = draft.value.trim();
  if (!text || working.value) return;
  stopped = false; draft.value = ''; pendingText.value = text; working.value = 'Thinking...';
  try {
    if (!chat.value) { const r = await exec(['chat', 'new'], {}); chatId.value = String((r.data as any)?.id || ''); }
    const id = chatId.value;
    await exec(['chat', 'say', id, text]);
    pendingText.value = '';
    for (let step = 0; step < MAX_STEPS && !stopped; step += 1) {
      working.value = step ? 'Reading the result...' : 'Thinking...';
      const system = systemPrompt(connectors.value, project.value, chat.value?.style);
      const ai = await labAiService.complete([{ role: 'system', content: system }, ...toMessages(turns.value)]);
      if (stopped) return;
      let tool: ToolRequest | undefined;
      if (ai.ok && ai.text) {
        const reply = parseReply(ai.text, connectors.value);
        tool = reply.tool;
        if (!tool) {
          if (reply.artifact) {
            const saved = await exec(['artifact', 'save', id, reply.artifact.title], { '--type': reply.artifact.type, '--content': reply.artifact.content });
            artId.value = String((saved.data as any)?.id || ''); artTab.value = 'view';
          }
          await exec(['chat', 'reply', id, reply.text]);
          return;
        }
      } else {
        const auto = await exec(['chat', 'auto', id]);          // no AI: the built-in rules
        const t = (auto.data as any)?.tool;
        if (!t) return;
        tool = { connector: t.connector, name: t.name, command: t.command };
      }
      if (!(await callTool(id, tool))) return;
    }
    if (!stopped) await exec(['chat', 'reply', id, `I stopped after ${MAX_STEPS} steps. That is the limit of this loop. Tell me if I should continue.`], { '--by': 'rules' });
  } finally { working.value = ''; pendingText.value = ''; }
}

/** Runs one call, stopping for approval when the connector says "ask". */
async function callTool(id: string, tool: ToolRequest): Promise<boolean> {
  const con = connectors.value.find(c => c.id === tool.connector);
  let approved = con?.permission === 'always';
  if (con?.permission === 'ask') {
    approval.value = { ...tool, connectorName: con.name };
    const v = await new Promise<'once' | 'always' | 'no'>((resolve) => { decide = resolve; });
    if (v === 'no') { if (!stopped) await exec(['chat', 'reply', id, `You did not allow \`${tool.command}\`, so I did not run it. What should I do instead?`], { '--by': 'rules' }); return false; }
    if (v === 'always') await exec(['connector', 'permission', con.id, 'always']);
    approved = true;
  }
  working.value = `Running ${tool.name}...`;
  await props.api.exec(cli(['claudeapp', 'call', tool.connector, tool.name], { '--command': tool.command, '--chat': id, '--approved': approved }), { quiet: true });
  return true;
}

watch(() => [turns.value.length, working.value, approval.value], () => { void nextTick(() => { const el = scroller.value; if (el) el.scrollTop = el.scrollHeight; }); });
</script>

<style scoped>
.cl { --bg: #faf9f5; --side: #f3f1ea; --ink: #1f1e1d; --dim: #65635d; --line: #dedbd0; --card: #fff; --clay: #c15f3c; --ok: #1f7a4d; --bad: #b3261e;
  display: grid; grid-template-columns: 236px minmax(0, 1fr); height: 100%; background: var(--bg); color: var(--ink); font: 400 15px/1.5 system-ui, -apple-system, 'Segoe UI', sans-serif; position: relative; }
.cl button, .cl input, .cl select, .cl textarea { font: inherit; color: var(--ink); }
.cl button { cursor: pointer; background: none; border: 0; }
.cl button:disabled { opacity: 0.45; cursor: not-allowed; }
.cl :focus-visible { outline: 2px solid var(--clay); outline-offset: 2px; }
.cl-side { background: var(--side); border-right: 1px solid var(--line); padding: 12px 10px; overflow-y: auto; min-height: 0; display: flex; flex-direction: column; gap: 2px; }
.cl-brand { display: flex; align-items: center; gap: 8px; font: 600 18px/1 Georgia, 'Times New Roman', serif; padding: 4px 6px 10px; }
.cl-sim { font: 600 11px/1 system-ui; color: var(--dim); border: 1px solid var(--line); border-radius: 999px; padding: 3px 7px; margin-left: auto; }
.cl-switch { display: grid; grid-template-columns: 1fr 1fr; background: #e6e2d6; border-radius: 9px; padding: 3px; margin-bottom: 8px; }
.cl-switch button { border-radius: 7px; padding: 5px; }
.cl-switch .on { background: var(--card); font-weight: 600; }
.cl-new { color: var(--clay) !important; font-weight: 600; text-align: left; padding: 7px 8px; border-radius: 8px; }
.cl-nav, .cl-recent { display: flex; align-items: center; gap: 8px; text-align: left; padding: 7px 8px; border-radius: 8px; width: 100%; min-width: 0; }
.cl-recent { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #45433f !important; font-size: 14px; flex: none; }
.cl-nav:hover, .cl-recent:hover, .cl-new:hover { background: #eae6da; }
.cl-nav.on, .cl-recent.on { background: #e1dccd; font-weight: 600; }
.cl-nav__i { width: 18px; text-align: center; }
.cl-count { margin-left: auto; background: var(--clay); color: #fff; border-radius: 999px; font-size: 12px; padding: 0 7px; }
.cl-h { font: 600 12px/1 system-ui; color: var(--dim); margin: 14px 8px 6px; }
.cl-user { margin-top: auto; display: flex; align-items: center; gap: 8px; padding: 10px 6px 0; }
.cl-avatar { width: 26px; height: 26px; border-radius: 50%; background: #1f1e1d; color: #fff; display: grid; place-items: center; font-size: 13px; }
.cl-main { min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.cl-top { display: flex; align-items: center; gap: 8px; padding: 8px 14px; border-bottom: 1px solid var(--line); min-height: 44px; }
.cl-top__title { font-weight: 600; flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cl-burger { display: none; font-size: 18px; }
.cl-ghost { color: var(--dim) !important; padding: 5px 9px; border-radius: 8px; }
.cl-ghost:hover { background: #ebe7dc; color: var(--ink) !important; }
.cl-flash { display: flex; gap: 10px; justify-content: space-between; margin: 8px 14px 0; padding: 8px 12px; border-radius: 9px; background: #e8f3ec; color: #14532d; }
.cl-flash.is-error { background: #fbe9e7; color: #7f1d1d; }
.cl-chat { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr); }
.cl-chat.has-art { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.cl-col { min-height: 0; min-width: 0; display: flex; flex-direction: column; }
.cl-thread { flex: 1; min-height: 0; overflow-y: auto; padding: 18px max(14px, calc((100% - 720px) / 2)); }
.cl-hello { text-align: center; padding: 7vh 0 0; }
.cl-hello h1 { font: 400 30px/1.2 Georgia, 'Times New Roman', serif; color: var(--ink); display: inline-flex; gap: 12px; align-items: center; margin: 0 0 12px; }
.cl-ideas { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; margin-top: 16px; }
.cl-ideas button { border: 1px solid var(--line); border-radius: 12px; padding: 8px 12px; background: var(--card); max-width: 100%; overflow-wrap: anywhere; }
.cl-msg { margin: 0 0 16px; overflow-wrap: anywhere; }
.cl-msg--user { background: #ece8dc; border-radius: 14px; padding: 10px 14px; width: fit-content; max-width: 88%; margin-left: auto; white-space: pre-wrap; }
.cl-msg--bot { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 10px; }
.cl-msg__mark { margin-top: 4px; }
.cl-md { font: 400 16px/1.65 Georgia, 'Times New Roman', serif; }
.cl-md p, .cl-md ul, .cl-md ol { margin: 0 0 10px; }
.cl-md ul, .cl-md ol { padding-left: 22px; }
.cl-md h4 { font: 600 17px/1.3 system-ui; margin: 14px 0 6px; color: var(--ink); }
.cl-by { font: 400 12px/1.3 system-ui !important; color: var(--dim); }
.cl-code { background: #22211f; color: #f3f1ea; border-radius: 9px; padding: 10px 12px; font: 13px/1.5 ui-monospace, 'Cascadia Code', Consolas, monospace; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; margin: 6px 0 10px; }
.cl-code--mini { max-height: 90px; overflow: hidden; }
.cl-tool { border: 1px solid var(--line); border-radius: 10px; background: var(--card); padding: 8px 12px; margin: 0 0 14px 32px; }
.cl-tool summary { cursor: pointer; }
.cl-tool__dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: var(--ok); }
.cl-tool.bad .cl-tool__dot { background: var(--bad); }
.cl-approve { border: 1.5px solid var(--clay); background: var(--card); border-radius: 12px; padding: 12px 14px; margin: 0 0 14px; }
.cl-approve p { margin: 0 0 6px; }
.cl-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.cl-btn { background: var(--clay) !important; color: #fff !important; border-radius: 9px; padding: 8px 14px; font-weight: 600; }
.cl-btn--line { background: var(--card) !important; color: var(--ink) !important; border: 1px solid #b9b4a4 !important; }
.cl-btn--sm { padding: 5px 11px; font-size: 14px; }
.cl-think { display: flex; gap: 10px; align-items: center; color: var(--dim); }
.cl-compose { margin: 0 max(14px, calc((100% - 720px) / 2)); border: 1px solid #cfcabb; background: var(--card); border-radius: 16px; padding: 10px 12px; box-shadow: 0 2px 10px rgb(60 50 30 / 0.06); }
.cl-compose textarea { width: 100%; border: 0; background: none; resize: none; outline: none; min-height: 44px; box-shadow: none; }
.cl-compose__bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.cl-compose select { border: 1px solid transparent; background: none; border-radius: 7px; padding: 4px; max-width: 130px; font-size: 14px; }
.cl-compose select:hover { border-color: var(--line); }
.cl-chip { border: 1px solid var(--line) !important; border-radius: 999px; padding: 3px 11px; font-size: 14px; max-width: 220px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cl-grow { flex: 1; }
.cl-send { width: 34px; height: 34px; border-radius: 9px; background: var(--clay) !important; color: #fff !important; font-size: 17px; }
.cl-foot { text-align: center; color: var(--dim); font-size: 12px; margin: 6px 14px 8px; }
.cl-art { border-left: 1px solid var(--line); background: var(--card); min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.cl-art header { display: flex; gap: 10px; align-items: center; padding: 9px 12px; border-bottom: 1px solid var(--line); }
.cl-art header button { margin-left: auto; }
.cl-tabs { display: flex; gap: 4px; padding: 6px 10px; }
.cl-tabs .on { background: #ece8dc; border-radius: 7px; font-weight: 600; }
.cl-tabs button { padding: 4px 10px; }
.cl-frame { flex: 1; border: 0; background: #fff; width: 100%; min-height: 240px; }
.cl-art__code { flex: 1; margin: 0; border-radius: 0; }
.cl-page { flex: 1; min-height: 0; overflow-y: auto; padding: 20px clamp(14px, 3vw, 34px) 40px; }
.cl-head { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.cl-head h1 { font: 400 26px/1.2 Georgia, 'Times New Roman', serif; margin: 0; color: var(--ink); }
.cl-sub { font: 600 17px/1.3 system-ui; margin: 22px 0 10px; color: var(--ink); }
.cl-card { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; margin: 0 0 12px; min-width: 0; text-align: left; overflow-wrap: anywhere; }
.cl-card header { display: flex; gap: 10px; align-items: center; justify-content: space-between; }
.cl-card h2 { font: 600 16px/1.35 system-ui; margin: 0 0 4px; color: var(--ink); }
.cl-card h3 { font: 600 14px/1.3 system-ui; margin: 10px 0 4px; color: var(--ink); }
.cl-card--btn:hover { border-color: var(--clay); }
.cl-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); gap: 12px; }
.cl-grid .cl-card { margin: 0; }
.cl-form { display: grid; gap: 10px; background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; margin: 0 0 14px; justify-items: start; }
.cl label { display: grid; gap: 4px; font-weight: 600; font-size: 14px; width: 100%; }
.cl .cl-inline { width: auto; }
.cl-form input, .cl-page textarea, .cl-page select, .cl-search { border: 1px solid #bdb8a8; border-radius: 8px; padding: 8px 10px; background: #fff; width: 100%; font-weight: 400; }
.cl-search { margin: 0 0 12px; }
.cl-dim { color: var(--dim); }
.cl-empty { border: 1px dashed #bdb8a8; border-radius: 12px; padding: 20px; color: var(--dim); text-align: center; }
.cl-file { margin: 0 0 6px; }
.cl-url { font: 13px ui-monospace, Consolas, monospace; color: var(--dim); margin: 0 0 6px; }
.cl-tools { margin: 0 0 10px; padding-left: 18px; font-size: 14px; }
.cl-badge { border-radius: 999px; padding: 1px 9px; font-size: 12.5px; font-weight: 600; background: #ece8dc; white-space: nowrap; }
.cl-badge.ok { background: #dff1e6; color: #14532d; }
.cl-badge.bad { background: #fbe3e0; color: #8c1d18; }
.cl-two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 16px; align-items: start; }
.cl-out { white-space: pre-wrap; font: 400 16px/1.55 Georgia, serif; }
.cl-secret { background: #fff6dd; border: 1px solid #e3c565; border-radius: 10px; padding: 10px 12px; overflow-wrap: anywhere; }
.cl-table { overflow-x: auto; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
.cl-table table { border-collapse: collapse; width: 100%; font-size: 14px; }
.cl-table th, .cl-table td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #ece9df; white-space: nowrap; color: var(--ink); background: none; }
.cl-table th { color: var(--dim); font-weight: 600; }
.cl-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; }
.cl-stats div { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; display: grid; }
.cl-stats b { font-size: 21px; }
.cl-stats span { color: var(--dim); font-size: 13.5px; }
.cl-bar { display: grid; grid-template-columns: 42px minmax(0, 1fr) 60px; gap: 8px; align-items: center; margin: 0 0 6px; font-size: 13.5px; }
.cl-bar__t { display: flex; gap: 2px; height: 16px; background: #efece2; border-radius: 4px; overflow: hidden; }
.cl i.a { background: #c15f3c; } .cl i.b { background: #7a5c00; } .cl i.c { background: #2f7d5b; } .cl i.d { background: #3a5fa8; }
.cl-legend i { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin: 0 4px 0 12px; vertical-align: -1px; }
.cl-msgrow { display: flex; flex-wrap: wrap; gap: 8px; align-items: baseline; padding: 7px 0; border-bottom: 1px solid var(--line); }
.cl-msgrow code { font-size: 12.5px; color: var(--dim); overflow-wrap: anywhere; }
.cl-dir { font-weight: 700; color: var(--clay); } .cl-dir.back { color: var(--ok); }
@media (prefers-reduced-motion: no-preference) { .cl-spin { animation: cl-spin 2.4s linear infinite; } }
@keyframes cl-spin { to { transform: rotate(360deg); } }
@container sl-portal (max-width: 760px) {
  .cl { grid-template-columns: minmax(0, 1fr); }
  .cl-side { position: absolute; inset: 0 auto 0 0; width: min(270px, 84%); z-index: 5; transform: translateX(-102%); visibility: hidden; }
  .nav-open .cl-side { transform: none; visibility: visible; box-shadow: 0 0 40px rgb(0 0 0 / 0.3); }
  .cl-burger { display: block; }
  .cl-chat.has-art { grid-template-columns: minmax(0, 1fr); }
  .cl-chat.has-art .cl-col { display: none; }
}
</style>

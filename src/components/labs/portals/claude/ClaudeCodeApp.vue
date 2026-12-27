<template>
  <div class="cc" dir="ltr" @click="focus">
    <div ref="scroller" class="cc-screen">
      <div class="cc-welcome">
        <p><b class="cc-star">✻</b> <b>Welcome to Claude Code</b> <span class="cc-dim">(Self Study simulator)</span></p>
        <p class="cc-dim">/help for commands, @ to name a file, Shift+Tab to change the mode</p>
        <p class="cc-dim">cwd: ~/project &nbsp; model: {{ stat('model') }} &nbsp; memory files: {{ stat('memory_files') }} &nbsp; MCP: {{ stat('mcp') }}</p>
      </div>
      <template v-for="(e, i) in entries" :key="i">
        <p v-if="e.kind === 'user'" class="cc-user">&gt; {{ e.text }}</p>
        <div v-else-if="e.kind === 'call'" class="cc-call">
          <p><span :class="e.ok ? 'cc-ok' : 'cc-bad'">●</span> <b>{{ e.tool }}</b>({{ e.target }})</p>
          <p class="cc-res">⎿ {{ e.ok ? e.result || 'done' : 'Refused: ' + e.why }}</p>
        </div>
        <pre v-else class="cc-out" :class="{ 'is-bad': e.kind === 'error' }">{{ e.text }}</pre>
      </template>
      <div v-if="ask" class="cc-ask" role="alertdialog" aria-label="Permission">
        <p><b>{{ ask.tool }}</b></p>
        <pre class="cc-out">{{ ask.target }}</pre>
        <p class="cc-dim">{{ ask.why }}</p>
        <p>Do you want to proceed?</p>
        <button v-for="(c, i) in CHOICES" :key="c" ref="choiceEls" type="button" class="cc-choice" :class="{ on: i === choice }" @mouseenter="choice = i" @click.stop="pick(i)" @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)">{{ i === choice ? '❯' : ' ' }} {{ i + 1 }}. {{ c }}</button>
      </div>
      <p v-if="running" class="cc-star" role="status">✻ Working...</p>
    </div>
    <div v-if="menu.length" class="cc-menu" role="listbox">
      <button v-for="(m, i) in menu" :key="m.c" type="button" role="option" :aria-selected="i === pickAt" :class="{ on: i === pickAt }" @click.stop="line = m.c + ' '; focus()"><b>{{ m.c }}</b> <span class="cc-dim">{{ m.d }}</span></button>
    </div>
    <form class="cc-input" @submit.prevent="enter">
      <span aria-hidden="true">&gt;</span>
      <input ref="input" v-model="line" :disabled="running || !!ask" spellcheck="false" autocomplete="off" aria-label="Claude Code prompt" placeholder='Try "read CLAUDE.md and explain it"' @keydown="keys" />
    </form>
    <div class="cc-status"><button type="button" :class="'m-' + mode" @click.stop="cycle">{{ LABEL[mode] }}</button><span class="cc-dim">{{ stat('rules') }} permission rules · {{ stat('hooks') }} hooks · {{ stat('skills') }} skills · {{ stat('agents') }} subagents</span></div>
  </div>
</template>

<script setup lang="ts">
/**
 * The interactive Claude Code screen. A turn is planned first (`--dry`), so the
 * screen stops at every call the permission rules answer `ask` for, exactly
 * where the real program stops; the turn then runs once with the refusals.
 */
import { computed, nextTick, ref } from 'vue';
import { cli, pick as at } from '@/utils/portalKit';
import type { LabTool } from '@/utils/labCatalogue';
import type { PortalApi } from '../usePortal';

const props = defineProps<{ view: Record<string, any>; api: PortalApi; tool: LabTool; busy?: boolean }>();
const emit = defineEmits<{ (e: 'location', url: string): void; (e: 'refresh'): void }>();
interface Step { tool: string; target: string; decision: string; why: string }
interface Entry { kind: 'user' | 'call' | 'out' | 'error'; text?: string; tool?: string; target?: string; ok?: boolean; result?: string; why?: string }

const COMMANDS = [
  { c: '/help', d: 'What you can type here' }, { c: '/init', d: 'Write a CLAUDE.md for this project', run: 'claude /init' },
  { c: '/memory', d: 'Memory files in force', run: 'claude memory' }, { c: '/permissions', d: 'Allow, ask and deny rules', run: 'claude permissions' },
  { c: '/hooks', d: 'Hooks and how often they fired', run: 'claude hooks' }, { c: '/agents', d: 'Subagents', run: 'claude agents' },
  { c: '/skills', d: 'Skills that can start', run: 'claude skills' }, { c: '/mcp', d: 'MCP servers', run: 'claude mcp list' },
  { c: '/config', d: 'Settings in force', run: 'claude config' }, { c: '/doctor', d: 'Check the installation', run: 'claude doctor' },
  { c: '/transcript', d: 'Every tool call so far', run: 'claude transcript' }, { c: '/clear', d: 'Clear the screen' },
];
const CHOICES = ['Yes', 'No, and tell Claude what to do differently'];
const MODES = ['default', 'acceptEdits', 'plan', 'bypassPermissions'];
const LABEL: Record<string, string> = { default: '? ask before changes', acceptEdits: '⏵⏵ accept edits on', plan: '⏸ plan mode on', bypassPermissions: '⏵⏵ bypass permissions on' };

const entries = ref<Entry[]>([]);
const line = ref(''); const running = ref(false); const mode = ref('default');
const ask = ref<Step | null>(null); const choice = ref(0); const pickAt = ref(0);
const past: string[] = []; let pastAt = 0;
const input = ref<HTMLInputElement | null>(null); const scroller = ref<HTMLElement | null>(null); const choiceEls = ref<HTMLButtonElement[]>([]);
let answer: ((yes: boolean) => void) | null = null;

const stat = (k: string) => at(props.view, 'stats.' + k) ?? 0;
const menu = computed(() => (/^\/\w*$/.test(line.value) ? COMMANDS.filter(c => c.c.startsWith(line.value)) : []));
const focus = () => { if (!window.getSelection()?.toString()) input.value?.focus(); };
const down = () => void nextTick(() => { if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight; });
const say = (e: Entry) => { entries.value.push(e); down(); };
function cycle() { mode.value = MODES[(MODES.indexOf(mode.value) + 1) % MODES.length]!; }
function move(d: number) { choice.value = (choice.value + d + CHOICES.length) % CHOICES.length; choiceEls.value[choice.value]?.focus(); }
function pick(i: number) { const a = answer; answer = null; ask.value = null; a?.(i === 0); }
function keys(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); void enter(); return; }
  if (e.key === 'Tab' && e.shiftKey) { e.preventDefault(); cycle(); return; }
  if (menu.value.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); pickAt.value = (pickAt.value + (e.key === 'ArrowDown' ? 1 : -1) + menu.value.length) % menu.value.length; return; }
  if (menu.value.length && e.key === 'Tab') { e.preventDefault(); line.value = (menu.value[pickAt.value] || menu.value[0])!.c; return; }
  if (e.key === 'ArrowUp' && past.length) { e.preventDefault(); pastAt = Math.max(0, pastAt - 1); line.value = past[pastAt] || ''; }
  if (e.key === 'ArrowDown' && past.length) { e.preventDefault(); pastAt = Math.min(past.length, pastAt + 1); line.value = past[pastAt] || ''; }
}

async function enter() {
  let text = line.value.trim();
  if (!text || running.value) return;
  if (menu.value.length && !COMMANDS.some(c => c.c === text)) text = (menu.value[pickAt.value] || menu.value[0])!.c;
  past.push(text); pastAt = past.length; line.value = ''; pickAt.value = 0;
  say({ kind: 'user', text });
  if (text === '/clear') { entries.value = []; return; }
  if (text === '/help') { say({ kind: 'out', text: COMMANDS.map(c => c.c.padEnd(14) + c.d).join('\n') + '\n\nType a request in plain words. `claude mcp add ...` and other claude commands work here too.' }); return; }
  running.value = true;
  try {
    const known = COMMANDS.find(c => c.c === text);
    if (known?.run || /^claude\s/.test(text)) {
      const r = await props.api.exec(known?.run || text, { quiet: true });
      say({ kind: r.ok ? 'out' : 'error', text: r.output || r.error || '(no output)' });
      return;
    }
    const dry = await props.api.exec(cli(['claude', '--interactive', text], { '--dry': true, '--permission-mode': mode.value }), { quiet: true, unlogged: true });
    if (!dry.ok) { say({ kind: 'error', text: dry.error || 'That did not run.' }); return; }
    const refused: string[] = [];
    for (const step of ((dry.data as any)?.steps || []) as Step[]) {
      if (step.decision !== 'ask') continue;
      running.value = false; ask.value = step; choice.value = 0; down();
      void nextTick(() => choiceEls.value[0]?.focus());
      const yes = await new Promise<boolean>((resolve) => { answer = resolve; });
      running.value = true;
      if (!yes) refused.push(`${step.tool} ${step.target}`);
    }
    const r = await props.api.exec(cli(['claude', '--interactive', text], { '--permission-mode': mode.value, '--refuse': refused }), { quiet: true });
    for (const c of ((r.data as any)?.calls || []) as any[]) say({ kind: 'call', tool: c.agent ? `${c.agent}: ${c.tool}` : c.tool, target: c.target, ok: c.decision === 'allow', result: c.result, why: c.reason });
    say({ kind: r.ok && !(r.data as any)?.is_error ? 'out' : 'error', text: String((r.data as any)?.result || r.output || r.error || '') });
  } finally { running.value = false; down(); void nextTick(() => input.value?.focus()); }
}
emit('location', 'terminal: ~/project - claude');
</script>

<style scoped>
.cc { --bg: #1b1a19; --ink: #eceae4; --dim: #a5a196; --clay: #e08b6d; background: var(--bg); color: var(--ink); height: 100%; display: flex; flex-direction: column; font: 14px/1.55 ui-monospace, 'Cascadia Code', Consolas, monospace; }
.cc button, .cc input { font: inherit; color: inherit; background: none; border: 0; }
.cc button { cursor: pointer; text-align: left; }
.cc p { margin: 0; color: inherit; overflow-wrap: anywhere; }
.cc-screen { flex: 1; min-height: 0; overflow-y: auto; padding: 14px 16px; }
.cc-welcome { border: 1px solid var(--clay); border-radius: 8px; padding: 10px 14px; margin-bottom: 14px; }
.cc-star { color: var(--clay); }
.cc-dim { color: var(--dim); }
.cc-user { color: var(--dim) !important; margin: 12px 0 8px !important; }
.cc-call { margin: 0 0 8px; }
.cc-ok { color: #6fcf97; } .cc-bad { color: #ff8a80; }
.cc-res { color: var(--dim) !important; padding-left: 18px; }
.cc-out { margin: 0 0 10px; white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; color: var(--ink); background: none; }
.cc-out.is-bad { color: #ff9e95; }
.cc-ask { border: 1px solid #8ab4f8; border-radius: 8px; padding: 10px 14px; margin: 8px 0; }
.cc-choice { display: block; width: 100%; padding: 4px 2px; white-space: pre-wrap; }
.cc-choice.on { color: #8ab4f8; }
.cc-menu { border-top: 1px solid #3a3834; max-height: 210px; overflow-y: auto; padding: 6px 12px; }
.cc-menu button { display: block; width: 100%; padding: 3px 4px; }
.cc-menu .on { color: var(--clay); }
.cc-input { display: flex; gap: 10px; align-items: center; border: 1px solid #56524a; border-radius: 8px; margin: 0 12px; padding: 8px 12px; }
.cc-input:focus-within { border-color: var(--clay); }
.cc-input input { flex: 1; min-width: 0; outline: none; caret-color: var(--clay); box-shadow: none; }
.cc-input input::placeholder { color: #8d897e; }
.cc-status { display: flex; flex-wrap: wrap; gap: 4px 16px; justify-content: space-between; padding: 6px 16px 10px; font-size: 13px; }
.cc-status button { color: var(--dim); }
.cc-status .m-plan { color: #7fd1c7; } .cc-status .m-acceptEdits { color: #b69cf6; } .cc-status .m-bypassPermissions { color: #ff8a80; }
.cc :focus-visible { outline: 2px solid var(--clay); outline-offset: 1px; }
.cc-input input:focus-visible { outline: none; }
</style>

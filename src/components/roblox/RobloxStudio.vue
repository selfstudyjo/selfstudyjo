<template>
  <div ref="rootEl" class="rs" :class="{ 'is-fs': fs.active.value, 'is-overlay': fs.active.value && !fs.native.value }" dir="ltr" tabindex="-1" @keydown="onKey">
    <!-- title + menu -->
    <div class="rs-top">
      <div class="rs-file">
        <button type="button" class="rs-filebtn" :aria-expanded="fileOpen" @click="fileOpen = !fileOpen">File</button>
        <ul v-if="fileOpen" class="rs-dd" @click="fileOpen = false">
          <li><button type="button" @click="newProject">New <kbd>Ctrl+N</kbd></button></li>
          <li><button type="button" @click="pickFile">Open from File… <kbd>Ctrl+O</kbd></button></li>
          <li><button type="button" @click="saveLocal(true)">Save (this browser) <kbd>Ctrl+S</kbd></button></li>
          <li class="sep" />
          <li><button type="button" @click="exportAs('rbxmx')">Export .rbxmx…</button></li>
          <li><button type="button" @click="exportAs('zip')">Export kit (.zip)…</button></li>
          <li><button type="button" @click="exportAs('lua')">Export Lua builder…</button></li>
          <li><button type="button" @click="exportAs('json')">Export project (.json)…</button></li>
          <li class="sep" />
          <li><button type="button" @click="emit('guide', projectDesign())">Publish to Roblox guide…</button></li>
        </ul>
      </div>
      <nav class="rs-tabs" role="tablist">
        <button v-for="tb in tabs" :key="tb" type="button" role="tab" :aria-selected="ribbon === tb" :class="{ on: ribbon === tb }" @click="ribbon = tb">{{ tb }}</button>
      </nav>
      <span class="rs-title">{{ project.name }} — Self Study Studio</span>
      <span v-if="playing" class="rs-live">● {{ $t('Running') }}</span>
      <button type="button" class="rs-topbtn rs-topbtn--play" :disabled="playing" :title="'Play (F5)'" @click="play">▶ Play</button>
      <button type="button" class="rs-topbtn" :disabled="!playing" :title="'Stop (Shift+F5)'" @click="stop">■ Stop</button>
      <button type="button" class="rs-topbtn" :aria-pressed="fs.active.value" :title="fs.active.value ? $t('Exit full screen') : $t('Full screen')" @click="fs.toggle()">{{ fs.active.value ? '✕' : '⛶' }}</button>
    </div>

    <!-- ribbon -->
    <div class="rs-ribbon">
      <template v-if="ribbon === 'HOME' || ribbon === 'MODEL'">
        <div class="rs-grp">
          <button type="button" class="rs-rb rs-play" :disabled="playing" @click="play"><span>▶</span>Play</button>
          <button type="button" class="rs-rb" :disabled="!playing" @click="stop"><span>■</span>Stop</button>
          <span class="rs-grp__l">Test</span>
        </div>
        <div class="rs-grp">
          <button v-for="m in modes" :key="m.id" type="button" class="rs-rb" :class="{ on: mode === m.id }" :title="m.tip" @click="setMode(m.id)"><span>{{ m.icon }}</span>{{ m.label }}</button>
          <span class="rs-grp__l">Tools</span>
        </div>
        <div class="rs-grp">
          <div class="rs-split">
            <button type="button" class="rs-rb" title="Insert a Part" @click="insertPart(partShape)"><span>▣</span>Part</button>
            <select v-model="partShape" class="rs-mini" aria-label="Part shape"><option>Block</option><option>Ball</option><option>Cylinder</option><option>Wedge</option></select>
          </div>
          <button type="button" class="rs-rb" :class="{ on: showToolbox }" @click="showToolbox = !showToolbox"><span>🧰</span>Toolbox</button>
          <button type="button" class="rs-rb" @click="newScript()"><span>📜</span>Script</button>
          <span class="rs-grp__l">Insert</span>
        </div>
        <div class="rs-grp">
          <label class="rs-rb" title="Color"><input type="color" :value="selPart?.color || '#a3a2a5'" :disabled="!selPart" @change="setProp('color', ($event.target as HTMLInputElement).value)" /><span class="rs-sw" :style="{ background: selPart?.color || '#a3a2a5' }" />Color</label>
          <label class="rs-rb">
            <select class="rs-mini" :value="selPart?.material || 'SmoothPlastic'" :disabled="!selPart" aria-label="Material" @change="setProp('material', ($event.target as HTMLSelectElement).value)">
              <option v-for="m in materials" :key="m">{{ m }}</option>
            </select>Material
          </label>
          <button type="button" class="rs-rb" :class="{ on: selPart?.anchored }" :disabled="!selPart" @click="setProp('anchored', !selPart?.anchored)"><span>⚓</span>Anchor</button>
          <span class="rs-grp__l">Edit</span>
        </div>
        <div class="rs-grp">
          <button type="button" class="rs-rb" :disabled="!sel" @click="duplicate"><span>⧉</span>Duplicate</button>
          <button type="button" class="rs-rb" :disabled="!sel" @click="groupSel"><span>▦</span>Group</button>
          <button type="button" class="rs-rb" :disabled="sel?.kind !== 'model'" @click="ungroup"><span>▤</span>Ungroup</button>
          <button type="button" class="rs-rb" :disabled="!sel" @click="removeSel"><span>🗑</span>Delete</button>
          <span class="rs-grp__l">Arrange</span>
        </div>
        <div class="rs-grp">
          <label class="rs-chk"><input v-model="snapOn" type="checkbox" /> Snap</label>
          <label class="rs-chk">Move <select v-model.number="snapMove" class="rs-mini"><option :value="0.2">0.2</option><option :value="0.5">0.5</option><option :value="1">1</option><option :value="2">2</option><option :value="4">4</option></select></label>
          <label class="rs-chk">Rotate <select v-model.number="snapRot" class="rs-mini"><option :value="5">5°</option><option :value="15">15°</option><option :value="45">45°</option><option :value="90">90°</option></select></label>
          <span class="rs-grp__l">Snap to grid</span>
        </div>
      </template>
      <template v-else-if="ribbon === 'TEST'">
        <div class="rs-grp">
          <button type="button" class="rs-rb rs-play" :disabled="playing" @click="play"><span>▶</span>Play <kbd>F5</kbd></button>
          <button type="button" class="rs-rb" :disabled="!playing" @click="stop"><span>■</span>Stop <kbd>⇧F5</kbd></button>
          <span class="rs-grp__l">Simulation</span>
        </div>
        <div class="rs-grp">
          <button type="button" class="rs-rb" @click="validateNow"><span>✔</span>Check quality</button>
          <span class="rs-grp__l">Quality</span>
        </div>
        <p class="rs-note">Play puts your avatar on the SpawnLocation: W A S D or arrows to walk, Space to jump, Shift to run, drag to look around, E to get in or out of a car, boat or plane. Unanchored parts fall and land; Lua scripts run in the real Roblox Studio after you export.</p>
      </template>
      <template v-else>
        <div class="rs-grp">
          <label class="rs-chk"><input v-model="showExplorer" type="checkbox" /> Explorer</label>
          <label class="rs-chk"><input v-model="showProps" type="checkbox" /> Properties</label>
          <label class="rs-chk"><input v-model="showOutput" type="checkbox" /> Output</label>
          <label class="rs-chk"><input v-model="showToolbox" type="checkbox" /> Toolbox</label>
          <span class="rs-grp__l">Windows</span>
        </div>
        <div class="rs-grp">
          <button type="button" class="rs-rb" @click="frameSel"><span>⤢</span>Focus <kbd>F</kbd></button>
          <label class="rs-chk"><input v-model="showGrid" type="checkbox" /> Grid</label>
          <span class="rs-grp__l">Camera</span>
        </div>
      </template>
    </div>

    <div class="rs-body" :class="{ 'no-side': !showExplorer && !showProps, 'no-box': !showToolbox }">
      <aside v-if="showToolbox" class="rs-box">
        <div class="rs-ph">Toolbox <small>blueprints</small></div>
        <div class="rs-boxtabs" role="tablist" aria-label="Toolbox source">
          <button type="button" role="tab" class="rs-boxtab" :aria-selected="boxMode === 'library'" :class="{ on: boxMode === 'library' }" @click="boxMode = 'library'">Library <small>{{ libSize || '' }}</small></button>
          <button type="button" role="tab" class="rs-boxtab" :aria-selected="boxMode === 'blueprints'" :class="{ on: boxMode === 'blueprints' }" @click="boxMode = 'blueprints'">Blueprints <small>{{ blueprints.length }}</small></button>
        </div>
        <input v-model="boxQuery" class="rs-search" type="search" data-g="studio.search"
               :placeholder="boxMode === 'library' ? `Search ${libSize || '1,000+'} assets: gunship, katana, rain...` : 'Search blueprints'"
               aria-label="Search the toolbox" />
        <select v-if="boxMode === 'library'" v-model="libCategory" class="rs-search rs-boxcat" aria-label="Category">
          <option value="">All categories</option>
          <option v-for="(n, c) in libCategories" :key="c" :value="c">{{ c }} ({{ n }})</option>
        </select>
        <div v-if="boxMode === 'library'" class="rs-boxlist" role="listbox" aria-label="Library assets">
          <p v-if="libBusy && !libItems.length" class="rs-boxnote">Searching...</p>
          <p v-else-if="libError" class="rs-boxnote">{{ libError }}</p>
          <p v-else-if="!libItems.length" class="rs-boxnote">No asset matches. Try another word, or build it in Create Item.</p>
          <button v-for="e in libItems" :key="e.id" type="button" role="option" class="rs-libitem" :disabled="busy" :title="e.description" @click="insertLibrary(e.id)">
            <span class="rs-boxitem__i">{{ e.icon }}</span>
            <span class="rs-libitem__t"><b>{{ e.name }}</b><small>{{ e.type }} - {{ e.category }}</small></span>
          </button>
          <button v-if="libItems.length < libTotal" type="button" class="rs-boxmore" :disabled="libBusy" @click="searchLibrary(true)">Show more ({{ libTotal - libItems.length }})</button>
        </div>
        <div v-else class="rs-boxgrid">
          <button v-for="b in boxItems" :key="b.id" type="button" class="rs-boxitem" :disabled="busy" @click="insertBlueprint(b.id)">
            <span class="rs-boxitem__i">{{ b.icon }}</span><span>{{ b.name.replace(/ \(.*\)/, '') }}</span>
          </button>
        </div>
      </aside>

      <div class="rs-view">
        <div ref="viewEl" class="rs-canvas" @pointerdown="onDown" @pointerup="onUp" />
        <div v-if="!webgl" class="rs-nogl">3D needs WebGL, which this browser has turned off.</div>
        <div class="rs-hud">{{ hud }}</div>
        <!-- Play: tell the player what to do (typed or spoken); the AI turns it into actions -->
        <form v-if="playing" class="rs-cmd" @submit.prevent="runCommand()">
          <input v-model="cmd" class="rs-cmd__in" type="text" maxlength="600" :disabled="cmdBusy"
                 :placeholder="$t('Tell the player what to do: go to the skyscraper, take the elevator to the top floor, then go up to the roof')" />
          <button type="button" class="rs-topbtn" :class="{ on: listening }" :title="listening ? $t('Stop and send') : $t('Speak a command')" @click="toggleMic">{{ listening ? '⏹' : '🎤' }}</button>
          <button type="submit" class="rs-topbtn rs-topbtn--play" :disabled="cmdBusy || !cmd.trim()">{{ cmdBusy ? '…' : $t('Go') }}</button>
          <span class="rs-cmd__note">{{ cmdNote }}</span>
        </form>
        <div v-if="busy" class="rs-busy">Working…</div>
      </div>

      <div v-if="showExplorer || showProps" class="rs-side">
        <section v-if="showExplorer" class="rs-panel">
          <div class="rs-ph">Explorer</div>
          <ul class="rs-tree" role="tree">
            <li role="treeitem" aria-expanded="true"><span class="rs-node rs-node--svc">🌐 Workspace</span>
              <ul>
                <li><span class="rs-node rs-dim">🎥 Camera</span></li>
                <li><span class="rs-node rs-dim">▭ Baseplate</span></li>
                <li v-for="m in project.models" :key="m._id as string" role="treeitem" :aria-expanded="!!open[m._id as string]">
                  <span class="rs-node" :class="{ sel: sel?.kind === 'model' && sel.id === m._id }" @click="selectModel(m)" @dblclick="rename(m)" @contextmenu.prevent="ctx($event, { kind: 'model', id: m._id as string })">
                    <button type="button" class="rs-twist" @click.stop="open[m._id as string] = !open[m._id as string]">{{ open[m._id as string] ? '▾' : '▸' }}</button>
                    {{ m.className === 'Tool' ? '🔧' : '📦' }} {{ m.name }} <small>{{ m.parts.length }}</small>
                  </span>
                  <ul v-if="open[m._id as string]">
                    <li v-for="p in m.parts.slice(0, 250)" :key="p._id as string"><span class="rs-node" :class="{ sel: sel?.kind === 'part' && sel.id === p._id }" @click="selectPart(p)" @dblclick="rename(p)" @contextmenu.prevent="ctx($event, { kind: 'part', id: p._id as string })">{{ icon(p) }} {{ p.folder ? p.folder + '/' : '' }}{{ p.name }}</span></li>
                    <li v-if="m.parts.length > 250"><span class="rs-node rs-dim">… {{ m.parts.length - 250 }} more</span></li>
                    <li v-for="(s, i) in m.scripts" :key="'s' + i"><span class="rs-node" @dblclick="editScript(m.scripts, i)">📜 {{ s.name }}</span></li>
                    <li v-if="Object.keys(m.config || {}).length"><span class="rs-node rs-dim">⚙ Configuration ({{ Object.keys(m.config).length }})</span></li>
                  </ul>
                </li>
                <li v-for="p in project.parts" :key="p._id as string"><span class="rs-node" :class="{ sel: sel?.kind === 'part' && sel.id === p._id }" @click="selectPart(p)" @dblclick="rename(p)" @contextmenu.prevent="ctx($event, { kind: 'part', id: p._id as string })">{{ icon(p) }} {{ p.name }}</span></li>
              </ul>
            </li>
            <li><span class="rs-node rs-node--svc rs-dim">👥 Players</span></li>
            <li><span class="rs-node rs-node--svc rs-dim">💡 Lighting</span></li>
            <li><span class="rs-node rs-node--svc rs-dim">📁 ReplicatedStorage</span></li>
            <li role="treeitem" aria-expanded="true"><span class="rs-node rs-node--svc" @contextmenu.prevent="newScript()">⚙️ ServerScriptService</span>
              <ul>
                <li v-for="(s, i) in project.scripts" :key="'r' + i"><span class="rs-node" @dblclick="editScript(project.scripts, i)" @contextmenu.prevent="project.scripts.splice(i, 1); touch()">📜 {{ s.name }}</span></li>
              </ul>
            </li>
            <li><span class="rs-node rs-node--svc rs-dim">🎒 StarterPack</span></li>
          </ul>
        </section>

        <section v-if="showProps" class="rs-panel">
          <div class="rs-ph">Properties <small v-if="selPart">{{ classOf(selPart) }} "{{ selPart.name }}"</small><small v-else-if="selModel">{{ selModel.className }} "{{ selModel.name }}"</small></div>
          <div v-if="selPart" class="rs-props">
            <div class="rs-cat">Data</div>
            <label class="rs-p"><span>Name</span><input :value="selPart.name" @change="setProp('name', ($event.target as HTMLInputElement).value)" /></label>
            <label class="rs-p"><span>ClassName</span>
              <select :value="selPart.partType" @change="setProp('partType', ($event.target as HTMLSelectElement).value)">
                <option>Part</option><option>WedgePart</option><option>SpawnLocation</option><option>Seat</option><option>VehicleSeat</option><option>TrussPart</option>
              </select>
            </label>
            <div class="rs-cat">Appearance</div>
            <label class="rs-p"><span>Color</span><input type="color" :value="selPart.color" @change="setProp('color', ($event.target as HTMLInputElement).value)" /></label>
            <label class="rs-p"><span>Material</span><select :value="selPart.material" @change="setProp('material', ($event.target as HTMLSelectElement).value)"><option v-for="m in materials" :key="m">{{ m }}</option></select></label>
            <label class="rs-p"><span>Shape</span><select :value="selPart.shape" @change="setProp('shape', ($event.target as HTMLSelectElement).value)"><option>Block</option><option>Ball</option><option>Cylinder</option><option>Wedge</option></select></label>
            <label class="rs-p"><span>Transparency</span><input type="number" min="0" max="1" step="0.05" :value="selPart.transparency" @change="setNum('transparency', $event)" /></label>
            <label class="rs-p"><span>Reflectance</span><input type="number" min="0" max="1" step="0.05" :value="selPart.reflectance" @change="setNum('reflectance', $event)" /></label>
            <div class="rs-cat">Transform</div>
            <div v-for="k in (['size', 'position', 'rotation'] as const)" :key="k" class="rs-p rs-p--v">
              <span>{{ k === 'rotation' ? 'Orientation' : k[0].toUpperCase() + k.slice(1) }}</span>
              <div class="rs-v3">
                <input v-for="ax in (['x', 'y', 'z'] as const)" :key="ax" type="number" step="0.1" :aria-label="k + ' ' + ax" :value="selPart[k][ax]" @change="setVec(k, ax, $event)" />
              </div>
            </div>
            <div class="rs-cat">Behavior</div>
            <label class="rs-p"><span>Anchored</span><input type="checkbox" :checked="selPart.anchored" @change="setProp('anchored', ($event.target as HTMLInputElement).checked)" /></label>
            <label class="rs-p"><span>CanCollide</span><input type="checkbox" :checked="selPart.canCollide" @change="setProp('canCollide', ($event.target as HTMLInputElement).checked)" /></label>
            <div v-if="selPart.scripts?.length" class="rs-cat">Scripts</div>
            <button v-for="(s, i) in selPart.scripts || []" :key="i" type="button" class="rs-linkbtn" @click="editScript(selPart.scripts, i)">📜 {{ s.name }}</button>
          </div>
          <div v-else-if="selModel" class="rs-props">
            <label class="rs-p"><span>Name</span><input :value="selModel.name" @change="setModel('name', ($event.target as HTMLInputElement).value)" /></label>
            <label class="rs-p"><span>ClassName</span><select :value="selModel.className" @change="setModel('className', ($event.target as HTMLSelectElement).value)"><option>Model</option><option>Tool</option></select></label>
            <div class="rs-cat">Configuration</div>
            <label v-for="(v, k) in selModel.config || {}" :key="k" class="rs-p"><span>{{ k }}</span>
              <input :type="typeof v === 'number' ? 'number' : 'text'" :value="v" @change="setConfig(String(k), $event)" />
            </label>
            <p v-if="!Object.keys(selModel.config || {}).length" class="rs-dim rs-pad">No stats</p>
            <div class="rs-cat">Scripts</div>
            <button v-for="(s, i) in selModel.scripts" :key="i" type="button" class="rs-linkbtn" @click="editScript(selModel.scripts, i)">📜 {{ s.name }}</button>
            <button type="button" class="rs-linkbtn" @click="newScript(selModel)">＋ Add Script</button>
          </div>
          <p v-else class="rs-dim rs-pad">Select a part or a model to see its properties.</p>
        </section>
      </div>
    </div>

    <section v-if="showOutput" class="rs-out" aria-live="polite">
      <div class="rs-ph">Output <button type="button" class="rs-clear" @click="log.splice(0)">Clear</button></div>
      <div class="rs-lines">
        <div v-for="(l, i) in log" :key="i" :class="'rs-l rs-l--' + l.k">{{ l.t }} <span>{{ l.m }}</span></div>
      </div>
    </section>

    <ul v-if="menu" class="rs-ctx" :style="{ left: menu.x + 'px', top: menu.y + 'px' }" @mouseleave="menu = null">
      <li><button type="button" @click="menuAct('dup')">Duplicate <kbd>Ctrl+D</kbd></button></li>
      <li><button type="button" @click="menuAct('group')">Group <kbd>Ctrl+G</kbd></button></li>
      <li v-if="menu.target.kind === 'model'"><button type="button" @click="menuAct('ungroup')">Ungroup <kbd>Ctrl+U</kbd></button></li>
      <li><button type="button" @click="menuAct('rename')">Rename</button></li>
      <li><button type="button" @click="menuAct('focus')">Zoom to <kbd>F</kbd></button></li>
      <li v-if="menu.target.kind === 'model'"><button type="button" @click="menuAct('export')">Export Selection (.rbxmx)…</button></li>
      <li><button type="button" class="danger" @click="menuAct('delete')">Delete <kbd>Del</kbd></button></li>
    </ul>

    <div v-if="editor" class="rs-modal" role="dialog" aria-modal="true" :aria-label="'Script ' + editor.list[editor.i]?.name">
      <div class="rs-editor">
        <div class="rs-editor__h">
          <input v-model="editor.list[editor.i].name" class="rs-editor__name" aria-label="Script name" />
          <select v-model="editor.list[editor.i].class" class="rs-mini" aria-label="Script class"><option>Script</option><option>LocalScript</option><option>ModuleScript</option></select>
          <button type="button" class="rs-rb" @click="closeEditor">Done</button>
          <button type="button" class="rs-rb danger" @click="deleteScript">Delete</button>
        </div>
        <div class="rs-code">
          <pre class="rs-gutter" aria-hidden="true">{{ gutter }}</pre>
          <textarea v-model="editor.list[editor.i].source" spellcheck="false" class="rs-ta" @keydown.tab.prevent="insertTab" @scroll="syncGutter" ref="taEl" />
        </div>
      </div>
    </div>
    <input ref="fileEl" type="file" accept=".rbxmx,.json" class="rs-hidden" @change="onFile" />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, shallowRef, nextTick } from 'vue';
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { createStage, partMesh, applyTransform, readTransform, hasWebGL, allParts, type Stage } from '@/utils/robloxScene';
import { useFullscreen } from '@/composables/useFullscreen';
import { assistantService } from '@/services/assistant.service';
import { commandPrompt, cleanShots, ruleShots } from '@/utils/avatarCommands';
import { runShots, type AvatarLike, type EventsLike } from '@/utils/sceneStage';
import { robloxKit, type KitDesign, type KitPart, type KitScript, type ItemBlueprint, type KitLibraryEntry } from '@/services/robloxKit.service';

const props = defineProps<{ initial?: KitDesign | null }>();
const emit = defineEmits<{ (e: 'guide', d: KitDesign): void }>();

const STORE = 'sfs-roblox-studio-v1';
const tabs = ['HOME', 'MODEL', 'TEST', 'VIEW'] as const;
const materials = ['SmoothPlastic', 'Plastic', 'Wood', 'WoodPlanks', 'Metal', 'DiamondPlate', 'CorrodedMetal', 'Brick', 'Concrete', 'Cobblestone', 'Granite', 'Marble', 'Slate', 'Pebble', 'Grass', 'Sand', 'Fabric', 'Ice', 'Glass', 'Neon', 'Foil', 'ForceField'];
const modes = [
  { id: 'select', icon: '⬚', label: 'Select', tip: 'Select (Ctrl+1)' }, { id: 'translate', icon: '✥', label: 'Move', tip: 'Move (Ctrl+2)' },
  { id: 'scale', icon: '⤡', label: 'Scale', tip: 'Scale (Ctrl+3)' }, { id: 'rotate', icon: '⟲', label: 'Rotate', tip: 'Rotate (Ctrl+4)' },
] as const;
type Mode = typeof modes[number]['id'];
type Sel = { kind: 'part' | 'model'; id: string } | null;
interface Project { name: string; parts: KitPart[]; models: KitDesign[]; scripts: KitScript[] }

const rootEl = ref<HTMLElement | null>(null);
const viewEl = ref<HTMLElement | null>(null);
const fileEl = ref<HTMLInputElement | null>(null);
const taEl = ref<HTMLTextAreaElement | null>(null);
const webgl = hasWebGL();
const ribbon = ref<typeof tabs[number]>('HOME');
const mode = ref<Mode>('translate');
const partShape = ref('Block');
const snapOn = ref(true);
const snapMove = ref(1);
const snapRot = ref(15);
const showExplorer = ref(true);
const showProps = ref(true);
const showOutput = ref(true);
const showToolbox = ref(false);
const showGrid = ref(true);
const fileOpen = ref(false);
const busy = ref(false);
const playing = ref(false);
const boxQuery = ref('');
// the Toolbox searches the whole asset library (1,000+), not only the blueprints
const boxMode = ref<'library' | 'blueprints'>('library');
const libItems = shallowRef<KitLibraryEntry[]>([]);
const libTotal = ref(0);
const libSize = ref(0);
const libCategory = ref('');
const libCategories = ref<Record<string, number>>({});
const libBusy = ref(false);
const libError = ref('');
let libTimer = 0;
let libTicket = 0;
async function searchLibrary(more = false) {
  const mine = ++libTicket;
  libBusy.value = true; libError.value = '';
  try {
    const page = await robloxKit.library({ q: boxQuery.value.trim() || undefined, category: libCategory.value || undefined,
                                           offset: more ? libItems.value.length : 0, limit: 40 });
    if (mine !== libTicket) return;
    libItems.value = more ? [...libItems.value, ...page.items] : page.items;
    libTotal.value = page.total; libSize.value = page.library_size; libCategories.value = page.categories || {};
  } catch (e: any) {
    if (mine === libTicket) libError.value = 'The library did not answer: ' + (e?.message || e);
  } finally {
    if (mine === libTicket) libBusy.value = false;
  }
}
watch([boxQuery, libCategory], () => { clearTimeout(libTimer); libTimer = window.setTimeout(() => searchLibrary(false), 220); });
async function insertLibrary(id: string) {
  busy.value = true;
  try {
    const res = await robloxKit.libraryItem(id);
    addDesign(res.design, groundPoint());
    touch();
    say(`Inserted ${res.entry.name} from the library (quality ${res.report.score}/100)`, 'ok');
  } catch (e: any) { say('Library: ' + (e?.message || e), 'err'); }
  finally { busy.value = false; }
}
const blueprints = shallowRef<ItemBlueprint[]>([]);
const project = reactive<Project>({ name: 'Place1', parts: [], models: [], scripts: [] });
const sel = ref<Sel>(null);
const open = reactive<Record<string, boolean>>({});
const log = reactive<Array<{ t: string; m: string; k: 'info' | 'warn' | 'err' | 'ok' }>>([]);
const menu = ref<{ x: number; y: number; target: NonNullable<Sel> } | null>(null);
const editor = ref<{ list: KitScript[]; i: number } | null>(null);
const hud = ref('');

let stage: Stage | null = null;
let gizmo: TransformControls | null = null;
let pivot: THREE.Object3D | null = null;
const world = new THREE.Group();
const meshes = new Map<string, THREE.Mesh>();
let uid = 0;
const newId = () => 'n' + (++uid).toString(36) + Math.random().toString(36).slice(2, 5);

const boxItems = computed(() => blueprints.value.filter((b) => !boxQuery.value || (b.name + ' ' + b.keywords.join(' ')).toLowerCase().includes(boxQuery.value.toLowerCase())));
const index = computed(() => {
  const m = new Map<string, { part: KitPart; owner: KitDesign | null }>();
  for (const p of project.parts) m.set(p._id as string, { part: p, owner: null });
  for (const md of project.models) for (const p of md.parts) m.set(p._id as string, { part: p, owner: md });
  return m;
});
const selPart = computed(() => (sel.value?.kind === 'part' ? index.value.get(sel.value.id)?.part || null : null));
const selModel = computed(() => (sel.value?.kind === 'model' ? project.models.find((m) => m._id === sel.value!.id) || null : null));
const gutter = computed(() => { const n = (editor.value?.list[editor.value.i]?.source || '').split('\n').length; return Array.from({ length: n }, (_, i) => i + 1).join('\n'); });

function say(m: string, k: 'info' | 'warn' | 'err' | 'ok' = 'info') {
  const d = new Date();
  log.push({ t: d.toTimeString().slice(0, 8), m, k });
  if (log.length > 200) log.splice(0, log.length - 200);
}
function icon(p: KitPart) { return p.partType === 'SpawnLocation' ? '⛳' : p.partType === 'VehicleSeat' || p.partType === 'Seat' ? '💺' : p.shape === 'Ball' ? '⚪' : p.shape === 'Cylinder' ? '⬭' : p.shape === 'Wedge' ? '◢' : '▫'; }
function classOf(p: KitPart) { return p.shape === 'Wedge' ? 'WedgePart' : p.partType || 'Part'; }

// ── data in/out ───────────────────────────────────────────────────────────
function flatten(d: KitDesign): KitDesign {
  const parts: KitPart[] = [];
  const walk = (ps: KitPart[]) => { for (const p of ps) { const { children, ...rest } = p; parts.push({ ...(rest as KitPart), children: [], _id: newId() }); if (children?.length) walk(children); } };
  walk(d.parts || []);
  return { ...d, parts, models: [], scripts: [...(d.scripts || [])], config: { ...(d.config || {}) }, _id: newId() } as KitDesign;
}
function addDesign(d: KitDesign, at?: THREE.Vector3) {
  const flat = flatten(d);
  if (Array.isArray(d.meta?.areas)) world.userData.areas = d.meta.areas;   // a world's sub-maps: where Play can drive to
  // every model inside it, however deep (a world's sub-maps hold its buildings, cars, trees...):
  // each becomes a model of its own, so none is dropped and a car stays one thing to drive
  const subs: KitDesign[] = [];
  const visit = (m: KitDesign) => { subs.push(flatten(m)); for (const c of m.models || []) visit(c); };
  for (const m of d.models || []) visit(m);
  if (at) {
    const box = new THREE.Box3();
    for (const p of [...flat.parts, ...subs.flatMap((s) => s.parts)]) box.expandByPoint(new THREE.Vector3(p.position.x, p.position.y, p.position.z));
    const c = box.getCenter(new THREE.Vector3());
    const dx = at.x - c.x, dz = at.z - c.z;
    for (const p of [...flat.parts, ...subs.flatMap((s) => s.parts)]) p.position = { x: +(p.position.x + dx).toFixed(3), y: p.position.y, z: +(p.position.z + dz).toFixed(3) };
  }
  project.models.push(flat, ...subs);
  sel.value = { kind: 'model', id: flat._id as string };
  rebuild();
  return flat;
}
function projectDesign(): KitDesign {
  const strip = (p: KitPart) => { const { _id, ...rest } = p; void _id; return rest as KitPart; };
  const models = project.models.map((m) => { const { _id, ...rest } = m; void _id; return { ...rest, parts: m.parts.map(strip) } as KitDesign; });
  if (models.length === 1 && !project.parts.length && !project.scripts.length) return models[0];
  return {
    name: project.name, description: 'Built in Self Study Studio', className: 'Model', primary: null,
    parts: project.parts.map(strip), scripts: project.scripts, config: {}, models,
    humanoid: null, toolProps: null, meta: { kind: models.some((m) => m.meta?.kind === 'map') ? 'map' : 'item', blueprint: null, budget: 2600 },
  };
}

// ── history ───────────────────────────────────────────────────────────────
const undoStack: string[] = [];
const redoStack: string[] = [];
let lastSnap = '';
function snap() { return JSON.stringify({ name: project.name, parts: project.parts, models: project.models, scripts: project.scripts }); }
function touch(record = true) {
  const s = snap();
  if (record && lastSnap && s !== lastSnap) { undoStack.push(lastSnap); if (undoStack.length > 60) undoStack.shift(); redoStack.length = 0; }
  lastSnap = s;
  queueSave();
}
function restore(s: string) {
  const o = JSON.parse(s);
  project.name = o.name; project.parts = o.parts; project.models = o.models; project.scripts = o.scripts;
  lastSnap = s;
  if (sel.value && !index.value.has(sel.value.id) && !project.models.some((m) => m._id === sel.value!.id)) sel.value = null;
  rebuild();
}
function undo() { const s = undoStack.pop(); if (!s) return say('Nothing to undo', 'warn'); redoStack.push(snap()); restore(s); say('Undo'); }
function redo() { const s = redoStack.pop(); if (!s) return; undoStack.push(snap()); restore(s); say('Redo'); }

let saveTimer = 0;
function queueSave() { clearTimeout(saveTimer); saveTimer = window.setTimeout(() => saveLocal(false), 900); }
function saveLocal(loud: boolean) {
  try { localStorage.setItem(STORE, snap()); if (loud) say('Saved to this browser. Export .rbxmx to take it into Roblox Studio.', 'ok'); }
  catch { if (loud) say('This project is too large to keep in the browser - export it instead.', 'warn'); }
}

// ── 3D ────────────────────────────────────────────────────────────────────
function rebuild() {
  if (!stage) return;
  for (const m of meshes.values()) { world.remove(m); (m.material as THREE.Material).dispose(); }
  meshes.clear();
  for (const { part, owner } of index.value.values()) { const m = addMesh(part); if (m && owner) { m.userData.model = owner._id; m.userData.modelName = owner.name; } }
  attachGizmo();
}
function addMesh(p: KitPart) {
  const m = partMesh(p);
  m.visible = true;
  if ((Number(p.transparency) || 0) >= 1) { (m.material as THREE.MeshStandardMaterial).transparent = true; (m.material as THREE.MeshStandardMaterial).opacity = 0.12; }
  m.userData.id = p._id;
  m.name = p.name || '';   // the avatar finds the SpawnLocation, doors and seats by name
  world.add(m);
  meshes.set(p._id as string, m);
  return m;
}
function syncMesh(p: KitPart, full = false) {
  const m = meshes.get(p._id as string);
  if (!m) return;
  if (full) { world.remove(m); (m.material as THREE.Material).dispose(); meshes.delete(p._id as string); addMesh(p); attachGizmo(); return; }
  applyTransform(m, p);
}
function selectionMeshes(): THREE.Mesh[] {
  if (!sel.value) return [];
  if (sel.value.kind === 'part') { const m = meshes.get(sel.value.id); return m ? [m] : []; }
  return (selModel.value?.parts || []).map((p) => meshes.get(p._id as string)).filter(Boolean) as THREE.Mesh[];
}
let boxHelper: THREE.BoxHelper | null = null;
function attachGizmo() {
  if (!stage || !gizmo) return;
  gizmo.detach();
  if (boxHelper) { stage.scene.remove(boxHelper); boxHelper.dispose(); boxHelper = null; }
  const ms = selectionMeshes();
  if (!ms.length) { hud.value = ''; return; }
  const g = new THREE.Group();
  if (sel.value?.kind === 'part') {
    boxHelper = new THREE.BoxHelper(ms[0], 0x3d8bfd);
    stage.scene.add(boxHelper);
    if (mode.value !== 'select' && !playing.value) gizmo.attach(ms[0]);
  } else {
    const box = new THREE.Box3();
    ms.forEach((m) => box.expandByObject(m));
    const helper = new THREE.Box3Helper(box, 0x3d8bfd);
    g.add(helper);
    boxHelper = helper as unknown as THREE.BoxHelper;
    stage.scene.add(helper);
    pivot!.position.copy(box.getCenter(new THREE.Vector3()));
    pivot!.rotation.set(0, 0, 0); pivot!.scale.set(1, 1, 1);
    pivot!.updateMatrixWorld();
    if ((mode.value === 'translate' || mode.value === 'rotate') && !playing.value) gizmo.attach(pivot!);
  }
  hud.value = sel.value?.kind === 'part' ? `${selPart.value?.name} · ${fmtV(selPart.value?.size)}` : `${selModel.value?.name} · ${ms.length} parts`;
}
function fmtV(v?: { x: number; y: number; z: number }) { return v ? `${v.x} × ${v.y} × ${v.z}` : ''; }
function setMode(m: Mode) { mode.value = m; if (gizmo) { if (m !== 'select') gizmo.setMode(m); } attachGizmo(); }
function applySnap() {
  if (!gizmo) return;
  gizmo.setTranslationSnap(snapOn.value ? snapMove.value : null);
  gizmo.setRotationSnap(snapOn.value ? THREE.MathUtils.degToRad(snapRot.value) : null);
  gizmo.setScaleSnap(snapOn.value ? 0.1 : null);
}
function frameSel() { const ms = selectionMeshes(); if (!stage) return; if (!ms.length) { stage.frame(world); return; } const g = new THREE.Group(); const box = new THREE.Box3(); ms.forEach((m) => box.expandByObject(m)); const s = box.getSize(new THREE.Vector3()); const c = box.getCenter(new THREE.Vector3()); const proxy = new THREE.Mesh(new THREE.BoxGeometry(s.x || 1, s.y || 1, s.z || 1)); proxy.position.copy(c); g.add(proxy); stage.frame(g); proxy.geometry.dispose(); }

let downAt: { x: number; y: number } | null = null;
function onDown(e: PointerEvent) { downAt = { x: e.clientX, y: e.clientY }; menu.value = null; fileOpen.value = false; }
function onUp(e: PointerEvent) {
  if (!stage || !downAt || (gizmo as any)?.dragging) return;
  if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5 || e.button !== 0) return;
  const r = stage.renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, stage.camera);
  const hit = ray.intersectObjects([...meshes.values()], false)[0];
  if (!hit) { sel.value = null; return; }
  const id = hit.object.userData.id as string;
  const owner = index.value.get(id)?.owner;
  // like Studio: a click selects the whole model; Alt+click (or a second click) selects the part
  if (owner && !e.altKey && !(sel.value?.kind === 'model' && sel.value.id === owner._id)) sel.value = { kind: 'model', id: owner._id as string };
  else sel.value = { kind: 'part', id };
}
function selectPart(p: KitPart) { sel.value = { kind: 'part', id: p._id as string }; }
function selectModel(m: KitDesign) { sel.value = { kind: 'model', id: m._id as string }; }

// ── editing ───────────────────────────────────────────────────────────────
function groundPoint(): THREE.Vector3 { return stage ? stage.controls.target.clone().setY(0) : new THREE.Vector3(); }
function insertPart(shape: string) {
  const at = groundPoint();
  const size = shape === 'Ball' ? { x: 4, y: 4, z: 4 } : shape === 'Cylinder' ? { x: 4, y: 2, z: 2 } : { x: 4, y: 1, z: 2 };
  const p = { name: shape === 'Block' ? 'Part' : shape, partType: shape === 'Wedge' ? 'WedgePart' : 'Part', shape, size,
    position: { x: Math.round(at.x), y: size.y / 2, z: Math.round(at.z) }, rotation: { x: 0, y: 0, z: 0 }, color: '#a3a2a5', material: 'SmoothPlastic',
    transparency: 0, reflectance: 0, anchored: true, canCollide: true, effects: [], scripts: [], prompt: null, decal: null, folder: null, children: [], _id: newId() } as KitPart;
  project.parts.push(p);
  addMesh(p);
  sel.value = { kind: 'part', id: p._id as string };
  touch();
  say(`Inserted ${p.name}`);
}
async function insertBlueprint(id: string) {
  busy.value = true;
  try {
    const res = await robloxKit.item({ blueprint: id, use_ai: false, seed: Math.floor(Math.random() * 1e6) });
    addDesign(res.design, groundPoint());
    touch();
    say(`Inserted ${res.design.name} from the Toolbox (quality ${res.report.score}/100)`, 'ok');
  } catch (e: any) { say('Toolbox: ' + (e?.message || e), 'err'); }
  finally { busy.value = false; }
}
function setProp(key: keyof KitPart, value: unknown) {
  const p = selPart.value; if (!p) return;
  (p as any)[key] = key === 'name' ? String(value).replace(/[^A-Za-z0-9 _-]/g, '').slice(0, 50) || p.name : value;
  if (key === 'shape' && value === 'Wedge') p.partType = 'WedgePart';
  if (key === 'shape' && value !== 'Wedge' && p.partType === 'WedgePart') p.partType = 'Part';
  if (key === 'shape' && value === 'Ball') { const d = Math.max(p.size.x, p.size.y, p.size.z); p.size = { x: d, y: d, z: d }; }
  syncMesh(p, ['color', 'material', 'shape', 'transparency', 'reflectance', 'partType'].includes(key as string));
  touch();
}
function setNum(key: 'transparency' | 'reflectance', ev: Event) { setProp(key, Math.max(0, Math.min(1, Number((ev.target as HTMLInputElement).value) || 0))); }
function setVec(k: 'size' | 'position' | 'rotation', ax: 'x' | 'y' | 'z', ev: Event) {
  const p = selPart.value; if (!p) return;
  let v = Number((ev.target as HTMLInputElement).value);
  if (!Number.isFinite(v)) return;
  if (k === 'size') v = Math.max(0.05, Math.min(2048, v));
  p[k] = { ...p[k], [ax]: v };
  if (k === 'size' && p.shape === 'Ball') p.size = { x: v, y: v, z: v };
  syncMesh(p); attachGizmo(); touch();
}
function setModel(key: 'name' | 'className', v: string) { const m = selModel.value; if (!m) return; (m as any)[key] = key === 'name' ? v.replace(/[^A-Za-z0-9 _-]/g, '').slice(0, 50) || m.name : v; touch(); }
function setConfig(k: string, ev: Event) { const m = selModel.value; if (!m) return; const el = ev.target as HTMLInputElement; m.config = { ...m.config, [k]: el.type === 'number' ? Number(el.value) : el.value.slice(0, 200) }; touch(); say(`Configuration.${k} = ${m.config[k]}`); }
function clonePart(p: KitPart, dx = 2): KitPart { const c = JSON.parse(JSON.stringify(p)); c._id = newId(); c.position = { ...c.position, x: c.position.x + dx }; return c; }
function duplicate() {
  if (sel.value?.kind === 'part') {
    const { part, owner } = index.value.get(sel.value.id)!;
    const c = clonePart(part);
    (owner ? owner.parts : project.parts).push(c);
    addMesh(c); sel.value = { kind: 'part', id: c._id as string };
  } else if (selModel.value) {
    const c = JSON.parse(JSON.stringify(selModel.value)) as KitDesign;
    c._id = newId(); c.name = c.name + 'Copy';
    const box = new THREE.Box3(); selectionMeshes().forEach((m) => box.expandByObject(m));
    const w = Math.max(4, box.getSize(new THREE.Vector3()).x + 2);
    c.parts = c.parts.map((p) => ({ ...p, _id: newId(), position: { ...p.position, x: p.position.x + w } }));
    project.models.push(c); c.parts.forEach(addMesh);
    sel.value = { kind: 'model', id: c._id as string };
  } else return;
  attachGizmo(); touch(); say('Duplicated');
}
function removeSel() {
  if (!sel.value) return;
  if (sel.value.kind === 'part') {
    const e = index.value.get(sel.value.id); if (!e) return;
    const list = e.owner ? e.owner.parts : project.parts;
    list.splice(list.indexOf(e.part), 1);
    if (e.owner && !e.owner.parts.length) project.models.splice(project.models.indexOf(e.owner), 1);
  } else {
    const i = project.models.findIndex((m) => m._id === sel.value!.id); if (i >= 0) project.models.splice(i, 1);
  }
  sel.value = null; rebuild(); touch(); say('Deleted');
}
function groupSel() {
  if (sel.value?.kind !== 'part') return say('Select a loose part to group it into a Model', 'warn');
  const e = index.value.get(sel.value.id); if (!e || e.owner) return say('That part is already inside a model', 'warn');
  project.parts.splice(project.parts.indexOf(e.part), 1);
  const m = { name: 'Model', description: '', className: 'Model', primary: e.part.name, parts: [e.part], scripts: [], config: {}, models: [], humanoid: null, toolProps: null, meta: { kind: 'item' }, _id: newId() } as unknown as KitDesign;
  project.models.push(m); sel.value = { kind: 'model', id: m._id as string }; attachGizmo(); touch(); say('Grouped into Model');
}
function ungroup() {
  const m = selModel.value; if (!m) return;
  project.parts.push(...m.parts);
  project.scripts.push(...m.scripts);
  project.models.splice(project.models.indexOf(m), 1);
  sel.value = null; attachGizmo(); touch(); say(`Ungrouped ${m.name}`);
}
function rename(o: KitPart | KitDesign) { const v = prompt('Name', o.name); if (v) { o.name = v.replace(/[^A-Za-z0-9 _-]/g, '').slice(0, 50) || o.name; touch(); } }
function ctx(e: MouseEvent, target: NonNullable<Sel>) {
  sel.value = target;
  const r = rootEl.value!.getBoundingClientRect();
  menu.value = { x: Math.min(e.clientX - r.left, r.width - 230), y: Math.min(e.clientY - r.top, r.height - 240), target };
}
async function menuAct(a: string) {
  const t = menu.value?.target; menu.value = null; if (!t) return;
  if (a === 'dup') duplicate(); else if (a === 'delete') removeSel(); else if (a === 'group') groupSel(); else if (a === 'ungroup') ungroup();
  else if (a === 'focus') frameSel();
  else if (a === 'rename') { const o = t.kind === 'part' ? index.value.get(t.id)?.part : selModel.value; if (o) rename(o); }
  else if (a === 'export' && selModel.value) { const { _id, ...d } = selModel.value; void _id; try { robloxKit.save(await robloxKit.export(d as KitDesign, 'rbxmx')); say('Exported ' + d.name, 'ok'); } catch (e: any) { say('Export: ' + (e?.message || e), 'err'); } }
}

// ── scripts ───────────────────────────────────────────────────────────────
function newScript(owner?: KitDesign) {
  const list = owner ? owner.scripts : project.scripts;
  list.push({ name: 'Script', class: 'Script', source: 'print("Hello world!")\n' });
  editScript(list, list.length - 1);
  touch();
}
function editScript(list: KitScript[], i: number) { editor.value = { list, i }; nextTick(() => taEl.value?.focus()); }
function closeEditor() { editor.value = null; touch(); }
function deleteScript() { if (!editor.value) return; editor.value.list.splice(editor.value.i, 1); editor.value = null; touch(); }
function insertTab(e: KeyboardEvent) { const ta = e.target as HTMLTextAreaElement; const s = ta.selectionStart; ta.setRangeText('\t', s, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }
function syncGutter(e: Event) { const g = (e.target as HTMLElement).previousElementSibling as HTMLElement; if (g) g.scrollTop = (e.target as HTMLElement).scrollTop; }

// ── play (physics preview) ────────────────────────────────────────────────
let playSnap = '';
let raf = 0;
// Play puts a player in the place: a blocky avatar on the SpawnLocation (or the ground), moved
// with W A S D / arrows, Space to jump, Shift to run, the camera following it
let avatar: (AvatarLike & { areas(): Array<{ label: string }> }) | null = null;
let events: Promise<EventsLike> | null = null;
const fs = useFullscreen(rootEl);
// ── commands: "go to the skyscraper, take the elevator to the top floor, then to the roof"
const cmd = ref('');
const cmdBusy = ref(false);
const cmdNote = ref('');
let cmdGen = 0;
async function runCommand(text?: string) {
  const said = (text ?? cmd.value).trim();
  if (!said || !avatar || !stage) return;
  const mine = ++cmdGen;
  cmdBusy.value = true; cmdNote.value = 'Thinking…';
  const areas = avatar.areas().map((a) => a.label);
  let shots: ReturnType<typeof cleanShots> = [];
  try {
    const ai = assistantService.ask(commandPrompt(said, areas), 700, true, 0.2);
    const late = new Promise<string>((done) => setTimeout(() => done(''), 9000));
    shots = cleanShots(await Promise.race([ai, late]));
  } catch { shots = []; }
  if (!shots.length) shots = ruleShots(said, areas);
  cmdBusy.value = false;
  if (mine !== cmdGen) return;
  if (!shots.length) { cmdNote.value = 'I did not understand that. Try: go to the skyscraper, take the elevator to the top floor, then go up to the roof.'; return; }
  cmdNote.value = shots.filter((x) => x.do !== 'camera').map((x) => x.do + (x.to ? ' ' + x.to : x.floor ? ' ' + (x.floor === 99 ? 'top' : x.floor) : x.event ? ' ' + x.event : x.vehicle ? ' ' + x.vehicle : '')).join(' → ');
  say('Doing: ' + cmdNote.value, 'ok');
  cmd.value = '';
  const st = stage;
  const ev = () => { if (!events) events = import('@/utils/robloxEvents').then((m) => m.worldEvents(st, { world })); return events; };
  await runShots(avatar, ev, shots, () => mine === cmdGen && playing.value);
  if (mine === cmdGen) cmdNote.value = 'Done. Keyboard still works: W A S D, Space, Shift, E.';
}
// a spoken command: the browser's own speech recognition where it works, else recorded and transcribed
const listening = ref(false);
let recorder: MediaRecorder | null = null;
let speech: any = null;
async function toggleMic() {
  if (listening.value) { listening.value = false; speech?.stop(); recorder?.stop(); return; }
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (SR && !/Electron/i.test(navigator.userAgent)) {
    speech = new SR(); speech.lang = document.documentElement.lang || 'en'; speech.interimResults = false;
    speech.onresult = (e: any) => { const t = e.results?.[0]?.[0]?.transcript || ''; cmd.value = t; void runCommand(t); };
    speech.onend = () => { listening.value = false; };
    speech.start(); listening.value = true; cmdNote.value = 'Listening… speak your command.';
    return;
  }
  try {
    const media = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks: Blob[] = [];
    recorder = new MediaRecorder(media);
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = async () => {
      media.getTracks().forEach((t) => t.stop());
      cmdNote.value = 'Reading what you said…';
      const t = await assistantService.transcribe(new Blob(chunks, { type: 'audio/webm' }));
      if (t) { cmd.value = t; void runCommand(t); } else cmdNote.value = 'Could not hear a command (speech needs the online AI). Type it instead.';
    };
    recorder.start(); listening.value = true; cmdNote.value = 'Listening… press ⏹ when you finish.';
  } catch { cmdNote.value = 'No microphone. Type the command instead.'; }
}
let playCam: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
async function spawnPlayer() {
  if (!stage) return;
  const { spawnAvatar } = await import('@/utils/robloxAvatar');
  if (!playing.value || !stage) return;
  playCam = { pos: stage.camera.position.clone(), target: stage.controls.target.clone() };
  avatar = spawnAvatar(stage, { world }) as unknown as typeof avatar;
  viewEl.value?.focus();
  cmdNote.value = 'W A S D / arrows to walk, Space jump, Shift run, E get in a vehicle - or tell the player what to do.';
}
/** A place needs somewhere to start: a SpawnLocation is added (and kept) when there is none. */
function ensureSpawn() {
  const has = (parts: KitPart[]): boolean => parts.some((p) => p.partType === 'SpawnLocation' || /spawn/i.test(p.name || '') || has(p.children || []));
  if (has(project.parts) || project.models.some((m) => allParts(m).some((p) => p.partType === 'SpawnLocation' || /spawn/i.test(p.name || '')))) return;
  const at = groundPoint();
  const p = { name: 'SpawnLocation', partType: 'SpawnLocation', shape: 'Block', size: { x: 12, y: 1, z: 12 },
    position: { x: Math.round(at.x), y: 0.5, z: Math.round(at.z) }, rotation: { x: 0, y: 0, z: 0 }, color: '#a3a2a5', material: 'SmoothPlastic',
    transparency: 0, reflectance: 0, anchored: true, canCollide: true, effects: [], scripts: [], prompt: null, decal: null, folder: null, children: [], _id: newId() } as KitPart;
  project.parts.push(p);
  addMesh(p);
  touch();
  say('Added a SpawnLocation: Play starts there. Move it to start somewhere else.', 'ok');
}
function play() {
  if (playing.value) return;
  ensureSpawn();
  playSnap = snap();
  playing.value = true;
  gizmo?.detach();
  sel.value = null;
  void spawnPlayer();
  const solids = [...index.value.values()].filter((e) => e.part.anchored).map((e) => new THREE.Box3().setFromObject(meshes.get(e.part._id as string)!));
  const bodies = [...index.value.values()].filter((e) => !e.part.anchored).map((e) => ({ p: e.part, m: meshes.get(e.part._id as string)!, vy: 0 }));
  say(`Play: walk with W A S D or the arrows, Space to jump, Shift to run. ${bodies.length} unanchored part(s) simulated; scripts run after export, in Roblox Studio.`, 'ok');
  let last = performance.now();
  const step = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    for (const b of bodies) {
      b.vy -= 196.2 * dt;
      const half = new THREE.Box3().setFromObject(b.m).getSize(new THREE.Vector3()).y / 2;
      let y = b.m.position.y + b.vy * dt;
      let floor = half;
      for (const s of solids) {
        const x = b.m.position.x, z = b.m.position.z;
        if (x >= s.min.x && x <= s.max.x && z >= s.min.z && z <= s.max.z && s.max.y <= b.m.position.y - half + 0.6) floor = Math.max(floor, s.max.y + half);
      }
      if (y <= floor) { y = floor; b.vy = Math.abs(b.vy) > 30 ? -b.vy * 0.25 : 0; }
      b.m.position.y = y;
    }
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
function stop() {
  if (!playing.value) return;
  cancelAnimationFrame(raf);
  playing.value = false;
  cmdGen++;
  if (avatar) { avatar.destroy(); avatar = null; }
  if (events) { events.then((e) => e.destroy()).catch(() => undefined); events = null; }
  if (playCam && stage) { stage.camera.position.copy(playCam.pos); stage.controls.target.copy(playCam.target); stage.controls.update(); playCam = null; }
  restore(playSnap);
  say('Stopped - the scene is back to how it was before Play.');
}
async function validateNow() {
  busy.value = true;
  try {
    const r = await robloxKit.validate(projectDesign());
    say(`Quality ${r.score}/100 · ${r.parts} parts${r.passed ? ' · ready for Roblox' : ''}`, r.passed ? 'ok' : 'warn');
    for (const i of r.issues) say(i.message, i.level === 'error' ? 'err' : i.level === 'warning' ? 'warn' : 'info');
  } catch (e: any) { say('Check: ' + (e?.message || e), 'err'); }
  finally { busy.value = false; }
}

// ── files ─────────────────────────────────────────────────────────────────
function newProject() { if (!confirm('Start a new place? Unsaved changes will be lost unless you export them.')) return; project.name = 'Place1'; project.parts = []; project.models = []; project.scripts = []; sel.value = null; rebuild(); touch(); say('New place'); }
function pickFile() { fileEl.value?.click(); }
async function onFile(e: Event) {
  const input = e.target as HTMLInputElement; const f = input.files?.[0]; input.value = '';
  if (!f) return;
  busy.value = true;
  try { const r = await robloxKit.import(await f.text()); addDesign(r.design); touch(); stage?.frame(world); say(`Opened ${f.name} · ${r.report.parts} parts`, 'ok'); }
  catch (err: any) { say('Open: ' + (err?.message || err), 'err'); }
  finally { busy.value = false; }
}
async function exportAs(fmt: 'rbxmx' | 'zip' | 'lua' | 'json') {
  const d = projectDesign();
  if (!allParts(d).length) return say('Nothing to export yet - insert a part or open a model.', 'warn');
  busy.value = true;
  try { robloxKit.save(await robloxKit.export(d, fmt)); say(`Exported ${d.name} (${fmt}). In Roblox Studio: Explorer > right-click Workspace > Insert from File.`, 'ok'); }
  catch (err: any) { say('Export: ' + (err?.message || err), 'err'); }
  finally { busy.value = false; }
}

// ── keys ──────────────────────────────────────────────────────────────────
function onKey(e: KeyboardEvent) {
  const tag = (e.target as HTMLElement)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') { if (e.key === 'Escape' && editor.value) closeEditor(); return; }
  const k = e.key.toLowerCase();
  const c = e.ctrlKey || e.metaKey;
  const map: Record<string, () => void> = {};
  if (c) Object.assign(map, { z: e.shiftKey ? redo : undo, y: redo, d: duplicate, g: groupSel, u: ungroup, s: () => saveLocal(true), o: pickFile, '1': () => setMode('select'), '2': () => setMode('translate'), '3': () => setMode('scale'), '4': () => setMode('rotate') });
  else Object.assign(map, { delete: removeSel, backspace: removeSel, f: frameSel, escape: () => { sel.value = null; menu.value = null; }, f5: () => (e.shiftKey ? stop() : play()) });
  const fn = map[k];
  if (fn) { e.preventDefault(); fn(); }
}

watch(sel, attachGizmo);
watch([snapOn, snapMove, snapRot], applySnap);
watch(showGrid, (v) => { const g = stage?.scene.getObjectByName('__grid'); if (g) g.visible = v; });

function onGizmoChange() {
  if (!gizmo?.object) return;
  if (sel.value?.kind === 'part' && selPart.value) {
    const m = gizmo.object as THREE.Mesh;
    readTransform(m, selPart.value);
    if (selPart.value.shape === 'Ball') { const d = Math.max(selPart.value.size.x, selPart.value.size.y, selPart.value.size.z); selPart.value.size = { x: d, y: d, z: d }; applyTransform(m, selPart.value); }
    boxHelper?.update();
    hud.value = `${selPart.value.name} · ${fmtV(selPart.value.size)}`;
  } else if (sel.value?.kind === 'model' && pivot && dragStart) {
    const delta = pivot.matrixWorld.clone().multiply(dragStart.inv);
    for (const { mesh, start, part } of dragStart.items) { mesh.matrix.copy(delta.clone().multiply(start)); mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale); readTransform(mesh, part); }
  }
}
let dragStart: { inv: THREE.Matrix4; items: Array<{ mesh: THREE.Mesh; start: THREE.Matrix4; part: KitPart }> } | null = null;

onMounted(async () => {
  try { const saved = localStorage.getItem(STORE); if (saved && !props.initial) { const o = JSON.parse(saved); Object.assign(project, o); for (const m of project.models) for (const p of m.parts) uid++; } } catch { /* corrupt save */ }
  if (webgl && viewEl.value) {
    stage = createStage(viewEl.value, { baseplate: 512 });
    stage.scene.add(world);
    pivot = new THREE.Object3D(); stage.scene.add(pivot);
    gizmo = new TransformControls(stage.camera, stage.renderer.domElement);
    gizmo.setMode('translate');
    gizmo.setSize(0.9);
    const helper = (gizmo as any).getHelper ? (gizmo as any).getHelper() : gizmo;
    stage.scene.add(helper);
    gizmo.addEventListener('dragging-changed', (ev: any) => {
      stage!.controls.enabled = !ev.value;
      if (ev.value && sel.value?.kind === 'model' && pivot) {
        pivot.updateMatrixWorld();
        dragStart = { inv: pivot.matrixWorld.clone().invert(), items: (selModel.value?.parts || []).map((p) => { const mesh = meshes.get(p._id as string)!; mesh.updateMatrix(); return { mesh, start: mesh.matrix.clone(), part: p }; }) };
      }
      if (!ev.value) { dragStart = null; touch(); attachGizmo(); }
    });
    gizmo.addEventListener('objectChange', onGizmoChange);
    applySnap();
  }
  if (props.initial) { project.name = (props.initial.name || 'Place1') + 'Place'; addDesign(props.initial); }
  rebuild();
  stage?.frame(world);
  lastSnap = snap();
  say('Studio ready. Insert a Part, open a .rbxmx, or bring a creation from Create Item / Map Builder.', 'ok');
  robloxKit.catalogue().then((c) => { blueprints.value = c.items; }).catch(() => say('Toolbox unavailable: the Roblox service did not answer.', 'warn'));
  searchLibrary(false);
});
// opening a map or world from Maps / World Builder REPLACES what Studio holds (a clean place to play)
watch(() => props.initial, (d) => {
  if (!d) return;
  if (playing.value) stop();
  project.name = (d.name || 'Place1').slice(0, 60); project.parts = []; project.models = []; project.scripts = [];
  sel.value = null;
  delete world.userData.areas;
  addDesign(d); touch(); stage?.frame(world);
  say(`Opened ${d.name}. Press ▶ Play to walk in it.`, 'ok');
});
onBeforeUnmount(() => { cancelAnimationFrame(raf); avatar?.destroy(); avatar = null; saveLocal(false); gizmo?.dispose(); stage?.destroy(); });
</script>

<style scoped>
.rs { --rs-bg: #2b2b2b; --rs-panel: #252526; --rs-head: #2d2d30; --rs-line: #3c3c3c; --rs-ink: #e8e8e8; --rs-dim: #9b9b9b; --rs-blue: #3d8bfd; --rs-sel: #094771;
  position: relative; display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto; height: min(88dvh, 940px); min-height: 520px;
  background: var(--rs-bg); color: var(--rs-ink); border-radius: 14px; overflow: hidden; outline: none;
  font: 12px/1.4 'Segoe UI', system-ui, sans-serif; box-shadow: 0 14px 50px rgb(0 0 0 / 0.4); }
.rs button, .rs select, .rs input { font: inherit; color: inherit; }
.rs kbd { font: 10px/1 Consolas, monospace; opacity: 0.65; margin-inline-start: 0.3rem; }
.rs-top { display: flex; align-items: center; gap: 0.6rem; padding: 0.3rem 0.6rem; background: #1f1f1f; border-bottom: 1px solid var(--rs-line); min-width: 0; }
.rs-file { position: relative; }
.rs-filebtn { background: var(--rs-blue); color: #fff; border: 0; border-radius: 5px; padding: 0.25rem 0.75rem; font-weight: 600; cursor: pointer; }
.rs-dd, .rs-ctx { position: absolute; z-index: 30; margin: 0; padding: 0.25rem 0; list-style: none; background: #2d2d30; border: 1px solid #454545; border-radius: 7px; min-width: 230px; box-shadow: 0 12px 30px rgb(0 0 0 / 0.5); }
.rs-dd { top: 110%; left: 0; }
.rs-dd button, .rs-ctx button { display: flex; justify-content: space-between; width: 100%; background: none; border: 0; padding: 0.35rem 0.8rem; text-align: start; cursor: pointer; }
.rs-dd button:hover, .rs-ctx button:hover { background: var(--rs-blue); color: #fff; }
.rs-ctx .danger { color: #ff8a80; }
.rs-dd .sep { height: 1px; margin: 0.25rem 0; background: var(--rs-line); }
.rs-tabs { display: flex; gap: 0.15rem; }
.rs-tabs button { background: none; border: 0; border-radius: 5px; padding: 0.25rem 0.6rem; color: var(--rs-dim); font-weight: 600; letter-spacing: 0.03em; cursor: pointer; }
.rs-tabs button.on { color: #fff; background: #3a3a3a; box-shadow: inset 0 -2px 0 var(--rs-blue); }
.rs-tabs button:hover:not(.on) { color: #fff; }
.rs-title { margin-inline-start: auto; color: var(--rs-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.rs-live { color: #69f0ae; font-weight: 700; white-space: nowrap; }
.rs-ribbon { display: flex; flex-wrap: wrap; align-items: stretch; gap: 0.25rem; padding: 0.35rem 0.5rem; background: #2b2b2b; border-bottom: 1px solid var(--rs-line); }
.rs-grp { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 0.15rem; padding: 0.1rem 0.5rem 1rem; border-inline-end: 1px solid var(--rs-line); }
.rs-grp__l { position: absolute; bottom: 0; left: 0; right: 0; text-align: center; font-size: 10px; color: var(--rs-dim); }
.rs-rb { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.1rem; min-width: 3.4rem; padding: 0.3rem 0.4rem; border-radius: 6px;
  border: 1px solid transparent; background: none; cursor: pointer; font-size: 11px; transition: background 0.12s, border-color 0.12s; }
.rs-rb > span { font-size: 16px; line-height: 1; }
.rs-rb:hover:not(:disabled) { background: #3a3a3a; border-color: #4a4a4a; }
.rs-rb.on { background: #1f3b5c; border-color: var(--rs-blue); }
.rs-rb:disabled { opacity: 0.4; cursor: default; }
.rs-rb input[type="color"] { position: absolute; opacity: 0; width: 1px; height: 1px; }
.rs-rb.danger { color: #ff8a80; }
.rs-play > span { color: #69f0ae; }
.rs-sw { width: 18px; height: 14px; border-radius: 3px; border: 1px solid #000; }
.rs-split { display: flex; flex-direction: column; align-items: center; }
.rs-mini { background: #333; border: 1px solid #4a4a4a; border-radius: 4px; padding: 0.1rem 0.25rem; max-width: 8.5rem; }
.rs-chk { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0 0.35rem; white-space: nowrap; }
.rs-note { margin: 0; align-self: center; max-width: 34rem; color: var(--rs-dim); }
.rs-body { display: grid; grid-template-columns: clamp(150px, 16%, 220px) minmax(0, 1fr) clamp(220px, 24%, 320px); min-height: 0; }
.rs-body.no-box { grid-template-columns: minmax(0, 1fr) clamp(220px, 24%, 320px); }
.rs-body.no-side { grid-template-columns: clamp(150px, 16%, 220px) minmax(0, 1fr); }
.rs-body.no-box.no-side { grid-template-columns: minmax(0, 1fr); }
.rs-view { position: relative; min-width: 0; min-height: 0; }
.rs-topbtn { display: inline-flex; align-items: center; gap: 0.3rem; min-height: 1.9rem; padding: 0.15rem 0.7rem; border-radius: 6px; border: 1px solid var(--rs-line); background: #333337; color: var(--rs-ink); font-weight: 600; cursor: pointer; white-space: nowrap; }
.rs-topbtn:disabled { opacity: 0.45; cursor: default; }
.rs-topbtn.on { background: #b71c1c; border-color: #e57373; }
.rs-topbtn--play { background: #1b5e20; border-color: #43a047; color: #e8f5e9; }
.rs-cmd { position: absolute; inset-inline: 8px; top: 8px; display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; padding: 0.4rem; border-radius: 8px; background: rgb(20 20 22 / 0.82); z-index: 3; }
.rs-cmd__in { flex: 1 1 16rem; min-width: 0; min-height: 2rem; padding: 0.3rem 0.6rem; border-radius: 6px; border: 1px solid var(--rs-line); background: #1e1e1e; color: var(--rs-ink); }
.rs-cmd__note { flex: 1 1 100%; color: var(--rs-dim); font-size: 12px; min-width: 0; overflow-wrap: anywhere; }
.rs.is-fs { height: 100dvh; max-height: none; border-radius: 0; }
.rs.is-overlay { position: fixed; inset: 0; z-index: 2147483000; }
.rs-canvas { position: absolute; inset: 0; }
.rs-hud { position: absolute; left: 8px; bottom: 8px; padding: 0.15rem 0.5rem; border-radius: 5px; background: rgb(0 0 0 / 0.55); pointer-events: none; }
.rs-hud:empty { display: none; }
.rs-busy, .rs-nogl { position: absolute; top: 8px; left: 50%; transform: translateX(-50%); padding: 0.2rem 0.7rem; border-radius: 99px; background: rgb(0 0 0 / 0.65); }
.rs-box, .rs-side { display: flex; flex-direction: column; min-height: 0; background: var(--rs-panel); border-inline-start: 1px solid var(--rs-line); }
.rs-box { border-inline-end: 1px solid var(--rs-line); border-inline-start: 0; }
.rs-panel { display: flex; flex-direction: column; min-height: 0; flex: 1 1 50%; border-bottom: 1px solid var(--rs-line); }
.rs-ph { display: flex; align-items: center; gap: 0.4rem; padding: 0.3rem 0.55rem; background: var(--rs-head); color: var(--rs-dim); font-weight: 600; font-size: 11px; }
.rs-ph small { font-weight: 400; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rs-search { margin: 0.4rem; padding: 0.3rem 0.5rem; background: #1e1e1e; border: 1px solid #444; border-radius: 5px; }
.rs-boxgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 84px), 1fr)); gap: 0.35rem; padding: 0.4rem; overflow: auto; min-height: 0; }
.rs-boxitem { display: grid; justify-items: center; gap: 0.2rem; padding: 0.5rem 0.25rem; background: #2f2f33; border: 1px solid #3f3f44; border-radius: 8px; cursor: pointer; font-size: 11px; text-align: center; transition: transform 0.12s, border-color 0.12s; }
.rs-boxitem:hover:not(:disabled) { border-color: var(--rs-blue); transform: translateY(-1px); }
.rs-boxitem__i { font-size: 22px; }
.rs-boxtabs { display: flex; gap: 0.25rem; padding: 0.4rem 0.4rem 0; }
.rs-boxtab { flex: 1 1 0; min-width: 0; padding: 0.3rem 0.4rem; background: #2f2f33; border: 1px solid #3f3f44; border-radius: 6px; color: inherit; cursor: pointer; font-size: 12px; }
.rs-boxtab.on { border-color: var(--rs-blue); background: #23324a; }
.rs-boxtab small { opacity: 0.7; }
.rs-boxcat { margin-top: 0; }
.rs-boxlist { display: flex; flex-direction: column; gap: 0.3rem; padding: 0.4rem; overflow: auto; min-height: 0; }
.rs-libitem { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 0.5rem; padding: 0.4rem 0.5rem; background: #2f2f33; border: 1px solid #3f3f44; border-radius: 8px; cursor: pointer; text-align: start; color: inherit; }
.rs-libitem:hover:not(:disabled) { border-color: var(--rs-blue); }
.rs-libitem__t { display: grid; min-width: 0; font-size: 12px; }
.rs-libitem__t b, .rs-libitem__t small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rs-libitem__t small { opacity: 0.7; font-size: 11px; }
.rs-boxnote { margin: 0.3rem; font-size: 12px; opacity: 0.8; }
.rs-boxmore { padding: 0.35rem; background: transparent; border: 1px dashed #4a4a50; border-radius: 6px; color: inherit; cursor: pointer; font-size: 12px; }
.rs-tree { list-style: none; margin: 0; padding: 0.25rem 0; overflow: auto; min-height: 0; flex: 1; }
.rs-tree ul { list-style: none; margin: 0; padding-inline-start: 0.9rem; }
.rs-node { display: flex; align-items: center; gap: 0.3rem; padding: 0.08rem 0.45rem; border-radius: 3px; cursor: default; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rs-node:hover { background: #2a2d2e; }
.rs-node.sel { background: var(--rs-sel); }
.rs-node small { color: var(--rs-dim); }
.rs-node--svc { font-weight: 600; }
.rs-twist { background: none; border: 0; padding: 0; width: 1em; cursor: pointer; color: var(--rs-dim); }
.rs-dim { color: var(--rs-dim); }
.rs-pad { padding: 0.6rem; margin: 0; }
.rs-props { overflow: auto; min-height: 0; flex: 1; }
.rs-cat { padding: 0.25rem 0.55rem; background: #2d2d30; color: var(--rs-dim); font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; }
.rs-p { display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.2fr); align-items: center; gap: 0.4rem; padding: 0.18rem 0.55rem; border-bottom: 1px solid #2f2f2f; }
.rs-p > span { color: #cfcfcf; overflow: hidden; text-overflow: ellipsis; }
.rs-p input:not([type="checkbox"]), .rs-p select { width: 100%; min-width: 0; background: #1e1e1e; border: 1px solid #3f3f3f; border-radius: 3px; padding: 0.1rem 0.3rem; }
.rs-p input[type="color"] { padding: 0; height: 1.5em; }
.rs-p--v { grid-template-columns: 1fr; }
.rs-v3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.25rem; }
.rs-v3 input { width: 100%; min-width: 0; background: #1e1e1e; border: 1px solid #3f3f3f; border-radius: 3px; padding: 0.1rem 0.25rem; }
.rs-linkbtn { display: block; width: calc(100% - 1rem); margin: 0.2rem 0.5rem; text-align: start; background: #2f2f33; border: 1px solid #3f3f44; border-radius: 5px; padding: 0.25rem 0.5rem; cursor: pointer; }
.rs-out { display: flex; flex-direction: column; height: clamp(90px, 16%, 170px); background: #1e1e1e; border-top: 1px solid var(--rs-line); }
.rs-clear { margin-inline-start: auto; background: none; border: 1px solid #444; border-radius: 4px; padding: 0 0.4rem; cursor: pointer; }
.rs-lines { overflow: auto; padding: 0.2rem 0.55rem; font: 12px/1.45 Consolas, 'Cascadia Mono', monospace; min-height: 0; }
.rs-l { color: #cfcfcf; } .rs-l span { color: inherit; }
.rs-l--ok { color: #8be28b; } .rs-l--warn { color: #ffd166; } .rs-l--err { color: #ff6b6b; }
.rs-modal { position: absolute; inset: 0; z-index: 40; display: grid; place-items: center; padding: 1rem; background: rgb(0 0 0 / 0.55); }
.rs-editor { display: grid; grid-template-rows: auto minmax(0, 1fr); width: min(100%, 900px); height: min(100%, 620px); background: #1e1e1e; border: 1px solid #444; border-radius: 10px; overflow: hidden; }
.rs-editor__h { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; padding: 0.4rem 0.6rem; background: var(--rs-head); }
.rs-editor__name { flex: 1; min-width: 8rem; background: #1e1e1e; border: 1px solid #444; border-radius: 5px; padding: 0.2rem 0.5rem; }
.rs-editor .rs-rb { flex-direction: row; min-width: 0; border-color: #4a4a4a; }
.rs-code { display: grid; grid-template-columns: auto minmax(0, 1fr); min-height: 0; }
.rs-gutter { margin: 0; padding: 0.6rem 0.5rem; overflow: hidden; color: #6e7681; text-align: end; user-select: none; background: #1a1a1a; font: 13px/1.5 Consolas, 'Cascadia Mono', monospace; }
.rs-ta { margin: 0; padding: 0.6rem; border: 0; outline: none; resize: none; background: #1e1e1e; color: #d4d4d4; tab-size: 4; white-space: pre; overflow: auto; font: 13px/1.5 Consolas, 'Cascadia Mono', monospace; }
.rs-hidden { display: none; }
@media (max-width: 980px) {
  .rs { height: auto; grid-template-rows: auto auto auto auto; }
  .rs-body, .rs-body.no-box, .rs-body.no-side { grid-template-columns: minmax(0, 1fr); grid-auto-rows: auto; }
  .rs-view { height: 58dvh; min-height: 320px; order: -1; }
  .rs-box { max-height: 220px; border: 0; border-top: 1px solid var(--rs-line); }
  .rs-side { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); border: 0; }
  .rs-panel { max-height: 340px; }
  .rs-title { display: none; }
}
@media (max-width: 520px) { .rs-grp { padding-bottom: 0.2rem; } .rs-grp__l { display: none; } .rs-rb { min-width: 2.8rem; } }
</style>

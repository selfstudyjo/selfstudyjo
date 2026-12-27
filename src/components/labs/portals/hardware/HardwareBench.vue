<template>
  <div ref="rootEl" class="hb" dir="ltr" :class="{ 'hb--narrow': narrow }">
    <!-- ===== Toolbar ===== -->
    <header class="hb-top">
      <div class="hb-brand">
        <svg viewBox="0 0 24 24" aria-hidden="true" class="hb-logo"><rect x="5" y="5" width="14" height="14" rx="2" /><rect x="9" y="9" width="6" height="6" fill="#0f1720" /><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" /></svg>
        <span>Hardware Workbench</span>
      </div>
      <label class="hb-field">
        <span class="hb-sr">Device on the bench</span>
        <select :value="activeName" :disabled="busy" @change="useDevice(($event.target as HTMLSelectElement).value)">
          <option v-if="!devices.length" value="">No device yet</option>
          <option v-for="d in devices" :key="d.name" :value="d.name">{{ d.name }} - {{ d.type }}{{ d.model_name ? ' (' + d.model_name + ')' : '' }}</option>
        </select>
      </label>
      <button type="button" class="hb-btn" @click="newOpen = true">+ New device</button>
      <button v-if="active" type="button" class="hb-btn hb-btn--ghost" title="Remove this device from the bench" @click="removeDevice">Delete</button>
      <span class="hb-sep" />
      <div class="hb-seg" role="group" aria-label="Tool">
        <button type="button" :class="{ on: tool === 'select' }" :aria-pressed="tool === 'select'" title="Select (Q or Ctrl+1): click a part, Shift+click to add, drag on empty space to box-select. Drag any part to move it." @click="setTool('select')">Select <kbd>Q</kbd></button>
        <button type="button" :class="{ on: tool === 'move' }" :aria-pressed="tool === 'move'" title="Move (W or Ctrl+2): drag the red / blue arrows to slide it, the green arrow to lift or lower it (it stops on the desk or on whatever is below). Carry a loose part into the case to install it in the nearest glowing slot" @click="setTool('move')">Move <kbd>W</kbd></button>
        <button type="button" :class="{ on: tool === 'rotate' }" :aria-pressed="tool === 'rotate'" title="Rotate (E or Ctrl+4): three rings turn it about any axis (tilt, flip, turn). Flip an installed fan over to reverse its airflow" @click="setTool('rotate')">Rotate <kbd>E</kbd></button>
      </div>
      <label class="hb-snap" title="Move snap: grid step in cm (off = free)">
        <span>Move</span>
        <select v-model.number="moveSnap" aria-label="Move snap" @change="applySnaps">
          <option :value="0">free</option><option :value="0.5">0.5</option><option :value="1">1</option><option :value="2">2</option><option :value="5">5</option>
        </select>
      </label>
      <label class="hb-snap" title="Rotate snap in degrees (off = free)">
        <span>Turn</span>
        <select v-model.number="rotSnap" aria-label="Rotate snap" @change="applySnaps">
          <option :value="0">free</option><option :value="5">5°</option><option :value="15">15°</option><option :value="45">45°</option><option :value="90">90°</option>
        </select>
      </label>
      <div class="hb-seg" role="group" aria-label="Edit">
        <button type="button" :disabled="busy || !canUndo" title="Undo (Ctrl+Z)" @click="undo">Undo</button>
        <button type="button" :disabled="busy || !canRedo" title="Redo (Ctrl+Y)" @click="redo">Redo</button>
        <button type="button" :disabled="busy || !selCount" title="Delete the selection (Delete key)" @click="scene?.deleteSelection()">Delete</button>
      </div>
      <button type="button" class="hb-btn hb-btn--ghost" :disabled="busy || (!devices.length && !mat.length)" title="Clear the bench: every device and loose part (Undo brings them back)" @click="cleanBench">Clean</button>
      <button type="button" class="hb-btn hb-btn--ghost" :class="{ on: airflow }" :aria-pressed="airflow" title="Show the airflow arrows: blue pulls air in, red pushes it out" @click="toggleAirflow">Airflow</button>
      <label class="hb-explode" title="Exploded view: lift every part off its slot">
        <span>Exploded</span>
        <input v-model.number="explode" type="range" min="0" max="1" step="0.01" aria-label="Exploded view" />
      </label>
      <div class="hb-seg" role="group" aria-label="Camera">
        <button type="button" title="Zoom in" @click="scene?.zoom(0.8)">+</button>
        <button type="button" title="Zoom out" @click="scene?.zoom(1.25)">-</button>
        <button type="button" title="Fit the device in view" @click="exitInspect(); scene?.fit()">Fit</button>
      </div>
      <button type="button" class="hb-btn hb-btn--ghost" :disabled="!active" title="Look at the screen" @click="exitInspect(); scene?.focusScreen()">Screen</button>
      <div class="hb-powergroup" role="group" aria-label="Power">
        <button type="button" class="hb-power" :disabled="!active || busy" :class="{ 'is-on': active && active.powered }" title="Press the power button (power on)" @click="powerOn">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v9M6.3 7.2a8 8 0 1 0 11.4 0" /></svg>
          Power on
        </button>
        <button type="button" class="hb-power hb-power--off" :disabled="!active || busy || !active.powered" title="Shut down (power off)" @click="run(['hw', 'power', 'off'])">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
          Power off
        </button>
      </div>
    </header>

    <!-- ===== Narrow layout tabs ===== -->
    <nav v-if="narrow" class="hb-tabs" role="tablist">
      <button v-for="t in ['parts', 'bench', 'status']" :key="t" type="button" role="tab" :aria-selected="pane === t" :class="{ on: pane === t }" @click="pane = t">{{ t === 'parts' ? 'Parts room' : t === 'bench' ? 'Bench' : 'Status & tools' }}</button>
    </nav>

    <div class="hb-body">
      <!-- ===== Parts room ===== -->
      <aside v-show="!narrow || pane === 'parts'" class="hb-room" aria-label="Parts room">
        <div class="hb-room__head">
          <h3>Parts room <small>{{ parts.length }} parts</small></h3>
          <input v-model="search" type="search" placeholder="Search parts (e.g. DDR5, RTX, AM4)" aria-label="Search parts" />
          <div class="hb-room__filters">
            <select v-model="deviceFilter" aria-label="Device type">
              <option value="auto">For this device</option>
              <option value="desktop">Desktop</option>
              <option value="laptop">Laptop</option>
              <option value="phone">Phone</option>
              <option value="all">Everything</option>
            </select>
            <select v-model="eraFilter" aria-label="Era">
              <option value="">All eras</option>
              <option value="modern">Modern</option>
              <option value="legacy">Legacy</option>
            </select>
          </div>
          <div class="hb-chips">
            <button type="button" :class="{ on: !catFilter }" @click="catFilter = ''">All</button>
            <button v-for="c in visibleCats" :key="c.id" type="button" :class="{ on: catFilter === c.id }" @click="catFilter = c.id">{{ c.label }}</button>
          </div>
        </div>
        <p v-if="!parts.length" class="hb-muted">{{ catalogError || 'Loading the parts room...' }}</p>
        <ul class="hb-list">
          <li v-for="p in filteredParts" :key="p.id" class="hb-part" :class="{ 'is-sel': roomPick === p.id }"
              @pointerdown="onPartDown($event, p.id)" @click="roomPick = p.id">
            <span class="hb-part__icon" :data-cat="p.cat" aria-hidden="true">{{ catGlyph(p.cat) }}</span>
            <span class="hb-part__text">
              <strong>{{ p.name }}</strong>
              <small>{{ p.year }} · {{ keySpec(p) }}</small>
            </span>
            <span class="hb-part__era" :class="'is-' + p.era">{{ p.era }}</span>
            <span v-if="roomPick === p.id" class="hb-part__actions">
              <button type="button" class="hb-btn hb-btn--sm" :disabled="!active || busy" @click.stop="install(p.id)">Install</button>
              <button type="button" class="hb-btn hb-btn--sm hb-btn--ghost" @click.stop="inspectPart(p.id)">Inspect 3D</button>
              <button type="button" class="hb-btn hb-btn--sm hb-btn--ghost" @click.stop="run(['hw', 'info', p.id])">Spec</button>
            </span>
          </li>
        </ul>
      </aside>

      <!-- ===== The 3D bench ===== -->
      <section v-show="!narrow || pane === 'bench'" class="hb-stage" aria-label="3D workbench">
        <div ref="canvasHost" class="hb-canvas" />
        <div v-if="carrying" class="hb-carry" role="status">
          <span>Carrying <strong>{{ carrying }}</strong></span>
          <button type="button" class="hb-btn hb-btn--sm hb-btn--ghost">Press R to turn it</button>
        </div>
        <div class="hb-labels" aria-hidden="true">
          <span v-for="(l, i) in labels" :key="i" class="hb-label" :style="{ left: l.x + 'px', top: l.y + 'px' }">{{ l.text }}</span>
        </div>
        <div v-if="hover" class="hb-hover">{{ hover }}</div>
        <div v-if="!ready" class="hb-loading">{{ webglError || 'Preparing the 3D bench...' }}</div>
        <div v-if="inspecting" class="hb-inspectbar">
          Inspecting <strong>{{ inspecting }}</strong> - drag to rotate, scroll to zoom into the details
          <button type="button" class="hb-btn hb-btn--sm" @click="exitInspect">Back to the bench</button>
        </div>
        <div v-if="!active && ready" class="hb-empty">
          <p>The bench is empty.</p>
          <button type="button" class="hb-btn" @click="newOpen = true">Put a device on the bench</button>
        </div>
        <div v-if="active && active.stage && (!active.screen || !active.screen.mode || active.screen.mode === 'none')" class="hb-monitor" :class="'is-' + active.stage" aria-live="polite">
          <div class="hb-monitor__screen">
            <span class="hb-monitor__stage">{{ stageLabel(active.stage) }}</span>
            <span>{{ active.message }}</span>
            <span v-if="active.led" class="hb-monitor__led">Debug LED: {{ active.led }}</span>
            <span v-if="active.beeps">Beeps: {{ active.beeps }}</span>
          </div>
        </div>
        <div class="hb-flashes">
          <div v-for="f in api.flashes.value" :key="f.id" class="hb-flash" :class="'is-' + f.type" role="status">
            <strong>{{ f.title }}</strong><span>{{ f.detail }}</span>
            <button type="button" aria-label="Dismiss" @click="api.dismiss(f.id)">×</button>
          </div>
        </div>
        <p class="hb-help">Left-drag a part to move it · Move tool: green arrow lifts / lowers · Rotate tool: three rings, any direction · drag on empty space to box-select, Shift+click to add · right-drag orbits, middle-drag pans, wheel zooms · R rotates · Del deletes · Ctrl+Z / Ctrl+Y undo / redo · Ctrl+D duplicates · F frames the selection · while carrying a part, R turns it · drop on a <span class="hb-glow">green</span> slot to install</p>
      </section>

      <!-- ===== Status, assistant, tools ===== -->
      <aside v-show="!narrow || pane === 'status'" class="hb-side" aria-label="Status and tools">
        <template v-if="active">
          <section class="hb-card">
            <h4>{{ active.name }} <small>{{ active.type }}{{ active.model_name ? ' · ' + active.model_name : '' }}</small></h4>
            <div class="hb-stagebadge" :class="'is-' + (active.stage || 'none')">{{ active.stage ? stageLabel(active.stage) : 'Not powered on yet' }}</div>
            <p class="hb-muted">{{ active.part_count }} parts · ${{ active.price }}<template v-if="active.type === 'desktop'"> · est. load {{ active.load }} W</template></p>
            <p class="hb-muted">Power: <strong :class="active.powered ? 'hb-on' : ''">{{ active.powered ? 'ON' : 'off' }}</strong><template v-if="active.screen && active.screen.monitor"> · display: {{ active.screen.monitor }}</template></p>
            <div class="hb-row">
              <button type="button" class="hb-btn hb-btn--sm" :disabled="busy" @click="run(['hw', 'check'])">Check compatibility</button>
              <button type="button" class="hb-btn hb-btn--sm" :disabled="busy" @click="fullDiagnostic">Full diagnostic</button>
              <button type="button" class="hb-btn hb-btn--sm hb-btn--ghost" :disabled="busy" @click="run(['hw', 'quote'])">Parts list &amp; price</button>
            </div>
          </section>

          <section class="hb-card hb-assist">
            <h4>Assistant <small>why it does (not) work</small></h4>
            <p v-if="!active.codes.length && active.stage === 'booted'" class="hb-ok">Everything checks out - it boots cleanly.</p>
            <p v-else-if="!active.codes.length" class="hb-muted">Power the device on (or press Check compatibility) and every finding is explained here.</p>
            <article v-for="code in active.codes" :key="code" class="hb-finding" :class="'is-' + (explainOf(code).severity || 'info')">
              <header><span class="hb-sev">{{ explainOf(code).severity || 'info' }}</span>{{ explainOf(code).title || code }}</header>
              <p><strong>Why:</strong> {{ explainOf(code).why }}</p>
              <p><strong>Fix:</strong> <code>{{ explainOf(code).fix }}</code></p>
            </article>
            <button v-if="active.codes.length" type="button" class="hb-btn hb-btn--sm hb-btn--ghost" @click="copyQuestion">Copy a question for the AI tutor</button>
            <span v-if="copied" class="hb-muted"> Copied - paste it in the AI Tutor tab.</span>
          </section>

          <section v-if="active.type === 'desktop'" class="hb-card">
            <h4>Cables &amp; power</h4>
            <div class="hb-toggles">
              <button v-for="c in DESKTOP_CABLES" :key="c.id" type="button" class="hb-toggle" :class="{ on: active.cables.includes(c.id) }" :disabled="busy" @click="toggleCable(c.id)">{{ c.label }}</button>
              <button v-for="c in itemCables" :key="c.key" type="button" class="hb-toggle" :class="{ on: active.cables.includes(c.key) }" :disabled="busy" @click="toggleCable(c.cable, c.iid)">{{ c.label }}</button>
            </div>
            <div class="hb-row">
              <label class="hb-inline">Monitor
                <select :value="active.monitor || 'none'" :disabled="busy" @change="run(['hw', 'monitor', ($event.target as HTMLSelectElement).value])">
                  <option value="none">not connected</option>
                  <option value="gpu">graphics card</option>
                  <option value="board">motherboard</option>
                </select>
              </label>
              <label v-if="active.monitor" class="hb-inline">Cable
                <select :value="active.monitor_cable" :disabled="busy" @change="run(['hw', 'monitor', active.monitor], { '--cable': ($event.target as HTMLSelectElement).value })">
                  <option v-if="active.monitor_cable && active.monitor_cable.includes('-')" :value="active.monitor_cable">adapter ({{ active.monitor_cable }})</option>
                  <option v-for="c in ['dp', 'hdmi', 'usbc', 'dvi', 'vga']" :key="c" :value="c">{{ CABLE_LABEL[c] }}</option>
                </select>
              </label>
              <button v-if="hasCase" type="button" class="hb-toggle" :class="{ on: !active.opened }" :disabled="busy" @click="run(['hw', active.opened ? 'close' : 'open'])">{{ active.opened ? 'Side panel off - fit it' : 'Side panel on - remove it' }}</button>
              <button type="button" class="hb-toggle" :class="{ on: active.psu_switch }" :disabled="busy" @click="run(['hw', 'psu', active.psu_switch ? 'off' : 'on'])">PSU switch {{ active.psu_switch ? 'I' : 'O' }}</button>
              <button type="button" class="hb-toggle" :class="{ on: active.paste }" :disabled="busy" @click="run(['hw', 'paste', active.paste ? 'clean' : 'apply'])">Thermal paste</button>
            </div>
          </section>

          <section v-if="active.type !== 'phone'" class="hb-card">
            <h4>External connections <small>back panel</small></h4>
            <div v-if="active.type === 'desktop'" class="hb-toggles">
              <button type="button" class="hb-toggle" :class="{ on: active.mains, warn: !active.mains }" :disabled="busy" @click="run(['hw', active.mains ? 'unplug' : 'plug', 'power'])">Power cord {{ active.mains ? 'plugged in' : 'unplugged' }}</button>
              <button v-if="active.items.some((i: any) => i.cat === 'monitor')" type="button" class="hb-toggle" :class="{ on: active.monitor_power, warn: !active.monitor_power }" :disabled="busy" @click="run(['hw', active.monitor_power ? 'unplug' : 'plug', 'monitor-power'])">Monitor power {{ active.monitor_power ? 'on' : 'off' }}</button>
            </div>
            <p v-if="active.ports && Object.keys(active.ports).length" class="hb-muted">Ports: {{ portSummary }}</p>
            <ul v-if="peripherals.length" class="hb-perlist">
              <li v-for="p in peripherals" :key="p.iid">
                <span class="hb-strong">{{ p.name }}</span>
                <span :class="p.plug ? 'hb-ok' : 'hb-muted'">{{ p.plug ? (PORT_LABEL[p.plug] || p.plug) + (p.pending ? ' (restart to detect)' : '') : 'not plugged in' }}</span>
                <span class="hb-row">
                  <select v-if="!p.plug" :disabled="busy" aria-label="Port" @change="plugTo(p.iid, ($event.target as HTMLSelectElement).value)">
                    <option value="">Plug into...</option>
                    <option value="auto">best free port</option>
                    <option v-for="c in portsFor(p)" :key="c" :value="c">{{ PORT_LABEL[c] || c }}</option>
                  </select>
                  <button v-else type="button" class="hb-btn hb-btn--sm hb-btn--ghost" :disabled="busy" @click="run(['hw', 'unplug', p.iid])">Unplug</button>
                </span>
              </li>
            </ul>
            <p v-else class="hb-muted">No peripherals yet - drag a keyboard, mouse or speakers from the parts room (Peripherals) onto the desk.</p>
            <div class="hb-toggles">
              <button v-for="t in PERIPHERAL_TESTS" :key="t.id" type="button" class="hb-toggle" :disabled="busy" @click="run(['hw', 'test', t.id])">{{ t.label }}</button>
            </div>
          </section>

          <section v-if="active.type !== 'desktop'" class="hb-card">
            <h4>Bench safety</h4>
            <div class="hb-toggles">
              <button type="button" class="hb-toggle" :class="{ on: active.opened }" :disabled="busy" @click="run(['hw', active.opened ? 'close' : 'open'])">{{ active.opened ? 'Open - close it' : 'Closed - open it' }}</button>
              <button v-if="active.type === 'phone'" type="button" class="hb-toggle" :class="{ on: active.heated }" :disabled="busy" @click="run(['hw', 'heat'])">Heat edges</button>
              <button type="button" class="hb-toggle" :class="{ on: active.battery_connected, warn: active.battery_connected && active.opened }" :disabled="busy" @click="run(['hw', 'battery', active.battery_connected ? 'disconnect' : 'connect'])">Battery {{ active.battery_connected ? 'connected' : 'disconnected' }}</button>
              <button type="button" class="hb-toggle" :class="{ on: active.charger }" :disabled="busy" @click="run(['hw', 'charger', active.charger ? 'disconnect' : 'connect'])">Charger</button>
              <button v-if="active.type === 'laptop'" type="button" class="hb-toggle" :class="{ on: active.paste }" :disabled="busy" @click="run(['hw', 'paste', active.paste ? 'clean' : 'apply'])">Thermal paste</button>
              <button type="button" class="hb-toggle" :disabled="busy" @click="run(['hw', 'calibrate'])">Calibrate parts</button>
            </div>
          </section>

          <section class="hb-card">
            <h4>Diagnostics &amp; firmware</h4>
            <div class="hb-toggles">
              <button v-for="t in testsFor" :key="t" type="button" class="hb-toggle" :disabled="busy" @click="run(['hw', 'test', t])">{{ TEST_LABEL[t] }}</button>
              <template v-if="active.type === 'desktop'">
                <button type="button" class="hb-toggle" :disabled="busy" @click="run(['hw', 'bios', 'show'])">BIOS info</button>
                <button type="button" class="hb-toggle" :disabled="busy" @click="run(['hw', 'bios', 'flash'])">Flash BIOS</button>
                <button type="button" class="hb-toggle" :disabled="busy" @click="run(['hw', 'bios', 'reset'])">Clear CMOS</button>
              </template>
              <template v-if="active.type !== 'phone'">
                <button type="button" class="hb-toggle" :disabled="busy" @click="run(['hw', 'os', 'install'], { '--os': 'windows' })">Install Windows</button>
                <button type="button" class="hb-toggle" :disabled="busy" @click="run(['hw', 'os', 'install'], { '--os': 'linux' })">Install Linux</button>
              </template>
            </div>
          </section>

          <section v-if="selCount > 1" class="hb-card">
            <h4>Selection <small>{{ selCount }} objects</small></h4>
            <p class="hb-muted">Drag one of them (or use the Move / Rotate handles) to move them together. Installed parts move one at a time.</p>
            <div class="hb-row">
              <button type="button" class="hb-btn hb-btn--sm" @click="scene?.focus()">Frame (F)</button>
              <button type="button" class="hb-btn hb-btn--sm hb-btn--ghost" :disabled="busy" @click="scene?.rotateSelection()">Rotate (R)</button>
              <button type="button" class="hb-btn hb-btn--sm hb-btn--ghost" :disabled="busy" @click="scene?.duplicateSelection()">Duplicate (Ctrl+D)</button>
              <button type="button" class="hb-btn hb-btn--sm hb-btn--danger" :disabled="busy" @click="scene?.deleteSelection()">Delete (Del)</button>
            </div>
          </section>

          <section v-if="selectedItem" class="hb-card">
            <h4>Selected <small>{{ selectedItem.iid }} in {{ selectedItem.slot }}</small></h4>
            <p class="hb-strong">{{ selectedItem.name }}</p>
            <dl class="hb-spec">
              <template v-for="(v, k) in specOf(selectedItem.part)" :key="k"><dt>{{ k }}</dt><dd>{{ v }}</dd></template>
            </dl>
            <div class="hb-row">
              <button type="button" class="hb-btn hb-btn--sm" @click="scene?.focus(selectedItem.iid)">Zoom to it</button>
              <button type="button" class="hb-btn hb-btn--sm hb-btn--ghost" @click="inspectPart(selectedItem.part)">Inspect alone</button>
              <button type="button" class="hb-btn hb-btn--sm hb-btn--ghost" :disabled="busy" @click="run(['hw', 'reseat', selectedItem.iid])">Reseat</button>
              <button type="button" class="hb-btn hb-btn--sm hb-btn--ghost" :disabled="busy" @click="run(['hw', 'remove', selectedItem.iid], { '--to-mat': true })">Take out onto the mat</button>
              <button type="button" class="hb-btn hb-btn--sm hb-btn--danger" :disabled="busy" @click="run(['hw', 'remove', selectedItem.iid])">Remove</button>
            </div>
            <div v-if="selectedItem.dir" class="hb-row">
              <span class="hb-muted">Airflow:</span>
              <template v-if="selectedItem.cat === 'case_fan'">
                <button type="button" class="hb-toggle" :class="{ on: selectedItem.dir === 'intake' }" :disabled="busy" @click="run(['hw', 'orient', selectedItem.iid, 'intake'])">Intake (in)</button>
                <button type="button" class="hb-toggle" :class="{ on: selectedItem.dir === 'exhaust' }" :disabled="busy" @click="run(['hw', 'orient', selectedItem.iid, 'exhaust'])">Exhaust (out)</button>
              </template>
              <template v-else-if="selectedItem.cat === 'psu'">
                <button type="button" class="hb-toggle" :class="{ on: selectedItem.dir === 'down' }" :disabled="busy" @click="run(['hw', 'orient', selectedItem.iid, 'down'])">Fan to its vent</button>
                <button type="button" class="hb-toggle" :class="{ on: selectedItem.dir === 'up' }" :disabled="busy" @click="run(['hw', 'orient', selectedItem.iid, 'up'])">Fan into the case</button>
              </template>
              <template v-else>
                <button type="button" class="hb-toggle" :class="{ on: selectedItem.dir === 'rear' }" :disabled="busy" @click="run(['hw', 'orient', selectedItem.iid, 'rear'])">Blows to the rear</button>
                <button type="button" class="hb-toggle" :class="{ on: selectedItem.dir === 'front' }" :disabled="busy" @click="run(['hw', 'orient', selectedItem.iid, 'front'])">Blows to the front</button>
              </template>
            </div>
            <div v-if="attachedCables.length" class="hb-row">
              <span class="hb-muted">Cables on it:</span>
              <button v-for="c in attachedCables" :key="c" type="button" class="hb-toggle on" :disabled="busy" :title="'Disconnect ' + c" @click="disconnect(c)">{{ c }} ×</button>
            </div>
            <p v-if="selectedItem.cat !== 'peripheral' && selectedItem.cat !== 'monitor'" class="hb-muted">Removing a part: shut down, unplug the power cord, disconnect its cables, then take out what is mounted on it first.</p>
          </section>

          <section v-if="selectedLoose" class="hb-card">
            <h4>Loose part <small>{{ selectedLoose.lid }} on the mat</small></h4>
            <p class="hb-strong">{{ partById.get(selectedLoose.part)?.name }}</p>
            <div class="hb-row">
              <button type="button" class="hb-btn hb-btn--sm" :disabled="busy || !active" @click="run(['hw', 'install', selectedLoose.lid])">Install in the device</button>
              <button type="button" class="hb-btn hb-btn--sm hb-btn--ghost" :disabled="busy" @click="run(['hw', 'mat', 'rotate', selectedLoose.lid])">Rotate 90°</button>
              <button type="button" class="hb-btn hb-btn--sm hb-btn--ghost" @click="inspectPart(selectedLoose.part)">Inspect alone</button>
              <button type="button" class="hb-btn hb-btn--sm hb-btn--danger" :disabled="busy" @click="run(['hw', 'mat', 'remove', selectedLoose.lid])">Back to the room</button>
            </div>
          </section>

          <section class="hb-card">
            <h4>Loose parts on the mat <small>{{ mat.length }}</small></h4>
            <p class="hb-muted">Drag parts from the room onto the bench to lay them out, then grab and move them freely.</p>
            <div class="hb-row">
              <button type="button" class="hb-btn hb-btn--sm hb-btn--ghost" :disabled="busy || !mat.length" @click="run(['hw', 'mat', 'arrange'])">Arrange in rows</button>
              <button type="button" class="hb-btn hb-btn--sm hb-btn--ghost" :disabled="busy || !mat.length" @click="clearMat">Clear the mat</button>
            </div>
          </section>

          <section v-if="output" class="hb-card">
            <h4>Output <button type="button" class="hb-x" aria-label="Clear output" @click="output = ''">×</button></h4>
            <pre class="hb-out">{{ output }}</pre>
          </section>
        </template>
        <p v-else class="hb-muted">Create a device to start building.</p>
      </aside>
    </div>

    <!-- ===== New device dialog ===== -->
    <div v-if="newOpen" class="hb-dialog" role="dialog" aria-modal="true" aria-label="New device" @keydown.esc="newOpen = false">
      <form class="hb-dialog__card" @submit.prevent="createDevice">
        <h3>New device</h3>
        <div class="hb-seg" role="group" aria-label="Device type">
          <button v-for="t in ['desktop', 'laptop', 'phone']" :key="t" type="button" :class="{ on: newType === t }" @click="newType = t; newModel = ''">{{ t }}</button>
        </div>
        <label v-if="newType !== 'desktop'" class="hb-dialog__field">Model
          <select v-model="newModel" required>
            <option value="" disabled>Choose a model</option>
            <option v-for="m in modelsFor(newType)" :key="m.id" :value="m.id">{{ m.name }} ({{ m.year }})</option>
          </select>
        </label>
        <label class="hb-dialog__field">Name
          <input v-model="newName" placeholder="optional, e.g. gaming-pc" maxlength="40" />
        </label>
        <p class="hb-muted">{{ newType === 'desktop' ? 'Start from an empty bench: add a case (or build on the open bench), PSU, motherboard, CPU...' : newType === 'laptop' ? 'The chassis arrives with its mainboard (and soldered CPU). Add cooling, memory, storage, Wi-Fi, display, keyboard and battery.' : 'The frame arrives empty. Add the logic board, display, port, cameras, speaker, adhesive and battery.' }}</p>
        <div class="hb-row hb-row--end">
          <button type="button" class="hb-btn hb-btn--ghost" @click="newOpen = false">Cancel</button>
          <button type="submit" class="hb-btn" :disabled="newType !== 'desktop' && !newModel">Create</button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * The hardware workbench skin. The 3D scene (bench3d.ts) draws and emits;
 * this component turns every action into the `hw` command it stands for and
 * runs it through the portal API - so the console, the bench, grading and
 * saving are one thing. Product chrome stays English and LTR (portal rule).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import type { PortalApi } from '../usePortal';
import { cli } from '@/utils/portalKit';
import { HardwareScene, type LabelPos } from './bench3d';
import type { PartRow } from './models';

const props = defineProps<{ view: Record<string, any>; api: PortalApi; tool: any; busy?: boolean }>();
const emit = defineEmits<{ (e: 'location', url: string): void; (e: 'refresh'): void }>();

const rootEl = ref<HTMLElement | null>(null);
const canvasHost = ref<HTMLElement | null>(null);
const scene = shallowRef<HardwareScene | null>(null);
const ready = ref(false);
const webglError = ref('');
const parts = ref<(PartRow & { era: string; price: number; device: string[] })[]>([]);
const categories = ref<{ id: string; label: string }[]>([]);
const explainMap = ref<Record<string, { severity: string; title: string; why: string; fix: string }>>({});
const laptops = ref<Record<string, any>>({});
const phones = ref<Record<string, any>>({});
const catalogError = ref('');
const search = ref('');
const deviceFilter = ref('auto');
const eraFilter = ref('');
const catFilter = ref('');
const roomPick = ref('');
const tool = ref<'select' | 'move' | 'rotate'>('select');
const moveSnap = ref(1);
const rotSnap = ref(15);
const selCount = ref(0);
const airflow = ref(true);
const explode = ref(0);
const labels = ref<LabelPos[]>([]);
const hover = ref('');
const selected = ref<string | null>(null);
const inspecting = ref('');
const output = ref('');
const copied = ref(false);
const narrow = ref(false);
const pane = ref('bench');
const newOpen = ref(false);
const newType = ref('desktop');
const newModel = ref('');
const newName = ref('');

const DESKTOP_CABLES = [
  { id: 'atx24', label: '24-pin ATX' }, { id: 'eps', label: 'CPU EPS' },
  { id: 'cpu_fan', label: 'CPU fan header' }, { id: 'fpanel', label: 'Front panel' },
];
const CABLE_LABEL: Record<string, string> = { dp: 'DisplayPort', hdmi: 'HDMI', usbc: 'USB-C', dvi: 'DVI', vga: 'VGA' };
const PORT_LABEL: Record<string, string> = { usb: 'USB-A', usbc: 'USB-C', ps2: 'PS/2', bt: 'Bluetooth', 'line-out': 'Line-out (green)', mic: 'Mic (pink)', dongle: 'USB-A (dongle)' };
const PERIPHERAL_TESTS = [
  { id: 'keyboard', label: 'Keyboard test' }, { id: 'mouse', label: 'Mouse test' }, { id: 'speakers', label: 'Speaker test' },
  { id: 'headset', label: 'Headset test' }, { id: 'webcam', label: 'Webcam test' }, { id: 'usb', label: 'USB drive test' },
];
const TEST_LABEL: Record<string, string> = { stress: 'Stress test', memory: 'MemTest', storage: 'SMART', battery: 'Battery health', psu: 'Power budget', gpu: 'GPU test' };

const devices = computed<any[]>(() => (props.view?.devices as any[]) || []);
const activeName = computed(() => String(props.view?.active || ''));
const active = computed<any>(() => devices.value.find(d => d.name === activeName.value) || null);
const selectedItem = computed<any>(() => active.value?.items?.find((i: any) => i.iid === selected.value) || null);
const mat = computed<any[]>(() => (props.view?.mat as any[]) || []);
const selectedLoose = computed<any>(() => selected.value?.startsWith('mat:') ? mat.value.find(m => m.lid === selected.value!.slice(4)) || null : null);
const peripherals = computed<any[]>(() => (active.value?.items || []).filter((i: any) => i.cat === 'peripheral'));
const portSummary = computed(() => Object.entries(active.value?.ports || {}).filter(([k, v]) => v && k !== 'fan').map(([k, v]) => `${v}x ${PORT_LABEL[k] || k}`).join(', '));
const attachedCables = computed<string[]>(() => {
  const it = selectedItem.value;
  const a = active.value;
  if (!it || !a || a.type !== 'desktop') return [];
  const out = (a.cables || []).filter((c: string) => c.endsWith(':' + it.iid));
  if (it.cat === 'cooler' && a.cables.includes('cpu_fan')) out.push('cpu_fan');
  if (it.cat === 'motherboard') out.push(...a.cables.filter((c: string) => ['atx24', 'eps', 'fpanel', 'cpu_fan'].includes(c)));
  if (it.cat === 'psu') out.push(...a.cables.filter((c: string) => ['atx24', 'eps'].includes(c) || /^(pcie|sata-power|molex):/.test(c)));
  return [...new Set(out)] as string[];
});
const canUndo = computed(() => Number(props.view?.can_undo || 0) > 0);
const canRedo = computed(() => Number(props.view?.can_redo || 0) > 0);
const hasCase = computed(() => !!active.value?.items?.some((i: any) => i.cat === 'case'));
const testsFor = computed(() => !active.value ? [] : active.value.type === 'desktop'
  ? ['psu', 'stress', 'memory', 'storage', 'gpu'] : active.value.type === 'laptop'
    ? ['stress', 'memory', 'storage', 'battery'] : ['battery']);

const itemCables = computed(() => {
  const out: { key: string; cable: string; iid: string; label: string }[] = [];
  const dev = active.value;
  if (!dev) return out;
  for (const it of dev.items || []) {
    const p = partById.value.get(it.part);
    if (!p) continue;
    if (it.cat === 'gpu' && (p.spec.power || []).length) {
      const molex = p.spec.power.includes('molex');
      out.push({ key: `${molex ? 'molex' : 'pcie'}:${it.iid}`, cable: molex ? 'molex' : 'pcie', iid: it.iid, label: `${molex ? 'Molex' : 'PCIe power'} → ${it.iid}` });
    }
    if (it.cat === 'storage' && p.spec.iface === 'sata' && p.spec.form !== 'm2') {
      out.push({ key: `sata-data:${it.iid}`, cable: 'sata-data', iid: it.iid, label: `SATA data → ${it.iid}` });
      out.push({ key: `sata-power:${it.iid}`, cable: 'sata-power', iid: it.iid, label: `SATA power → ${it.iid}` });
    }
    if (it.cat === 'storage' && p.spec.iface === 'ide') {
      out.push({ key: `ide:${it.iid}`, cable: 'ide', iid: it.iid, label: `IDE ribbon → ${it.iid}` });
      out.push({ key: `molex:${it.iid}`, cable: 'molex', iid: it.iid, label: `Molex → ${it.iid}` });
    }
  }
  return out;
});

const partById = computed(() => new Map(parts.value.map(p => [p.id, p])));
const effectiveDevice = computed(() => deviceFilter.value === 'auto' ? (active.value?.type || 'all') : deviceFilter.value);
const visibleCats = computed(() => categories.value.filter(c => parts.value.some(p => p.cat === c.id && (effectiveDevice.value === 'all' || p.device.includes(effectiveDevice.value)))));
const filteredParts = computed(() => {
  const q = search.value.trim().toLowerCase();
  const dev = effectiveDevice.value;
  const model = active.value?.model || '';
  return parts.value.filter(p => {
    if (dev !== 'all' && !p.device.includes(dev)) return false;
    if (catFilter.value && p.cat !== catFilter.value) return false;
    if (eraFilter.value && p.era !== eraFilter.value) return false;
    if (dev === 'phone' && model && deviceFilter.value === 'auto' && p.spec.fits && !p.spec.fits.includes(model)) return false;
    if (q && !(`${p.name} ${p.id} ${p.brand} ${keySpec(p)}`.toLowerCase().includes(q))) return false;
    return true;
  }).sort((a, b) => a.cat.localeCompare(b.cat) || b.year - a.year || a.name.localeCompare(b.name));
});

function catGlyph(cat: string) {
  const map: Record<string, string> = { monitor: 'MON', cpu: 'CPU', motherboard: 'MB', ram: 'RAM', storage: 'SSD', gpu: 'GPU', psu: 'PSU', cooler: 'FAN', case: 'BOX', expansion: 'PCI', laptop_chassis: 'LT', laptop_cooling: 'FAN', battery: 'BAT', display: 'LCD', keyboard: 'KB', wifi: 'WiFi', phone_frame: 'PH', logic_board: 'SoC', phone_battery: 'BAT', phone_display: 'LCD', phone_camera: 'CAM', phone_front_camera: 'CAM', phone_speaker: 'SPK', phone_port: 'USB', phone_keypad: 'KEY', phone_adhesive: 'ADH' };
  return map[cat] || '•';
}

function keySpec(p: PartRow): string {
  const s = p.spec || {};
  switch (p.cat) {
    case 'cpu': return `${s.socket} · ${s.cores}C/${s.threads}T · ${s.tdp} W${s.igpu ? ' · iGPU' : ''}`;
    case 'motherboard': return `${s.socket} · ${s.chipset} · ${s.form} · ${s.mem}`;
    case 'ram': return `${s.mtype} ${s.form} · ${s.gb} GB · ${s.mts} MT/s`;
    case 'storage': return `${String(s.iface).toUpperCase()} · ${s.form}${s.gb ? ' · ' + (s.gb >= 1000 ? s.gb / 1000 + ' TB' : s.gb + ' GB') : ''}`;
    case 'gpu': return `${String(s.iface).toUpperCase()} · ${s.length} mm · ${s.tdp} W · ${(s.power || []).join('+') || 'slot power'}`;
    case 'psu': return `${s.watts} W · ${s.form} · 80+ ${s.rating}`;
    case 'cooler': return `${s.kind} · ${s.tdp} W · ${(s.sockets || []).slice(0, 4).join('/')}`;
    case 'case': return `${(s.forms || []).join('/')} · GPU ≤ ${s.gpu_max} mm`;
    case 'wifi': return `${s.form} · ${s.standard}`;
    case 'monitor': return `${s.size}" ${s.res} ${s.hz} Hz ${s.panel} · ${(s.inputs || []).join('/').toUpperCase()}`;
    default: return (s.fits || []).map((m: string) => laptops.value[m]?.name || phones.value[m]?.name || m).join(', ').slice(0, 60) || p.brand;
  }
}

function specOf(id: string) {
  const p = partById.value.get(id);
  if (!p) return {};
  const out: Record<string, string> = { brand: p.brand, year: String(p.year), price: '$' + p.price };
  for (const [k, v] of Object.entries(p.spec || {})) {
    if (k === 'fits' || k === 'model') continue;
    out[k] = Array.isArray(v) ? v.map(x => (typeof x === 'object' ? `${x.gen ? 'Gen' + x.gen + ' ' : ''}${(x.sizes || []).join('/')}` : x)).join(', ') : String(v);
  }
  return out;
}

function explainOf(code: string) {
  return explainMap.value[code] || { severity: 'info', title: code, why: '', fix: `hw explain ${code}` };
}

function stageLabel(stage: string) {
  return ({ 'no-power': 'No power', 'no-post': 'No POST', shutdown: 'Shut down', 'no-signal': 'No signal', bios: 'Stopped in BIOS', crash: 'OS crashed', booted: 'Booted' } as Record<string, string>)[stage] || stage;
}

function modelsFor(type: string) {
  const table = type === 'laptop' ? laptops.value : phones.value;
  return Object.values(table).sort((a: any, b: any) => a.year - b.year) as any[];
}

async function run(words: (string | number)[], flags: Record<string, any> = {}, success = '') {
  const line = cli(words as any, flags);
  scene.value?.clearPending();
  const res = await props.api.exec(line, { success, quiet: false });
  const text = String(res.ok ? res.output || '' : res.error || res.output || '');
  if (text && !line.startsWith('hw use')) output.value = text;
  if (!res.ok) scene.value?.resync();
  return res;
}

async function powerOn() {
  const res = await run(['hw', 'power', 'on']);
  if (res.ok && active.value?.screen?.mode && active.value.screen.mode !== 'none') window.setTimeout(() => scene.value?.focusScreen(), 250);
}

async function fullDiagnostic() {
  await run(['hw', 'test', 'all']);
  window.setTimeout(() => scene.value?.focusScreen(), 250);
}

function clearMat() {
  if (window.confirm('Put every loose part on the mat back in the parts room?')) run(['hw', 'mat', 'clear']);
}

function useDevice(name: string) {
  if (name) run(['hw', 'use', name]);
}

async function removeDevice() {
  if (!active.value) return;
  if (!window.confirm(`Remove ${active.value.name} from the bench? Its parts go back to the parts room.`)) return;
  await run(['hw', 'delete', active.value.name]);
}

async function createDevice() {
  const flags: Record<string, any> = {};
  if (newName.value.trim()) flags['--name'] = newName.value.trim().replace(/\s+/g, '-');
  if (newType.value !== 'desktop') flags['--model'] = newModel.value;
  const res = await run(['hw', 'new', newType.value], flags, 'Device on the bench');
  if (res.ok) {
    newOpen.value = false;
    newName.value = '';
    exitInspect();
  }
}

function install(id: string, slot = '') {
  exitInspect();
  return run(['hw', 'install', id], slot ? { '--slot': slot } : {});
}

function toggleCable(cable: string, iid = '') {
  const key = iid ? `${cable}:${iid}` : cable;
  const on = active.value?.cables?.includes(key);
  return run(['hw', on ? 'disconnect' : 'connect', cable, ...(iid ? [iid] : [])]);
}

function setTool(t: 'select' | 'move' | 'rotate') {
  tool.value = t;
  scene.value?.setTool(t);
}

function applySnaps() {
  scene.value?.setSnaps(moveSnap.value, rotSnap.value);
}

async function runLines(lines: string[]) {
  const res = lines.length === 1 ? await props.api.exec('hw ' + lines[0], { quiet: false })
    : await props.api.exec(cli(['hw', 'batch', ...lines]), { quiet: false });
  const text = String(res.ok ? res.output || '' : res.error || res.output || '');
  if (text) output.value = text;
  if (!res.ok) scene.value?.resync();
  return res;
}

function undo() { run(['hw', 'undo']); }
function redo() { run(['hw', 'redo']); }

function cleanBench() {
  if (window.confirm('Clean the bench? Every device and loose part is removed. Undo (Ctrl+Z) brings them back.')) run(['hw', 'clean']);
}

function toggleAirflow() {
  airflow.value = !airflow.value;
  scene.value?.setAirflow(airflow.value);
}

function portsFor(p: any): string[] {
  const conn: string[] = partById.value.get(p.part)?.spec?.conn || [];
  const out = conn.map(c => c === 'dongle' ? 'usb' : c);
  if (conn.includes('line-out')) out.push('mic');
  return [...new Set(out)];
}

function plugTo(iid: string, port: string) {
  if (!port) return;
  run(['hw', 'plug', iid], port === 'auto' ? {} : { '--port': port });
}

function disconnect(c: string) {
  const [name, iid] = c.split(':');
  run(['hw', 'disconnect', name, ...(iid ? [iid] : [])]);
}

function inspectPart(id: string) {
  const p = partById.value.get(id);
  if (!p) return;
  inspecting.value = p.name;
  if (narrow.value) pane.value = 'bench';
  scene.value?.inspect(id);
}

function exitInspect() {
  if (!inspecting.value) return;
  inspecting.value = '';
  scene.value?.inspect(null);
  scene.value?.setDevice(active.value, mat.value);
}

/**
 * Dragging out of the parts room with pointer events, not HTML5 drag and drop:
 * a browser sends no key events during a native drag, so R could not turn the part,
 * and a touch screen has no native drag at all.
 */
let press: { id: string; x: number; y: number; pointer: number; on: boolean } | null = null;
const carrying = ref('');

function onPartDown(e: PointerEvent, id: string) {
  if (e.button !== 0 || (e.target as HTMLElement).closest('button, a, input, select')) return;
  press = { id, x: e.clientX, y: e.clientY, pointer: e.pointerId, on: false };
  window.addEventListener('pointermove', onPartMove);
  window.addEventListener('pointerup', onPartUp);
  window.addEventListener('pointercancel', onPartCancel);
}

function onPartMove(e: PointerEvent) {
  if (!press || e.pointerId !== press.pointer) return;
  if (!press.on) {
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 7) return;
    press.on = true;
    roomPick.value = press.id;
    carrying.value = partById.value.get(press.id)?.name || press.id;
    exitInspect();
    window.getSelection()?.removeAllRanges();
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (narrow.value) pane.value = 'bench';
    scene.value?.beginRoomDrag(press.id);
  }
  e.preventDefault();
  scene.value?.dragOver(e.clientX, e.clientY);
}

function stopPress() {
  window.removeEventListener('pointermove', onPartMove);
  window.removeEventListener('pointerup', onPartUp);
  window.removeEventListener('pointercancel', onPartCancel);
  press = null;
  carrying.value = '';
}

function onPartUp(e: PointerEvent) {
  if (!press || e.pointerId !== press.pointer) return;
  if (press.on) {
    const r = canvasHost.value?.getBoundingClientRect();
    const inside = !!r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    scene.value?.endDrag(inside, e.clientX, e.clientY);
  }
  stopPress();
}

function onPartCancel() {
  if (press?.on) scene.value?.endDrag(false);
  stopPress();
  hover.value = '';
}

const fitCache = new Map<string, any[]>();
async function fitsFor(part: string, moving = '') {
  const dev = active.value;
  if (!dev) return null;
  const key = [dev.name, part, moving, dev.opened, (dev.items || []).map((i: any) => i.iid + i.slot).join()].join('|');
  if (fitCache.has(key)) return fitCache.get(key)!;
  const res = await props.api.exec(cli(['hw', 'fits', part], { '--json': true, ...(moving ? { '--moving': moving } : {}) }), { unlogged: true, quiet: true, lazy: true });
  const rows = (res?.data as any)?.slots;
  if (!res.ok || !Array.isArray(rows)) return null;
  if (fitCache.size > 60) fitCache.clear();
  fitCache.set(key, rows);
  return rows;
}

async function copyQuestion() {
  const dev = active.value;
  if (!dev) return;
  const text = `My ${dev.type} "${dev.name}" stops at "${stageLabel(dev.stage)}" with: ${dev.codes.join(', ')}. ` +
    `Installed: ${(dev.items || []).map((i: any) => i.name).join('; ')}. Can you explain why, and give me a hint (not the full answer)?`;
  try {
    await navigator.clipboard.writeText(text);
    copied.value = true;
    window.setTimeout(() => (copied.value = false), 4000);
  } catch {
    output.value = text;
  }
}

async function loadCatalog() {
  const res = await props.api.exec('hw catalog --json', { unlogged: true, quiet: true, lazy: true });
  const data = res?.data as any;
  if (!res.ok || !data) {
    catalogError.value = 'The parts room could not be loaded. Reload the lab to try again.';
    return;
  }
  parts.value = data.parts || [];
  categories.value = data.categories || [];
  explainMap.value = data.explain || {};
  laptops.value = data.laptops || {};
  phones.value = data.phones || {};
  scene.value?.setCatalog(parts.value, laptops.value, phones.value);
}

let lastLabelKey = '';
let ro: ResizeObserver | null = null;

onMounted(async () => {
  emit('location', 'selfstudy-bench://workbench/' + (activeName.value || 'empty'));
  if (rootEl.value) {
    ro = new ResizeObserver(() => { narrow.value = (rootEl.value?.clientWidth || 1200) < 980; });
    ro.observe(rootEl.value);
  }
  await nextTick();
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) {
    webglError.value = 'This browser has no WebGL, so the 3D bench cannot be drawn. Every action still works from the Hardware Console tab.';
  } else if (canvasHost.value) {
    const s = new HardwareScene(canvasHost.value, {
      select: (id) => { selected.value = id && !id.startsWith('__') ? id : null; },
      hover: (t) => { hover.value = t; },
      fits: (partId, moving) => fitsFor(partId, moving),
      dropMat: (partId, x, z) => { run(['hw', 'mat', 'add', partId], { '--x': x, '--z': z }); },
      move: async (iid, slot, x, z) => {
        const it = active.value?.items?.find((i: any) => i.iid === iid);
        if (!it) return;
        if (!slot) {
          await run(['hw', 'remove', iid], { '--to-mat': true, '--x': x, '--z': z });
          return;
        }
        const res = await run(['hw', 'remove', iid]);
        if (res.ok) await run(['hw', 'install', it.part], { '--slot': slot });
      },
      moveLoose: (lid, slot, x, z) => {
        if (slot) run(['hw', 'install', lid], { '--slot': slot });
        else run(['hw', 'mat', 'move', lid], { '--x': x, '--z': z });
      },
      rotateLoose: (lid, deg) => { run(['hw', 'mat', 'rotate', lid], deg ? { '--by': deg } : {}); },
      orient: (iid, dir) => { run(['hw', 'orient', iid, dir]); },
      commands: (lines) => { runLines(lines); },
      selection: (ids) => { selCount.value = ids.length; },
      undo: () => { if (!props.busy) undo(); },
      redo: () => { if (!props.busy) redo(); },
      tool: (t) => { tool.value = t; },
      labels: (list) => {
        const key = list.map(l => `${l.text}${Math.round(l.x / 3)}${Math.round(l.y / 3)}`).join('|');
        if (key !== lastLabelKey) { lastLabelKey = key; labels.value = list; }
      },
    });
    scene.value = s;
    try {
      await s.init();
      ready.value = true;
      s.setDevice(active.value, mat.value);
      s.setSnaps(moveSnap.value, rotSnap.value);
    } catch (err: any) {
      webglError.value = 'The 3D bench could not start: ' + String(err?.message || err);
    }
  }
  await loadCatalog();
});

watch([active, mat], ([dev, m]) => {
  if (!inspecting.value) scene.value?.setDevice(dev, m);
  emit('location', 'selfstudy-bench://workbench/' + (dev?.name || 'empty'));
}, { deep: true });
watch(explode, v => scene.value?.setExplode(v));
watch(activeName, () => { selected.value = null; });

onBeforeUnmount(() => {
  stopPress();
  ro?.disconnect();
  scene.value?.destroy();
});
</script>

<style scoped>
.hb {
  --hb-bg: #0f141b; --hb-panel: #161d26; --hb-panel2: #1c2530; --hb-line: #2a3542;
  --hb-ink: #e6edf5; --hb-mute: #9fb0c2; --hb-accent: #35c2ff; --hb-green: #3ddc84;
  --hb-amber: #f5b942; --hb-red: #ff6b6b;
  display: flex; flex-direction: column; height: 100%; min-height: 560px; background: var(--hb-bg);
  color: var(--hb-ink); font: 13px/1.4 'Segoe UI', system-ui, -apple-system, Arial, sans-serif;
  container-type: inline-size;
}
.hb button, .hb select, .hb input { font: inherit; color: inherit; }
.hb-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
.hb-top { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 10px; background: #0b1016; border-bottom: 1px solid var(--hb-line); }
.hb-brand { display: flex; align-items: center; gap: 8px; font-weight: 700; letter-spacing: .2px; margin-right: 6px; }
.hb-logo { width: 22px; height: 22px; fill: var(--hb-accent); stroke: var(--hb-accent); stroke-width: 1.6; }
.hb-field select, .hb-room select, .hb-inline select, .hb-dialog select, .hb-dialog input, .hb-room input {
  background: var(--hb-panel2); border: 1px solid var(--hb-line); border-radius: 6px; padding: 5px 8px; min-height: 30px;
}
.hb-field select { max-width: 260px; }
.hb-sep { flex: 1 1 auto; }
.hb .hb-btn { background: var(--hb-accent); color: #04121c; border: 0; border-radius: 6px; padding: 6px 12px; font-weight: 600; cursor: pointer; min-height: 30px; }
.hb .hb-btn:disabled { opacity: .5; cursor: not-allowed; }
.hb .hb-btn--ghost { background: transparent; color: var(--hb-ink); border: 1px solid var(--hb-line); }
.hb .hb-btn--danger { background: #3a1416; color: #ffb3b3; border: 1px solid #6b2226; }
.hb .hb-btn--sm { padding: 3px 8px; min-height: 26px; font-size: 12px; }
.hb-seg { display: inline-flex; border: 1px solid var(--hb-line); border-radius: 6px; overflow: hidden; }
.hb-seg button { background: transparent; border: 0; padding: 5px 10px; cursor: pointer; text-transform: capitalize; min-height: 30px; }
.hb-seg button + button { border-left: 1px solid var(--hb-line); }
.hb-seg button.on { background: #12324a; color: #bfe9ff; }
.hb-explode { display: inline-flex; align-items: center; gap: 6px; color: var(--hb-mute); }
.hb-explode input { width: 110px; accent-color: var(--hb-accent); }
.hb-power { display: inline-flex; align-items: center; gap: 6px; background: #1c2a1f; color: #c8f5d3; border: 1px solid #2e6a3d; border-radius: 18px; padding: 5px 14px; font-weight: 700; cursor: pointer; min-height: 32px; }
.hb-power svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; }
.hb-power.is-on { box-shadow: 0 0 0 3px rgba(61, 220, 132, .25); }
.hb-power:disabled { opacity: .5; }
.hb-powergroup { display: inline-flex; gap: 6px; }
.hb-power--off { background: #2a1416; color: #ffc2c2; border-color: #6b2226; }
.hb-on { color: var(--hb-green); }
.hb-tabs { display: flex; border-bottom: 1px solid var(--hb-line); }
.hb-tabs button { flex: 1; background: transparent; border: 0; padding: 8px; cursor: pointer; color: var(--hb-mute); }
.hb-tabs button.on { color: var(--hb-ink); box-shadow: inset 0 -2px 0 var(--hb-accent); }
.hb-body { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: minmax(230px, 290px) minmax(0, 1fr) minmax(260px, 330px); }
.hb--narrow .hb-body { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
.hb-room, .hb-side { min-height: 0; overflow-y: auto; background: var(--hb-panel); border-right: 1px solid var(--hb-line); }
.hb-side { border-right: 0; border-left: 1px solid var(--hb-line); padding: 8px; display: flex; flex-direction: column; gap: 8px; }
.hb-room__head { position: sticky; top: 0; z-index: 1; background: var(--hb-panel); padding: 8px; border-bottom: 1px solid var(--hb-line); display: flex; flex-direction: column; gap: 6px; }
.hb-room__head h3 { margin: 0; font-size: 14px; display: flex; justify-content: space-between; align-items: baseline; }
.hb-room__head small, .hb-card h4 small { color: var(--hb-mute); font-weight: 400; }
.hb-room__filters { display: flex; gap: 6px; }
.hb-room__filters select { flex: 1; min-width: 0; }
.hb-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.hb-chips button { background: var(--hb-panel2); border: 1px solid var(--hb-line); border-radius: 12px; padding: 2px 8px; font-size: 11px; cursor: pointer; }
.hb-chips button.on { background: #12324a; border-color: #1f6d9b; color: #bfe9ff; }
.hb-list { list-style: none; margin: 0; padding: 4px; }
.hb-part { display: grid; grid-template-columns: 38px minmax(0, 1fr) auto; gap: 8px; align-items: center; padding: 6px; border-radius: 6px; cursor: grab; border: 1px solid transparent; touch-action: pan-y; user-select: none; }
.hb-part:hover { background: var(--hb-panel2); }
.hb-part.is-sel { background: #142636; border-color: #1f4f70; }
.hb-part__icon { width: 38px; height: 30px; display: grid; place-items: center; border-radius: 5px; background: #0d3b28; color: #9ff0c4; font: 700 10px/1 Consolas, monospace; }
.hb-part__icon[data-cat^='phone'], .hb-part__icon[data-cat='logic_board'] { background: #2b2140; color: #d6c4ff; }
.hb-part__icon[data-cat^='laptop'], .hb-part__icon[data-cat='battery'], .hb-part__icon[data-cat='display'], .hb-part__icon[data-cat='keyboard'], .hb-part__icon[data-cat='wifi'] { background: #102c45; color: #a8d8ff; }
.hb-part__text { min-width: 0; display: flex; flex-direction: column; }
.hb-part__text strong { font-weight: 600; font-size: 12.5px; overflow-wrap: anywhere; }
.hb-part__text small { color: var(--hb-mute); font-size: 11px; overflow-wrap: anywhere; }
.hb-part__era { font-size: 10px; text-transform: uppercase; padding: 1px 6px; border-radius: 8px; background: #1f2a36; color: var(--hb-mute); }
.hb-part__era.is-legacy { background: #3a2c12; color: #f2cf8c; }
.hb-part__actions { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 6px; }
.hb-stage { position: relative; min-height: 0; min-width: 0; overflow: hidden; background: #1d2229; }
.hb--narrow .hb-stage { min-height: 420px; }
.hb-canvas { position: absolute; inset: 0; }
.hb-labels { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.hb-label { position: absolute; transform: translate(-50%, -120%); background: rgba(10, 16, 22, .86); border: 1px solid #2d6f96; color: #d9f1ff; font-size: 11px; padding: 2px 7px; border-radius: 10px; white-space: nowrap; max-width: 280px; overflow: hidden; text-overflow: ellipsis; }
.hb-label::after { content: ''; position: absolute; left: 50%; bottom: -6px; width: 1px; height: 6px; background: #2d6f96; }
.hb-hover { position: absolute; left: 10px; top: 10px; background: rgba(8, 12, 16, .85); padding: 4px 10px; border-radius: 6px; border: 1px solid var(--hb-line); pointer-events: none; }
.hb-carry { position: absolute; left: 50%; bottom: 40px; transform: translateX(-50%); display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 10px; align-items: center; max-width: calc(100% - 20px); background: rgba(8, 20, 30, .92); border: 1px solid #1f6d9b; border-radius: 8px; padding: 6px 12px; pointer-events: none; }
.hb-loading, .hb-empty { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; gap: 10px; color: var(--hb-mute); padding: 20px; }
.hb-empty { pointer-events: none; }
.hb-empty button { pointer-events: auto; }
.hb-inspectbar { position: absolute; left: 50%; top: 10px; transform: translateX(-50%); background: rgba(8, 20, 30, .9); border: 1px solid #1f6d9b; padding: 6px 10px; border-radius: 8px; display: flex; gap: 10px; align-items: center; max-width: calc(100% - 20px); flex-wrap: wrap; }
.hb-monitor { position: absolute; right: 10px; bottom: 34px; width: min(300px, 46%); background: #0b0c0e; border: 6px solid #22262c; border-radius: 6px; box-shadow: 0 6px 24px rgba(0, 0, 0, .5); }
.hb-monitor__screen { min-height: 70px; padding: 8px; display: flex; flex-direction: column; gap: 3px; font: 12px/1.35 Consolas, 'Courier New', monospace; color: #c8d0d8; }
.hb-monitor.is-booted .hb-monitor__screen { background: linear-gradient(135deg, #0b3b6e, #1b5fa6); color: #fff; }
.hb-monitor.is-bios .hb-monitor__screen { background: #0000a8; color: #fff; }
.hb-monitor.is-no-power .hb-monitor__screen, .hb-monitor.is-no-post .hb-monitor__screen { color: #7a828a; }
.hb-monitor__stage { font-weight: 700; text-transform: uppercase; letter-spacing: .5px; }
.hb-monitor__led { color: var(--hb-amber); }
.hb-flashes { position: absolute; left: 10px; bottom: 34px; display: flex; flex-direction: column; gap: 6px; max-width: min(380px, 52%); }
.hb-flash { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; background: #13202c; border-left: 4px solid var(--hb-accent); padding: 6px 8px; border-radius: 6px; }
.hb-flash.is-error { border-left-color: var(--hb-red); background: #2a1416; }
.hb-flash.is-success { border-left-color: var(--hb-green); }
.hb-flash span { grid-column: 1; color: var(--hb-mute); font-size: 12px; overflow-wrap: anywhere; }
.hb-flash button { grid-row: 1 / span 2; grid-column: 2; background: transparent; border: 0; cursor: pointer; font-size: 16px; }
.hb-help { position: absolute; left: 0; right: 0; bottom: 0; margin: 0; padding: 6px 10px; font-size: 11px; color: var(--hb-mute); background: rgba(10, 14, 18, .7); text-align: center; }
.hb-glow { color: var(--hb-green); font-weight: 700; }
.hb-card { background: var(--hb-panel2); border: 1px solid var(--hb-line); border-radius: 8px; padding: 8px 10px; }
.hb-card h4 { margin: 0 0 6px; font-size: 13px; display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.hb-stagebadge { display: inline-block; padding: 3px 10px; border-radius: 12px; font-weight: 700; background: #2a3440; margin-bottom: 4px; }
.hb-stagebadge.is-booted { background: #123d27; color: #9ff0c4; }
.hb-stagebadge.is-bios, .hb-stagebadge.is-no-signal { background: #3a3012; color: #f5d78c; }
.hb-stagebadge.is-no-power, .hb-stagebadge.is-no-post, .hb-stagebadge.is-shutdown, .hb-stagebadge.is-crash { background: #3d1518; color: #ffb3b3; }
.hb-muted { color: var(--hb-mute); margin: 4px 0; }
.hb-ok { color: var(--hb-green); margin: 4px 0; }
.hb-strong { font-weight: 600; margin: 0 0 6px; }
.hb-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 6px; }
.hb .hb-seg kbd { font: 600 10px/1 ui-monospace, monospace; opacity: 0.7; margin-left: 3px; padding: 1px 3px; border: 1px solid currentColor; border-radius: 3px; }
.hb-snap { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--hb-mute); }
.hb .hb-snap select { padding: 3px 4px; font-size: 12px; }
.hb-perlist { list-style: none; margin: 6px 0; padding: 0; display: grid; gap: 6px; }
.hb-perlist li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 8px; align-items: center; padding: 6px 8px; border-radius: 6px; background: rgba(127, 127, 127, 0.08); }
.hb-perlist li .hb-row { grid-column: 1 / -1; margin-top: 0; }
.hb-perlist li .hb-strong { overflow-wrap: anywhere; min-width: 0; }
.hb .hb-btn.on { outline: 2px solid var(--hb-green); }
.hb-row--end { justify-content: flex-end; }
.hb-inline { display: inline-flex; gap: 6px; align-items: center; color: var(--hb-mute); }
.hb-toggles { display: flex; flex-wrap: wrap; gap: 6px; }
.hb-toggle { background: #10161d; border: 1px solid var(--hb-line); border-radius: 6px; padding: 4px 8px; cursor: pointer; font-size: 12px; min-height: 28px; }
.hb-toggle.on { background: #123d27; border-color: #2e7a4d; color: #c8f5d3; }
.hb-toggle.warn { background: #3d2a12; border-color: #8a5d1d; color: #ffd79a; }
.hb-toggle:disabled { opacity: .55; }
.hb-finding { border-left: 3px solid #4d6378; padding: 4px 8px; margin: 6px 0; background: #121a22; border-radius: 0 6px 6px 0; }
.hb-finding.is-blocker { border-left-color: var(--hb-red); }
.hb-finding.is-warn { border-left-color: var(--hb-amber); }
.hb-finding header { font-weight: 600; display: flex; gap: 6px; align-items: center; }
.hb-finding p { margin: 3px 0; color: #c9d5e1; font-size: 12px; overflow-wrap: anywhere; }
.hb-finding code { background: #0b1117; padding: 1px 4px; border-radius: 4px; font-size: 11.5px; }
.hb-sev { font-size: 10px; text-transform: uppercase; background: #263240; padding: 1px 6px; border-radius: 6px; }
.hb-spec { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 10px; margin: 0; font-size: 12px; }
.hb-spec dt { color: var(--hb-mute); }
.hb-spec dd { margin: 0; overflow-wrap: anywhere; }
.hb-out { margin: 0; max-height: 260px; overflow: auto; background: #0a0f14; padding: 8px; border-radius: 6px; font: 11.5px/1.4 Consolas, 'Courier New', monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
.hb .hb-x { background: transparent; border: 0; cursor: pointer; font-size: 18px; color: var(--hb-mute); min-width: 28px; min-height: 28px; }
.hb-dialog { position: absolute; inset: 0; z-index: 5; background: rgba(4, 8, 12, .6); display: grid; place-items: center; padding: 16px; }
.hb { position: relative; }
.hb-dialog__card { background: var(--hb-panel); border: 1px solid var(--hb-line); border-radius: 10px; padding: 16px; width: min(440px, 100%); display: flex; flex-direction: column; gap: 10px; }
.hb-dialog__card h3 { margin: 0; }
.hb-dialog__field { display: flex; flex-direction: column; gap: 4px; color: var(--hb-mute); }
@container (max-width: 640px) {
  .hb-explode input { width: 70px; }
  .hb-brand span { display: none; }
  .hb-monitor { width: calc(100% - 20px); bottom: 40px; }
  .hb-flashes { max-width: calc(100% - 20px); bottom: 130px; }
}
</style>

<template>
  <div class="rk-home">
    <section class="rk-hero">
      <div class="rk-hero__text">
        <p class="rk-eyebrow">{{ $t('Self Study Roblox Creator Studio') }}</p>
        <h2>{{ $t('Create Roblox items and maps with AI, test them, and sell them.') }}</h2>
        <p>{{ $t('Every object is built from a fixed, tested blueprint - so swords swing, cars drive, obbies are jumpable and doors open. The AI chooses the style; the rules guarantee the quality.') }}</p>
        <div class="rk-actions">
          <button type="button" class="rk-btn rk-btn--primary rk-btn--lg" @click="emit('go', 'create')">✨ {{ $t('Create an item') }}</button>
          <button type="button" class="rk-btn rk-btn--lg" @click="emit('go', 'maps')">🗺️ {{ $t('Build a map') }}</button>
          <button type="button" class="rk-btn rk-btn--ghost rk-btn--lg" @click="emit('go', 'studio')">🛠 {{ $t('Open Studio') }}</button>
        </div>
      </div>
      <div class="rk-hero__art" aria-hidden="true">
        <div class="rk-cube c1" /><div class="rk-cube c2" /><div class="rk-cube c3" /><div class="rk-orb" />
      </div>
    </section>

    <section class="rk-flow" :aria-label="$t('From idea to sales')">
      <div v-for="(s, i) in flow" :key="s.title" class="rk-flow__step" :style="{ animationDelay: i * 90 + 'ms' }">
        <span class="rk-flow__n">{{ i + 1 }}</span>
        <span class="rk-flow__i">{{ s.icon }}</span>
        <b>{{ $t(s.title) }}</b>
        <small>{{ $t(s.text) }}</small>
      </div>
    </section>

    <section class="rk-cards">
      <button v-for="c in cards" :key="c.tab" type="button" class="rk-feature" @click="emit('go', c.tab)">
        <span class="rk-feature__i">{{ c.icon }}</span>
        <b>{{ $t(c.title) }}</b>
        <span>{{ $t(c.text) }}</span>
        <span class="rk-feature__go">{{ $t('Open') }} →</span>
      </button>
    </section>

    <section class="rk-card rk-rules">
      <h3 class="rk-h">{{ $t('The rules every creation follows') }}</h3>
      <div class="rk-grid3">
        <div><h4 class="rk-subh">⚖️ {{ $t('Balanced power') }}</h4><p>{{ $t('Stats such as Damage, Cooldown, MaxSpeed or loot value are held under a power cap for their rarity - Common to Mythic - so nothing is broken or useless.') }}</p></div>
        <div><h4 class="rk-subh">🧱 {{ $t('Solid structure') }}</h4><p>{{ $t('Named parts, smooth surfaces, correct anchoring, welded tools with a Handle, a VehicleSeat for vehicles, and a part budget that keeps phones fast.') }}</p></div>
        <div><h4 class="rk-subh">🎮 {{ $t('Playable levels') }}</h4><p>{{ $t('Every jump fits the default character (7.2-stud jump, ~11-stud gap), checkpoints are in order, mazes are fully reachable, arenas are symmetric.') }}</p></div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
const emit = defineEmits<{ (e: 'go', tab: string): void }>();
const flow = [
  { icon: '💡', title: 'Describe', text: 'Say what you want in your own words' },
  { icon: '✨', title: 'Generate', text: 'AI picks the values, the blueprint builds it' },
  { icon: '✅', title: 'Check', text: 'A quality report scores it before Roblox does' },
  { icon: '⬇', title: 'Export', text: '.rbxmx with scripts and stats, or GLB/OBJ meshes' },
  { icon: '🛠', title: 'Test in Studio', text: 'Insert from File, press Play' },
  { icon: '💰', title: 'Publish & sell', text: 'Creator Store, Game Passes or your own game' },
];
const cards = [
  { tab: 'create', icon: '⚔️', title: 'Create Item', text: 'Weapons, characters, cars, planes, buildings, trees, doors, orbs and more - 13 tested blueprints.' },
  { tab: 'maps', icon: '🗺️', title: 'Map Builder', text: 'Obbies, arenas, race tracks, city hubs, mazes and simulator islands, generated in milliseconds.' },
  { tab: 'world', icon: '🌍', title: 'World Builder', text: 'One full map of many sub-maps: an island, a farm, a city and a town in the same game, joined by roads and bridges.' },
  { tab: 'studio', icon: '🛠', title: 'Studio', text: 'A Roblox-Studio-style editor: Explorer, Properties, Move/Scale/Rotate, Toolbox, scripts and Play.' },
  { tab: 'guides', icon: '🎓', title: 'Publish & Sell', text: 'Animated step-by-step guides plus an AI that writes your listing and price.' },
  { tab: 'fx', icon: '🌪️', title: 'Parts & Animations', text: '1,000+ animated effects: tornadoes, storms, rain, aircraft, traffic, characters, water, fire and magic - preview, tune with AI, download.' },
  { tab: 'plugins', icon: '🧩', title: 'Plugins', text: '23 self-contained Roblox Studio plugins to use, publish or sell - including Create Item, Map Builder, World Builder and Parts & Animations.' },
];
</script>

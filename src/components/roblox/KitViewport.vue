<template>
  <div class="rk-viewport" :class="{ 'is-empty': !hasContent }">
    <div ref="host" class="rk-viewport__host" />
    <div v-if="!webgl" class="rk-viewport__fallback">{{ $t('3D preview needs WebGL, which this browser has turned off.') }}</div>
    <div v-else-if="!hasContent" class="rk-viewport__empty">
      <span class="rk-viewport__emptyIcon">🧱</span>
      <span>{{ emptyText || $t('Your creation appears here') }}</span>
    </div>
    <div v-if="hasContent && webgl" class="rk-viewport__tools">
      <button type="button" class="rk-iconbtn" :title="$t('Fit to view')" @click="stage?.frame()">⤢</button>
      <button type="button" class="rk-iconbtn" :class="{ 'is-on': spin }" :title="$t('Turntable')" @click="spin = !spin">⟳</button>
      <button type="button" class="rk-iconbtn" :title="$t('Save a thumbnail PNG')" @click="thumb">📷</button>
    </div>
    <div v-if="remastered && hasContent" class="rk-viewport__badge" :title="$t('Remastered in Blender: bevelled, smooth-shaded, PBR materials and LODs')">✦ {{ $t('Blender remaster') }}</div>
    <div v-if="busy" class="rk-viewport__busy"><span class="rk-spinner" />{{ busyText }}</div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount, shallowRef } from 'vue';
import type * as THREE from 'three';
import { createStage, designGroup, hasWebGL, type Stage } from '@/utils/robloxScene';
import { loadLibraryModel } from '@/utils/robloxModels';
import type { KitDesign } from '@/services/robloxKit.service';

const props = defineProps<{ design?: KitDesign | null; object?: THREE.Object3D | null; autoRotate?: boolean; busy?: boolean; busyText?: string; emptyText?: string; baseplate?: number }>();
const host = ref<HTMLElement | null>(null);
const stage = shallowRef<Stage | null>(null);
const webgl = hasWebGL();
const hasContent = ref(false);
const spin = ref(!!props.autoRotate);
const remastered = ref(false);
let showSeq = 0;

// A library asset is drawn from its Blender-remastered GLB when one exists. The part-built
// preview goes up first so the stage is never empty while the model loads, and stays if
// there is no model (an edited or user-made design, or a build that predates the asset).
// An EDITED library design must not show the stock model, so the swap only happens while
// the design is the library's own (meta.library_id set; meta.enhanced and meta.edited not).
function show() {
  if (!stage.value) return;
  const seq = ++showSeq;
  remastered.value = false;
  if (props.object) { stage.value.setObject(props.object); hasContent.value = true; return; }
  if (props.design && props.design.parts?.length) {
    stage.value.setObject(designGroup(props.design)); hasContent.value = true;
    const meta = (props.design as { meta?: Record<string, unknown> }).meta || {};
    const id = typeof meta.library_id === 'string' && !meta.enhanced && !meta.edited ? meta.library_id : '';
    if (id) {
      loadLibraryModel(id).then((obj) => {
        if (!obj || seq !== showSeq || !stage.value) return;
        stage.value.setObject(obj); remastered.value = true;
      });
    }
    return;
  }
  stage.value.setObject(null); hasContent.value = false;
}

function thumb() {
  if (!stage.value) return;
  const a = document.createElement('a');
  a.href = stage.value.snapshot();
  a.download = ((props.design?.name || 'thumbnail').replace(/[^A-Za-z0-9_-]+/g, '_')) + '.png';
  a.click();
}

watch(() => [props.design, props.object], show);
watch(spin, (v) => stage.value?.setAutoRotate(v));
onMounted(() => {
  if (!webgl || !host.value) return;
  stage.value = createStage(host.value, { autoRotate: spin.value, baseplate: props.baseplate ?? 220 });
  show();
});
onBeforeUnmount(() => stage.value?.destroy());
defineExpose({ stage });
</script>

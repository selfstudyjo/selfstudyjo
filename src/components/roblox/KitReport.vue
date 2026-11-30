<template>
  <section class="rk-report" data-g="kit.report" :aria-label="$t('Quality report')">
    <div class="rk-report__head">
      <div class="rk-score" :class="report.passed ? 'is-pass' : 'is-fail'" :style="{ '--rk-score': report.score + '%' }">
        <span>{{ report.score }}</span>
      </div>
      <div>
        <h4>{{ report.passed ? $t('Ready for Roblox') : $t('Needs fixes before publishing') }}</h4>
        <p class="rk-muted">{{ $t('{v0} parts of a {v1}-part budget', { v0: report.parts, v1: report.budget ?? '—' }) }}</p>
      </div>
    </div>
    <ul v-if="report.issues.length" class="rk-issues">
      <li v-for="(i, k) in report.issues" :key="k" :class="'is-' + i.level">
        <span class="rk-issues__tag">{{ i.level === 'error' ? $t('Error') : i.level === 'warning' ? $t('Warning') : $t('Note') }}</span>
        <span>{{ i.message }}</span>
      </li>
    </ul>
    <p v-else class="rk-ok">✓ {{ $t('Every rule in the blueprint passed.') }}</p>
  </section>
</template>

<script setup lang="ts">
import type { KitReport } from '@/services/robloxKit.service';
defineProps<{ report: KitReport }>();
</script>

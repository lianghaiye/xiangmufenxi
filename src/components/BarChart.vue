<script setup>
import { computed } from 'vue'
import { money } from '../utils/format.js'
const props = defineProps({
  bars: { type: Array, default: () => [] },
  height: { type: Number, default: 132 }
})
const totals = computed(() => props.bars.map(b =>
  b.segments ? b.segments.reduce((a, s) => a + (Number(s.value) || 0), 0) : (Number(b.value) || 0)
))
const max = computed(() => Math.max(1, ...totals.value) * 1.08)
const ticks = computed(() => {
  const m = max.value
  return [m, m * 0.66, m * 0.33, 0]
})
</script>
<template>
  <div class="bar-chart" :style="{ height: height + 'px' }">
    <div class="bar-grid">
      <div v-for="(t, i) in ticks" :key="i" class="bar-grid-line">
        <span>{{ money(t, 0) }}</span>
      </div>
    </div>
    <div class="bar-cols">
      <div v-for="(b, i) in bars" :key="i" class="bar-col">
        <div class="bar-val">{{ b.labelText || (totals[i] ? money(totals[i]) : '无记录') }}</div>
        <div class="bar-track">
          <div class="bar-stack">
            <div v-for="(s, si) in (b.segments || [])" :key="si"
              class="bar-seg" :style="{ height: ((Number(s.value) || 0) / max * 100) + '%', background: s.color }"
              :title="`${s.name}: ${money(s.value)}`"></div>
          </div>
          <div v-if="!b.segments" class="bar-fill" :style="{
            height: ((Number(b.value) || 0) / max * 100) + '%',
            background: b.color || '#3b82f6'
          }"></div>
        </div>
        <div class="bar-label">{{ b.label }}</div>
      </div>
    </div>
  </div>
</template>
<style scoped>
.bar-chart { position: relative; padding-left: 44px; padding-top: 4px; }
.bar-grid { position: absolute; left: 0; right: 0; top: 4px; bottom: 22px; display: flex; flex-direction: column; justify-content: space-between; }
.bar-grid-line { position: relative; height: 1px; background: #edf2f9; }
.bar-grid-line span { position: absolute; left: 0; top: -7px; font-size: 10px; color: #94a3b8; width: 40px; text-align: right; }
.bar-cols { position: relative; height: 100%; display: flex; align-items: flex-end; justify-content: space-around; }
.bar-col { width: 33%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; }
.bar-val { font-size: 10.5px; font-weight: 700; color: #334155; margin-bottom: 4px; white-space: nowrap; }
.bar-track { width: 46px; height: calc(100% - 38px); display: flex; flex-direction: column; justify-content: flex-end; }
.bar-stack { width: 100%; display: flex; flex-direction: column; justify-content: flex-end; }
.bar-seg { width: 100%; }
.bar-fill { width: 100%; border-radius: 3px 3px 0 0; }
.bar-label { font-size: 11px; color: #2563eb; font-weight: 600; margin-top: 5px; }
</style>

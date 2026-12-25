<script setup>
import { computed } from 'vue'
import { money } from '../utils/format.js'
const props = defineProps({
  items: { type: Array, default: () => [] },
  size: { type: Number, default: 122 },
  stroke: { type: Number, default: 18 },
  centerLabel: { type: String, default: '总金额（元）' }
})
const radius = computed(() => (props.size - props.stroke) / 2)
const circumference = computed(() => 2 * Math.PI * radius.value)
const total = computed(() => props.items.reduce((a, b) => a + (Number(b.value) || 0), 0))
const segments = computed(() => {
  let offset = 0
  return props.items.filter(i => Number(i.value) > 0).map(i => {
    const frac = total.value > 0 ? Number(i.value) / total.value : 0
    const seg = { ...i, dash: frac * circumference.value, offset, pct: frac * 100 }
    offset += seg.dash
    return seg
  })
})
</script>
<template>
  <div class="donut-wrap" :style="{ width: size + 'px', height: size + 'px' }">
    <svg :width="size" :height="size" :viewBox="`0 0 ${size} ${size}`">
      <circle :cx="size/2" :cy="size/2" :r="radius" fill="none" stroke="#eef3fa" :stroke-width="stroke" />
      <g :transform="`rotate(-90 ${size/2} ${size/2})`">
        <circle v-for="(s, idx) in segments" :key="idx"
          :cx="size/2" :cy="size/2" :r="radius" fill="none"
          :stroke="s.color" :stroke-width="stroke"
          :stroke-dasharray="`${s.dash} ${circumference - s.dash}`"
          :stroke-dashoffset="-s.offset" />
      </g>
    </svg>
    <div class="donut-center">
      <div class="v">{{ money(total, 0) }}</div>
      <div class="l">{{ centerLabel }}</div>
    </div>
  </div>
</template>

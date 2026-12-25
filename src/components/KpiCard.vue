<script setup>
import { computed } from 'vue'
const props = defineProps({
  label: String, value: [Number, String], unit: { type: String, default: '元' },
  foot: String, icon: String, color: { type: String, default: '#2563eb' },
  bg: { type: String, default: '#eaf2ff' },
  digits: { type: Number, default: 2 },
  negative: Boolean
})
const display = computed(() => {
  if (props.value === null || props.value === undefined || props.value === '') return '—'
  if (typeof props.value === 'string') return props.value
  return Number(props.value).toLocaleString('zh-CN', {
    minimumFractionDigits: props.digits, maximumFractionDigits: props.digits
  })
})
const isNeg = computed(() => props.negative || (typeof props.value === 'number' && props.value < 0))
</script>
<template>
  <div class="kpi-card" :style="{ '--kpi-bg': bg }">
    <div class="kpi-label">{{ label }}</div>
    <div class="kpi-value" :class="{ negative: isNeg }">{{ display }}<span class="unit">{{ unit }}</span></div>
    <div class="kpi-foot">{{ foot }}</div>
    <div class="kpi-icon" :style="{ background: color }">{{ icon }}</div>
  </div>
</template>

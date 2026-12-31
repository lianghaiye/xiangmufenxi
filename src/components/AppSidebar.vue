<script setup>
import { computed } from 'vue'
import { state, groupIssues } from '../utils/store.js'

const quarterNav = [
  { id: 'quarter-overview', label: '季度总览', icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z' },
  { id: 'income-detail', label: '收入明细', icon: 'M4 6h16M4 12h16M4 18h10' },
  { id: 'expense-detail', label: '支出明细', icon: 'M4 6h16M4 12h16M4 18h16' },
  { id: 'hr-check', label: '人力核对', icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
  { id: 'performance-review', label: '绩效复盘', icon: 'M3 17l6-6 4 4 8-8M14 7h7v7' },
  { id: 'audit-list', label: '核对清单', icon: 'M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4L12 14.01l-3-3' }
]
const projectNav = [
  { id: 'cost-overview', label: '成本总览', icon: 'M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6' },
  { id: 'man-day', label: '人天分析', icon: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2' },
  { id: 'project-detail', label: '项目明细', icon: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5' }
]
const ledgerNav = [
  { id: 'special-ledger', label: '专项账本', icon: 'M4 4h16v16H4zM8 8h8M8 12h8M8 16h5' },
  { id: 'breakeven', label: '保本测算', icon: 'M3 17l6-6 4 4 8-8M3 3v18h18' },
  { id: 'forecast', label: '预测收入', icon: 'M3 3v18h18M7 15l4-4 3 3 6-7' }
]
const issueCount = computed(() => groupIssues.value.length || 5)
</script>
<template>
  <aside class="sidebar">
    <div>
      <div class="nav-group-title">季度经营</div>
      <div v-for="n in quarterNav" :key="n.id" class="nav-item"
        :class="{ active: state.activePage === n.id }" @click="state.activePage = n.id">
        <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
          stroke-linecap="round" stroke-linejoin="round"><path :d="n.icon" /></svg>
        <span>{{ n.label }}</span>
        <span v-if="n.id === 'audit-list'" class="nav-badge">{{ issueCount }}</span>
      </div>
      <div class="nav-group-title" style="margin-top:12px">项目管理 · 累计</div>
      <div v-for="n in projectNav" :key="n.id" class="nav-item"
        :class="{ active: state.activePage === n.id }" @click="state.activePage = n.id">
        <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
          stroke-linecap="round" stroke-linejoin="round"><path :d="n.icon" /></svg>
        <span>{{ n.label }}</span>
      </div>
      <div class="nav-group-title" style="margin-top:12px">专项核算</div>
      <div v-for="n in ledgerNav" :key="n.id" class="nav-item"
        :class="{ active: state.activePage === n.id }" @click="state.activePage = n.id">
        <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
          stroke-linecap="round" stroke-linejoin="round"><path :d="n.icon" /></svg>
        <span>{{ n.label }}</span>
      </div>
    </div>
    <div class="sidebar-foot">
      <div><span class="dot-green"></span>站点发布快照</div>
      <div style="margin-top:3px">{{ state.refreshedAt || '2026-12-25 10:00:00' }}</div>
    </div>
  </aside>
</template>

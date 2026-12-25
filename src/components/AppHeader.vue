<script setup>
import { ElMessage } from 'element-plus'
import { state, reset, refresh, settlement } from '../utils/store.js'
import { downloadCsv } from '../utils/format.js'

function exportReport() {
  const s = settlement.value
  if (!s) return ElMessage.warning('当前条件暂无结算数据')
  const headers = ['小组', '季度', '项目收入', '外包收入', '跨组支援收入', '去重总收入', '总支出(账表)', '人力支出', 'AI支出', '跨组支援支出', '其它支出', '经营利润', '去重后经营利润']
  const rows = [[
    s.group, s.quarter, s.projectIncome, s.outsourcingIncome, s.crossIncome,
    s.dedupIncome, s.totalCost, s.hrCost, s.aiCost, s.crossCost, s.otherCost,
    s.profit, s.dedupProfit
  ]]
  downloadCsv(`云智项目管理_${s.group}_${s.quarter}.csv`, headers, rows)
  ElMessage.success('报表已导出')
}
</script>
<template>
  <header class="topbar">
    <div class="brand">
      <div class="brand-logo">智</div>
      <div class="brand-title">云智项目管理</div>
      <span class="brand-tag">季度总览</span>
      <span class="brand-tag" style="background:#f1f5f9;color:#64748b">季度经营</span>
    </div>
    <div class="topbar-right">
      <span class="topbar-label">小组</span>
      <el-select v-model="state.group" size="small" placeholder="选择小组">
        <el-option v-for="g in state.data?.groups || []" :key="g" :label="g" :value="g" />
      </el-select>
      <span class="topbar-label">季度</span>
      <el-select v-model="state.quarter" size="small" placeholder="选择季度">
        <el-option label="2026 Q4" value="2026Q4" />
        <el-option label="2026 Q3" value="2026Q3" />
      </el-select>
      <el-button size="small" text @click="reset">重置</el-button>
      <el-button size="small" text @click="refresh">⟳ 刷新数据</el-button>
      <el-button size="small" text @click="state.scopeDialog = true">ⓘ 统计口径</el-button>
      <el-button size="small" type="primary" @click="exportReport">↓ 导出报表</el-button>
    </div>
  </header>
</template>

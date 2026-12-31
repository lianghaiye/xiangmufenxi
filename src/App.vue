<script setup>
import { onMounted, watch } from 'vue'
import AppHeader from './components/AppHeader.vue'
import AppSidebar from './components/AppSidebar.vue'
import QuarterOverview from './views/QuarterOverview.vue'
import IncomeDetail from './views/IncomeDetail.vue'
import ExpenseDetail from './views/ExpenseDetail.vue'
import HrCheck from './views/HrCheck.vue'
import PerformanceReview from './views/PerformanceReview.vue'
import AuditList from './views/AuditList.vue'
import CostOverview from './views/CostOverview.vue'
import ManDayAnalysis from './views/ManDayAnalysis.vue'
import ProjectDetail from './views/ProjectDetail.vue'
import SpecialLedger from './views/SpecialLedger.vue'
import Breakeven from './views/Breakeven.vue'
import Forecast from './views/Forecast.vue'
import { state, init } from './utils/store.js'

const views = {
  'quarter-overview': QuarterOverview,
  'income-detail': IncomeDetail,
  'expense-detail': ExpenseDetail,
  'hr-check': HrCheck,
  'performance-review': PerformanceReview,
  'audit-list': AuditList,
  'cost-overview': CostOverview,
  'man-day': ManDayAnalysis,
  'project-detail': ProjectDetail,
  'special-ledger': SpecialLedger,
  'breakeven': Breakeven,
  'forecast': Forecast
}
const readHash = () => window.location.hash.replace(/^#/, '')
onMounted(() => {
  init()
  if (Object.prototype.hasOwnProperty.call(views, readHash())) state.activePage = readHash()
  window.addEventListener('hashchange', () => {
    const p = readHash()
    if (Object.prototype.hasOwnProperty.call(views, p)) state.activePage = p
  })
})
watch(() => state.activePage, (p) => {
  if (readHash() !== p) window.location.hash = p
})
</script>
<template>
  <div class="app-shell">
    <AppHeader />
    <AppSidebar />
    <main class="main">
      <div v-if="state.loading" class="card" style="text-align:center;padding:60px;color:#64748b">正在加载核算快照…</div>
      <div v-else-if="state.error" class="notice">{{ state.error }}</div>
      <component v-else :is="views[state.activePage] || QuarterOverview" />
    </main>

    <el-dialog v-model="state.scopeDialog" title="统计口径与数据来源" width="660px">
      <div class="notice info" style="margin-bottom:12px">
        <div><span class="notice-icon">ⓘ</span>默认筛选条件：小组 <b>{{ state.data?.meta.defaultGroup }}</b> · 季度 <b>2026 Q4</b> · 搜索关键词 <b>「{{ state.data?.meta.defaultKeyword }}」</b>（可随时清空或切换）</div>
      </div>
      <ol class="basis-list">
        <li v-for="(b, i) in state.data?.meta.basis || []" :key="i">{{ b }}</li>
      </ol>
      <div style="margin-top:14px;font-size:12px;color:#64748b">
        数据源：<a :href="state.data?.meta.sourceBaseUrl" target="_blank" style="color:#2563eb">项目成本汇总表2026</a>　｜　
        制度：<a :href="state.data?.meta.wikiUrl" target="_blank" style="color:#2563eb">小组经营制度</a>　｜　
        快照日期：{{ state.data?.meta.snapshotDate }}
      </div>
    </el-dialog>
  </div>
</template>

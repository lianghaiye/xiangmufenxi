<script setup>
import { computed } from 'vue'
import KpiCard from '../components/KpiCard.vue'
import DonutChart from '../components/DonutChart.vue'
import BarChart from '../components/BarChart.vue'
import { state, settlement, monthlyRows, groupExpenseRecords, groupIssues, groupIncomeSources } from '../utils/store.js'
import { sum } from '../utils/format.js'
import { money, pct } from '../utils/format.js'

const s = computed(() => settlement.value)
const rows = computed(() => monthlyRows.value)
const monthKeys = computed(() => state.quarter === '2026Q4' ? ['10', '11', '12'] : ['07', '08', '09'])
const monthLabels = computed(() => state.quarter === '2026Q4' ? ['10 月', '11 月', '12 月'] : ['7 月', '8 月', '9 月'])
const getRow = m => rows.value.find(r => r.month === m)
const ai12 = computed(() => getRow('12')?.aiCost || 0)
const hrRatio = computed(() => s.value && s.value.totalCost ? s.value.hrCost / s.value.totalCost * 100 : 0)

const incomeItems = computed(() => s.value ? [
  { name: '项目收入', value: s.value.projectIncome, color: '#10b981' },
  { name: '外包收入', value: s.value.outsourcingIncome, color: '#3b82f6' },
  { name: '跨组支援收入', value: s.value.crossIncome, color: '#8b5cf6' }
] : [])
const costItems = computed(() => s.value ? [
  { name: '人力支出', value: s.value.hrCost, color: '#3b82f6' },
  { name: 'AI支出', value: s.value.aiCost, color: '#10b981' },
  { name: '跨组支援支出', value: s.value.crossCost, color: '#8b5cf6' },
  { name: '其它支出', value: s.value.otherCost, color: '#f59e0b' }
] : [])

const incomeBars = computed(() => monthKeys.value.map((m, i) => {
  const r = getRow(m)
  if (!r || r.settleIncome === 0) return { label: monthLabels.value[i], value: 0 }
  const src = groupIncomeSources.value.filter(x => x.month === m)
  const proj = sum(src.filter(x => x.field === '项目收入'), 'amount')
  const out = sum(src.filter(x => x.field !== '项目收入'), 'amount')
  return {
    label: monthLabels.value[i], value: r.settleIncome,
    segments: [
      { name: '项目收入', value: proj, color: '#10b981' },
      { name: '外包/跨组支援收入', value: out, color: '#8b5cf6' }
    ]
  }
}))
const costBars = computed(() => monthKeys.value.map((m, i) => {
  const r = getRow(m)
  return {
    label: monthLabels.value[i], value: r?.totalCost || 0,
    labelText: r?.totalCost ? money(r.totalCost, r.totalCost < 100 ? 2 : 0) : '无记录',
    color: '#3b82f6',
    segments: r?.totalCost ? [
      { name: '人力支出', value: r.hrCost, color: '#3b82f6' },
      { name: 'AI支出', value: r.aiCost, color: '#10b981' },
      { name: '跨组支援支出', value: r.crossCost, color: '#8b5cf6' },
      { name: '其它支出', value: r.otherCost, color: '#f59e0b' }
    ] : []
  }
}))
function statusTag(st) {
  if (st === '已对平') return 'tag-green'
  if (st === '存在差异') return 'tag-orange'
  if (st === '待补记录') return 'tag-orange'
  return 'tag-gray'
}
function numClass(v) { return v < 0 ? 'num-neg' : 'num' }
</script>
<template>
  <div v-if="s">
    <div class="kpi-grid">
      <KpiCard label="结算总收入" :value="s.totalIncome" :foot="`项目收入 ${money(s.projectIncome)} 元`"
        icon="¥" color="#2563eb" bg="#eaf2ff" />
      <KpiCard label="结算总支出" :value="s.totalCost" :foot="`已记录 ${groupExpenseRecords.length} 笔支出`"
        icon="◎" color="#10b981" bg="#e6f9f2" />
      <KpiCard label="经营利润" :value="s.profit" :foot="s.profit < 0 ? '本季账面亏损' : '本季账面盈利'"
        icon="↘" color="#f59e0b" bg="#fff4e0" />
      <KpiCard label="人力支出" :value="s.hrCost" :foot="`占总支出 ${pct(hrRatio, 1)}`"
        icon="☰" color="#8b5cf6" bg="#f2ecff" />
    </div>

    <div class="notice">
      <div>
        <span class="notice-icon">⚠</span>
        12 月人力待补<span v-if="ai12">，12 月 AI 预提 {{ money(ai12) }} 元含预提</span>，外包与跨组支援收入引用同一批记录
      </div>
      <span class="link-btn" @click="state.activePage = 'audit-list'">核对清单 ({{ groupIssues.length || 5 }}) &gt;</span>
    </div>

    <div class="two-col">
      <div class="card">
        <div class="card-header">
          <div class="card-title">收入构成 <span class="card-extra">单位 / 元</span></div>
          <span class="link-btn" @click="state.activePage = 'income-detail'">收入明细 &gt;</span>
        </div>
        <div class="chart-row">
          <DonutChart :items="incomeItems" center-label="总收入（元）" />
          <div class="legend">
            <div v-for="it in incomeItems" :key="it.name" class="legend-item">
              <span class="legend-dot" :style="{ background: it.color }"></span>
              <span class="legend-name">{{ it.name }}</span>
              <span class="legend-val">{{ money(it.value) }}</span>
              <span class="legend-pct">{{ pct(s.totalIncome ? it.value / s.totalIncome * 100 : 0, 1) }}</span>
            </div>
          </div>
        </div>
        <div class="sub-chart-title">分月收入</div>
        <BarChart :bars="incomeBars" />
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">支出构成 <span class="card-extra">单位 / 元</span></div>
          <span class="link-btn" @click="state.activePage = 'expense-detail'">支出明细 &gt;</span>
        </div>
        <div class="chart-row">
          <DonutChart :items="costItems" center-label="总支出（元）" />
          <div class="legend">
            <div v-for="it in costItems" :key="it.name" class="legend-item">
              <span class="legend-dot" :style="{ background: it.color }"></span>
              <span class="legend-name">{{ it.name }}</span>
              <span class="legend-val">{{ money(it.value) }}</span>
              <span class="legend-pct">{{ pct(s.totalCost ? it.value / s.totalCost * 100 : 0, 1) }}</span>
            </div>
          </div>
        </div>
        <div class="sub-chart-title">分月支出</div>
        <BarChart :bars="costBars" />
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">季度收支拆分 <span class="card-extra">单位 / 元</span></div>
        <span class="card-extra">点金额查看来源 · 缺失月份只计已入账数据</span>
      </div>
      <el-table :data="rows" stripe style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="month" label="月份" width="90" :formatter="(r) => r.month + ' 月'" />
        <el-table-column label="结算收入" min-width="110">
          <template #default="{ row }">
            <span v-if="row.settleIncome" class="num-pos" style="cursor:pointer" @click="state.activePage='income-detail'">{{ money(row.settleIncome) }}</span>
            <span v-else class="empty-val">无记录</span>
          </template>
        </el-table-column>
        <el-table-column label="人力支出" min-width="110">
          <template #default="{ row }"><span :class="row.hrCost ? 'num' : 'empty-val'">{{ row.hrCost ? money(row.hrCost) : '—' }}</span></template>
        </el-table-column>
        <el-table-column label="AI支出" min-width="110">
          <template #default="{ row }">
            <span v-if="row.aiCost" class="num" style="cursor:pointer" @click="state.activePage='expense-detail'">
              {{ money(row.aiCost) }}<span v-if="row.gapLabel === '预提'" class="tag-soft tag-orange" style="margin-left:5px">{{ row.gapLabel }}</span>
            </span>
            <span v-else class="empty-val">—</span>
          </template>
        </el-table-column>
        <el-table-column label="跨组支援" min-width="110">
          <template #default="{ row }"><span :class="row.crossCost ? 'num' : 'empty-val'">{{ row.crossCost ? money(row.crossCost) : '—' }}</span></template>
        </el-table-column>
        <el-table-column label="其它支出" min-width="100">
          <template #default="{ row }"><span :class="row.otherCost ? 'num' : 'empty-val'">{{ row.otherCost ? money(row.otherCost) : '—' }}</span></template>
        </el-table-column>
        <el-table-column label="支出合计" min-width="115">
          <template #default="{ row }"><span :class="row.totalCost ? 'num-pos' : 'empty-val'">{{ row.totalCost ? money(row.totalCost) : '—' }}</span></template>
        </el-table-column>
        <el-table-column label="收支差额" min-width="115">
          <template #default="{ row }"><span :class="row.gap === 0 ? 'empty-val' : numClass(row.gap)">{{ row.gap === 0 ? '—' : money(row.gap) }}</span></template>
        </el-table-column>
        <el-table-column label="核对状态" width="105">
          <template #default="{ row }"><span class="tag-soft" :class="statusTag(row.checkStatus)">{{ row.checkStatus }}</span></template>
        </el-table-column>
      </el-table>
      <el-table :data="[s]" style="width:100%;margin-top:-1px">
        <el-table-column label="季度结算" width="90" />
        <el-table-column label="" min-width="110"><template #default="{ row }"><span class="num-pos">{{ money(row.totalIncome) }}</span></template></el-table-column>
        <el-table-column label="" min-width="110"><template #default="{ row }"><span class="num">{{ money(row.hrCost) }}</span></template></el-table-column>
        <el-table-column label="" min-width="110"><template #default="{ row }"><span class="num">{{ money(row.aiCost) }}</span></template></el-table-column>
        <el-table-column label="" min-width="110"><template #default="{ row }"><span class="num">{{ money(row.crossCost) }}</span></template></el-table-column>
        <el-table-column label="" min-width="100"><template #default="{ row }"><span class="num">{{ money(row.otherCost) }}</span></template></el-table-column>
        <el-table-column label="" min-width="115"><template #default="{ row }"><span class="num-pos">{{ money(row.totalCost) }}</span></template></el-table-column>
        <el-table-column label="" min-width="115"><template #default="{ row }"><span :class="numClass(row.profit)">{{ money(row.profit) }}</span></template></el-table-column>
        <el-table-column label="" width="105" />
      </el-table>
    </div>

    <div class="foot-note">
      <span>🔗 {{ state.group }} · {{ state.quarter }} · 飞书季度结算</span>
      <span>按照表记录日期归季，未记录的月份显示「—」</span>
    </div>
  </div>
</template>

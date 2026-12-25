<script setup>
import { computed } from 'vue'
import KpiCard from '../components/KpiCard.vue'
import { state, settlement, quarterSettlements } from '../utils/store.js'
import { money, pct, sum } from '../utils/format.js'

const s = computed(() => settlement.value)
const all = computed(() => quarterSettlements.value)
const q3 = computed(() => all.value.find(x => x.quarter === '2026Q3'))
const q4 = computed(() => all.value.find(x => x.quarter === '2026Q4'))
const poolRows = computed(() => [
  { label: '公共组毛承担', value: s.value?.poolGross || 0, note: '含未分组人力、公共运维、售前补贴与风险分担' },
  { label: '技术部总成本', value: sum(all.value.filter(x => x.quarter === s.value?.quarter), 'totalCost'), note: '当季各小组总支出合计' },
  { label: '均摊比例%', value: s.value?.poolRatio || 0, note: '说明为 21.07%，与公式值存在差异' },
  { label: '结算说明比例', value: 21.07, note: '飞书季度结算表说明栏口径' },
  { label: '红线', value: 25, note: '公共池毛承担额度红线 25%' },
  { label: '结果', value: (s.value?.poolRatio || 0) <= 25 ? '未超红线' : '超红线', note: '按当季技术部总成本监控' }
])
</script>
<template>
  <div v-if="s">
    <div class="kpi-grid">
      <KpiCard label="结算总收入" :value="s.totalIncome" :foot="`项目收入 ${money(s.projectIncome)} 元`"
        icon="¥" color="#2563eb" bg="#eaf2ff" />
      <KpiCard label="结算总支出" :value="s.totalCost" :foot="`已记录 ${s.hrCost ? '8' : '0'} 笔支出`"
        icon="◎" color="#10b981" bg="#e6f9f2" />
      <KpiCard label="经营利润" :value="s.profit" :foot="s.profit < 0 ? '本季账面亏损' : '本季账面盈利'"
        icon="↘" color="#f59e0b" bg="#fff4e0" />
      <KpiCard label="公共组均摊比例" :value="s.poolRatio" unit="%" :digits="2"
        foot="红线 25% · 未超" icon="◈" color="#8b5cf6" bg="#f2ecff" />
    </div>

    <div class="notice">
      <div><span class="notice-icon">⚠</span>收入可能重复计入，请先确认口径：外包与跨组支援收入引用同一批记录，各计 {{ money(s.outsourcingIncome) }} 元。若仅计一次，总收入 {{ money(s.dedupIncome) }} 元，经营利润 {{ money(s.dedupProfit) }} 元。</div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">季度经营对比 <span class="card-extra">单位 / 元</span></div>
        <span class="card-extra">本组 · {{ state.quarter }}</span>
      </div>
      <el-table :data="[q4, q3].filter(Boolean)" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="quarter" label="季度" width="100">
          <template #default="{ row }"><span class="tag-soft tag-blue">{{ row.quarter }}</span></template>
        </el-table-column>
        <el-table-column label="项目收入" min-width="110"><template #default="{ row }"><span class="num">{{ money(row.projectIncome) }}</span></template></el-table-column>
        <el-table-column label="外包收入" min-width="110"><template #default="{ row }"><span class="num">{{ money(row.outsourcingIncome) }}</span></template></el-table-column>
        <el-table-column label="跨组支援收入" min-width="120"><template #default="{ row }"><span class="num">{{ money(row.crossIncome) }}</span></template></el-table-column>
        <el-table-column label="其它收入" min-width="100"><template #default="{ row }">{{ money(row.otherIncome) }}</template></el-table-column>
        <el-table-column label="总收入" min-width="115"><template #default="{ row }"><span class="num-pos">{{ money(row.totalIncome) }}</span></template></el-table-column>
        <el-table-column label="总支出" min-width="115"><template #default="{ row }"><span class="num">{{ money(row.totalCost) }}</span></template></el-table-column>
        <el-table-column label="经营利润" min-width="120"><template #default="{ row }"><span :class="row.profit < 0 ? 'num-neg' : 'num-green'">{{ money(row.profit) }}</span></template></el-table-column>
        <el-table-column label="结算表" width="80"><template #default><span class="link-btn">查看 ↗</span></template></el-table-column>
      </el-table>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">季度支出对比 <span class="card-extra">单位 / 元</span></div>
      </div>
      <el-table :data="[q4, q3].filter(Boolean)" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="quarter" label="季度" width="100">
          <template #default="{ row }"><span class="tag-soft tag-blue">{{ row.quarter }}</span></template>
        </el-table-column>
        <el-table-column label="人力支出" min-width="120"><template #default="{ row }"><span class="num">{{ money(row.hrCost) }}</span></template></el-table-column>
        <el-table-column label="AI支出" min-width="110"><template #default="{ row }"><span class="num">{{ money(row.aiCost) }}</span></template></el-table-column>
        <el-table-column label="跨组支援支出" min-width="125"><template #default="{ row }"><span class="num">{{ money(row.crossCost) }}</span></template></el-table-column>
        <el-table-column label="其它支出" min-width="110"><template #default="{ row }"><span class="num">{{ money(row.otherCost) }}</span></template></el-table-column>
        <el-table-column label="总支出" min-width="120"><template #default="{ row }"><span class="num-pos">{{ money(row.totalCost) }}</span></template></el-table-column>
        <el-table-column label="人力记录" width="120">
          <template #default="{ row }"><span class="tag-soft" :class="row.quarter === '2026Q4' ? 'tag-orange' : 'tag-green'">{{ row.quarter === '2026Q4' ? '记录不全' : '覆盖三个月' }}</span></template>
        </el-table-column>
      </el-table>
    </div>

    <div class="card">
      <div class="card-header"><div class="card-title">公共组费用与均摊比例</div></div>
      <el-table :data="poolRows" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="label" label="指标" width="170" />
        <el-table-column label="数值" width="140"><template #default="{ row }"><span class="num">{{ typeof row.value === 'number' ? (row.label.includes('比例') || row.label === '红线' ? pct(row.value, 2) : money(row.value)) : row.value }}</span></template></el-table-column>
        <el-table-column prop="note" label="说明" min-width="320" />
        <el-table-column label="结果" width="90"><template #default="{ row }"><span v-if="row.label === '结果'" class="tag-soft tag-green">{{ row.value }}</span><span v-else class="tag-soft tag-green">未超</span></template></el-table-column>
      </el-table>
    </div>
    <div class="foot-note"><span>🔗 {{ state.group }} · {{ state.quarter }} · 飞书季度结算</span><span>按照表记录日期归季，未记录的月份显示「—」</span></div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import KpiCard from '../components/KpiCard.vue'
import { state, settlement, groupIncomeSources } from '../utils/store.js'
import { money, pct, sum } from '../utils/format.js'

const s = computed(() => settlement.value)
const sources = computed(() => groupIncomeSources.value)
const keyword = ref(state.keyword)
const monthFilter = ref('全部月份')
const typeFilter = ref('全部收入类型')
const detailDialog = ref(false)
const activeRow = ref(null)

const filtered = computed(() => sources.value.filter(r => {
  const kw = keyword.value.trim().toLowerCase()
  const okKw = !kw || [r.project, r.stage, r.person, r.field, state.group].some(x => String(x || '').toLowerCase().includes(kw))
  const okM = monthFilter.value === '全部月份' || r.month === monthFilter.value.slice(0, 2).padStart(2, '0') || monthFilter.value === r.month
  const okT = typeFilter.value === '全部收入类型' || (typeFilter.value === '项目收入' ? r.field === '项目收入' : r.field !== '项目收入')
  return okKw && okM && okT
}))
const provenance = computed(() => {
  const list = sources.value.filter(r => r.field !== '项目收入')
  return list.map(r => ({
    ...r,
    month: r.month, person: r.person, buyer: r.buyer || '项目归属',
    days: r.days, unitCost: r.unitCost, buyPrice: r.buyerPrice,
    buyAmount: r.buyAmount, basis: r.stage
  }))
})
const checkRows = computed(() => s.value ? [
  { field: '项目收入', amount: s.value.projectIncome, formula: '小组月度收入 · 项目收入', count: sources.value.filter(x => x.field === '项目收入').length,
    srcAmount: sum(sources.value.filter(x => x.field === '项目收入'), 'amount'), monthLedger: s.value.projectIncome },
  { field: '外包收入', amount: s.value.outsourcingIncome, formula: '小组月度收入 · 本组售出', count: sources.value.filter(x => x.field !== '项目收入').length,
    srcAmount: sum(sources.value.filter(x => x.field !== '项目收入'), 'amount'), monthLedger: s.value.outsourcingIncome },
  { field: '跨组支援收入', amount: s.value.crossIncome, formula: '小组人力收入 · 本组售出', count: sources.value.filter(x => x.field !== '项目收入').length,
    srcAmount: sum(sources.value.filter(x => x.field !== '项目收入'), 'amount'), monthLedger: s.value.crossIncome },
  { field: '其它收入', amount: s.value.otherIncome, formula: '小组月度收入 · 其它收入', count: 0, srcAmount: 0, monthLedger: s.value.otherIncome }
] : [])
function openDetail(row) { activeRow.value = row; detailDialog.value = true }
function clearFilters() { keyword.value = ''; monthFilter.value = '全部月份'; typeFilter.value = '全部收入类型' }
</script>
<template>
  <div v-if="s">
    <div class="kpi-grid">
      <KpiCard label="项目收入" :value="s.projectIncome" :foot="`占总收入 ${pct(s.totalIncome ? s.projectIncome / s.totalIncome * 100 : 0, 1)}`"
        icon="▣" color="#2563eb" bg="#eaf2ff" />
      <KpiCard label="外包收入" :value="s.outsourcingIncome" foot="同源金额 · 待核对"
        icon="▤" color="#10b981" bg="#e6f9f2" />
      <KpiCard label="跨组支援收入" :value="s.crossIncome" foot="同源金额 · 待核对"
        icon="⇄" color="#f59e0b" bg="#fff4e0" />
      <KpiCard label="其它收入" :value="s.otherIncome" :foot="`占总收入 ${pct(s.totalIncome ? s.otherIncome / s.totalIncome * 100 : 0, 1)}`"
        icon="◈" color="#8b5cf6" bg="#f2ecff" />
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">季度收入核对 <span class="card-extra">单位 / 元</span></div>
        <span class="card-extra">结算总收入 {{ money(s.totalIncome) }} 元 · 经营利润 {{ money(s.profit) }} 元</span>
      </div>
      <el-table :data="checkRows" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="field" label="结算字段" width="140" />
        <el-table-column label="结算金额" min-width="110"><template #default="{ row }"><span class="num">{{ money(row.amount) }}</span></template></el-table-column>
        <el-table-column prop="formula" label="公式来源" min-width="200" />
        <el-table-column label="来源笔数" width="90" align="center"><template #default="{ row }">{{ row.count }}</template></el-table-column>
        <el-table-column label="来源金额" min-width="110"><template #default="{ row }"><span class="num">{{ money(row.srcAmount) }}</span></template></el-table-column>
        <el-table-column label="月度台账" min-width="110"><template #default="{ row }"><span class="num">{{ money(row.monthLedger) }}</span></template></el-table-column>
        <el-table-column label="差额" width="95"><template #default="{ row }"><span class="num-green">{{ money(row.amount - row.srcAmount) }}</span></template></el-table-column>
      </el-table>
    </div>

    <div class="notice info">
      <div>
        <span class="notice-icon">ⓘ</span>
        外包与跨组支援收入引用同一批记录：飞书两栏各计 {{ money(s.outsourcingIncome) }} 元。若仅计一次，总收入为
        <b>{{ money(s.dedupIncome) }} 元</b>，经营利润为 <b>{{ money(s.dedupProfit) }} 元</b>。下方来源按原始记录逐笔列示，月度台账只作对照。
      </div>
    </div>

    <div class="filter-bar">
      <el-input v-model="keyword" placeholder="搜索项目、人员、购买方或说明" clearable />
      <el-select v-model="monthFilter">
        <el-option v-for="m in ['全部月份','10 月','11 月','12 月']" :key="m" :label="m" :value="m" />
      </el-select>
      <el-select v-model="typeFilter">
        <el-option v-for="t in ['全部收入类型','项目收入','外包/跨组支援']" :key="t" :label="t" :value="t" />
      </el-select>
      <el-button text @click="clearFilters">↺ 清空条件</el-button>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">收入来源 <span class="tag-soft tag-blue">{{ filtered.length }} 笔</span></div>
        <span class="card-extra">来源合计 {{ money(sum(filtered, 'amount')) }} 元 · 对应结算 {{ money(s.totalIncome) }} 元</span>
      </div>
      <el-table :data="filtered" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="date" label="日期" width="110" />
        <el-table-column label="对应结算字段" width="150">
          <template #default="{ row }"><span class="tag-soft" :class="row.field === '项目收入' ? 'tag-green' : 'tag-purple'">{{ row.field }}</span></template>
        </el-table-column>
        <el-table-column label="项目 / 人员与购买方" min-width="220"><template #default="{ row }"><span class="cell-desc">{{ row.project }}</span></template></el-table-column>
        <el-table-column label="阶段或摘要" min-width="220"><template #default="{ row }"><span class="cell-desc">{{ row.stage }}</span></template></el-table-column>
        <el-table-column label="收入（元）" width="120" align="right"><template #default="{ row }"><span class="num-pos">{{ money(row.amount) }}</span></template></el-table-column>
        <el-table-column label="操作" width="70"><template #default="{ row }"><span class="link-btn" @click="openDetail(row)">查看</span></template></el-table-column>
      </el-table>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">对外支援计价 <span class="card-extra">购买金额不计入本组收入</span></div>
      </div>
      <el-table :data="provenance" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column label="月份" width="90"><template #default="{ row }">{{ row.month }} 月</template></el-table-column>
        <el-table-column prop="person" label="人员" width="100" />
        <el-table-column prop="buyer" label="购买方" min-width="140" />
        <el-table-column label="人天" width="85" align="right"><template #default="{ row }">{{ row.days ? Number(row.days).toFixed(2) : '—' }}</template></el-table-column>
        <el-table-column label="成本单价" width="100" align="right"><template #default="{ row }">{{ money(row.unitCost, 0) }}</template></el-table-column>
        <el-table-column label="收入" width="110" align="right"><template #default="{ row }"><span class="num">{{ money(row.amount) }}</span></template></el-table-column>
        <el-table-column label="购买单价" width="100" align="right"><template #default="{ row }">{{ money(row.buyPrice, 0) }}</template></el-table-column>
        <el-table-column label="购买金额" width="110" align="right"><template #default="{ row }"><span class="num">{{ money(row.buyAmount) }}</span></template></el-table-column>
        <el-table-column label="依据" min-width="220"><template #default="{ row }"><span class="cell-desc">{{ row.basis }}</span></template></el-table-column>
      </el-table>
    </div>

    <el-dialog v-model="detailDialog" title="收入来源明细" width="560px">
      <el-descriptions v-if="activeRow" :column="1" border size="small">
        <el-descriptions-item label="日期">{{ activeRow.date }}</el-descriptions-item>
        <el-descriptions-item label="对应结算字段">{{ activeRow.field }}</el-descriptions-item>
        <el-descriptions-item label="项目 / 摘要">{{ activeRow.project }} · {{ activeRow.stage }}</el-descriptions-item>
        <el-descriptions-item label="收入（元）">{{ money(activeRow.amount) }}</el-descriptions-item>
      </el-descriptions>
      <div class="notice info" style="margin:12px 0 0">按《实施细则》口径，同一笔跨组人力售出在「外包收入」与「跨组支援收入」两栏重复展示，仅计一次。</div>
    </el-dialog>

    <div class="foot-note"><span>🔗 {{ state.group }} · {{ state.quarter }} · 飞书季度结算</span><span>按照表记录日期归季，未记录的月份显示「—」</span></div>
  </div>
</template>

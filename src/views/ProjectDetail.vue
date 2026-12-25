<script setup>
import { computed, ref } from 'vue'
import KpiCard from '../components/KpiCard.vue'
import ProjectFilter from '../components/ProjectFilter.vue'
import { state, groupProjects } from '../utils/store.js'
import { money, days, pct, sum } from '../utils/format.js'

const f = ref({})
const viewMode = ref('人天')
const page = ref(1)
const pageSize = ref(10)
const owners = computed(() => [...new Set(groupProjects.value.map(p => p.owner).filter(Boolean))])
const filtered = computed(() => groupProjects.value.filter(p => {
  const x = f.value
  const kw = (x.keyword ?? state.keyword).trim().toLowerCase()
  const okKw = !kw || [p.name, p.owner, p.group, p.type, p.status, p.city].some(v => String(v || '').toLowerCase().includes(kw))
  return okKw
    && (!x.year || x.year === '全部年份' || p.year === x.year)
    && (!x.type || x.type === '全部类型' || p.type === x.type)
    && (!x.status || x.status === '全部状态' || p.status === x.status)
    && (!x.owner || x.owner === '全部负责人' || p.owner === x.owner)
}))
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
const totalDays = computed(() => sum(filtered.value, 'totalDays'))
const techDays = computed(() => sum(filtered.value, 'techDays'))
const deptDays = computed(() => sum(filtered.value, 'deptDays'))
const diffDays = computed(() => Math.max(0, totalDays.value - techDays.value - deptDays.value))
const totalRow = computed(() => ({
  name: `筛选合计（${filtered.value.length} 条）`,
  techDays: techDays.value, deptDays: deptDays.value,
  diffDays: diffDays.value, totalDays: totalDays.value,
  hrCost: sum(filtered.value, 'hrCost'), nonHrCost: sum(filtered.value, 'nonHrCost'),
  investedCost: sum(filtered.value, 'investedCost'), amount: sum(filtered.value, 'amount'),
  techSimIncome: sum(filtered.value, 'techSimIncome'), internalAmount: sum(filtered.value, 'internalAmount')
}))
function statusTag(st) {
  return st === '开发中' ? 'tag-blue' : st === '已验收' ? 'tag-green' : 'tag-gray'
}
</script>
<template>
  <div>
    <ProjectFilter v-model="f" :owners="owners" />
    <div class="kpi-grid">
      <KpiCard label="总人天" :value="totalDays" unit="人天" :foot="`涉及项目 ${filtered.length} 个`"
        icon="◷" color="#2563eb" bg="#eaf2ff" />
      <KpiCard label="技术部人天" :value="techDays" unit="人天" :foot="`占总人天 ${pct(totalDays ? techDays / totalDays * 100 : 0, 1)}`"
        icon="◈" color="#10b981" bg="#e6f9f2" />
      <KpiCard label="项目部人天" :value="deptDays" unit="人天" :foot="`占总人天 ${pct(totalDays ? deptDays / totalDays * 100 : 0, 1)}`"
        icon="▤" color="#f59e0b" bg="#fff4e0" />
      <KpiCard label="人天差额" :value="diffDays" unit="人天" foot="总人天扣除两部门人天"
        icon="⇄" color="#8b5cf6" bg="#f2ecff" />
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">项目人天明细 <span class="tag-soft tag-blue">{{ filtered.length }} 条</span></div>
        <div style="display:flex;align-items:center;gap:12px">
          <span class="card-extra">投入单位 / {{ viewMode === '人天' ? '人天' : '元' }}</span>
          <el-radio-group v-model="viewMode" size="small">
            <el-radio-button value="成本" label="成本" />
            <el-radio-button value="人天" label="人天" />
            <el-radio-button value="预算" label="预算" />
          </el-radio-group>
        </div>
      </div>
      <el-table :data="paged" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" :index="(i) => (page - 1) * pageSize + i + 1" fixed="left" />
        <el-table-column prop="name" label="项目名称" min-width="200" fixed="left">
          <template #default="{ row }"><span class="link-btn">{{ row.name }}</span></template>
        </el-table-column>
        <el-table-column prop="year" label="年份" width="75" />
        <el-table-column prop="type" label="项目类型" width="105" />
        <el-table-column prop="owner" label="负责人" width="90" />
        <el-table-column label="状态" width="90"><template #default="{ row }"><span class="tag-soft" :class="statusTag(row.status)">{{ row.status || '—' }}</span></template></el-table-column>
        <template v-if="viewMode === '人天'">
          <el-table-column label="技术部人天" width="115" align="right"><template #default="{ row }">{{ days(row.techDays, 4) }}</template></el-table-column>
          <el-table-column label="项目部人天" width="115" align="right"><template #default="{ row }">{{ days(row.deptDays, 4) }}</template></el-table-column>
          <el-table-column label="人天差额" width="100" align="right"><template #default="{ row }"><span :class="row.totalDays - row.techDays - row.deptDays > 0.01 ? 'num-neg' : ''">{{ days(Math.max(0, row.totalDays - row.techDays - row.deptDays), 2) }}</span></template></el-table-column>
          <el-table-column label="总人天" width="110" align="right"><template #default="{ row }"><span class="num-pos">{{ days(row.totalDays, 4) }}</span></template></el-table-column>
        </template>
        <template v-else-if="viewMode === '成本'">
          <el-table-column label="人力成本" width="125" align="right"><template #default="{ row }">{{ row.hrCost ? money(row.hrCost) : '—' }}</template></el-table-column>
          <el-table-column label="非人力成本" width="125" align="right"><template #default="{ row }">{{ row.nonHrCost ? money(row.nonHrCost) : '—' }}</template></el-table-column>
          <el-table-column label="已投入成本" width="130" align="right"><template #default="{ row }"><span class="num-pos">{{ row.investedCost ? money(row.investedCost) : '—' }}</span></template></el-table-column>
        </template>
        <template v-else>
          <el-table-column label="项目金额" width="125" align="right"><template #default="{ row }">{{ row.amount ? money(row.amount, 0) : '—' }}</template></el-table-column>
          <el-table-column label="技术部模拟收入" width="145" align="right"><template #default="{ row }">{{ row.techSimIncome ? money(row.techSimIncome, 0) : '—' }}</template></el-table-column>
          <el-table-column label="内部计算金额" width="135" align="right"><template #default="{ row }"><span class="num-pos">{{ row.internalAmount ? money(row.internalAmount, 0) : '—' }}</span></template></el-table-column>
        </template>
        <el-table-column label="操作" width="70" fixed="right"><template #default><span class="link-btn">详情</span></template></el-table-column>
      </el-table>
      <el-table :data="[totalRow]" style="width:100%;margin-top:-1px">
        <el-table-column label="" min-width="200" fixed="left"><template #default="{ row }"><b>{{ row.name }}</b></template></el-table-column>
        <el-table-column v-for="c in 4" :key="c" :label="''" :width="c === 1 ? 75 : c === 2 ? 105 : c === 3 ? 90 : 90" />
        <template v-if="viewMode === '人天'">
          <el-table-column width="115" align="right"><template #default="{ row }"><span class="num">{{ days(row.techDays, 4) }}</span></template></el-table-column>
          <el-table-column width="115" align="right"><template #default="{ row }"><span class="num">{{ days(row.deptDays, 4) }}</span></template></el-table-column>
          <el-table-column width="100" align="right"><template #default="{ row }"><span class="num-neg">{{ days(row.diffDays, 2) }}</span></template></el-table-column>
          <el-table-column width="110" align="right"><template #default="{ row }"><span class="num-pos">{{ days(row.totalDays, 4) }}</span></template></el-table-column>
        </template>
        <template v-else-if="viewMode === '成本'">
          <el-table-column width="125" align="right"><template #default="{ row }"><span class="num">{{ money(row.hrCost) }}</span></template></el-table-column>
          <el-table-column width="125" align="right"><template #default="{ row }"><span class="num">{{ money(row.nonHrCost) }}</span></template></el-table-column>
          <el-table-column width="130" align="right"><template #default="{ row }"><span class="num-pos">{{ money(row.investedCost) }}</span></template></el-table-column>
        </template>
        <template v-else>
          <el-table-column width="125" align="right"><template #default="{ row }"><span class="num">{{ money(row.amount, 0) }}</span></template></el-table-column>
          <el-table-column width="145" align="right"><template #default="{ row }"><span class="num">{{ money(row.techSimIncome, 0) }}</span></template></el-table-column>
          <el-table-column width="135" align="right"><template #default="{ row }"><span class="num-pos">{{ money(row.internalAmount, 0) }}</span></template></el-table-column>
        </template>
        <el-table-column width="70" fixed="right" />
      </el-table>
      <div style="display:flex;justify-content:flex-end;padding-top:12px">
        <el-pagination v-model:current-page="page" v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50]" layout="prev, pager, next, sizes, total" :total="filtered.length" />
      </div>
    </div>
    <div class="foot-note"><span>🔗 项目成本汇总表2026 · 项目总览 · 可登记人天</span><span>金额以人民币计，空值显示「—」</span></div>
  </div>
</template>

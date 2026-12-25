<script setup>
import { computed, ref } from 'vue'
import KpiCard from '../components/KpiCard.vue'
import DonutChart from '../components/DonutChart.vue'
import ProjectFilter from '../components/ProjectFilter.vue'
import { state, groupProjects } from '../utils/store.js'
import { money, wan, days, pct, sum } from '../utils/format.js'

const f = ref({})
const rankMode = ref('按项目')
const distMode = ref('按类型')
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
const invested = computed(() => sum(filtered.value, 'investedCost'))
const hrCost = computed(() => sum(filtered.value, 'hrCost'))
const totalDays = computed(() => sum(filtered.value, 'totalDays'))
const withAmount = computed(() => filtered.value.filter(p => p.amount > 0).length)
const developing = computed(() => filtered.value.filter(p => p.status === '开发中').length)

const rankData = computed(() => {
  if (rankMode.value === '按类型') {
    const map = {}
    filtered.value.forEach(p => { map[p.type || '未分类'] = (map[p.type || '未分类'] || 0) + p.investedCost })
    return Object.entries(map).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }))
  }
  return [...filtered.value].sort((a, b) => b.investedCost - a.investedCost)
    .slice(0, 8).map(p => ({ name: p.name, value: p.investedCost }))
})
const maxRank = computed(() => Math.max(1, ...rankData.value.map(x => x.value)))
const distItems = computed(() => {
  const map = {}
  filtered.value.forEach(p => {
    const k = distMode.value === '按类型' ? (p.type || '未分类') : (p.status || '未标注')
    map[k] = (map[k] || 0) + 1
  })
  const colors = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ef4444', '#06b6d4']
  return Object.entries(map).sort((a, b) => b[1] - a[1]).map(([name, value], i) => ({
    name, value, color: colors[i % colors.length]
  }))
})
function statusTag(st) {
  if (st === '开发中') return 'tag-blue'
  if (st === '已验收') return 'tag-green'
  if (st === '已取消') return 'tag-gray'
  if (st === '停滞') return 'tag-orange'
  return 'tag-gray'
}
</script>
<template>
  <div>
    <ProjectFilter v-model="f" :owners="owners" />
    <div class="kpi-grid">
      <KpiCard label="项目数量" :value="filtered.length" unit="个" :foot="`开发中 ${developing.value} 个`"
        icon="▣" color="#2563eb" bg="#eaf2ff" :digits="0" />
      <KpiCard label="项目金额" :value="wan(sum(filtered, 'amount'))" unit="万元"
        :foot="`已填金额 ${withAmount} / ${filtered.length} 个`" icon="◎" color="#10b981" bg="#e6f9f2" />
      <KpiCard label="已投入成本" :value="wan(invested)" unit="万元"
        :foot="`人力成本占比 ${pct(invested ? hrCost / invested * 100 : 0, 1)}`" icon="↘" color="#f59e0b" bg="#fff4e0" />
      <KpiCard label="总人天" :value="totalDays" unit="人天" :digits="2"
        :foot="`技术部占比 ${pct(totalDays ? sum(filtered,'techDays') / totalDays * 100 : 0, 1)}`" icon="☰" color="#8b5cf6" bg="#f2ecff" />
    </div>

    <div class="two-col">
      <div class="card">
        <div class="card-header">
          <div class="card-title">项目成本排名 <span class="card-extra">万元</span></div>
          <el-radio-group v-model="rankMode" size="small">
            <el-radio-button value="按项目" label="按项目" />
            <el-radio-button value="按类型" label="按类型" />
          </el-radio-group>
        </div>
        <div class="rank-list">
          <div v-for="(it, i) in rankData" :key="it.name" class="rank-row">
            <span class="rank-idx">{{ i + 1 }}</span>
            <span class="rank-name" :title="it.name">{{ it.name }}</span>
            <span class="rank-track"><span class="rank-bar" :style="{ width: (it.value / maxRank * 100) + '%' }"></span></span>
            <span class="rank-val">{{ wan(it.value) }}</span>
          </div>
          <div v-if="!rankData.length" class="empty-val" style="padding:20px;text-align:center">暂无数据</div>
        </div>
      </div>
      <div class="card">
        <div class="card-header">
          <div class="card-title">项目分布</div>
          <el-radio-group v-model="distMode" size="small">
            <el-radio-button value="按类型" label="按类型" />
            <el-radio-button value="按状态" label="按状态" />
          </el-radio-group>
        </div>
        <div class="chart-row" style="justify-content:center">
          <DonutChart :items="distItems" :size="140" :stroke="26" center-label="项目数量" />
          <div class="legend">
            <div v-for="it in distItems" :key="it.name" class="legend-item">
              <span class="legend-dot" :style="{ background: it.color }"></span>
              <span class="legend-name">{{ it.name }}</span>
              <span class="legend-val">{{ it.value }}</span>
              <span class="legend-pct">{{ pct(filtered.length ? it.value / filtered.length * 100 : 0, 0) }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">项目成本明细 <span class="tag-soft tag-blue">{{ filtered.length }} 条</span></div>
        <span class="card-extra">金额单位 / 元 · 全周期</span>
      </div>
      <el-table :data="filtered" style="width:100%" max-height="520">
        <el-table-column type="index" label="序号" width="60" align="center" fixed="left" />
        <el-table-column prop="name" label="项目名称" min-width="200" fixed="left">
          <template #default="{ row }"><span class="link-btn" @click="state.activePage='project-detail'">{{ row.name }}</span></template>
        </el-table-column>
        <el-table-column prop="year" label="年份" width="75" />
        <el-table-column prop="type" label="项目类型" width="110" />
        <el-table-column prop="owner" label="负责人" width="95" />
        <el-table-column label="状态" width="95"><template #default="{ row }"><span class="tag-soft" :class="statusTag(row.status)">{{ row.status || '—' }}</span></template></el-table-column>
        <el-table-column label="项目金额" width="115" align="right"><template #default="{ row }">{{ row.amount ? money(row.amount, 0) : '—' }}</template></el-table-column>
        <el-table-column label="人力成本" width="115" align="right"><template #default="{ row }">{{ row.hrCost ? money(row.hrCost) : '—' }}</template></el-table-column>
        <el-table-column label="非人力成本" width="115" align="right"><template #default="{ row }">{{ row.nonHrCost ? money(row.nonHrCost) : '—' }}</template></el-table-column>
        <el-table-column label="已投入成本" width="125" align="right"><template #default="{ row }"><span class="num-pos">{{ row.investedCost ? money(row.investedCost) : '—' }}</span></template></el-table-column>
        <el-table-column label="总人天" width="100" align="right"><template #default="{ row }">{{ days(row.totalDays) }}</template></el-table-column>
        <el-table-column label="操作" width="70" fixed="right"><template #default><span class="link-btn">详情</span></template></el-table-column>
      </el-table>
    </div>
    <div class="foot-note"><span>🔗 项目成本汇总表2026 · 项目总览 · 可登记人天</span><span>金额以人民币计，空值显示「—」</span></div>
  </div>
</template>
<style scoped>
.rank-list { display:flex; flex-direction:column; gap:10px; padding:4px 0; }
.rank-row { display:flex; align-items:center; gap:8px; font-size:12px; }
.rank-idx { width:18px; height:18px; border-radius:50%; background:#eaf2ff; color:#2563eb; font-size:10px; font-weight:700; display:flex; align-items:center; justify-content:center; flex:none; }
.rank-name { width:150px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#334155; }
.rank-track { flex:1; height:10px; background:#f1f5f9; border-radius:5px; overflow:hidden; }
.rank-bar { display:block; height:100%; background:linear-gradient(90deg,#3b82f6,#10b981); border-radius:5px; }
.rank-val { width:58px; text-align:right; font-weight:700; color:#334155; }
</style>

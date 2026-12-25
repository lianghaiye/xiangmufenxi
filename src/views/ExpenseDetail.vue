<script setup>
import { computed, ref } from 'vue'
import { state, settlement, groupExpenseRecords, monthlyRows } from '../utils/store.js'
import { money, sum } from '../utils/format.js'

const s = computed(() => settlement.value)
const records = computed(() => groupExpenseRecords.value)
const keyword = ref(state.keyword)
const monthFilter = ref('全部月份')
const catFilter = ref('全部类别')
const statusFilter = ref('全部核对状态')

const filtered = computed(() => records.value.filter(r => {
  const kw = keyword.value.trim().toLowerCase()
  const okKw = !kw || [r.person, r.desc, r.category, state.group].some(x => String(x || '').toLowerCase().includes(kw))
  const okM = monthFilter.value === '全部月份' || r.month === monthFilter.value.slice(0, 2)
  const okC = catFilter.value === '全部类别' || r.category === catFilter.value
  const okS = statusFilter.value === '全部核对状态' || r.checkStatus === statusFilter.value
  return okKw && okM && okC && okS
}))
const aiSplits = computed(() =>
  (state.data?.aiSplits || []).filter(x => x.quarter === state.quarter && x.group === state.group)
)
const aiByProject = computed(() => {
  const map = {}
  aiSplits.value.forEach(x => { map[x.project] = (map[x.project] || 0) + x.amount })
  return Object.entries(map).sort((a, b) => b[1] - a[1])
})
const crossPurchases = computed(() =>
  (state.data?.crossPurchases || []).filter(x => x.quarter === state.quarter && x.group === state.group)
)
function catTag(c) {
  if (c === '人力支出') return 'tag-blue'
  if (c === 'AI支出') return 'tag-green'
  if (c === '跨组支援支出') return 'tag-purple'
  return 'tag-orange'
}
function reset() { keyword.value = ''; monthFilter.value = '全部月份'; catFilter.value = '全部类别'; statusFilter.value = '全部核对状态' }
</script>
<template>
  <div v-if="s">
    <div class="filter-bar">
      <el-input v-model="keyword" placeholder="搜索人员、小组或费用说明" clearable />
      <el-select v-model="monthFilter">
        <el-option v-for="m in ['全部月份','10 月','11 月','12 月']" :key="m" :label="m" :value="m" />
      </el-select>
      <el-select v-model="catFilter">
        <el-option v-for="c in ['全部类别','人力支出','AI支出','跨组支援支出','其它支出']" :key="c" :label="c" :value="c" />
      </el-select>
      <el-select v-model="statusFilter">
        <el-option v-for="c in ['全部核对状态','未核对','核对差异','预提']" :key="c" :label="c" :value="c" />
      </el-select>
      <el-button text @click="reset">↺ 重置</el-button>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">支出明细 <span class="tag-soft tag-blue">{{ filtered.length }} 笔</span></div>
        <span class="card-extra">筛选合计 {{ money(sum(filtered, 'amount')) }} 元</span>
      </div>
      <el-table :data="filtered" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="date" label="日期" width="110" />
        <el-table-column label="支出类别" width="125">
          <template #default="{ row }"><span class="tag-soft" :class="catTag(row.category)">{{ row.category }}</span></template>
        </el-table-column>
        <el-table-column prop="person" label="人员 / 来源" width="145" />
        <el-table-column label="费用说明" min-width="300"><template #default="{ row }"><span class="cell-desc" :title="row.desc">{{ row.desc }}</span></template></el-table-column>
        <el-table-column label="金额（元）" width="120" align="right"><template #default="{ row }"><span class="num">{{ money(row.amount) }}</span></template></el-table-column>
        <el-table-column label="核对状态" width="100">
          <template #default="{ row }">
            <span class="tag-soft" :class="row.checkStatus === '核对差异' ? 'tag-orange' : (row.checkStatus === '预提' ? 'tag-orange' : 'tag-gray')">{{ row.checkStatus }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="70"><template #default><span class="link-btn">核对</span></template></el-table-column>
      </el-table>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">AI 费用拆分 <span class="card-extra">取自各月度的说明行，不重复计入</span></div>
        <span class="card-extra">{{ aiSplits.length }} 笔 · {{ money(sum(aiSplits, 'amount')) }} 元</span>
      </div>
      <el-table :data="aiSplits" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="month" label="记录月份" width="110" />
        <el-table-column prop="project" label="项目" min-width="240" />
        <el-table-column label="月表说明" min-width="320"><template #default="{ row }"><span class="cell-desc" :title="row.note">{{ row.note }}</span></template></el-table-column>
        <el-table-column label="金额（元）" width="120" align="right"><template #default="{ row }"><span class="num">{{ money(row.amount) }}</span></template></el-table-column>
        <el-table-column label="操作" width="90"><template #default><span class="link-btn">核对月表</span></template></el-table-column>
      </el-table>
      <div style="margin-top:10px;font-size:11.5px;color:#64748b">
        按项目合计：<span v-for="(v, k) in aiByProject" :key="k" style="margin-right:14px">{{ k }} <b>{{ money(v) }} 元</b></span>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">跨组支援采购</div>
        <span class="card-extra">合计 {{ crossPurchases.length }} 笔 · {{ money(sum(crossPurchases, 'amount')) }} 元</span>
      </div>
      <el-table :data="crossPurchases" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="month" label="月份" width="105" />
        <el-table-column prop="person" label="人员" width="100" />
        <el-table-column prop="sellerGroup" label="售出组" width="110" />
        <el-table-column label="人天" width="90" align="right"><template #default="{ row }">{{ Number(row.days || 0).toFixed(2) }}</template></el-table-column>
        <el-table-column label="购买单价" width="105" align="right"><template #default="{ row }">{{ money(row.unitPrice, 0) }}</template></el-table-column>
        <el-table-column label="购买金额" width="115" align="right"><template #default="{ row }"><span class="num">{{ money(row.amount) }}</span></template></el-table-column>
        <el-table-column prop="note" label="备注" min-width="240" />
        <el-table-column label="操作" width="70"><template #default><span class="link-btn">核对</span></template></el-table-column>
      </el-table>
      <div class="notice" style="margin:12px 0 0">
        <div><span class="notice-icon">⚠</span>按费用记录核对：人力与 AI 使用月度支出汇总行，点击核对可查看人员金额及费用说明。跨组支援按购买方逐笔列出，涉及多个项目的费用未做分摊。</div>
      </div>
    </div>
    <div class="foot-note"><span>🔗 {{ state.group }} · {{ state.quarter }} · 飞书季度结算</span><span>按照表记录日期归季，未记录的月份显示「—」</span></div>
  </div>
</template>

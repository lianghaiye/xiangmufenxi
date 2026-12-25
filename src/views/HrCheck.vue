<script setup>
import { computed, ref } from 'vue'
import { state, settlement, groupHrSummary, groupHrDetails, monthlyRows } from '../utils/store.js'
import { money, days, sum } from '../utils/format.js'

const s = computed(() => settlement.value)
const summary = computed(() => groupHrSummary.value)
const details = computed(() => groupHrDetails.value)
const monthSel = ref('全部月份')
const filteredDetails = computed(() => monthSel.value === '全部月份'
  ? details.value : details.value.filter(d => d.month === monthSel.value))
const detailTotal = computed(() => sum(summary.value, 'totalCost'))
const diff = computed(() => Math.round((detailTotal.value - (s.value?.hrCost || 0)) * 100) / 100)
const monthChecks = computed(() => monthlyRows.value.filter(r => r.hrCost > 0 || r.hrDiff !== 0).map(r => ({
  month: r.month,
  people: summary.value.filter(p => (r.month === '10' ? p.m10Cost : r.month === '11' ? p.m11Cost : p.m12Cost) > 0).length,
  ledger: r.hrCost,
  peopleCost: r.hrDetailCost,
  diff: r.hrDiff,
  status: Math.abs(r.hrDiff) > 0.01 ? '存在差异' : '已对平'
})))
function tagClass(status) { return status === '已对平' ? 'tag-green' : 'tag-orange' }
</script>
<template>
  <div v-if="s">
    <div class="card">
      <div class="card-header">
        <div class="card-title">人员季度汇总 <span class="card-extra">人天为人员明细，全部按月度费用说明</span></div>
      </div>
      <el-table :data="summary" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="person" label="人员" width="110" />
        <el-table-column label="10 月人天" width="105" align="right"><template #default="{ row }">{{ days(row.m10Days, 4) }}</template></el-table-column>
        <el-table-column label="10 月支出" width="115" align="right"><template #default="{ row }">{{ row.m10Cost ? money(row.m10Cost) : '—' }}</template></el-table-column>
        <el-table-column label="11 月人天" width="105" align="right"><template #default="{ row }">{{ days(row.m11Days, 4) }}</template></el-table-column>
        <el-table-column label="11 月支出" width="115" align="right"><template #default="{ row }">{{ row.m11Cost ? money(row.m11Cost) : '—' }}</template></el-table-column>
        <el-table-column label="12 月人天" width="105" align="right"><template #default="{ row }">{{ days(row.m12Days, 4) }}</template></el-table-column>
        <el-table-column label="12 月支出" width="115" align="right"><template #default="{ row }">{{ row.m12Cost ? money(row.m12Cost) : '—' }}</template></el-table-column>
        <el-table-column label="季度支出（元）" width="130" align="right"><template #default="{ row }"><span class="num">{{ money(row.totalCost) }}</span></template></el-table-column>
      </el-table>
      <el-table :data="[{ person: '合计', m10Days: sum(summary,'m10Days'), m10Cost: sum(summary,'m10Cost'),
        m11Days: sum(summary,'m11Days'), m11Cost: sum(summary,'m11Cost'),
        m12Days: sum(summary,'m12Days'), m12Cost: sum(summary,'m12Cost'), totalCost: detailTotal }]" style="width:100%">
        <el-table-column prop="person" label="" width="110" />
        <el-table-column label="" width="105" align="right"><template #default="{ row }">{{ days(row.m10Days, 4) }}</template></el-table-column>
        <el-table-column label="" width="115" align="right"><template #default="{ row }"><span class="num">{{ money(row.m10Cost) }}</span></template></el-table-column>
        <el-table-column label="" width="105" align="right"><template #default="{ row }">{{ days(row.m11Days, 4) }}</template></el-table-column>
        <el-table-column label="" width="115" align="right"><template #default="{ row }"><span class="num">{{ money(row.m11Cost) }}</span></template></el-table-column>
        <el-table-column label="" width="105" align="right"><template #default="{ row }">{{ days(row.m12Days, 4) }}</template></el-table-column>
        <el-table-column label="" width="115" align="right"><template #default="{ row }"><span class="num">{{ money(row.m12Cost) }}</span></template></el-table-column>
        <el-table-column label="" width="130" align="right"><template #default="{ row }"><span class="num-pos">{{ money(row.totalCost) }}</span></template></el-table-column>
      </el-table>
    </div>

    <div class="notice">
      <div>
        <span class="notice-icon">⚠</span>
        按人员明细核算人力支出 {{ money(detailTotal) }} 元，月度支出表口径 {{ money(s.hrCost) }} 元，差额
        <b>{{ money(diff) }} 元</b>；总支出（月表口径）为 {{ money(s.totalCost) }} 元。仅替换有可比记录的月份，差额进入核对清单。
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">月度人力核对 <span class="card-extra">单位 / 元</span></div>
        <span class="card-extra">差额 = 人员支出合计 − 月表人力支出</span>
      </div>
      <el-table :data="monthChecks" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column label="月份" width="100"><template #default="{ row }">{{ row.month }} 月</template></el-table-column>
        <el-table-column prop="people" label="人员数" width="90" align="center" />
        <el-table-column label="月表人力支出" min-width="140"><template #default="{ row }"><span class="num">{{ money(row.ledger) }}</span></template></el-table-column>
        <el-table-column label="人员支出合计" min-width="140"><template #default="{ row }"><span class="num">{{ money(row.peopleCost) }}</span></template></el-table-column>
        <el-table-column label="差额" width="115"><template #default="{ row }"><span :class="row.diff ? 'num-neg' : 'num-green'">{{ row.diff ? money(row.diff) : '0.00' }}</span></template></el-table-column>
        <el-table-column label="核对结果" width="120"><template #default="{ row }"><span class="tag-soft" :class="tagClass(row.status)">{{ row.status }}</span></template></el-table-column>
        <el-table-column label="操作" width="100"><template #default><span class="link-btn">查看人员</span></template></el-table-column>
      </el-table>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">本季人员明细 <span class="tag-soft tag-blue">{{ filteredDetails.length }} 笔</span></div>
        <el-select v-model="monthSel" size="small" style="width:120px">
          <el-option label="全部月份" value="全部月份" />
          <el-option label="2026-10" value="2026-10" />
          <el-option label="2026-11" value="2026-11" />
          <el-option label="2026-12" value="2026-12" />
        </el-select>
      </div>
      <el-table :data="filteredDetails" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="month" label="月份" width="110" />
        <el-table-column prop="person" label="人员" width="110" />
        <el-table-column label="天数" width="105" align="right"><template #default="{ row }">{{ Number(row.days).toFixed(4) }}</template></el-table-column>
        <el-table-column label="单价（元）" width="110" align="right"><template #default="{ row }">{{ money(row.unitPrice, 0) }}</template></el-table-column>
        <el-table-column label="人员支出" width="120" align="right"><template #default="{ row }"><span class="num">{{ money(row.cost) }}</span></template></el-table-column>
        <el-table-column label="月表说明金额" width="130" align="right"><template #default="{ row }">{{ money(row.monthNoteCost) }}</template></el-table-column>
        <el-table-column label="差额（元）" width="110" align="right"><template #default="{ row }"><span :class="row.diff ? 'num-neg' : 'num-green'">{{ row.diff ? money(row.diff) : '0.00' }}</span></template></el-table-column>
        <el-table-column label="原始记录" width="90"><template #default><span class="link-btn">查看 ↗</span></template></el-table-column>
      </el-table>
      <div class="notice info" style="margin:12px 0 0">
        <div><span class="notice-icon">ⓘ</span>天数未源移核实：本页可见结果按天数 × 人天单价，并与月表说明逐人比对，实际出勤与项目工时仍需查看原始登记。</div>
      </div>
    </div>
    <div class="foot-note"><span>🔗 {{ state.group }} · {{ state.quarter }} · 飞书季度结算</span><span>按照表记录日期归季，未记录的月份显示「—」</span></div>
  </div>
</template>

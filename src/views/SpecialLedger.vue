<script setup>
import { computed } from 'vue'
import KpiCard from '../components/KpiCard.vue'
import { ledger } from '../utils/store.js'
import { money, downloadCsv } from '../utils/format.js'

const d = ledger
const s = d.summary
const monthRows = computed(() => ['10', '11', '12'].map(m => {
  const hr = d.hrMonthly.find(x => x.month === m)
  const ai = d.aiItems.filter(x => x.month === m)
  const hrAmt = hr ? hr.amount : 0
  const aiAmt = ai.reduce((a, b) => a + b.amount, 0)
  return { month: m + ' 月', hr: hrAmt, ai: aiAmt, total: hrAmt + aiAmt }
}))
const personRows = computed(() => {
  const map = {}
  for (const r of d.hrDetails) {
    if (!map[r.person]) map[r.person] = { person: r.person, m10: 0, m11: 0, m12: 0, days: 0, total: 0 }
    map[r.person]['m' + r.month] += r.amount
    map[r.person].days += r.days
    map[r.person].total += r.amount
  }
  return Object.values(map)
})
const amt4 = (v) => Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
const summaryRows = computed(() => [
  { name: '一、专项收入', amount: s.income, note: '红框 4 项，有修正记修正、无修正记原记（已剔除华尊环保 28,200.00）', cls: 'num-pos' },
  { name: '减：本组人力支出', amount: -s.hrCost, note: '10–11 月月表口径；12 月无记录', cls: 'num-neg' },
  { name: '减：本组 AI 支出', amount: -s.aiCost, note: '10/11 月实付 + 12 月预提 1,341.92', cls: 'num-neg' },
  { name: '减：跨组支援支出（17 笔）', amount: -s.purchaseCost, note: '与「支出明细」逐笔一致；购买金额含 5% 上浮', cls: 'num-neg' },
  { name: '二、专项支出合计', amount: -s.expense, note: `精确值 ${amt4(s.expense)}`, cls: '' },
  { name: '三、账本结余', amount: s.balance, note: `精确值 ${amt4(s.balance)}；正数为盈利`, cls: s.balance >= 0 ? 'num-green' : 'num-neg' }
])
function exportCsv() {
  const rows = []
  rows.push(['专项账本', '泵小智', '2026Q4'])
  rows.push([])
  rows.push(['【收入明细】'])
  rows.push(['日期', '类型', '项目', '原记收入', '修正金额', '计入金额', '说明'])
  for (const r of d.incomes) rows.push([r.date, r.type, r.project, r.base, r.adjust, r.amount, r.note])
  rows.push(['合计', '', '', '', '', s.income, ''])
  rows.push([])
  rows.push(['【本组人力支出（按月）】'])
  rows.push(['月份', '人力支出', 'AI支出', '小计'])
  for (const r of monthRows.value) rows.push([r.month, r.hr, r.ai, r.total])
  rows.push([])
  rows.push(['【本组人员人力明细】'])
  rows.push(['月份', '人员', '人天', '单价', '金额'])
  for (const r of d.hrDetails) rows.push([r.month, r.person, r.days, r.unitPrice, r.amount])
  rows.push([])
  rows.push(['【AI 支出明细】'])
  rows.push(['日期', '金额', '说明'])
  for (const r of d.aiItems) rows.push([r.date, r.amount, r.note])
  rows.push([])
  rows.push(['【跨组支援支出（17 笔）】'])
  rows.push(['月份', '人员', '售出组', '人天', '购买单价', '底数收入', '购买金额', '备注'])
  for (const r of d.purchases) rows.push([r.month, r.person, r.sellerGroup, r.days, r.buyUnitPrice, r.base, r.amount, r.note])
  rows.push(['合计', '', '', '', '', '', s.purchaseCost, ''])
  rows.push([])
  rows.push(['【账本汇总】'])
  rows.push(['项目', '金额', '说明'])
  for (const r of summaryRows.value) rows.push([r.name, r.amount, r.note])
  downloadCsv('泵小智_2026Q4_专项账本.csv', ['列1', '列2', '列3', '列4', '列5', '列6', '列7', '列8'], rows)
}
</script>
<template>
  <div>
    <div class="page-head">
      <div>
        <div class="page-title">专项账本 · 泵小智 2026 Q4</div>
        <div class="page-sub">仅计红框项目收入（修正优先）＋ 本组人力与 AI ＋ 支出明细全部 17 笔跨组支援支出，独立于季度结算账</div>
      </div>
      <el-button type="primary" plain size="small" @click="exportCsv">↓ 导出专项账 CSV</el-button>
    </div>

    <div class="kpi-grid">
      <KpiCard label="专项收入（修正优先）" :value="s.income" foot="4 项 · 有修正记修正，无修正记原记"
        icon="▣" color="#10b981" bg="#e6f9f2" />
      <KpiCard label="本组人力 + AI" :value="s.hrCost + s.aiCost" foot="人力 115,200 ＋ AI 2,416.26"
        icon="◉" color="#2563eb" bg="#eaf2ff" />
      <KpiCard label="跨组支援支出" :value="s.purchaseCost" foot="17 笔 · 与支出明细一致"
        icon="⇄" color="#8b5cf6" bg="#f2ecff" />
      <KpiCard label="专项账本结余" :value="s.balance"
        :foot="(s.balance >= 0 ? '盈利' : '亏损') + ' · 精确值 ' + amt4(s.balance)"
        :icon="s.balance >= 0 ? '✓' : '!'" :color="s.balance >= 0 ? '#0d9488' : '#dc2626'"
        :bg="s.balance >= 0 ? '#e6f7f5' : '#fef2f2'" />
    </div>

    <div class="notice info">
      <div>
        <span class="notice-icon">ⓘ</span>
        口径：收入仅取红框 4 项（已剔除华尊环保 28,200.00），<b>计入金额＝有修正金额记修正金额，无修正记原记收入</b>（淄泵 28,200、长一 10,000，不叠加原记）；不含顶立农业/汇新/锦程隆达/乐鹏伟 4 项及对应五五分成。
        支出为本组季度人力＋AI＋<b>「支出明细」全部 17 笔跨组支援支出</b>（精确合计 49,999.6875 元，支出明细页按两位小数显示 49,999.70 元）；不含其它支出 42,300.00（五五分成，含华尊环保 14,100.00）。
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">一、专项收入明细 <span class="tag-soft tag-green">{{ d.incomes.length }} 项</span></div>
        <span class="card-extra">按「有修正记修正、无修正记原记」合计 {{ money(s.income) }} 元</span>
      </div>
      <el-table :data="d.incomes" style="width:100%">
        <el-table-column prop="date" label="日期" width="110" />
        <el-table-column label="类型" width="110">
          <template #default="{ row }"><span class="tag-soft" :class="row.type === '项目收入' ? 'tag-green' : 'tag-purple'">{{ row.type }}</span></template>
        </el-table-column>
        <el-table-column prop="project" label="项目" min-width="200" />
        <el-table-column label="原记收入" width="120" align="right"><template #default="{ row }"><span class="num">{{ money(row.base) }}</span></template></el-table-column>
        <el-table-column label="修正金额" width="120" align="right">
          <template #default="{ row }"><span :class="row.adjust ? 'num-green' : 'empty-val'">{{ row.adjust ? '+' + money(row.adjust) : '—' }}</span></template>
        </el-table-column>
        <el-table-column label="计入金额" width="130" align="right"><template #default="{ row }"><span class="num-pos">{{ money(row.amount) }}</span></template></el-table-column>
        <el-table-column label="说明" min-width="240"><template #default="{ row }"><span class="cell-desc">{{ row.note }}</span></template></el-table-column>
      </el-table>
    </div>

    <div class="two-col">
      <div class="card">
        <div class="card-header">
          <div class="card-title">二、本组支出 · 按月汇总</div>
          <span class="card-extra">单位 / 元</span>
        </div>
        <el-table :data="monthRows" style="width:100%">
          <el-table-column prop="month" label="月份" width="90" />
          <el-table-column label="人力支出" align="right"><template #default="{ row }"><span class="num">{{ money(row.hr) }}</span></template></el-table-column>
          <el-table-column label="AI 支出" align="right"><template #default="{ row }"><span class="num">{{ money(row.ai) }}</span></template></el-table-column>
          <el-table-column label="小计" align="right"><template #default="{ row }"><span class="num-neg">{{ money(row.total) }}</span></template></el-table-column>
        </el-table>
        <div style="margin-top:10px;font-size:11.5px;color:#64748b">
          12 月人力无记录，AI 为预报预提 {{ money(d.aiItems.find(x => x.month === '12')?.amount || 0) }} 元待核。
        </div>
      </div>
      <div class="card">
        <div class="card-header">
          <div class="card-title">三、本组人员人力明细</div>
          <span class="card-extra">月表 {{ money(s.hrCost) }} · 明细 {{ money(s.hrDetailCost) }}</span>
        </div>
        <el-table :data="personRows" style="width:100%">
          <el-table-column prop="person" label="成员" width="100" />
          <el-table-column label="10 月" align="right"><template #default="{ row }"><span class="num">{{ money(row.m10) }}</span></template></el-table-column>
          <el-table-column label="11 月" align="right"><template #default="{ row }"><span class="num">{{ money(row.m11) }}</span></template></el-table-column>
          <el-table-column label="人天" width="80" align="right"><template #default="{ row }">{{ row.days.toFixed(2) }}</template></el-table-column>
          <el-table-column label="合计" align="right"><template #default="{ row }"><span class="num">{{ money(row.total) }}</span></template></el-table-column>
        </el-table>
        <div style="margin-top:10px;font-size:11.5px;color:#ea580c">
          ⚠ 11 月人员明细比月表多 {{ money(s.hrDiff) }} 元；若按明细口径，结余为 {{ money(s.balanceHrDetail) }} 元。
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">四、AI 支出明细 <span class="tag-soft tag-blue">{{ d.aiItems.length }} 笔</span></div>
        <span class="card-extra">合计 {{ money(s.aiCost) }} 元</span>
      </div>
      <el-table :data="d.aiItems" style="width:100%">
        <el-table-column prop="date" label="日期" width="110" />
        <el-table-column label="月份" width="80"><template #default="{ row }">{{ row.month }} 月</template></el-table-column>
        <el-table-column label="金额" width="110" align="right"><template #default="{ row }"><span class="num-neg">{{ money(row.amount) }}</span></template></el-table-column>
        <el-table-column label="说明" min-width="360"><template #default="{ row }"><span class="cell-desc">{{ row.note }}</span></template></el-table-column>
      </el-table>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">五、跨组支援支出明细 <span class="tag-soft tag-purple">{{ d.purchases.length }} 笔</span></div>
        <span class="card-extra">购买金额合计 {{ amt4(s.purchaseCost) }} 元 · 对应底数 {{ amt4(d.purchases.reduce((a, b) => a + b.base, 0)) }} 元</span>
      </div>
      <el-table :data="d.purchases" style="width:100%">
        <el-table-column label="月份" width="80"><template #default="{ row }">{{ row.month }} 月</template></el-table-column>
        <el-table-column prop="person" label="人员" width="90" />
        <el-table-column prop="sellerGroup" label="售出组" width="110" />
        <el-table-column label="人天" width="85" align="right"><template #default="{ row }">{{ row.days.toFixed(4).replace(/0+$/,'').replace(/\.$/,'') }}</template></el-table-column>
        <el-table-column label="购买单价" width="105" align="right"><template #default="{ row }">{{ money(row.buyUnitPrice) }}</template></el-table-column>
        <el-table-column label="底数收入" width="105" align="right"><template #default="{ row }"><span class="num">{{ amt4(row.base) }}</span></template></el-table-column>
        <el-table-column label="购买金额" width="115" align="right"><template #default="{ row }"><span class="num-neg">{{ amt4(row.amount) }}</span></template></el-table-column>
        <el-table-column label="备注" min-width="240"><template #default="{ row }"><span class="cell-desc">{{ row.note }}</span></template></el-table-column>
        <template #append>
          <div style="display:flex;justify-content:flex-end;padding:7px 12px;font-weight:700;background:#f8fbff">
            合计：<span style="margin-left:8px">{{ amt4(s.purchaseCost) }} 元</span>
          </div>
        </template>
      </el-table>
      <div style="margin-top:10px;font-size:11.5px;color:#64748b">
        购买金额 = 底数收入 × 105%；此处 17 笔与「支出明细」页「跨组支援采购」逐笔一致，精确合计 {{ amt4(s.purchaseCost) }} 元（支出明细页按两位小数汇总为 49,999.70 元，差额 0.0125 为四舍五入）。
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">六、专项账本汇总</div>
        <span class="card-extra">单位 / 元</span>
      </div>
      <el-table :data="summaryRows" style="width:100%">
        <el-table-column prop="name" label="项目" min-width="220" />
        <el-table-column label="金额（元）" width="150" align="right">
          <template #default="{ row }"><span :class="row.cls || 'num'">{{ money(row.amount) }}</span></template>
        </el-table-column>
        <el-table-column prop="note" label="说明" min-width="320" />
      </el-table>
    </div>

    <div class="foot-note"><span>🔗 来源：{{ d.meta.source }}</span><span>{{ d.meta.incomeRule }} ｜ {{ d.meta.expenseRule }}</span></div>
  </div>
</template>

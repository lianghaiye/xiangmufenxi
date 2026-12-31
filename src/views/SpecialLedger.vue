<script setup>
import { computed, reactive, ref, watch } from 'vue'
import KpiCard from '../components/KpiCard.vue'
import { ledger, state } from '../utils/store.js'
import { money, downloadCsv } from '../utils/format.js'
import { SYSTEMS, scenario, scenarioIncomes, scenarioIncomeTotals, setSystemOf, resetScenario } from '../utils/scenario.js'

const d = ledger
const s = d.summary
const STORAGE_KEY = 'yunzhi_ledger_cross_adjust_v1'
const rowKey = (r) => `${r.month}|${r.person}|${r.amount}`

function loadAdjust() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch { return {} }
}
const adjustments = reactive(loadAdjust())
watch(adjustments, (v) => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(v)) } catch {}
}, { deep: true })

const NOTES_KEY = 'yunzhi_ledger_notes_v1'
function loadNotes() {
  try {
    const raw = localStorage.getItem(NOTES_KEY)
    return raw ? JSON.parse(raw) : []
  } catch { return [] }
}
const notes = reactive(loadNotes())
const noteText = ref('')
watch(notes, (v) => {
  try { localStorage.setItem(NOTES_KEY, JSON.stringify(v)) } catch {}
}, { deep: true })
function addNote() {
  const text = noteText.value.trim()
  if (!text) return
  notes.unshift({
    id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
    time: new Date().toLocaleString('zh-CN', { hour12: false }),
    text
  })
  noteText.value = ''
}
function removeNote(id) {
  const i = notes.findIndex(n => n.id === id)
  if (i >= 0) notes.splice(i, 1)
}

const amt4 = (v) => Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
const round4 = (v) => Number((Number(v) || 0).toFixed(4))

const purchaseRows = computed(() => d.purchases.map(r => {
  const key = rowKey(r)
  const adj = adjustments[key]
  const raw = Number(adj?.days)
  const days = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), r.days) : r.days
  const amount = round4(days * r.buyUnitPrice)
  return {
    ...r,
    key,
    origDays: r.days,
    origAmount: r.amount,
    origBase: r.base,
    days,
    amount,
    base: round4(amount / 1.05),
    removedDays: round4(r.days - days),
    removedAmount: round4(r.amount - amount),
    reason: adj?.reason || '',
    changed: days !== r.days
  }
}))

const origPurchaseCost = computed(() => round4(d.purchases.reduce((a, b) => a + Number(b.amount), 0)))
const purchaseCost = computed(() => round4(purchaseRows.value.reduce((a, b) => a + b.amount, 0)))
const removedAmount = computed(() => round4(origPurchaseCost.value - purchaseCost.value))
const removedDays = computed(() => round4(purchaseRows.value.reduce((a, b) => a + b.removedDays, 0)))
const adjustedCount = computed(() => purchaseRows.value.filter(r => r.changed).length)
const expense = computed(() => round4(s.hrCost + s.aiCost + purchaseCost.value))
const incTotals = computed(() => scenarioIncomeTotals.value)
const balance = computed(() => round4(incTotals.value.net - expense.value))
const balanceHrDetail = computed(() => round4(incTotals.value.net - (s.hrDetailCost + s.aiCost + purchaseCost.value)))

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

const summaryRows = computed(() => [
  { name: '一、项目收入（毛额）', amount: incTotals.value.gross, note: `泵小智 Q4 全部项目收入 ${d.incomes.length} 笔（含 12/31 补记翊德博；华尊环保、顶立农业按移交前归属记 0）`, cls: 'num-pos' },
  { name: `减：产品分成支出（${incTotals.value.shareCount} 笔）`, amount: -incTotals.value.share,
    note: incTotals.value.shareCount ? '移交后验收项目按原产品组 40% 付 F4.5：汇新/锦程隆达/乐鹏伟各 5,640，长城/翊德博各 11,280；切换系统来源可做假设测算' : '当前无产品分成支出', cls: 'num-neg' },
  ...(incTotals.value.warranty > 0 ? [{ name: `减：质保金预留（${scenario.warrantyRate}%）`, amount: -incTotals.value.warranty, note: '制度第十二条，待审定生效', cls: 'num-neg' }] : []),
  { name: '二、专项净收入', amount: incTotals.value.net, note: `毛额 − 产品分成 − 质保金 = ${amt4(incTotals.value.net)}`, cls: 'num-pos' },
  { name: '减：本组人力支出', amount: -s.hrCost, note: '10–12 月月表口径（12 月为预估，待月度填报替换）', cls: 'num-neg' },
  { name: '减：本组 AI 支出', amount: -s.aiCost, note: `10/11 月实付 + 12 月预提 ${money(d.aiItems.find(x => x.month === '12')?.amount || 0)}`, cls: 'num-neg' },
  { name: `减：跨组支援支出（按计入人天，${d.purchases.length} 笔）`, amount: -purchaseCost.value,
    note: adjustedCount.value
      ? `原 ${amt4(origPurchaseCost.value)} − 剔除 ${amt4(removedAmount.value)}（${adjustedCount.value} 笔 / ${removedDays.value} 人天）＝ 计入 ${amt4(purchaseCost.value)}`
      : '与「支出明细」逐笔一致；购买金额含 5% 上浮', cls: 'num-neg' },
  { name: '三、专项支出合计', amount: -round4(incTotals.value.share + incTotals.value.warranty + expense.value), note: `含分成与质保金，精确值 ${amt4(round4(incTotals.value.share + incTotals.value.warranty + expense.value))}`, cls: '' },
  { name: '四、账本结余', amount: balance.value, note: `精确值 ${amt4(balance.value)}；与「季度结算」泵小智 Q4 利润一致（正数为盈利）`, cls: balance.value >= 0 ? 'num-green' : 'num-neg' }
])

function setDays(row, val) {
  const v = Number(val)
  const days = Number.isFinite(v) ? Math.min(Math.max(v, 0), row.origDays) : row.origDays
  adjustments[row.key] = { days: round4(days), reason: adjustments[row.key]?.reason || '' }
}
function setReason(row, val) {
  adjustments[row.key] = { days: row.days, reason: String(val || '') }
}
function excludeRow(row) {
  adjustments[row.key] = { days: 0, reason: adjustments[row.key]?.reason || '不计入本组' }
}
function restoreRow(row) {
  delete adjustments[row.key]
}
function resetAll() {
  for (const k of Object.keys(adjustments)) delete adjustments[k]
}

function exportCsv() {
  const rows = []
  rows.push(['专项账本', '泵小智', '2026Q4'])
  rows.push([])
  rows.push(['【收入明细（按系统来源）】'])
  rows.push(['日期', '类型', '项目', '系统来源', '原记收入', '修正金额', '毛额', '产品分成', '质保金', '净收入', '说明'])
  for (const r of scenarioIncomes.value) rows.push([r.date, r.type, r.project, r.sysLabel, r.base, r.adjust, r.gross, r.shareCost, r.warrantyCost, r.net, r.note])
  rows.push(['合计', '', '', '', '', '', incTotals.value.gross, incTotals.value.share, incTotals.value.warranty, incTotals.value.net, ''])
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
  rows.push([`【产品分成支出明细（${d.shareCosts.length} 笔，付 F4.5）】`])
  rows.push(['日期', '对应项目', '分成比例', '金额', '说明'])
  for (const r of d.shareCosts) rows.push([r.date, r.project, r.rate * 100 + '%', r.amount, r.note])
  rows.push(['合计', '', '', s.shareCost, ''])
  rows.push([])
  rows.push([`【跨组支援支出（${d.purchases.length} 笔，按计入人天）】`])
  rows.push(['月份', '人员', '售出组', '原人天', '计入人天', '购买单价', '底数收入', '原购买金额', '计入金额', '剔除金额', '调整原因', '备注'])
  for (const r of purchaseRows.value) rows.push([r.month, r.person, r.sellerGroup, r.origDays, r.days, r.buyUnitPrice, r.base, r.origAmount, r.amount, r.removedAmount, r.reason, r.note])
  rows.push(['合计', '', '', '', '', '', '', origPurchaseCost.value, purchaseCost.value, removedAmount.value, `已调整 ${adjustedCount.value} 笔`, ''])
  rows.push([])
  rows.push(['【账本汇总】'])
  rows.push(['项目', '金额', '说明'])
  for (const r of summaryRows.value) rows.push([r.name, r.amount, r.note])
  rows.push([])
  rows.push(['【我的备注】'])
  rows.push(['序号', '记录时间', '备注内容'])
  notes.forEach((n, i) => rows.push([i + 1, n.time, n.text]))
  downloadCsv('泵小智_2026Q4_专项账本.csv', ['列1', '列2', '列3', '列4', '列5', '列6', '列7', '列8', '列9', '列10', '列11', '列12'], rows)
}
</script>
<template>
  <div>
    <div class="page-head">
      <div>
        <div class="page-title">专项账本 · 泵小智 2026 Q4 <span v-if="notes.length" class="tag-soft tag-blue">{{ notes.length }} 条备注</span></div>
        <div class="page-sub">按飞书表全量同步：Q4 全部 {{ d.incomes.length }} 笔项目收入 ＋ 产品分成、本组人力、AI 与 {{ d.purchases.length }} 笔跨组支援支出（可调整计入人天）｜数据同步 2026-12-31 17:18</div>
      </div>
      <div style="display:flex;gap:8px">
        <el-button type="primary" plain size="small" @click="state.activePage = 'breakeven'">→ 保本测算</el-button>
        <el-button type="primary" plain size="small" @click="exportCsv">↓ 导出专项账 CSV</el-button>
      </div>
    </div>

    <div class="kpi-grid">
      <KpiCard label="专项净收入（扣分成后）" :value="incTotals.net"
        :foot="`毛额 ${money(incTotals.gross)} − 分成 ${money(incTotals.share)} − 质保金 ${money(incTotals.warranty)}`"
        icon="▣" color="#10b981" bg="#e6f9f2" />
      <KpiCard label="本组人力 + AI" :value="s.hrCost + s.aiCost"
        :foot="`人力 ${money(s.hrCost)} ＋ AI ${money(s.aiCost)}`"
        icon="◉" color="#2563eb" bg="#eaf2ff" />
      <KpiCard label="产品分成 + 跨组支援（计入）" :value="round4(incTotals.share + purchaseCost)"
        :foot="`分成 ${money(incTotals.share)} ＋ 外援 ${money(purchaseCost)}${adjustedCount ? `（已调 ${adjustedCount} 笔）` : ''}`"
        icon="⇄" color="#8b5cf6" bg="#f2ecff" />
      <KpiCard label="专项账本结余" :value="balance"
        :foot="(balance >= 0 ? '盈利' : '亏损') + ' · 精确值 ' + amt4(balance)"
        :icon="balance >= 0 ? '✓' : '!'" :color="balance >= 0 ? '#0d9488' : '#dc2626'"
        :bg="balance >= 0 ? '#e6f7f5' : '#fef2f2'" />
    </div>

    <div class="adjust-bar">
      <div>
        <span class="notice-icon">◈</span>
        <b>分成口径：</b>默认按 12/31 飞书表实际分成计（{{ d.shareCosts.length }} 笔共 {{ money(s.shareCost) }}，移交后项目付 F4.5 40%）。若要假设测算三套系统，可调整
        <el-input-number v-model="scenario.shareRate" :min="0" :max="100" :step="5" size="small" class="pct-input" />%
        并在「收入明细」逐项切换系统来源。
      </div>
      <div class="adjust-actions">
        <span class="tag-soft tag-orange">外组 {{ incTotals.extCount }} 项 / 分成 {{ money(incTotals.share) }}</span>
        <span class="tag-soft tag-gray">质保金 <el-input-number v-model="scenario.warrantyRate" :min="0" :max="100" :step="1" :precision="1" size="small" class="pct-input" />%</span>
        <el-button size="small" text type="primary" @click="d.incomes.forEach(r => setSystemOf(r.project, 'own1'))">全部自有</el-button>
        <el-button size="small" text type="primary" @click="d.incomes.forEach(r => setSystemOf(r.project, 'ext'))">全部外组</el-button>
        <el-button size="small" text @click="resetScenario">↺ 恢复表内实际分成</el-button>
      </div>
    </div>

    <div class="notice info">
      <div>
        <span class="notice-icon">ⓘ</span>
        口径：按 12/31 飞书表全量同步，收入为泵小智 Q4 全部 {{ d.incomes.length }} 笔项目收入 <b>{{ money(incTotals.gross) }}</b> 元（华尊环保、顶立农业按 11/16 移交前归属记 0；长一表内已置 0 剔除；含 12/31 补记翊德博 28,200）。
        支出为本组 Q4 人力 {{ money(s.hrCost) }}（10–11 月实报＋12 月预估 {{ money(s.hrDiff) }}）＋ AI {{ money(s.aiCost) }} ＋ <b>产品分成 {{ money(s.shareCost) }}</b>（{{ d.shareCosts.length }} 笔，40% 付 F4.5）＋ <b>跨组支援 {{ d.purchases.length }} 笔</b>（原合计 {{ amt4(origPurchaseCost) }} 元，含 5% 上浮）。
        <b>计入人天调整：</b>在第六块「跨组支援支出明细」中可直接调整「计入人天」，按「计入人天 × 购买单价」自动重算；结果保存在本浏览器，可随时恢复。结余与「季度结算」泵小智 Q4 利润一致。
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">一、项目收入明细 <span class="tag-soft tag-green">{{ d.incomes.length }} 笔</span></div>
        <span class="card-extra">毛额 {{ money(incTotals.gross) }} − 分成 {{ money(incTotals.share) }} − 质保金 {{ money(incTotals.warranty) }} ＝ 净收入 {{ money(incTotals.net) }} 元</span>
      </div>
      <el-table :data="scenarioIncomes" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="date" label="日期" width="108" />
        <el-table-column label="类型" width="100">
          <template #default="{ row }"><span class="tag-soft" :class="row.type === '项目收入' ? 'tag-green' : 'tag-purple'">{{ row.type }}</span></template>
        </el-table-column>
        <el-table-column prop="project" label="项目" min-width="180" />
        <el-table-column label="系统来源" width="145">
          <template #default="{ row }">
            <el-select :model-value="row.sysId" size="small" style="width:128px"
              @change="v => setSystemOf(row.project, v)">
              <el-option v-for="sys in SYSTEMS" :key="sys.id" :label="sys.label" :value="sys.id" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="原记收入" width="105" align="right"><template #default="{ row }"><span class="num">{{ money(row.base) }}</span></template></el-table-column>
        <el-table-column label="修正金额" width="105" align="right">
          <template #default="{ row }"><span :class="row.adjust ? 'num-green' : 'empty-val'">{{ row.adjust ? '+' + money(row.adjust) : '—' }}</span></template>
        </el-table-column>
        <el-table-column label="毛额" width="115" align="right"><template #default="{ row }"><span class="num">{{ money(row.gross) }}</span></template></el-table-column>
        <el-table-column label="产品分成" width="105" align="right">
          <template #default="{ row }"><span :class="row.shareCost ? 'num-neg' : 'empty-val'">{{ row.shareCost ? '−' + money(row.shareCost) : '—' }}</span></template>
        </el-table-column>
        <el-table-column label="质保金" width="95" align="right">
          <template #default="{ row }"><span :class="row.warrantyCost ? 'num-neg' : 'empty-val'">{{ row.warrantyCost ? '−' + money(row.warrantyCost) : '—' }}</span></template>
        </el-table-column>
        <el-table-column label="净收入" width="115" align="right"><template #default="{ row }"><span class="num-pos">{{ money(row.net) }}</span></template></el-table-column>
        <el-table-column label="说明" min-width="220"><template #default="{ row }"><span class="cell-desc">{{ row.note }}</span></template></el-table-column>
        <template #append>
          <div class="table-foot-total">
            毛额 {{ money(incTotals.gross) }} ｜ 分成 −{{ money(incTotals.share) }} ｜ 质保金 −{{ money(incTotals.warranty) }} ｜ <b>净收入合计 {{ money(incTotals.net) }} 元</b>
          </div>
        </template>
      </el-table>
    </div>

    <div class="two-col">
      <div class="card">
        <div class="card-header">
          <div class="card-title">二、本组支出 · 按月汇总</div>
          <span class="card-extra">单位 / 元</span>
        </div>
        <el-table :data="monthRows" style="width:100%">
          <el-table-column type="index" label="序号" width="60" align="center" />
          <el-table-column prop="month" label="月份" width="90" />
          <el-table-column label="人力支出" align="right"><template #default="{ row }"><span class="num">{{ money(row.hr) }}</span></template></el-table-column>
          <el-table-column label="AI 支出" align="right"><template #default="{ row }"><span class="num">{{ money(row.ai) }}</span></template></el-table-column>
          <el-table-column label="小计" align="right"><template #default="{ row }"><span class="num-neg">{{ money(row.total) }}</span></template></el-table-column>
        </el-table>
        <div style="margin-top:10px;font-size:11.5px;color:#64748b">
          12 月人力为预估 {{ money((d.hrMonthly.find(x => x.month === '12') || {}).amount || 0) }} 元（按月填报尚未提交，关账时替换）；AI 12 月预提 {{ money(d.aiItems.find(x => x.month === '12')?.amount || 0) }} 元。
        </div>
      </div>
      <div class="card">
        <div class="card-header">
          <div class="card-title">三、本组人员人力明细</div>
          <span class="card-extra">月表 {{ money(s.hrCost) }} · 明细 {{ money(s.hrDetailCost) }}</span>
        </div>
        <el-table :data="personRows" style="width:100%">
          <el-table-column type="index" label="序号" width="60" align="center" />
          <el-table-column prop="person" label="成员" width="100" />
          <el-table-column label="10 月" align="right"><template #default="{ row }"><span class="num">{{ money(row.m10) }}</span></template></el-table-column>
          <el-table-column label="11 月" align="right"><template #default="{ row }"><span class="num">{{ money(row.m11) }}</span></template></el-table-column>
          <el-table-column label="人天" width="80" align="right"><template #default="{ row }">{{ row.days.toFixed(2) }}</template></el-table-column>
          <el-table-column label="合计" align="right"><template #default="{ row }"><span class="num">{{ money(row.total) }}</span></template></el-table-column>
        </el-table>
        <div style="margin-top:10px;font-size:11.5px;color:#ea580c">
          ⚠ 人员明细仅含 10–11 月（{{ money(s.hrDetailCost) }}），12 月预估 {{ money(s.hrDiff) }} 元无人员明细；若剔除 12 月预估人力，结余为 {{ money(balanceHrDetail) }} 元。
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">四、AI 支出明细 <span class="tag-soft tag-blue">{{ d.aiItems.length }} 笔</span></div>
        <span class="card-extra">合计 {{ money(s.aiCost) }} 元</span>
      </div>
      <el-table :data="d.aiItems" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="date" label="日期" width="110" />
        <el-table-column label="月份" width="80"><template #default="{ row }">{{ row.month }} 月</template></el-table-column>
        <el-table-column label="金额" width="110" align="right"><template #default="{ row }"><span class="num-neg">{{ money(row.amount) }}</span></template></el-table-column>
        <el-table-column label="说明" min-width="360"><template #default="{ row }"><span class="cell-desc">{{ row.note }}</span></template></el-table-column>
      </el-table>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">五、产品分成支出明细 <span class="tag-soft tag-orange">{{ d.shareCosts.length }} 笔</span></div>
        <span class="card-extra">合计 {{ money(s.shareCost) }} 元 · 移交后验收项目按 40% 付 F4.5</span>
      </div>
      <el-table :data="d.shareCosts" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="date" label="日期" width="110" />
        <el-table-column prop="project" label="对应项目" width="130" />
        <el-table-column label="分成比例" width="100" align="right"><template #default="{ row }">{{ row.rate * 100 }}%</template></el-table-column>
        <el-table-column label="金额" width="110" align="right"><template #default="{ row }"><span class="num-neg">{{ money(row.amount) }}</span></template></el-table-column>
        <el-table-column label="说明" min-width="360"><template #default="{ row }"><span class="cell-desc">{{ row.note }}</span></template></el-table-column>
        <template #append>
          <div class="table-foot-total">产品分成合计 <b>{{ money(s.shareCost) }} 元</b>（收入明细已按项目扣除，此处仅作明细核对）</div>
        </template>
      </el-table>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">六、跨组支援支出明细 · 计入人天调整 <span class="tag-soft tag-purple">{{ d.purchases.length }} 笔</span></div>
        <div class="card-extra">
          原购买金额 {{ amt4(origPurchaseCost) }} 元
          <template v-if="adjustedCount"> → <b>计入 {{ amt4(purchaseCost) }} 元</b> · 剔除 {{ amt4(removedAmount) }} 元</template>
        </div>
      </div>
      <div class="adjust-bar">
        <div>
          <span class="notice-icon">✎</span>
          直接修改「计入人天」即可剔除不计入本组的人力（0 ≤ 计入人天 ≤ 原人天），计入金额 ＝ 计入人天 × 购买单价，账本汇总实时重算。
        </div>
        <div class="adjust-actions">
          <span v-if="adjustedCount" class="tag-soft tag-orange">已调整 {{ adjustedCount }} 笔 · {{ removedDays }} 人天 · {{ amt4(removedAmount) }} 元</span>
          <el-button v-if="adjustedCount" size="small" text type="primary" @click="resetAll">↺ 恢复全部原人天</el-button>
        </div>
      </div>
      <el-table :data="purchaseRows" style="width:100%" row-key="key">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column label="月份" width="72"><template #default="{ row }">{{ row.month }} 月</template></el-table-column>
        <el-table-column prop="person" label="人员" width="82" />
        <el-table-column prop="sellerGroup" label="售出组" width="105" />
        <el-table-column label="原人天" width="80" align="right">
          <template #default="{ row }"><span :class="row.changed ? 'empty-val' : 'num'">{{ row.origDays }}</span></template>
        </el-table-column>
        <el-table-column label="计入人天" width="118" align="right">
          <template #default="{ row }">
            <el-input-number :model-value="row.days" :min="0" :max="row.origDays" :step="0.125" :precision="4"
              :controls="false" size="small" class="days-input" @change="v => setDays(row, v)" />
          </template>
        </el-table-column>
        <el-table-column label="购买单价" width="95" align="right"><template #default="{ row }">{{ money(row.buyUnitPrice) }}</template></el-table-column>
        <el-table-column label="底数收入" width="95" align="right"><template #default="{ row }"><span class="num">{{ amt4(row.base) }}</span></template></el-table-column>
        <el-table-column label="原购买金额" width="110" align="right">
          <template #default="{ row }"><span :class="row.changed ? 'strike-val' : 'num-neg'">{{ amt4(row.origAmount) }}</span></template>
        </el-table-column>
        <el-table-column label="计入金额" width="110" align="right">
          <template #default="{ row }"><span class="num-neg">{{ amt4(row.amount) }}</span></template>
        </el-table-column>
        <el-table-column label="调整原因" width="140">
          <template #default="{ row }">
            <el-input :model-value="row.reason" size="small" placeholder="如：不计入本组" clearable
              @change="v => setReason(row, v)" />
          </template>
        </el-table-column>
        <el-table-column label="备注" min-width="220"><template #default="{ row }"><span class="cell-desc">{{ row.note }}</span></template></el-table-column>
        <el-table-column label="操作" width="105" fixed="right">
          <template #default="{ row }">
            <span v-if="!row.changed" class="link-btn" @click="excludeRow(row)">全额剔除</span>
            <span v-else class="link-btn" @click="restoreRow(row)">恢复</span>
          </template>
        </el-table-column>
        <template #append>
          <div class="table-foot-total">
            原购买金额合计 {{ amt4(origPurchaseCost) }} 元
            <template v-if="adjustedCount"> ｜ 剔除 {{ amt4(removedAmount) }} 元 ｜ <b>计入合计 {{ amt4(purchaseCost) }} 元</b></template>
            <template v-else> ｜ <b>计入合计 {{ amt4(purchaseCost) }} 元</b></template>
          </div>
        </template>
      </el-table>
      <div style="margin-top:10px;font-size:11.5px;color:#64748b">
        购买金额 = 底数收入 × 105%；此处 {{ d.purchases.length }} 笔与「支出明细」页「跨组支援采购」逐笔一致，精确合计 {{ amt4(origPurchaseCost) }} 元（支出明细页按两位小数汇总为 {{ money(origPurchaseCost) }} 元）。
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">七、专项账本汇总</div>
        <span class="card-extra">单位 / 元</span>
      </div>
      <el-table :data="summaryRows" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="name" label="项目" min-width="260" />
        <el-table-column label="金额（元）" width="150" align="right">
          <template #default="{ row }"><span :class="row.cls || 'num'">{{ money(row.amount) }}</span></template>
        </el-table-column>
        <el-table-column prop="note" label="说明" min-width="340" />
      </el-table>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">八、我的备注 <span class="tag-soft tag-blue">{{ notes.length }} 条</span></div>
        <span class="card-extra">记录核算口径、争议说明等，保存在本浏览器，可随时删除</span>
      </div>
      <div class="note-editor">
        <el-input v-model="noteText" type="textarea" :rows="2" resize="none"
          placeholder="输入备注内容，如：赵佳明 10 月 5 天属 XX 项目、不计入本组…（Ctrl+Enter 添加）"
          @keyup.ctrl.enter="addNote" />
        <el-button type="primary" size="small" @click="addNote">＋ 添加备注</el-button>
      </div>
      <el-table v-if="notes.length" :data="notes" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="time" label="记录时间" width="175" />
        <el-table-column label="备注内容" min-width="420">
          <template #default="{ row }"><span class="note-text">{{ row.text }}</span></template>
        </el-table-column>
        <el-table-column label="操作" width="85">
          <template #default="{ row }"><span class="link-btn" @click="removeNote(row.id)">删除</span></template>
        </el-table-column>
      </el-table>
      <div v-else class="note-empty">暂无备注，在上方输入内容后点击「添加备注」。</div>
    </div>

    <div class="foot-note"><span>🔗 来源：{{ d.meta.source }}</span><span>{{ d.meta.incomeRule }} ｜ {{ d.meta.expenseRule }}</span></div>
  </div>
</template>

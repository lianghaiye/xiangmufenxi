<script setup>
import { computed } from 'vue'
import KpiCard from '../components/KpiCard.vue'
import { state } from '../utils/store.js'
import { money, downloadCsv } from '../utils/format.js'
import { scenario, scenarioIncomeTotals, adjustedPurchaseCost, resetScenario } from '../utils/scenario.js'

const fmt = (v, d = 2) => Number(v || 0).toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d })
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100

const fixedMonthly = computed(() => r2(Number(scenario.hrMonthly) + Number(scenario.aiMonthly)))
const shareRate = computed(() => Number(scenario.shareRate) / 100)
const warrantyRate = computed(() => Number(scenario.warrantyRate) / 100)
const baseIncome = computed(() => Number(scenario.baseIncome))
const ownNet = computed(() => r2(baseIncome.value * (1 - warrantyRate.value)))
const extNet = computed(() => r2(baseIncome.value * (1 - shareRate.value) * (1 - warrantyRate.value)))
const unit = computed(() => extNet.value || 1)
const perOwn = computed(() => ownNet.value / unit.value)
const minUnits = computed(() => Math.ceil(fixedMonthly.value / unit.value))
const balancedNet = computed(() => r2((ownNet.value * 2 + extNet.value) / 3))
const balancedCount = computed(() => Math.ceil(fixedMonthly.value / balancedNet.value))
const inTransit = computed(() => ({
  min: balancedCount.value * Number(scenario.cycleMin),
  max: balancedCount.value * Number(scenario.cycleMax)
}))
const advanceCash = computed(() => ({
  min: r2(fixedMonthly.value * Number(scenario.cycleMin)),
  max: r2(fixedMonthly.value * Number(scenario.cycleMax))
}))
const tierRows = computed(() => scenario.tiers.map(t => ({
  ...t,
  price: r2(t.base * Number(scenario.uplift))
})))

// 实时测算
const gross = computed(() => r2(ownNet.value * Number(scenario.planOwn) + extNet.value * Number(scenario.planExt)))
const budget = computed(() => r2(gross.value - fixedMonthly.value))
const purchase = computed(() => Math.max(0, Number(scenario.planPurchase) || 0))
const overBudget = computed(() => purchase.value > budget.value || budget.value <= 0)
const result = computed(() => r2(budget.value - purchase.value))
const affordable = computed(() => tierRows.value.map(t => ({
  ...t,
  days: budget.value > 0 ? r2(budget.value / t.price) : 0
})))

// 组合速查（按典型 A/B 组合）
const comboRows = computed(() => {
  const combos = []
  for (let a = 0; a <= 4; a++) {
    for (let b = 0; b <= 6; b++) {
      if (a + b === 0) continue
      const rev = r2(ownNet.value * a + extNet.value * b)
      const units = r2(rev / unit.value)
      const left = r2(rev - fixedMonthly.value)
      combos.push({ a, b, rev, units, left, ok: rev >= fixedMonthly.value })
    }
  }
  return combos.filter(c => c.units >= minUnits.value - 1 && c.units <= minUnits.value + 3)
    .sort((x, y) => x.units - y.units || x.a - y.a)
})

// 单项目外援上限
const capRows = computed(() => [
  { sys: '自有系统 A / B（不分成）', net: ownNet.value },
  { sys: `外组系统（分成 ${scenario.shareRate}%）`, net: extNet.value }
].map(r => ({
  ...r,
  caps: tierRows.value.map(t => ({ label: t.label, price: t.price, days: r2(r.net / t.price) }))
})))

// 验收周期与资金垫付
const cycleRows = computed(() => [3, 4].map(m => ({
  months: m,
  projects: balancedCount.value * m,
  own: Math.round(balancedCount.value * m * 2 / 3),
  ext: balancedCount.value * m - Math.round(balancedCount.value * m * 2 / 3),
  cash: r2(fixedMonthly.value * m)
})))

function loadFromLedger() {
  const extCount = scenarioIncomeTotals.value.extCount
  scenario.planOwn = scenarioIncomeTotals.value.ownCount
  scenario.planExt = extCount
  scenario.planPurchase = adjustedPurchaseCost()
}

function exportCsv() {
  const rows = []
  rows.push(['泵小智保本与外援临界测算'])
  rows.push(['月固定成本', fixedMonthly.value, '人工', scenario.hrMonthly, 'AI', scenario.aiMonthly])
  rows.push(['自有项目净收入', ownNet.value, '外组项目净收入', extNet.value, '保本条件', `${Number(perOwn.value.toFixed(2))}A + B >= ${minUnits.value}`])
  rows.push([])
  rows.push(['【实时测算】'])
  rows.push(['自有项目数A', scenario.planOwn, '外组项目数B', scenario.planExt, '净收入', gross.value, '固定成本', fixedMonthly.value, '外援预算上限', budget.value, '已用外援', purchase.value, '盈亏', result.value])
  rows.push([])
  rows.push(['【组合速查】'])
  rows.push(['序号', '自有A', '外组B', '净收入', '折合单位', '扣固定成本后', '是否保本'])
  comboRows.value.forEach((r, i) => rows.push([i + 1, r.a, r.b, r.rev, r.units, r.left, r.ok ? '保本' : '亏']))
  rows.push([])
  rows.push(['【单项目外援上限（人天）】'])
  rows.push(['系统', '项目净收入', ...tierRows.value.map(t => `${t.label}(${t.price})`)])
  capRows.value.forEach(r => rows.push([r.sys, r.net, ...r.caps.map(c => c.days)]))
  rows.push([])
  rows.push(['【验收周期与在途储备】'])
  rows.push(['周期(月)', '在途项目', '自有约', '外组约', '累计垫付'])
  cycleRows.value.forEach(r => rows.push([r.months, r.projects, r.own, r.ext, r.cash]))
  downloadCsv('泵小智_保本与外援临界测算.csv', ['列1', '列2', '列3', '列4', '列5', '列6', '列7', '列8', '列9', '列10', '列11', '列12'], rows)
}
</script>
<template>
  <div>
    <div class="page-head">
      <div>
        <div class="page-title">保本测算 · 外援临界值</div>
        <div class="page-sub">按三套系统口径（两套自有不分成、一套外组五五分成）测算保本线、在途储备与外援采购上限</div>
      </div>
      <div style="display:flex;gap:8px">
        <el-button type="primary" plain size="small" @click="state.activePage = 'special-ledger'">← 专项账本</el-button>
        <el-button type="primary" plain size="small" @click="exportCsv">↓ 导出测算 CSV</el-button>
      </div>
    </div>

    <div class="kpi-grid">
      <KpiCard label="月固定成本（本组人工＋AI）" :value="fixedMonthly"
        :foot="`人工 ${fmt(scenario.hrMonthly)} ＋ AI ${fmt(scenario.aiMonthly)}`"
        icon="◉" color="#2563eb" bg="#eaf2ff" />
      <KpiCard label="自有系统项目净收入" :value="ownNet"
        :foot="`10万 × ${(Number(scenario.baseIncome) / 100000 * 30).toFixed(0)}% 模拟收入，不分成`"
        icon="◆" color="#10b981" bg="#e6f9f2" />
      <KpiCard label="外组系统项目净收入" :value="extNet"
        :foot="`分成 ${scenario.shareRate}% 给对方${scenario.warrantyRate ? ` ＋ 质保金 ${scenario.warrantyRate}%` : ''}`"
        icon="◇" color="#ea580c" bg="#fff3e0" />
      <KpiCard label="保本条件（A自有 / B外组）" :value="`${Number(perOwn.toFixed(2))}A + B ≥ ${minUnits}`" unit=""
        :foot="`均衡 2/3 自有：${balancedCount} 家/月，在途 ${inTransit.min}–${inTransit.max} 家`"
        icon="⚖" color="#7c3aed" bg="#f2ecff" />
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">一、测算参数（可调整，实时联动全页）</div>
        <div class="card-extra"><el-button size="small" text @click="resetScenario">↺ 恢复默认</el-button></div>
      </div>
      <div class="param-grid">
        <label>本组人工月成本
          <el-input-number v-model="scenario.hrMonthly" :min="0" :step="1000" size="small" />
          <span class="param-hint">Q4 月均 63,380（含12月预估）/ 满编 65,250</span>
        </label>
        <label>AI 月成本
          <el-input-number v-model="scenario.aiMonthly" :min="0" :step="100" size="small" />
          <span class="param-hint">12 月升级后 1,341.92</span>
        </label>
        <label>10万项目模拟收入
          <el-input-number v-model="scenario.baseIncome" :min="0" :step="1000" size="small" />
          <span class="param-hint">默认 28,200（基数×30%）</span>
        </label>
        <label>外组系统分成比例 %
          <el-input-number v-model="scenario.shareRate" :min="0" :max="100" :step="5" size="small" />
          <span class="param-hint">五五分成填 50；我方55填 45</span>
        </label>
        <label>质保金预留 %
          <el-input-number v-model="scenario.warrantyRate" :min="0" :max="100" :step="1" :precision="1" size="small" />
          <span class="param-hint">制度第十二条，默认 0</span>
        </label>
        <label>外援上浮倍数
          <el-input-number v-model="scenario.uplift" :min="1" :max="2" :step="0.05" :precision="2" size="small" />
          <span class="param-hint">默认 1.05（×105%）</span>
        </label>
        <label>验收周期（月）
          <div style="display:flex;gap:6px;align-items:center">
            <el-input-number v-model="scenario.cycleMin" :min="1" :max="12" size="small" class="small-num" />
            <span>~</span>
            <el-input-number v-model="scenario.cycleMax" :min="1" :max="12" size="small" class="small-num" />
          </div>
          <span class="param-hint">默认 3–4 个月</span>
        </label>
        <label>外援档位底价（元/人天）
          <div style="display:flex;gap:5px;flex-wrap:wrap">
            <span v-for="(t, i) in scenario.tiers" :key="i" class="tag-soft tag-gray">
              {{ t.label }} <el-input-number v-model="t.base" :min="100" :step="50" :controls="false" size="small" class="tier-input" />
              → {{ fmt(t.base * scenario.uplift, 0) }}
            </span>
          </div>
        </label>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">二、月度排期实时测算 · 外援临界值</div>
        <div class="card-extra"><el-button size="small" text type="primary" @click="loadFromLedger">载入专项账本 Q4 实际结构</el-button></div>
      </div>
      <div class="calc-bar">
        <div class="calc-inputs">
          <label>确认自有项目 A <el-input-number v-model="scenario.planOwn" :min="0" :max="30" size="small" /></label>
          <label>确认外组项目 B <el-input-number v-model="scenario.planExt" :min="0" :max="30" size="small" /></label>
          <label>计划外援支出(元) <el-input-number v-model="scenario.planPurchase" :min="0" :step="1000" size="small" /></label>
        </div>
        <div class="calc-result" :class="overBudget ? 'bad' : 'good'">
          <div class="calc-big">{{ overBudget ? '⚠ 超临界值 / 亏损' : '✓ 可买外援 / 保本' }}</div>
          <div>可买外援上限 <b>{{ fmt(budget) }}</b> 元 ｜ 当前盈亏 <b>{{ result >= 0 ? '+' : '' }}{{ fmt(result) }}</b> 元</div>
        </div>
      </div>
      <el-table :data="[
        { name: '自有项目净收入', val: ownNet * Number(scenario.planOwn), note: `${scenario.planOwn} 项 × ${fmt(ownNet)}` },
        { name: '外组项目净收入', val: extNet * Number(scenario.planExt), note: `${scenario.planExt} 项 × ${fmt(extNet)}（已扣分成${scenario.shareRate}%）` },
        { name: '一、项目净收入合计', val: gross, note: '验收确认月计入' },
        { name: '减：本组固定成本（人工＋AI）', val: -fixedMonthly, note: '每月刚性发生，不随项目数变化' },
        { name: '二、外援预算临界值', val: budget, note: '超过此金额即亏；为负说明连固定成本都没覆盖', cls: 'total-row' },
        { name: '减：计划外援支出', val: -purchase, note: '购买金额 = 底数 × ' + scenario.uplift },
        { name: '三、预计盈亏', val: result, note: overBudget ? '已超外援临界值，需压外援或增加自有项目' : '仍有余量', cls: 'total-row' }
      ]" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="name" label="项目" min-width="260" />
        <el-table-column label="金额（元）" width="150" align="right">
          <template #default="{ row }">
            <span :class="row.cls ? (row.val >= 0 ? 'num-green' : 'num-neg') : (row.val >= 0 ? 'num' : 'num-neg')">{{ fmt(row.val) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="note" label="说明" min-width="340" />
      </el-table>
      <div class="affordable-bar">
        <span>按当前外援预算 <b>{{ fmt(budget) }}</b> 元，可买：</span>
        <span v-for="a in affordable" :key="a.label" class="tag-soft tag-blue">{{ a.label }}（{{ fmt(a.price, 0) }}/人天）{{ a.days }} 人天</span>
        <span v-if="budget <= 0" class="tag-soft tag-red">外援预算为 0，此时购买任何外援都会扩大亏损</span>
      </div>
    </div>

    <div class="two-col">
      <div class="card">
        <div class="card-header">
          <div class="card-title">三、保本组合速查</div>
          <span class="card-extra">保本条件：{{ Number(perOwn.toFixed(2)) }}A + B ≥ {{ minUnits }}</span>
        </div>
        <el-table :data="comboRows" style="width:100%" :row-class-name="({ row }) => row.ok ? 'total-row' : ''">
          <el-table-column type="index" label="序号" width="60" align="center" />
          <el-table-column label="自有 A" width="80" align="center" prop="a" />
          <el-table-column label="外组 B" width="80" align="center" prop="b" />
          <el-table-column label="净收入" align="right"><template #default="{ row }"><span class="num">{{ fmt(row.rev, 0) }}</span></template></el-table-column>
          <el-table-column label="扣固定成本" align="right">
            <template #default="{ row }"><span :class="row.ok ? 'num-green' : 'num-neg'">{{ row.left >= 0 ? '+' : '' }}{{ fmt(row.left, 0) }}</span></template>
          </el-table-column>
          <el-table-column label="结论" width="90" align="center">
            <template #default="{ row }"><span class="tag-soft" :class="row.ok ? 'tag-green' : 'tag-red'">{{ row.ok ? '保本' : '亏' }}</span></template>
          </el-table-column>
        </el-table>
        <div style="margin-top:10px;font-size:11.5px;color:#64748b">
          一个自有项目 ≈ {{ Number(perOwn.toFixed(1)) }} 个外组项目的收入贡献；先排满自有系统项目，外组系统只用来补量。
        </div>
      </div>
      <div class="card">
        <div class="card-header">
          <div class="card-title">四、验收周期与在途储备</div>
          <span class="card-extra">均衡口径 {{ balancedCount }} 家/月</span>
        </div>
        <el-table :data="cycleRows" style="width:100%">
          <el-table-column type="index" label="序号" width="60" align="center" />
          <el-table-column label="周期" width="85"><template #default="{ row }">{{ row.months }} 个月</template></el-table-column>
          <el-table-column label="在途项目" width="95" align="center" prop="projects" />
          <el-table-column label="自有约" width="80" align="center" prop="own" />
          <el-table-column label="外组约" width="80" align="center" prop="ext" />
          <el-table-column label="累计垫付" align="right"><template #default="{ row }"><span class="num-neg">{{ fmt(row.cash, 0) }}</span></template></el-table-column>
        </el-table>
        <div style="margin-top:10px;font-size:11.5px;color:#ea580c">
          ⚠ 验收前只发生成本不确认收入；季末在建成本挂账上限为在途预期收益，超支部分当季认亏。
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">五、单项目外援人天上限（按系统来源 × 外援档位）</div>
        <span class="card-extra">单价已含 ×{{ scenario.uplift }} 上浮；超过即单项目亏</span>
      </div>
      <el-table :data="capRows" style="width:100%">
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="sys" label="项目系统来源" min-width="220" />
        <el-table-column label="项目净收入" width="120" align="right"><template #default="{ row }"><span class="num-pos">{{ fmt(row.net, 0) }}</span></template></el-table-column>
        <el-table-column v-for="t in tierRows" :key="t.label" :label="`${t.label} · ${fmt(t.price, 0)}/天`" align="right" min-width="115">
          <template #default="{ row }"><span class="num">{{ row.caps.find(c => c.label === t.label)?.days }} 人天</span></template>
        </el-table-column>
      </el-table>
      <div style="margin-top:10px;font-size:11.5px;color:#64748b">
        900 档外援（{{ fmt(tierRows[3]?.price, 0) }}/人天）比本组平均人天成本（750）高约 26%；优先用 300/500/600 档补产能，900 档以上只做短期瓶颈调度。
      </div>
    </div>

    <div class="notice info">
      <div>
        <span class="notice-icon">ⓘ</span>
        口径说明：项目按标准中小数转 10 万元/家、模拟收益 28,200（30%）计；自有系统不分成，外组系统按
        <b>{{ scenario.shareRate }}%</b> 付对方。固定成本按本组在编全量人力＋AI 计（默认 Q4 月均 63,379.73，含 12 月预估 ＋ 12 月 AI 1,341.92）。
        外援按标准单价 ×{{ scenario.uplift }} 计，只有 <b>项目净收入 − 固定成本</b> 为正时才有外援预算。参数与专项账本的系统分配共用，保存在本浏览器。
      </div>
    </div>
    <div class="foot-note"><span>🔗 联动：专项账本「系统来源」与「计入人天调整」</span><span>制度依据：小组经营核算制度 第七/十/十二/十四/十六条</span></div>
  </div>
</template>

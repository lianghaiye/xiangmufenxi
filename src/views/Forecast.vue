<script setup>
import { computed } from 'vue'
import KpiCard from '../components/KpiCard.vue'
import { state, ledger } from '../utils/store.js'
import { money, downloadCsv } from '../utils/format.js'
import { scenario } from '../utils/scenario.js'
import {
  forecast, FORECAST_SYSTEMS, TIERS, forecastRows, batchSummaries,
  monthSummaries, forecastTotals, janImpact, janBreakeven, fixedMonthly, adaptRisk,
  rollover, rolloverPlan, ROLL_SYSTEM_MODES, resetRollover,
  resetForecast, addForecastRow, removeForecastRow, setTier, updateForecastRow
} from '../utils/forecast.js'

const fmt = (v, d = 2) => Number(v || 0).toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d })
const rangeText = (min, max) => fmt(min, 0) + ' ~ ' + fmt(max, 0)
const bandText = (v) => v.same ? fmt(v.lo, 0) : rangeText(v.lo, v.hi)
const kpiSum = (rows) => {
  const bothRows = rows.filter(r => r.both)
  const fixedWarranty = rows.filter(r => !r.both).reduce((a, b) => a + (b.warrantyCost || 0), 0)
  return {
    count: rows.length,
    gross: rows.reduce((a, b) => a + b.gross, 0),
    warrantyExt: rows.reduce((a, b) => a + b.warrantyExt, 0),
    warrantyOwn: rows.reduce((a, b) => a + b.warrantyOwn, 0),
    warrantyMin: fixedWarranty + bothRows.reduce((a, b) => a + b.warrantyExt, 0),
    warrantyMax: fixedWarranty + bothRows.reduce((a, b) => a + b.warrantyOwn, 0),
    warrantyChosen: bothRows.length ? null : fixedWarranty,
    hasBoth: bothRows.length > 0,
    netOwn: rows.reduce((a, b) => a + (b.both ? b.netOwn : b.net), 0),
    netExt: rows.reduce((a, b) => a + (b.both ? b.netExt : b.net), 0),
    netMin: rows.reduce((a, b) => a + (b.both ? b.netExt : b.net), 0),
    netMax: rows.reduce((a, b) => a + (b.both ? b.netOwn : b.net), 0),
    undecided: bothRows.length
  }
}

const deferredIds = ['f01', 'f04', 'f05']
const janDeferred = computed(() => kpiSum(forecastRows.value.filter(r => r.batch === 'jan' && deferredIds.includes(r.id))))
const janAdded = computed(() => kpiSum(forecastRows.value.filter(r => r.batch === 'jan' && !deferredIds.includes(r.id))))
const jan = computed(() => batchSummaries.value.find(b => b.id === 'jan'))
const reserve = computed(() => batchSummaries.value.find(b => b.id === 'reserve'))
const counted = computed(() => forecastTotals.value.counted)
const hasBothRow = computed(() => forecastRows.value.some(r => r.both))

const kpiValue = (s) => {
  if (!s || !s.count) return 0
  return s.netChosen === null || s.netChosen === undefined ? rangeText(s.netMin, s.netMax) : s.netChosen
}
const kpiFoot = (s) => {
  if (!s || !s.count) return '暂无项目'
  const warrantyText = s.hasBoth || s.warrantyChosen === null
    ? `扣质保金 ${fmt(s.warrantyMin, 0)}~${fmt(s.warrantyMax, 0)}`
    : `扣质保金 ${fmt(s.warrantyChosen, 0)}`
  return (s.hasBoth ? `自有线 ${fmt(s.netOwn, 0)} ／ 外组线 ${fmt(s.netExt, 0)}` : `计入净额 ${fmt(s.netMin, 0)}`)
    + ` · ${warrantyText}` + (s.undecided ? ` · ${s.undecided} 家双线` : '')
}

function loadToBreakeven(mode) {
  const rows = forecastRows.value.filter(r => r.batch === 'jan')
  if (mode === 'own') {
    scenario.planOwn = rows.length
    scenario.planExt = 0
  } else if (mode === 'ext') {
    scenario.planOwn = 0
    scenario.planExt = rows.length
  } else {
    scenario.planOwn = rows.filter(r => r.settled && r.system !== 'ext').length
    scenario.planExt = rows.filter(r => r.settled && r.system === 'ext').length
  }
  scenario.planPurchase = 0
  state.activePage = 'breakeven'
}

function exportCsv() {
  const rows = []
  rows.push(['泵小智 · 预测收入清单'])
  rows.push(['模拟收益系数(%)', forecast.simRate, '外组分成比例(%)', scenario.shareRate, '质保金预留(%)', forecast.warrantyRate,
    '适配人天单价(元)', forecast.adaptRate, '测算口径', '按每行系统来源测算，仅选双线时输出区间'])
  rows.push([])
  rows.push(['【项目明细】'])
  rows.push(['序号', '批次', '项目全称', '简称', '城市', '预计验收月', '计收阶段', '计收比例',
    '金额档', '合同金额', '模拟收益基数', '系统来源', '毛额', '产品分成',
    '质保金预留', '自有线净收入', '外组线净收入', '计入净收入',
    '预估适配人天', '适配开发成本', '扣适配后净贡献', '亏损预警', '依据/备注'])
  forecastRows.value.forEach(r => rows.push([
    r.seq, r.batchLabel, r.fullName, r.shortName, r.city, r.month || '待定', r.stage,
    (r.stageRate * 100) + '%', r.tier, r.contract, r.base, r.sysLabel, r.gross,
    r.shareCostChosen,
    r.both ? `${fmt(r.warrantyExt, 2)} ~ ${fmt(r.warrantyOwn, 2)}` : fmt(r.warrantyCost, 2),
    r.netOwn, r.netExt,
    r.both ? `${fmt(r.netExt, 2)} ~ ${fmt(r.netOwn, 2)}` : (r.net ?? ''),
    r.adaptDays, r.adaptCost,
    r.both ? `${fmt(r.contribExt, 2)} ~ ${fmt(r.contribOwn, 2)}` : fmt(r.contrib, 2),
    r.warn.text || '—',
    r.note
  ]))
  rows.push([])
  rows.push(['【按批次汇总】'])
  rows.push(['批次', '家数', '毛额', '产品分成', '质保金预留', '自有线净收入', '外组线净收入', '计入净收入',
    '预估适配人天', '适配开发成本', '扣适配后净贡献', '亏损家数', '预警家数'])
  batchSummaries.value.forEach(b => rows.push([
    b.label, b.count, b.gross, b.shareCost,
    b.hasBoth ? `${fmt(b.warrantyMin, 2)} ~ ${fmt(b.warrantyMax, 2)}` : fmt(b.warrantyChosen, 2),
    b.netOwn, b.netExt,
    b.hasBoth ? `${fmt(b.netMin, 2)} ~ ${fmt(b.netMax, 2)}` : fmt(b.netChosen, 2),
    b.adaptDays, b.adaptCost,
    b.hasBoth ? `${fmt(b.contribMin, 2)} ~ ${fmt(b.contribMax, 2)}` : fmt(b.contribChosen, 2),
    b.lossCount, b.warnCount
  ]))
  rows.push([])
  rows.push(['【适配投入后保本判断】'])
  rows.push(['月固定成本', adaptRisk.value.fixed, '扣适配后净贡献',
    adaptRisk.value.hasBoth ? `${fmt(adaptRisk.value.contribMin, 2)} ~ ${fmt(adaptRisk.value.contribMax, 2)}` : fmt(adaptRisk.value.contribMin, 2),
    '盈亏余量', adaptRisk.value.hasBoth ? `${fmt(adaptRisk.value.surplusMin, 2)} ~ ${fmt(adaptRisk.value.surplusMax, 2)}` : fmt(adaptRisk.value.surplusMin, 2)])
  rows.push([])
  rows.push(['【1 月预测叠加 Q4 结余】'])
  rows.push(['当前 Q4 结余', janImpact.value.base, '1月预测后(全自有线)', janImpact.value.own, '1月预测后(全外组线)', janImpact.value.ext])
  downloadCsv('泵小智_预测收入清单.csv', Array.from({ length: 23 }, (_, i) => '列' + (i + 1)), rows)
}

function exportRolloverCsv() {
  const rows = []
  rows.push(['泵小智 · 跨季滚动测算（正利润季末清零，净亏损滚存下季先填平）'])
  rows.push(['7 家系统口径', ROLL_SYSTEM_MODES.find(m => m.id === rollover.systemMode)?.label,
    '预计收入是否并入 Q4', rollover.mergeIntoQ4 ? '是（假设口径）' : '否（按制度第十一条归 2027-01）',
    'Q4 期初待弥补亏损', rollover.q4BeginCarry, '月固定成本', fixedMonthly.value])
  rows.push([])
  rows.push(['季度', '期初待弥补亏损', '本季收入', '固定成本', '适配投入', '填平亏损', '本季经营利润(季末清零)', '期末滚存亏损', '说明'])
  rolloverPlan.value.forEach(q => rows.push([
    q.label, bandText(q.beginCarry), bandText(q.income), bandText(q.fixed),
    bandText(q.adapt), bandText(q.fill), bandText(q.profit), bandText(q.endCarry), q.note
  ]))
  downloadCsv('泵小智_跨季滚动测算.csv', Array.from({ length: 9 }, (_, i) => '列' + (i + 1)), rows)
}
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <div class="page-title">预测收入 · 待验收项目 <span class="tag-soft tag-blue">{{ forecast.rows.length }} 家</span></div>
        <div class="page-sub">12 月已无新确认，可验收 {{ jan?.count || 0 }} 家全部归入 2027-01 下旬按 100% 计收，{{ reserve?.count || 0 }} 家仅列储备；合同金额与系统来源未确认：默认 10 万档、系统「未定」并同时算自有/外组两条线；净收入按制度第十二条预留 {{ forecast.warrantyRate }}% 质保金后计</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <el-button type="primary" plain size="small" @click="state.activePage = 'special-ledger'">← 专项账本</el-button>
        <el-button type="primary" plain size="small" @click="state.activePage = 'breakeven'">保本测算 →</el-button>
        <el-button size="small" @click="addForecastRow">＋ 新增项目</el-button>
        <el-button size="small" @click="resetForecast">↺ 恢复默认</el-button>
        <el-button type="primary" plain size="small" @click="exportCsv">↓ 导出 CSV</el-button>
      </div>
    </div>

    <div class="kpi-grid">
      <KpiCard label="2027-01 下旬可报净收入" :value="kpiValue(jan)"
        :foot="`${jan.count} 家 · ${kpiFoot(jan)}`" :unit="typeof kpiValue(jan) === 'string' ? ' 元' : '元'"
        icon="◷" color="#2563eb" bg="#eaf2ff" />
      <KpiCard label="其中 · 原 12 月顺延" :value="kpiValue(janDeferred)"
        :foot="`${janDeferred.count} 家 · ${kpiFoot(janDeferred)}`" :unit="typeof kpiValue(janDeferred) === 'string' ? ' 元' : '元'"
        icon="▣" color="#10b981" bg="#e6f9f2" />
      <KpiCard label="其中 · 1 月新增" :value="kpiValue(janAdded)"
        :foot="`${janAdded.count} 家 · ${kpiFoot(janAdded)}`" :unit="typeof kpiValue(janAdded) === 'string' ? ' 元' : '元'"
        icon="◆" color="#7c3aed" bg="#f2ecff" />
      <KpiCard label="后续储备项目" :value="reserve.count" unit="家"
        :foot="`未到计收阶段，不计入预测收入；已投入成本按实核算`" icon="◇" color="#ea580c" bg="#fff3e0" />
    </div>

    <div class="adjust-bar">
      <div class="adjust-actions">
        <span>模拟收益系数</span>
        <el-radio-group v-model="forecast.simRate" size="small">
          <el-radio-button :value="28.2">28.2%（表内实际）</el-radio-button>
          <el-radio-button :value="30">30%（制度第十条）</el-radio-button>
        </el-radio-group>
        <el-input-number v-model="forecast.simRate" :min="0" :max="100" :step="0.1" :precision="1" size="small" class="pct-input" />
        <span>质保金预留比例</span>
        <el-input-number v-model="forecast.warrantyRate" :min="0" :max="100" :step="1" :precision="1" size="small" class="pct-input" />
        <span>%</span>
        <span>适配人天单价</span>
        <el-input-number v-model="forecast.adaptRate" :min="0" :max="5000" :step="50" :precision="0" size="small" class="money-input" />
        <span>元/天</span>
        <span class="tag-soft tag-gray">外组分成 {{ scenario.shareRate }}%（联动专项账本）</span>
        <span class="tag-soft tag-gray">系统来源逐行选择，选「双线测算」才出区间</span>
      </div>
    </div>

    <div class="notice info">
      <div>
        <span class="notice-icon">ⓘ</span>
        <b>预测口径：</b>模拟收益基数 = 合同金额 × {{ forecast.simRate }}%（10 万档 → {{ fmt(100000 * forecast.simRate / 100, 0) }}，5 万档 → {{ fmt(50000 * forecast.simRate / 100, 0) }}）；
        中小数转按「结项一次计入」100% 计收，政府/工信验收月份为收益确认月（制度第十一条）。
        <b>系统来源逐行选择：</b>选自有系统 A/B 不分成、选外组系统按 <b>{{ scenario.shareRate }}%</b> 付 F4.5 产品分成（11/16 衡阳项目群移交口径，制度第十条第四款及第十六条），均按所选单一口径测算；<b>只有选「双线测算」</b>才同时列出自有线与外组线区间。
        <b>质保金预留：</b>按结算份额（毛额 − 产品分成）× <b>{{ forecast.warrantyRate }}%</b> 扣减，即自有线净收入 = 毛额 × (1 − {{ forecast.warrantyRate }}%)，外组线净收入 = 毛额 × (1 − {{ scenario.shareRate }}%) × (1 − {{ forecast.warrantyRate }}%)；
        10 万档自有线 {{ fmt(100000 * forecast.simRate / 100 * (1 - forecast.warrantyRate / 100), 0) }} 元、外组线 {{ fmt(100000 * forecast.simRate / 100 * (1 - scenario.shareRate / 100) * (1 - forecast.warrantyRate / 100), 0) }} 元，质保金待运维期满无重大遗留后按承接运维时长转回（制度第十二条）。
        表中「合同金额」「金额档」「系统来源」「预估适配人天」均可逐项修改，结果实时重算并保存在本浏览器。
        <b>适配投入与亏损预警：</b>预估适配开发/数据处理人天 × {{ fmt(forecast.adaptRate, 0) }} 元/天计入适配成本，从净收入中扣除得「扣适配后净贡献」；
        10 万档外组线比自有线少拿 <b>{{ fmt(100000 * forecast.simRate / 100 * scenario.shareRate / 100 * (1 - forecast.warrantyRate / 100), 0) }}</b> 元，适配成本超过该差额时外组系统「不如用自有系统」；扣适配后净贡献小于 0 则触发「单项目亏损」预警。
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">一、预测项目明细 <span class="tag-soft tag-green">{{ forecastRows.length }} 家</span></div>
        <span class="card-extra">毛额 {{ fmt(counted.gross, 0) }} ｜ 计入净收入 {{ counted.netChosen === null ? rangeText(counted.netMin, counted.netMax) : fmt(counted.netChosen, 0) }}（2027-01 可验收 {{ counted.count }} 家）</span>
      </div>
      <el-table :data="forecastRows" style="width:100%" size="small"
        :row-class-name="({ row }) => !row.counted ? 'muted-row' : row.warn.level === 'loss' ? 'row-loss' : ''">
        <el-table-column type="index" label="序号" width="55" align="center" fixed="left" />
        <el-table-column label="批次" width="120" fixed="left">
          <template #default="{ row }">
            <span class="tag-soft" :class="row.batch === 'jan' ? 'tag-blue' : 'tag-gray'">
              {{ row.batch === 'jan' ? '1月下旬' : '后续储备' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="项目" min-width="220" fixed="left">
          <template #default="{ row }">
            <div class="fc-name">{{ row.fullName }}</div>
            <div class="fc-sub">{{ row.shortName }} · {{ row.city }}</div>
          </template>
        </el-table-column>
        <el-table-column label="预计验收月" width="100" align="center">
          <template #default="{ row }"><span :class="row.month ? '' : 'empty-val'">{{ row.month || '待定' }}</span></template>
        </el-table-column>
        <el-table-column label="计收阶段" width="115">
          <template #default="{ row }">
            <span class="cell-desc">{{ row.stage }} {{ row.stageRate ? '100%' : '' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="金额档" width="120">
          <template #default="{ row }">
            <el-select :model-value="row.tier" size="small" @update:model-value="setTier(row, $event)" style="width:108px">
              <el-option v-for="t in TIERS" :key="t.id" :label="t.label" :value="t.id" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="合同金额(元)" width="125" align="right">
          <template #default="{ row }">
            <el-input-number v-if="row.tier === 'custom'" :model-value="row.contract" :min="0" :step="10000"
              :controls="false" size="small" class="money-input"
              @update:model-value="updateForecastRow(row.id, { contract: $event })" />
            <span v-else class="num">{{ fmt(row.contract, 0) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="模拟收益基数" width="115" align="right">
          <template #default="{ row }"><span class="num">{{ fmt(row.base, 0) }}</span></template>
        </el-table-column>
        <el-table-column label="系统来源" width="165">
          <template #default="{ row }">
            <el-select :model-value="row.system" size="small" style="width:150px"
              @update:model-value="updateForecastRow(row.id, { system: $event })">
              <el-option v-for="s in FORECAST_SYSTEMS" :key="s.id" :label="s.label" :value="s.id" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="毛额" width="105" align="right">
          <template #default="{ row }"><span :class="row.gross ? 'num-pos' : 'empty-val'">{{ fmt(row.gross, 0) }}</span></template>
        </el-table-column>
        <el-table-column label="产品分成" width="115" align="right">
          <template #default="{ row }">
            <span v-if="!row.gross || !row.shareCostChosen" class="empty-val">0</span>
            <span v-else class="num-neg">−{{ fmt(row.shareCostChosen, 0) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="质保金预留" width="145" align="right">
          <template #default="{ row }">
            <span v-if="!row.gross" class="empty-val">—</span>
            <span v-else-if="row.both" class="num-neg">−{{ fmt(row.warrantyExt, 0) }} ~ −{{ fmt(row.warrantyOwn, 0) }}</span>
            <span v-else class="num-neg">−{{ fmt(row.warrantyCost, 0) }}</span>
          </template>
        </el-table-column>
        <el-table-column v-if="hasBothRow" label="自有线净收入(已扣)" width="125" align="right">
          <template #default="{ row }"><span :class="row.netOwn ? 'num-green' : 'empty-val'">{{ fmt(row.netOwn, 0) }}</span></template>
        </el-table-column>
        <el-table-column v-if="hasBothRow" label="外组线净收入(已扣)" width="125" align="right">
          <template #default="{ row }"><span :class="row.netExt ? 'num' : 'empty-val'">{{ fmt(row.netExt, 0) }}</span></template>
        </el-table-column>
        <el-table-column label="计入净收入" width="150" align="right">
          <template #default="{ row }">
            <span v-if="!row.both" class="num-green">{{ fmt(row.net ?? 0, 0) }}</span>
            <span v-else class="fc-range">{{ fmt(row.netExt, 0) }} ~ {{ fmt(row.netOwn, 0) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="预估适配人天" width="120" align="right">
          <template #default="{ row }">
            <el-input-number :model-value="row.adaptDays" :min="0" :max="999" :step="0.5" :precision="1"
              :controls="false" size="small" class="day-input"
              @update:model-value="updateForecastRow(row.id, { adaptDays: $event || 0 })" />
          </template>
        </el-table-column>
        <el-table-column label="适配开发成本" width="115" align="right">
          <template #default="{ row }">
            <span :class="row.adaptCost ? 'num-neg' : 'empty-val'">{{ row.adaptCost ? '−' + fmt(row.adaptCost, 0) : '0' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="扣适配后净贡献" width="145" align="right">
          <template #default="{ row }">
            <span v-if="!row.gross" class="empty-val">—</span>
            <span v-else-if="row.both" :class="row.contribExt < 0 ? 'num-neg' : 'fc-range'">
              {{ fmt(row.contribExt, 0) }} ~ {{ fmt(row.contribOwn, 0) }}
            </span>
            <span v-else :class="row.contrib < 0 ? 'num-neg' : 'num-green'">{{ fmt(row.contrib, 0) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="亏损预警" width="135" align="center">
          <template #default="{ row }">
            <span v-if="row.warn.level !== 'none'" class="tag-soft" :class="row.warn.level === 'loss' ? 'tag-red' : row.warn.level === 'warn' ? 'tag-orange' : 'tag-green'">
              {{ row.warn.text }}
            </span>
            <span v-else class="empty-val">—</span>
          </template>
        </el-table-column>
        <el-table-column label="依据 / 备注" min-width="220">
          <template #default="{ row }">
            <span class="cell-desc" :title="row.note">{{ row.note }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="70" align="center" fixed="right">
          <template #default="{ row }">
            <el-button text type="danger" size="small" @click="removeForecastRow(row.id)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="table-foot-total">
        <span>1 月可验收 {{ counted.count }} 家合计：毛额 <b>{{ fmt(counted.gross, 0) }}</b> ｜ 质保金预留 <b>{{ counted.hasBoth ? `−${fmt(counted.warrantyMin, 0)} ~ −${fmt(counted.warrantyMax, 0)}` : `−${fmt(counted.warrantyChosen, 0)}` }}</b> ｜ 计入净收入 <b>{{ counted.netChosen === null ? rangeText(counted.netMin, counted.netMax) : fmt(counted.netChosen, 0) }}</b> ｜ 预估适配 <b>{{ fmt(counted.adaptDays, 1) }} 人天 / −{{ fmt(counted.adaptCost, 0) }}</b> ｜ 扣适配后净贡献 <b :class="counted.contribMin < 0 ? 'num-neg' : ''">{{ counted.hasBoth ? rangeText(counted.contribMin, counted.contribMax) : fmt(counted.contribChosen, 0) }}</b> <b v-if="counted.lossCount || counted.warnCount" class="tag-soft tag-red" style="margin-left:6px">{{ counted.lossCount }} 家亏损 / {{ counted.warnCount }} 家预警</b></span>
        <span>储备 {{ reserve.count }} 家不计收入</span>
      </div>
    </div>

    <div class="two-col">
      <div class="card">
        <div class="card-header">
          <div class="card-title">二、按验收月汇总</div>
          <span class="card-extra">区间 = 双线项目外组线 ~ 自有线</span>
        </div>
        <el-table :data="monthSummaries" style="width:100%">
          <el-table-column type="index" label="序号" width="55" align="center" />
          <el-table-column prop="month" label="预计确认月" width="110" />
          <el-table-column label="家数" width="65" align="center" prop="count" />
          <el-table-column label="毛额" align="right"><template #default="{ row }"><span class="num">{{ fmt(row.gross, 0) }}</span></template></el-table-column>
          <el-table-column label="质保金预留" align="right"><template #default="{ row }"><span class="num-neg">{{ row.hasBoth ? `−${fmt(row.warrantyMin, 0)}~−${fmt(row.warrantyMax, 0)}` : `−${fmt(row.warrantyChosen, 0)}` }}</span></template></el-table-column>
          <el-table-column v-if="hasBothRow" label="自有线净额" align="right"><template #default="{ row }"><span class="num-green">{{ fmt(row.netOwn, 0) }}</span></template></el-table-column>
          <el-table-column v-if="hasBothRow" label="外组线净额" align="right"><template #default="{ row }"><span class="num">{{ fmt(row.netExt, 0) }}</span></template></el-table-column>
          <el-table-column :label="hasBothRow ? '净收入区间' : '计入净收入'" align="right"><template #default="{ row }"><span class="num-pos">{{ row.hasBoth ? `${fmt(row.netMin, 0)}~${fmt(row.netMax, 0)}` : fmt(row.netChosen, 0) }}</span></template></el-table-column>
          <el-table-column label="适配成本" align="right"><template #default="{ row }"><span :class="row.adaptCost ? 'num-neg' : 'empty-val'">{{ row.adaptCost ? '−' + fmt(row.adaptCost, 0) : '0' }}</span></template></el-table-column>
          <el-table-column label="扣适配后净贡献" align="right"><template #default="{ row }"><span :class="row.contribMin < 0 ? 'num-neg' : 'num-green'">{{ row.hasBoth ? `${fmt(row.contribMin, 0)}~${fmt(row.contribMax, 0)}` : fmt(row.contribChosen, 0) }}</span></template></el-table-column>
        </el-table>
        <div style="margin-top:10px;font-size:11.5px;color:#64748b">
          仅已到验收/计收阶段的项目计收入；「后续储备」按制度第七条计入「在途预期收益」单列展示，不进入当期收入。
        </div>
      </div>
      <div class="card">
        <div class="card-header">
          <div class="card-title">三、1 月预测对账本与保本线的影响</div>
          <span class="card-extra">月固定成本 {{ fmt(fixedMonthly, 0) }}</span>
        </div>
        <el-table :data="[
          { name: '当前 Q4 专项账本结余', val: janImpact.base, note: '12/31 同步口径，含 12 月预估人力 70,875；1 月收入按制度第十一条计入 2027-01，不进 Q4' },
          { name: `＋ 2027-01 ${janImpact.count} 家（全自有线）`, val: janImpact.own - janImpact.base,
            note: `${janImpact.count} 家 × ${fmt(100000 * forecast.simRate / 100 * (1 - forecast.warrantyRate / 100), 0)}（不付分成，已扣 ${forecast.warrantyRate}% 质保金）` },
          { name: '1 月确认后累计结余（全自有线）', val: janImpact.own, note: janImpact.own >= 0 ? '可转正' : '仍为亏损', cls: 'total-row' },
          { name: `＋ 2027-01 ${janImpact.count} 家（全外组线）`, val: janImpact.ext - janImpact.base,
            note: `${janImpact.count} 家 × ${fmt(100000 * forecast.simRate / 100 * (1 - scenario.shareRate / 100) * (1 - forecast.warrantyRate / 100), 0)}（已扣 ${scenario.shareRate}% 分成与 ${forecast.warrantyRate}% 质保金）` },
          { name: '1 月确认后累计结余（全外组线）', val: janImpact.ext, note: janImpact.ext >= 0 ? '可转正' : '仍为亏损', cls: 'total-row' }
        ]" style="width:100%">
          <el-table-column type="index" label="序号" width="55" align="center" />
          <el-table-column prop="name" label="项目" min-width="200" />
          <el-table-column label="金额（元）" width="120" align="right">
            <template #default="{ row }"><span :class="row.val >= 0 ? 'num-green' : 'num-neg'">{{ row.val >= 0 ? '+' : '' }}{{ fmt(row.val, 0) }}</span></template>
          </el-table-column>
          <el-table-column prop="note" label="说明" min-width="200" />
        </el-table>
        <div class="calc-bar" style="margin-top:10px">
          <div class="calc-result" :class="janBreakeven.ownSurplus >= 0 ? 'good' : 'bad'">
            <div class="calc-big">1 月保本判断（未扣适配）：全自有 {{ janBreakeven.ownSurplus >= 0 ? '达标' : '差 ' + fmt(-janBreakeven.ownSurplus, 0) }} ｜ 全外组 {{ janBreakeven.extSurplus >= 0 ? '达标' : '差 ' + fmt(-janBreakeven.extSurplus, 0) }}</div>
            <div>保本单位数 {{ janBreakeven.minUnits }}；{{ janBreakeven.count }} 家全自有净额 {{ fmt(janBreakeven.ownNet, 0) }}，全外组净额 {{ fmt(janBreakeven.extNet, 0) }}</div>
          </div>
        </div>
        <div class="calc-bar" style="margin-top:8px;border-color:#f6d5d5;background:#fff8f8"
          :class="adaptRisk.surplusMin < 0 ? 'risk-bad' : 'risk-ok'">
          <div class="calc-result" :class="adaptRisk.surplusMin < 0 ? 'bad' : 'good'">
            <div class="calc-big">扣适配后保本判断：{{ adaptRisk.hasBoth ? `${fmt(adaptRisk.surplusMin, 0)} ~ ${fmt(adaptRisk.surplusMax, 0)}` : fmt(adaptRisk.surplusMin, 0) }} 元（{{ adaptRisk.surplusMin >= 0 ? '达标' : '整组亏损' }}）
              <span v-if="adaptRisk.lossCount || adaptRisk.warnCount" class="tag-soft tag-red" style="margin-left:6px">{{ adaptRisk.lossCount }} 家亏损 · {{ adaptRisk.warnCount }} 家预警</span>
            </div>
            <div>已填适配 {{ fmt(adaptRisk.adaptDays, 1) }} 人天 / −{{ fmt(adaptRisk.adaptCost, 0) }} 元，扣适配后净贡献 {{ adaptRisk.hasBoth ? `${fmt(adaptRisk.contribMin, 0)} ~ ${fmt(adaptRisk.contribMax, 0)}` : fmt(adaptRisk.contribMin, 0) }}，月固定成本 {{ fmt(adaptRisk.fixed, 0) }}</div>
            <div>全组可容适配上限：{{ adaptRisk.hasBoth ? `${fmt(adaptRisk.allowDaysMin, 1)} ~ ${fmt(adaptRisk.allowDaysMax, 1)}` : fmt(adaptRisk.allowDaysMin, 1) }} 人天（@{{ fmt(forecast.adaptRate, 0) }} 元/天，已填 {{ fmt(adaptRisk.adaptDays, 1) }} 人天）｜ 外组线相对自有线合计少拿 {{ fmt(adaptRisk.extGap, 0) }} 元</div>
          </div>
        </div>
        <div class="adjust-actions" style="margin-top:8px;flex-wrap:wrap">
          <span style="font-size:11.5px;color:#64748b">带入保本测算：</span>
          <el-button size="small" text type="primary" @click="loadToBreakeven('own')">1 月全按自有</el-button>
          <el-button size="small" text type="primary" @click="loadToBreakeven('ext')">1 月全按外组</el-button>
          <el-button size="small" text @click="loadToBreakeven('settled')">仅已定系统</el-button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">四、跨季滚动测算 <span class="tag-soft tag-purple">Q4 → Q1 → Q2</span></div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <span class="card-extra">正利润季末清零 ｜ 净亏损滚存下季先填平 ｜ Q4 期初待弥补按 0 起算</span>
          <el-button size="small" @click="exportRolloverCsv">↓ 导出 CSV</el-button>
          <el-button size="small" text @click="resetRollover">↺ 恢复默认</el-button>
        </div>
      </div>
      <div class="adjust-bar">
        <div class="adjust-actions">
          <span>7 家系统口径</span>
          <el-radio-group v-model="rollover.systemMode" size="small">
            <el-radio-button v-for="m in ROLL_SYSTEM_MODES" :key="m.id" :value="m.id">{{ m.label }}</el-radio-button>
          </el-radio-group>
          <el-switch v-model="rollover.mergeIntoQ4" size="small" active-text="并入 Q4" inactive-text="归 Q1" />
          <span>Q4 期初待弥补</span>
          <el-input-number v-model="rollover.q4BeginCarry" :min="0" :step="10000" :controls="false" size="small" class="money-input" />
        </div>
      </div>
      <div class="adjust-bar" style="margin-top:-6px">
        <div class="adjust-actions">
          <span>Q1 其他收入</span>
          <el-input-number v-model="rollover.q1ExtraIncome" :min="0" :step="10000" :controls="false" size="small" class="money-input" />
          <span>Q1 月数</span>
          <el-input-number v-model="rollover.q1Months" :min="0" :max="12" :step="1" size="small" class="small-num" />
          <span>Q1 其他适配</span>
          <el-input-number v-model="rollover.q1AdaptExtra" :min="0" :step="10000" :controls="false" size="small" class="money-input" />
          <span>Q2 预计收入</span>
          <el-input-number v-model="rollover.q2Income" :min="0" :step="10000" :controls="false" size="small" class="money-input" />
          <span>Q2 月数</span>
          <el-input-number v-model="rollover.q2Months" :min="0" :max="12" :step="1" size="small" class="small-num" />
          <span>Q2 适配投入</span>
          <el-input-number v-model="rollover.q2AdaptCost" :min="0" :step="10000" :controls="false" size="small" class="money-input" />
        </div>
      </div>
      <el-table :data="rolloverPlan" style="width:100%" size="small">
        <el-table-column type="index" label="序号" width="55" align="center" />
        <el-table-column prop="label" label="季度" width="95" />
        <el-table-column label="期初待弥补亏损" align="right">
          <template #default="{ row }"><span :class="row.beginCarry.lo ? 'num-neg' : 'empty-val'">{{ bandText(row.beginCarry) }}</span></template>
        </el-table-column>
        <el-table-column label="本季收入" align="right">
          <template #default="{ row }"><span :class="!row.income.lo && !row.income.hi ? 'empty-val' : row.income.lo < 0 ? 'num-neg' : 'num-pos'">{{ bandText(row.income) }}</span></template>
        </el-table-column>
        <el-table-column label="固定成本" align="right">
          <template #default="{ row }"><span :class="row.fixed.lo ? 'num-neg' : 'empty-val'">{{ bandText(row.fixed) }}</span></template>
        </el-table-column>
        <el-table-column label="适配投入" align="right">
          <template #default="{ row }"><span :class="row.adapt.lo ? 'num-neg' : 'empty-val'">{{ bandText(row.adapt) }}</span></template>
        </el-table-column>
        <el-table-column label="填平亏损" align="right">
          <template #default="{ row }"><span :class="row.fill.lo ? 'num-neg' : 'empty-val'">{{ bandText(row.fill) }}</span></template>
        </el-table-column>
        <el-table-column label="本季经营利润(季末清零)" min-width="155" align="right">
          <template #default="{ row }"><span :class="row.profit.lo ? 'num-green' : 'empty-val'">{{ bandText(row.profit) }}</span></template>
        </el-table-column>
        <el-table-column label="期末滚存亏损" align="right">
          <template #default="{ row }"><span :class="row.endCarry.lo ? 'num-neg' : 'empty-val'">{{ bandText(row.endCarry) }}</span></template>
        </el-table-column>
        <el-table-column prop="note" label="口径说明" min-width="220">
          <template #default="{ row }"><span class="cell-desc" :title="row.note">{{ row.note }}</span></template>
        </el-table-column>
      </el-table>
      <div class="notice info" style="margin-top:10px">
        <div>
          <span class="notice-icon">ⓘ</span>
          <b>滚动规则：</b>本季净额 = 本季收入 − 固定成本 − 适配投入；先扣「期初待弥补亏损」，<b>有剩余记为本季经营利润、季末清零</b>（不带入下季），<b>不足则差额全额滚存为下季期初待弥补亏损</b>。
          制度第二十四／细则第二十五条：Q3 摸底基线不滚亏，Q4 期初待弥补按 0 起算，自 Q4 起净亏严格滚入下季。
          当前路径：<b>{{ rollover.mergeIntoQ4 ? '假设把 7 家并入 Q4（Q4 转正后季末清零，Q1 不再有这 7 家收入）' : '按制度 7 家收入归 2027-01（Q4 亏损滚入 Q1 先填平）' }}</b>；
          Q4 期末滚存 <b>{{ bandText(rolloverPlan[0].endCarry) }}</b>，滚入 Q1 待弥补 <b>{{ bandText(rolloverPlan[1].beginCarry) }}</b>。
          上方逐行「系统来源／质保金／预估适配人天」改动会实时联动本表；月固定成本 {{ fmt(fixedMonthly, 0) }} 随专项账本、保本测算参数同步。
        </div>
      </div>
    </div>

    <div class="notice info">
      <div>
        <span class="notice-icon">ⓘ</span>
        <b>制度依据：</b>第十条中小数转研发收益按模拟收益基数计（表内实际 28.2%，制度正文 30%）；第十条第四款区域中小数转交接，交接月起新验收企业按跨组产品分成切分，未另定分成参考原产品组 40%、接手维护组 60%（与第十六条默认产品分成 40% 一致）；
        第十一条政府验收月份作为收益确认月，反虚报与冲回；计收阶段规则：中小数转预验收通过 50%、政府工信验收 50%，小项目结项一次计入 100%。
        <b>质保金依据：</b>第十二条自审定生效月起对新确认交付项目预留对应结算份额 10%，运维期满且无未了结重大遗留后按实际承接运维时长占比转回；本页默认按 10% 扣除做保守预测，制度仍待审定，上方比例可自由设定 0–100%，设为 0% 可对比不预留情形。
        <b>风险提示：</b>合同额、系统来源、验收月份均为预测假设，实际确认以销售合同、政府验收月份与账本登记为准；专项账本与保本测算按现行口径质保金默认 0%（分成比例三页联动，质保金本页独立可调）。
      </div>
    </div>
    <div class="foot-note"><span>🔗 联动：分成比例与专项账本、保本测算共用；质保金本页默认按制度第十二条预留 {{ forecast.warrantyRate }}%</span><span>数据源：项目总览 15 家项目核对（2026-12-31 可验收批次全归 2027-01）</span></div>
  </div>
</template>

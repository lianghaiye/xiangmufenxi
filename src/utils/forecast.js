import { reactive, computed, watch } from 'vue'
import raw from '../data/forecast.json'
import { scenario, SYSTEMS } from './scenario.js'
import { ledger } from './store.js'

const STORAGE_KEY = 'yunzhi_forecast_v5'
const LEGACY_KEYS = ['yunzhi_forecast_v4', 'yunzhi_forecast_v3', 'yunzhi_forecast_v2', 'yunzhi_forecast_v1']
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100

export const FORECAST_SYSTEMS = [
  { id: 'undecided', label: '双线测算（未定）', short: '双线', color: 'tag-gray' },
  ...SYSTEMS
]

export const TIERS = [
  { id: '10万', label: '10万档', contract: 100000 },
  { id: '5万', label: '5万档', contract: 50000 },
  { id: 'custom', label: '自定义合同额', contract: 0 }
]

const defaults = () => ({
  simRate: 28.2,        // 模拟收益基数 / 合同金额（%）：表内实际 28.2，制度第十条 30
  warrantyRate: 10,     // 质保金预留比例（%）：制度第十二条，预测默认按 10% 扣减
  adaptRate: 900,       // 适配开发人天单价（元/人天）：默认按本组高单价 900 保守测算
  rows: JSON.parse(JSON.stringify(raw.projects.map(r => ({ ...r, adaptDays: 0 }))))
})

function pickParams(saved, d) {
  return {
    simRate: Number.isFinite(Number(saved.simRate)) ? Number(saved.simRate) : d.simRate,
    warrantyRate: Number.isFinite(Number(saved.warrantyRate)) ? Number(saved.warrantyRate) : d.warrantyRate,
    adaptRate: Number.isFinite(Number(saved.adaptRate)) ? Number(saved.adaptRate) : d.adaptRate
  }
}

function load() {
  const d = defaults()
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (saved) {
      return { ...d, ...pickParams(saved, d),
        rows: Array.isArray(saved.rows) && saved.rows.length
          ? saved.rows.map(r => ({ adaptDays: 0, ...r })) : d.rows }
    }
    // 从旧版本迁移：保留参数、自定义合同额/档位/适配人天；系统来源以 12/31 截图确认的最新 forecast.json 为准
    let legacy = null
    for (const key of LEGACY_KEYS) {
      try { legacy = JSON.parse(localStorage.getItem(key) || 'null') } catch { legacy = null }
      if (legacy) break
    }
    if (legacy) {
      const oldRows = Array.isArray(legacy.rows) ? legacy.rows : []
      const template = new Map(d.rows.map(r => [r.id, r]))
      const oldById = new Map(oldRows.map(r => [r.id, r]))
      const rows = d.rows.map(r => {
        const o = oldById.get(r.id)
        if (!o) return r
        const t = template.get(r.id)
        return {
          ...r,
          tier: o.tier && o.tier !== t.tier ? o.tier : r.tier,
          contract: o.contract !== undefined && Number(o.contract) !== Number(t.contract) ? o.contract : r.contract,
          system: o.system && o.system !== 'undecided' ? o.system : r.system,
          adaptDays: Number(o.adaptDays) || 0
        }
      })
      const extra = oldRows.filter(o => !template.has(o.id)).map(o => ({ adaptDays: 0, ...o }))
      return { ...d, ...pickParams(legacy, d), rows: rows.concat(extra) }
    }
  } catch {}
  return d
}

export const forecast = reactive(load())
watch(forecast, (v) => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(v)) } catch {}
}, { deep: true })

export function resetForecast() {
  const d = defaults()
  forecast.simRate = d.simRate
  forecast.warrantyRate = d.warrantyRate
  forecast.adaptRate = d.adaptRate
  forecast.rows = d.rows
}

export function addForecastRow() {
  const id = 'f' + Date.now().toString(36)
  forecast.rows.push({
    id, batch: 'reserve', fullName: '新增预测项目', shortName: '新增项目', city: '衡阳',
    recordId: '', tier: '10万', contract: 100000, system: 'undecided', adaptDays: 0,
    note: '手工新增，待确认合同额与系统来源'
  })
  return id
}

export function removeForecastRow(id) {
  const i = forecast.rows.findIndex(r => r.id === id)
  if (i >= 0) forecast.rows.splice(i, 1)
}

/** 写回原始行：forecastRows 返回的是计算后的副本，直接改副本不会触发重算 */
export function updateForecastRow(id, patch) {
  const row = forecast.rows.find(r => r.id === id)
  if (row) Object.assign(row, patch)
}

export function setTier(row, tier) {
  const t = TIERS.find(x => x.id === tier)
  updateForecastRow(row.id, t && t.contract ? { tier, contract: t.contract } : { tier })
}

const batchOf = (id) => raw.batches.find(b => b.id === id) || raw.batches[raw.batches.length - 1]

/** 适配开发风险判定：gap = 外组线比自有线少拿的分成与质保金差额 */
function warnOf(row, netOwn, netExt, adaptCost, gap) {
  if (!row.counted || !row.gross || !adaptCost) return { level: 'none', text: '' }
  if (row.both) {
    if (netOwn - adaptCost < 0) return { level: 'loss', text: '两线均亏损' }
    if (netExt - adaptCost < 0) return { level: 'warn', text: '外组线亏损' }
    if (adaptCost > gap) return { level: 'warn', text: '外组适配超临界' }
    return { level: 'ok', text: '安全' }
  }
  const net = row.system === 'ext' ? netExt : netOwn
  if (net - adaptCost < 0) return { level: 'loss', text: '单项目亏损' }
  if (row.system === 'ext' && adaptCost > gap) return { level: 'warn', text: '不如用自有系统' }
  return { level: 'ok', text: '安全' }
}

export const forecastRows = computed(() => {
  const rate = Number(forecast.simRate) / 100
  const share = Number(scenario.shareRate) / 100
  const warranty = Number(forecast.warrantyRate) / 100
  const adaptRate = Number(forecast.adaptRate) || 0
  const batchOrder = Object.fromEntries(raw.batches.map((b, i) => [b.id, i]))
  // 按批次定义顺序排列（可验收在前，后续储备在后），同批次保持原有录入顺序
  const ordered = forecast.rows
    .map((row, idx) => ({ row, idx }))
    .sort((a, b) => (batchOrder[a.row.batch] ?? 99) - (batchOrder[b.row.batch] ?? 99) || a.idx - b.idx)
  return ordered.map(({ row }, idx) => {
    const b = batchOf(row.batch)
    const contract = Math.max(0, Number(row.contract) || 0)
    const base = r2(contract * rate)
    const gross = r2(base * Number(b.stageRate))
    // 两条线始终按同一口径计算：外组线先扣产品分成，再按结算份额预留质保金
    const shareCost = r2(gross * share)
    const afterShareExt = r2(gross - shareCost)
    const warrantyOwn = r2(gross * warranty)
    const warrantyExt = r2(afterShareExt * warranty)
    const netOwn = r2(gross - warrantyOwn)
    const netExt = r2(afterShareExt - warrantyExt)
    const both = row.system === 'undecided'
    const isExt = row.system === 'ext'
    const settled = !both
    // 选定系统后按该系统单一口径测算；只有「双线测算」才输出区间
    const net = both ? null : (isExt ? netExt : netOwn)
    const warrantyCost = both ? null : (isExt ? warrantyExt : warrantyOwn)
    const shareCostChosen = both || isExt ? shareCost : 0
    const adaptDays = Math.max(0, Number(row.adaptDays) || 0)
    const adaptCost = r2(adaptDays * adaptRate)
    const gap = r2(netOwn - netExt)
    const contrib = both ? null : r2(net - adaptCost)
    const contribOwn = r2(netOwn - adaptCost)
    const contribExt = r2(netExt - adaptCost)
    return {
      ...row, seq: idx + 1, batchLabel: b.label, month: b.month, stage: b.stage,
      stageRate: Number(b.stageRate), counted: b.counted, contract, base, gross,
      shareCost, shareCostChosen, afterShareExt, warrantyOwn, warrantyExt, warrantyCost,
      netOwn, netExt, net, settled, both,
      netMin: netExt, netMax: netOwn,
      adaptDays, adaptCost, gap, contrib, contribOwn, contribExt,
      warn: warnOf({ counted: b.counted, gross, system: row.system, both }, netOwn, netExt, adaptCost, gap),
      sysLabel: (FORECAST_SYSTEMS.find(s => s.id === row.system) || FORECAST_SYSTEMS[0]).short,
      sysColor: (FORECAST_SYSTEMS.find(s => s.id === row.system) || FORECAST_SYSTEMS[0]).color
    }
  })
})

function sumRows(rows) {
  const count = rows.length
  const gross = r2(rows.reduce((a, b) => a + b.gross, 0))
  const hasBoth = rows.some(r => r.both)
  const shareCost = r2(rows.reduce((a, b) => a + b.shareCostChosen, 0))
  const warrantyOwn = r2(rows.reduce((a, b) => a + b.warrantyOwn, 0))
  const warrantyExt = r2(rows.reduce((a, b) => a + b.warrantyExt, 0))
  const fixedWarranty = r2(rows.filter(r => !r.both).reduce((a, b) => a + (b.warrantyCost || 0), 0))
  const bothRows = rows.filter(r => r.both)
  const warrantyChosen = hasBoth ? null : fixedWarranty
  const warrantyMin = hasBoth
    ? r2(fixedWarranty + bothRows.reduce((a, b) => a + b.warrantyExt, 0)) : fixedWarranty
  const warrantyMax = hasBoth
    ? r2(fixedWarranty + bothRows.reduce((a, b) => a + b.warrantyOwn, 0)) : fixedWarranty
  const netOwn = r2(rows.reduce((a, b) => a + (b.both ? b.netOwn : b.net), 0))
  const netExt = r2(rows.reduce((a, b) => a + (b.both ? b.netExt : b.net), 0))
  const netChosen = hasBoth ? null : netOwn
  const netMin = Math.min(netOwn, netExt)
  const netMax = Math.max(netOwn, netExt)
  const adaptDays = r2(rows.reduce((a, b) => a + b.adaptDays, 0))
  const adaptCost = r2(rows.reduce((a, b) => a + b.adaptCost, 0))
  return { count, gross, shareCost, warrantyOwn, warrantyExt, warrantyCost: warrantyChosen,
    warrantyChosen, warrantyMin, warrantyMax, hasBoth, undecided: bothRows.length,
    netOwn, netExt, netChosen, netMin, netMax,
    adaptDays, adaptCost, contribMin: r2(netMin - adaptCost), contribMax: r2(netMax - adaptCost),
    contribChosen: hasBoth ? null : r2(netChosen - adaptCost),
    lossCount: rows.filter(r => r.warn.level === 'loss').length,
    warnCount: rows.filter(r => r.warn.level === 'warn').length }
}

export const batchSummaries = computed(() => raw.batches.map(b => ({
  ...b, ...sumRows(forecastRows.value.filter(r => r.batch === b.id))
})))

export const monthSummaries = computed(() => {
  const rows = forecastRows.value
  const months = ['2027-01']
  const out = months.map(m => ({ month: m, ...sumRows(rows.filter(r => r.month === m)) }))
  out.push({ month: '待定（储备）', ...sumRows(rows.filter(r => !r.counted)) })
  return out
})

export const forecastTotals = computed(() => {
  const counted = forecastRows.value.filter(r => r.counted)
  const reserve = forecastRows.value.filter(r => !r.counted)
  return {
    counted: sumRows(counted),
    reserve: sumRows(reserve),
    all: sumRows(forecastRows.value)
  }
})

/** 2027-01 预测收入叠加到 Q4 专项账本结余后的累计测算（1 月收入按制度第十一条计入 2027-01，不进 Q4） */
export const janImpact = computed(() => {
  const jan = batchSummaries.value.find(b => b.id === 'jan') || { count: 0, netOwn: 0, netExt: 0, netMin: 0, netMax: 0 }
  const base = Number(ledger.summary.balance) || 0
  return {
    base,
    count: jan.count,
    own: r2(base + jan.netOwn),
    ext: r2(base + jan.netExt),
    min: r2(base + jan.netMin),
    max: r2(base + jan.netMax)
  }
})

export const fixedMonthly = computed(() => r2(Number(scenario.hrMonthly) + Number(scenario.aiMonthly)))

/** 适配投入后的整组亏损预警（仅 2027-01 可验收批次） */
export const adaptRisk = computed(() => {
  const t = forecastTotals.value.counted
  const fixed = fixedMonthly.value
  const rate = Number(forecast.adaptRate) || 0
  return {
    count: t.count, hasBoth: t.hasBoth, adaptDays: t.adaptDays, adaptCost: t.adaptCost,
    netMin: t.netMin, netMax: t.netMax, contribMin: t.contribMin, contribMax: t.contribMax,
    fixed, surplusMin: r2(t.contribMin - fixed), surplusMax: r2(t.contribMax - fixed),
    lossCount: t.lossCount, warnCount: t.warnCount,
    allowDaysMin: rate ? r2((t.netMin - fixed) / rate) : 0,
    allowDaysMax: rate ? r2((t.netMax - fixed) / rate) : 0,
    // 差距口径：实际选外组或双线的可验收行，相对自有线少拿的净额
    extGap: r2(forecastRows.value.filter(r => r.counted && (r.both || r.system === 'ext')).reduce((a, b) => a + b.gap, 0))
  }
})

/** 2027-01 预测是否满足保本条件（自有 A + 外组 B >= 保本单位） */
export const janBreakeven = computed(() => {
  const rows = forecastRows.value.filter(r => r.batch === 'jan')
  const ownNet = r2(rows.reduce((a, b) => a + b.netOwn, 0))
  const extNet = r2(rows.reduce((a, b) => a + b.netExt, 0))
  const own = rows.filter(r => r.settled && r.system !== 'ext').length
  const ext = rows.filter(r => r.settled && r.system === 'ext').length
  const undecided = rows.filter(r => !r.settled).length
  const unit = r2(Number(scenario.baseIncome) * (1 - Number(scenario.shareRate) / 100) * (1 - Number(forecast.warrantyRate) / 100)) || 1
  const minUnits = Math.ceil(fixedMonthly.value / unit)
  return { count: rows.length, ownCount: own, extCount: ext, undecided, ownNet, extNet, minUnits,
    ownSurplus: r2(ownNet - fixedMonthly.value), extSurplus: r2(extNet - fixedMonthly.value) }
})

/* ============ 跨季滚动测算：正利润季末清零，净亏损滚存下季先填平 ============ */
const ROLL_KEY = 'yunzhi_rollover_v1'
const rollDefaults = () => ({
  q4BeginCarry: 0,      // Q4 期初待弥补亏损：Q3 摸底基线不滚亏，制度第二十四条按 0 起算
  systemMode: 'band',   // band 按行所选/双线区间｜own 全自有｜ext 全外组
  mergeIntoQ4: false,   // 是否假设把 7 家预计收入提前并入 Q4
  q1ExtraIncome: 0,     // Q1 其他预计收入
  q1Months: 3,          // Q1 固定成本月数
  q1AdaptExtra: 0,      // Q1 其他适配投入
  q2Income: 0,          // Q2 预计收入
  q2Months: 3,          // Q2 固定成本月数
  q2AdaptCost: 0        // Q2 适配投入
})

function loadRoll() {
  try {
    const s = JSON.parse(localStorage.getItem(ROLL_KEY) || 'null')
    if (s) return { ...rollDefaults(), ...s }
  } catch {}
  return rollDefaults()
}

export const rollover = reactive(loadRoll())
watch(rollover, (v) => {
  try { localStorage.setItem(ROLL_KEY, JSON.stringify(v)) } catch {}
}, { deep: true })

export function resetRollover() {
  Object.assign(rollover, rollDefaults())
}

export const ROLL_SYSTEM_MODES = [
  { id: 'band', label: '按行所选（双线出区间）' },
  { id: 'own', label: '7 家全自有线' },
  { id: 'ext', label: '7 家全外组线' }
]

/** 按制度规则逐季滚动：本季净额先填平期初待弥补亏损，余数为正即本季经营利润（季末清零），为负全额滚存 */
export const rolloverPlan = computed(() => {
  const t = forecastTotals.value.counted
  const monthFixed = fixedMonthly.value
  const incomeLo = rollover.systemMode === 'own' ? t.netOwn : t.netMin
  const incomeHi = rollover.systemMode === 'ext' ? t.netExt : t.netMax
  const adapt = t.adaptCost
  const merge = !!rollover.mergeIntoQ4
  const q4Base = Number(ledger.summary.balance) || 0
  const extra1 = Math.max(0, Number(rollover.q1ExtraIncome) || 0)
  const extraAdapt1 = Math.max(0, Number(rollover.q1AdaptExtra) || 0)
  const q1Months = Math.max(0, Number(rollover.q1Months) || 0)
  const q2Months = Math.max(0, Number(rollover.q2Months) || 0)
  const q2Income = Math.max(0, Number(rollover.q2Income) || 0)
  const q2Adapt = Math.max(0, Number(rollover.q2AdaptCost) || 0)
  const specs = [
    { key: 'q4', label: '2026 Q4',
      incomeLo: r2(q4Base + (merge ? incomeLo : 0)), incomeHi: r2(q4Base + (merge ? incomeHi : 0)),
      fixed: 0, adapt: merge ? adapt : 0,
      note: merge ? '专项账本结余 ＋ 7 家预计收入（假设提前并入，适配投入同步计入）'
        : '专项账本结余（已含全季人力／AI／分成／跨组支援）' },
    { key: 'q1', label: '2027 Q1',
      incomeLo: r2((merge ? 0 : incomeLo) + extra1), incomeHi: r2((merge ? 0 : incomeHi) + extra1),
      fixed: r2(monthFixed * q1Months), adapt: r2((merge ? 0 : adapt) + extraAdapt1),
      note: merge ? '7 家收入已并入 Q4，本季仅列其他预计收入'
        : `7 家预计收入${rollover.systemMode === 'band' ? '（双线出区间）' : ''} ＋ 其他收入` },
    { key: 'q2', label: '2027 Q2',
      incomeLo: q2Income, incomeHi: q2Income,
      fixed: r2(monthFixed * q2Months), adapt: q2Adapt,
      note: '待验收储备／新增项目收入，可逐项填入' }
  ]
  let carryLo = Math.max(0, Number(rollover.q4BeginCarry) || 0)
  let carryHi = carryLo
  const step = (income, fixed, adaptCost, carry) => {
    const net = r2(income - fixed - adaptCost)
    const after = r2(net - carry)
    return { net, fill: r2(Math.min(carry, Math.max(0, net))),
      profit: r2(Math.max(0, after)), endCarry: r2(Math.max(0, -after)) }
  }
  const b = (lo, hi) => ({ lo: r2(lo), hi: r2(hi), same: Math.abs(lo - hi) < 0.005 })
  const quarters = specs.map(s => {
    const prevLo = carryLo, prevHi = carryHi
    const lo = step(s.incomeLo, s.fixed, s.adapt, prevLo)
    const hi = step(s.incomeHi, s.fixed, s.adapt, prevHi)
    carryLo = lo.endCarry
    carryHi = hi.endCarry
    return {
      key: s.key, label: s.label, note: s.note,
      beginCarry: b(prevLo, prevHi),
      income: b(s.incomeLo, s.incomeHi),
      fixed: { lo: s.fixed, hi: s.fixed, same: true },
      adapt: { lo: s.adapt, hi: s.adapt, same: true },
      fill: b(lo.fill, hi.fill),
      profit: b(lo.profit, hi.profit),
      endCarry: b(lo.endCarry, hi.endCarry)
    }
  })
  return quarters
})

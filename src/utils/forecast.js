import { reactive, computed, watch } from 'vue'
import raw from '../data/forecast.json'
import { scenario, SYSTEMS } from './scenario.js'
import { ledger } from './store.js'

const STORAGE_KEY = 'yunzhi_forecast_v3'
const LEGACY_KEYS = ['yunzhi_forecast_v2', 'yunzhi_forecast_v1']
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100

export const FORECAST_SYSTEMS = [
  { id: 'undecided', label: '未定（双线测算）', short: '未定', color: 'tag-gray' },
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
  undecidedAs: 'both',  // 未定系统的计入口径：both 区间 / own 自有线 / ext 外组线
  rows: JSON.parse(JSON.stringify(raw.projects))
})

function pickParams(saved, d) {
  return {
    simRate: Number.isFinite(Number(saved.simRate)) ? Number(saved.simRate) : d.simRate,
    warrantyRate: Number.isFinite(Number(saved.warrantyRate)) ? Number(saved.warrantyRate) : d.warrantyRate,
    undecidedAs: ['both', 'own', 'ext'].includes(saved.undecidedAs) ? saved.undecidedAs : d.undecidedAs
  }
}

function load() {
  const d = defaults()
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (saved) {
      return { ...d, ...pickParams(saved, d),
        rows: Array.isArray(saved.rows) && saved.rows.length ? saved.rows : d.rows }
    }
    // 从旧版本迁移：保留质保金/模拟系数等参数及用户对旧项目的自定义合同额、档位、系统来源，
    // 项目清单与批次以最新 forecast.json 为准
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
          system: o.system && o.system !== t.system ? o.system : r.system
        }
      })
      const extra = oldRows.filter(o => !template.has(o.id))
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
  forecast.undecidedAs = d.undecidedAs
  forecast.rows = d.rows
}

export function addForecastRow() {
  const id = 'f' + Date.now().toString(36)
  forecast.rows.push({
    id, batch: 'reserve', fullName: '新增预测项目', shortName: '新增项目', city: '衡阳',
    recordId: '', tier: '10万', contract: 100000, system: 'undecided', note: '手工新增，待确认合同额与系统来源'
  })
  return id
}

export function removeForecastRow(id) {
  const i = forecast.rows.findIndex(r => r.id === id)
  if (i >= 0) forecast.rows.splice(i, 1)
}

export function setTier(row, tier) {
  row.tier = tier
  const t = TIERS.find(x => x.id === tier)
  if (t && t.contract) row.contract = t.contract
}

const batchOf = (id) => raw.batches.find(b => b.id === id) || raw.batches[raw.batches.length - 1]

export const forecastRows = computed(() => {
  const rate = Number(forecast.simRate) / 100
  const share = Number(scenario.shareRate) / 100
  const warranty = Number(forecast.warrantyRate) / 100
  return forecast.rows.map((row, idx) => {
    const b = batchOf(row.batch)
    const contract = Math.max(0, Number(row.contract) || 0)
    const base = r2(contract * rate)
    const gross = r2(base * Number(b.stageRate))
    const shareCost = row.system === 'ext' ? r2(gross * share) : 0
    const afterShareExt = r2(gross - shareCost)
    const warrantyOwn = r2(gross * warranty)
    const warrantyExt = r2(afterShareExt * warranty)
    const netOwn = r2(gross - warrantyOwn)
    const netExt = r2(afterShareExt - warrantyExt)
    const settled = row.system !== 'undecided'
    const net = settled ? (row.system === 'ext' ? netExt : netOwn)
      : forecast.undecidedAs === 'own' ? netOwn
      : forecast.undecidedAs === 'ext' ? netExt : null
    const warrantyCost = settled ? (row.system === 'ext' ? warrantyExt : warrantyOwn)
      : forecast.undecidedAs === 'ext' ? warrantyExt : warrantyOwn
    return {
      ...row, seq: idx + 1, batchLabel: b.label, month: b.month, stage: b.stage,
      stageRate: Number(b.stageRate), counted: b.counted, contract, base, gross,
      shareCost, afterShareExt, warrantyOwn, warrantyExt, warrantyCost,
      netOwn, netExt, net, settled,
      netMin: settled ? Math.min(netOwn, netExt) : netExt,
      netMax: settled ? Math.max(netOwn, netExt) : netOwn,
      sysLabel: (FORECAST_SYSTEMS.find(s => s.id === row.system) || FORECAST_SYSTEMS[0]).short,
      sysColor: (FORECAST_SYSTEMS.find(s => s.id === row.system) || FORECAST_SYSTEMS[0]).color
    }
  })
})

function sumRows(rows) {
  const count = rows.length
  const gross = r2(rows.reduce((a, b) => a + b.gross, 0))
  const shareRate = Number(scenario.shareRate) / 100
  const shareCost = r2(rows.reduce((a, b) => a + (b.settled ? b.shareCost : r2(b.gross * shareRate)), 0))
  const warrantyOwn = r2(rows.reduce((a, b) => a + b.warrantyOwn, 0))
  const warrantyExt = r2(rows.reduce((a, b) => a + b.warrantyExt, 0))
  const warrantyCost = rows.every(r => r.settled)
    ? r2(rows.reduce((a, b) => a + b.warrantyCost, 0))
    : (forecast.undecidedAs === 'ext' ? warrantyExt : warrantyOwn)
  const netOwn = r2(rows.reduce((a, b) => a + b.netOwn, 0))
  const netExt = r2(rows.reduce((a, b) => a + b.netExt, 0))
  const netChosen = rows.every(r => r.settled)
    ? r2(rows.reduce((a, b) => a + b.net, 0))
    : (forecast.undecidedAs === 'own' ? netOwn : forecast.undecidedAs === 'ext' ? netExt : null)
  return { count, gross, shareCost, warrantyOwn, warrantyExt, warrantyCost,
    netOwn, netExt, netChosen,
    netMin: Math.min(netOwn, netExt), netMax: Math.max(netOwn, netExt) }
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

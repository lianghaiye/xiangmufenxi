import { reactive, computed, watch } from 'vue'
import { ledger } from './store.js'

const STORAGE_KEY = 'yunzhi_ledger_system_scenario_v2'

export const SYSTEMS = [
  { id: 'own1', label: '自有系统 A', short: '自有A', color: 'tag-green' },
  { id: 'own2', label: '自有系统 B', short: '自有B', color: 'tag-blue' },
  { id: 'ext', label: '外组系统（需分成）', short: '外组', color: 'tag-orange' }
]

const defaults = () => ({
  shareRate: 40,          // 使用外组系统时付给对方的比例(%)，与 12/31 表内核对口径一致
  warrantyRate: 0,        // 质保金预留比例(%)，制度第十二条待审定
  incomeMap: {},          // 项目 -> 系统ID；为空则按表内实际分成计，仅显式切换后走模拟口径
  hrMonthly: 63379.73,    // 本组人工月成本：2026Q4 月均（10–11 实报 + 12 月预估）
  aiMonthly: 1341.92,     // AI 月成本：12月升级后水平
  baseIncome: 28200,      // 10万标准中小数转项目技术部模拟收入
  cycleMin: 3,
  cycleMax: 4,
  uplift: 1.05,           // 跨组支援默认上浮
  tiers: [
    { label: '300档', base: 300 },
    { label: '500档', base: 500 },
    { label: '600档', base: 600 },
    { label: '900档', base: 900 },
    { label: '1100档', base: 1100 }
  ],
  planOwn: 2,
  planExt: 1,
  planPurchase: 0
})

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaults()
    const parsed = JSON.parse(raw)
    return { ...defaults(), ...parsed, incomeMap: { ...(parsed.incomeMap || {}) }, tiers: parsed.tiers?.length ? parsed.tiers : defaults().tiers }
  } catch { return defaults() }
}

export const scenario = reactive(load())

watch(scenario, (v) => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(v)) } catch {}
}, { deep: true })

export function resetScenario() {
  const d = defaults()
  for (const k of Object.keys(d)) scenario[k] = d[k]
}

/** 默认按表内实际分成推断系统来源；用户显式切换后按 incomeMap 模拟 */
export const systemOf = (project) => {
  if (Object.prototype.hasOwnProperty.call(scenario.incomeMap, project)) return scenario.incomeMap[project]
  const row = ledger.incomes.find(r => r.project === project)
  return row && Number(row.actualShare) > 0 ? 'ext' : 'own1'
}

export function setSystemOf(project, id) {
  scenario.incomeMap[project] = id
}

export const isSimulated = (project) => Object.prototype.hasOwnProperty.call(scenario.incomeMap, project)

const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100

/** 专项账本收入按系统来源拆分：默认表内实际分成，显式切换后走模拟比例 */
export const scenarioIncomes = computed(() => {
  const share = Number(scenario.shareRate) / 100
  const warranty = Number(scenario.warrantyRate) / 100
  return ledger.incomes.map(row => {
    const sysId = systemOf(row.project)
    const sys = SYSTEMS.find(s => s.id === sysId) || SYSTEMS[0]
    const gross = Number(row.amount) || 0
    const shareCost = isSimulated(row.project)
      ? (sysId === 'ext' ? r2(gross * share) : 0)
      : r2(row.actualShare || 0)
    const afterShare = r2(gross - shareCost)
    const warrantyCost = r2(afterShare * warranty)
    const net = r2(afterShare - warrantyCost)
    return { ...row, sysId, sysLabel: sys.short, sysColor: sys.color, gross, shareCost, warrantyCost, net }
  })
})

export const scenarioIncomeTotals = computed(() => {
  const rows = scenarioIncomes.value
  return {
    gross: r2(rows.reduce((a, b) => a + b.gross, 0)),
    share: r2(rows.reduce((a, b) => a + b.shareCost, 0)),
    warranty: r2(rows.reduce((a, b) => a + b.warrantyCost, 0)),
    net: r2(rows.reduce((a, b) => a + b.net, 0)),
    extCount: rows.filter(r => r.sysId === 'ext' && r.gross > 0).length,
    ownCount: rows.filter(r => r.sysId !== 'ext' && r.gross > 0).length,
    shareCount: rows.filter(r => r.shareCost > 0).length
  }
})

/** 读取专项账本「计入人天调整」后的外援支出，保证两页联动 */
export function adjustedPurchaseCost() {
  let adj = {}
  try { adj = JSON.parse(localStorage.getItem('yunzhi_ledger_cross_adjust_v1') || '{}') } catch {}
  return r2(ledger.purchases.reduce((sum, r) => {
    const key = `${r.month}|${r.person}|${r.amount}`
    const raw = Number(adj[key]?.days)
    const days = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), r.days) : r.days
    return sum + days * r.buyUnitPrice
  }, 0))
}

import { reactive, computed } from 'vue'
import snapshot from '../data/snapshot.json'
import ledger from '../data/ledger.json'

export { ledger }

export const state = reactive({
  data: null,
  loading: true,
  error: '',
  group: '泵小智',
  quarter: '2026Q4',
  keyword: '泵小智',
  activePage: 'quarter-overview',
  scopeDialog: false,
  refreshedAt: ''
})

export async function init() {
  try {
    state.data = snapshot
    state.group = state.data.meta.defaultGroup || '泵小智'
    state.quarter = state.data.meta.defaultQuarter || '2026Q4'
    state.keyword = state.data.meta.defaultKeyword || '泵小智'
    state.refreshedAt = new Date().toLocaleString('zh-CN', { hour12: false })
  } catch (e) {
    state.error = '数据快照加载失败：' + e.message
  } finally {
    state.loading = false
  }
}

export function reset() {
  state.group = state.data?.meta.defaultGroup || '泵小智'
  state.quarter = state.data?.meta.defaultQuarter || '2026Q4'
  state.keyword = state.data?.meta.defaultKeyword || '泵小智'
}

export function refresh() {
  state.refreshedAt = new Date().toLocaleString('zh-CN', { hour12: false })
}

export function matchKeyword(...fields) {
  const kw = (state.keyword || '').trim().toLowerCase()
  if (!kw) return true
  return fields.some(f => String(f ?? '').toLowerCase().includes(kw))
}

export const settlement = computed(() =>
  state.data?.settlements.find(s => s.quarter === state.quarter && s.group === state.group) || null
)

export const monthlyRows = computed(() =>
  (state.data?.monthly || []).filter(m => m.quarter === state.quarter && m.group === state.group)
)

export const groupIssues = computed(() =>
  (state.data?.auditIssues || []).filter(i => i.group === state.group &&
    (state.quarter === '2026Q4' || i.detail.includes(state.quarter.slice(-2) + '月')))
)

export const groupIncomeSources = computed(() =>
  (state.data?.incomeSources || []).filter(i => i.quarter === state.quarter && i.group === state.group)
)

export const groupExpenseRecords = computed(() =>
  (state.data?.expenseRecords || []).filter(i => i.quarter === state.quarter && i.group === state.group)
)

export const groupHrSummary = computed(() =>
  (state.data?.hrPersonSummary || []).filter(i => i.quarter === state.quarter && i.group === state.group)
)

export const groupHrDetails = computed(() =>
  (state.data?.hrPersonDetails || []).filter(i => i.quarter === state.quarter && i.group === state.group)
)

export const groupProjects = computed(() =>
  state.group === '全部小组'
    ? (state.data?.projects || [])
    : (state.data?.projects || []).filter(p => p.group === state.group)
)

export const quarterSettlements = computed(() =>
  (state.data?.settlements || []).filter(s => s.quarter === state.quarter)
)

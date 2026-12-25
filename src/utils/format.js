export function money(v, digits = 2) {
  if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return '—'
  return Number(v).toLocaleString('zh-CN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  })
}

export function wan(v) {
  if (v === null || v === undefined || v === '') return '—'
  return (Number(v) / 10000).toFixed(2)
}

export function days(v, digits = 2) {
  if (v === null || v === undefined || v === '' || Number(v) === 0) return '—'
  return Number(v).toFixed(digits)
}

export function pct(v, digits = 1) {
  if (v === null || v === undefined || v === '') return '—'
  return Number(v).toFixed(digits) + '%'
}

export function round2(v) {
  return Math.round((Number(v) || 0) * 100) / 100
}

export function sum(arr, key) {
  return (arr || []).reduce((a, b) => a + (Number(b?.[key]) || 0), 0)
}

export function downloadCsv(filename, headers, rows) {
  const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"'
  const lines = [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))]
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

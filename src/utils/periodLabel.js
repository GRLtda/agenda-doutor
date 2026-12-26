/** Aceita Date, timestamp ou texto; `'2026-12-01'` é lido como dia local, sem trocar de dia pelo fuso. */
export function toDate(value) {
  if (!value) return null
  const isDateOnly = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  const date = new Date(isDateOnly ? `${value}T00:00:00` : value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Atalhos de período dos filtros: hoje, últimos 30 dias e este ano, sempre até hoje. */
export function periodShortcuts(now = new Date()) {
  const [year, month, day] = [now.getFullYear(), now.getMonth(), now.getDate()]
  const today = new Date(year, month, day)
  return [
    { label: 'Hoje', value: [today, today] },
    { label: 'Últimos 30 dias', value: [new Date(year, month, day - 29), today] },
    { label: 'Este ano', value: [new Date(year, 0, 1), today] },
  ]
}
/** Nome do atalho quando o período é igual a um deles; vazio se as datas foram escolhidas à mão. */
export function periodShortcut(period, now = new Date()) {
  const sameDay = (a, b) => toDate(a)?.toDateString() === b.toDateString()
  return periodShortcuts(now).find(({ value }) => value.every((day, i) => sameDay(period?.[i], day)))?.label || ''
}

const RELATIVE = { '-1': 'Ontem', 0: 'Hoje', 1: 'Amanhã' }
const atMidnight = date => new Date(date.getFullYear(), date.getMonth(), date.getDate())
const monthName = date => date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')

/** Texto curto do período: "Hoje, 25 de dez", "10 a 18 de dez", "28 de dez a 3 de jan de 2027". Vazio sem período. */
export function periodLabel(period, now = new Date()) {
  const start = toDate(period?.[0])
  if (!start) return ''
  const from = atMidnight(start)
  const to = atMidnight(toDate(period[1]) || start)
  const today = atMidnight(now)
  const full = date => `${date.getDate()} de ${monthName(date)}${date.getFullYear() === today.getFullYear() ? '' : ` de ${date.getFullYear()}`}`
  if (+from !== +to) {
    const sameMonth = from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear()
    return `${sameMonth ? from.getDate() : full(from)} a ${full(to)}`
  }
  const relative = RELATIVE[Math.round((from - today) / 86400000)]
  return relative ? `${relative}, ${full(from)}` : full(from)
}

// Datas das listas da clínica (Anamneses, Termos): em que grupo a linha entra e quanto falta para vencer.
import { formatDate } from '@/utils/format'
import { timeAgo } from '@/utils/patientSituation'

const month = new Intl.DateTimeFormat('pt-BR', { month: 'long' })
const midnight = value => { const date = new Date(value); return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) }
const daysUntil = (value, now) => Math.round((midnight(value) - midnight(now)) / 86400000)

/** Hoje, Ontem, Últimos 7 dias, Dezembro ou Dezembro de 2025 */
export function dateGroup(value, now = new Date()) {
  const date = new Date(value)
  if (!value || Number.isNaN(date.getTime())) return 'Sem data'
  const days = -daysUntil(date, now)
  if (days < 1) return 'Hoje'
  if (days === 1) return 'Ontem'
  if (days < 7) return 'Últimos 7 dias'
  const name = month.format(date).replace(/^./, letter => letter.toUpperCase())
  return date.getFullYear() === now.getFullYear() ? name : `${name} de ${date.getFullYear()}`
}

/** Vence hoje, Vence em 3 dias, Venceu há 2 meses. Sem prazo, fica vazio. */
export function deadline(value, now = new Date()) {
  if (!value) return ''
  if (new Date(value) < now) return `Venceu ${timeAgo(value, now)}`
  const days = daysUntil(value, now)
  return days < 2 ? `Vence ${days ? 'amanhã' : 'hoje'}` : `Vence em ${days} dias`
}

/** 25/12; de outro ano, 25/12/2025 */
export function shortDate(value, now = new Date()) {
  const text = formatDate(value)
  return new Date(value).getFullYear() === now.getFullYear() ? text.slice(0, 5) : text
}

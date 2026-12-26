// Em que pé está cada paciente da lista: um grupo só por pessoa, sempre pela mesma regra dos filtros da API.
const DAY = 86400000
const plural = (count, one, many) => `há ${count} ${count === 1 ? one : many}`

export const SITUATIONS = [
  { key: 'scheduled', label: 'Com horário', short: 'Marcados', color: 'var(--ds-blue-500)', filters: { scheduling: 'with' } },
  { key: 'recent', label: 'Vieram há pouco', short: 'Recentes', color: 'var(--ds-emerald-500)', filters: { scheduling: 'without', attendance: 'last90' } },
  { key: 'away', label: 'Sumidos há 90 dias', short: 'Sumidos', color: 'var(--ds-amber-500)', filters: { scheduling: 'without', attendance: 'overdue' } },
  { key: 'never', label: 'Ainda não vieram', short: 'Novos', color: 'var(--ds-violet-500)', filters: { scheduling: 'without', attendance: 'never' } },
]

/** Dias de calendário entre duas datas: ontem às 23h já é "ontem". */
function calendarDays(from, to) {
  const [a, b] = [new Date(from), new Date(to)].map(date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  return Math.round((b - a) / DAY)
}

/** hoje, ontem, há 12 dias, há 4 meses, há 2 anos */
export function timeAgo(value, now = new Date()) {
  const days = calendarDays(value, now)
  if (days < 1) return 'hoje'
  if (days === 1) return 'ontem'
  if (days < 60) return plural(days, 'dia', 'dias')
  return days < 365 ? plural(Math.floor(days / 30), 'mês', 'meses') : plural(Math.floor(days / 365), 'ano', 'anos')
}

const dayFormat = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })
const hourFormat = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })
/** Hoje, Amanhã ou Sáb 26 dez */
export function dayLabel(value, now = new Date()) {
  const days = calendarDays(now, value)
  if (days === 0) return 'Hoje'
  if (days === 1) return 'Amanhã'
  return dayFormat.format(new Date(value)).replace(/[.,]|de /g, '').replace(/^./, letter => letter.toUpperCase())
}

/** { key, color, title, detail }: o que vale destacar no paciente e a linha menor embaixo. */
export function situationOf({ lastAppointment, nextAppointment }, now = new Date()) {
  const last = lastAppointment?.startTime
  const visit = last ? `Veio ${timeAgo(last, now)}` : 'Primeira vez'
  const pick = key => SITUATIONS.find(item => item.key === key)
  if (nextAppointment) return { ...pick('scheduled'), title: `${dayLabel(nextAppointment.startTime, now)}, ${hourFormat.format(new Date(nextAppointment.startTime))}`, detail: visit }
  if (!last) return { ...pick('never'), title: 'Ainda não veio', detail: 'Sem horário' }
  const away = now - new Date(last) > 90 * DAY
  return { ...pick(away ? 'away' : 'recent'), title: visit, detail: 'Sem horário' }
}

export const initials = name => name?.trim().split(/\s+/).filter((_, i, all) => i === 0 || i === all.length - 1).map(part => Array.from(part)[0]).join('').toUpperCase() || '?'

/** +55 (81) 90000-1000, sempre com o código do país. */
export function phoneLabel({ phone, countryCode }) {
  const digits = String(phone || '').replace(/\D/g, '')
  if (!digits) return ''
  const country = String(countryCode || '55').replace(/\D/g, '')
  return `+${country} ${country === '55' ? digits.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3') : digits}`
}

/** Os dois pontos da linha do paciente: última visita e próximo horário. Sem cor, ainda não existe. */
export function visitsOf(patient, now = new Date()) {
  const { lastAppointment: last, nextAppointment: next } = patient
  const { color } = situationOf({ lastAppointment: last }, now)
  return [
    last ? { label: 'Última visita', value: timeAgo(last.startTime, now), color } : { label: 'Última visita', value: 'Ainda não veio' },
    next ? { label: 'Próximo horário', value: situationOf(patient, now).title, color: 'var(--ds-blue-500)' } : { label: 'Próximo horário', value: 'Sem horário' },
  ]
}

/** Última visita feita e próximo horário marcado, pela mesma regra da lista da API. */
export function visitsFrom(appointments = [], now = new Date()) {
  const sorted = [...appointments].sort((a, b) => new Date(a.startTime) - new Date(b.startTime))
  return {
    lastAppointment: sorted.findLast(item => item.status === 'Realizado' && new Date(item.startTime) <= now) || null,
    nextAppointment: sorted.find(item => ['Agendado', 'Confirmado'].includes(item.status) && new Date(item.startTime) >= now) || null,
  }
}

export const hourLabel = value => hourFormat.format(new Date(value))
/** Hoje, Amanhã, Ontem ou Ter 22 dez; de outro ano, 22/12/2025. */
export function visitDay(value, now = new Date()) {
  if (calendarDays(value, now) === 1) return 'Ontem'
  return new Date(value).getFullYear() === now.getFullYear() || new Date(value) > now ? dayLabel(value, now) : new Date(value).toLocaleDateString('pt-BR')
}

/** Cor do ponto de cada visita, pela situação do atendimento. */
export const VISIT_COLORS = { Realizado: 'var(--ds-emerald-500)', Agendado: 'var(--ds-blue-500)', Confirmado: 'var(--ds-blue-500)', Iniciado: 'var(--ds-violet-500)', 'Não Compareceu': 'var(--ds-amber-500)' }

/** O que já passou, da mais nova para a mais antiga. Horário marcado para frente não é histórico. */
export const historyOf = (appointments = [], now = new Date()) => appointments
  .filter(item => !['Agendado', 'Confirmado'].includes(item.status) || new Date(item.startTime) < now)
  .sort((a, b) => new Date(b.startTime) - new Date(a.startTime))

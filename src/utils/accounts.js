// Contas a receber e a pagar: a situação de cada uma, em qual grupo da lista ela entra e o que pedir à API para cada filtro.
import { addDays, differenceInCalendarDays, endOfWeek, format, isSameMonth, startOfDay } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { isoDay } from './financePeriod.js'
import { FINANCIAL_TIME_ZONE } from './financialDate.js'
import { toDate } from './periodLabel.js'

const capital = text => text.replace(/^./, letter => letter.toUpperCase())
const yearOf = (date, now) => (date.getFullYear() === now.getFullYear() ? '' : ` de ${date.getFullYear()}`)
/** O dia de uma data da API, no horário de Brasília. */
export const dayOf = value => (value ? toDate(new Date(value).toLocaleDateString('sv', { timeZone: FINANCIAL_TIME_ZONE })) : null)
/** 5 de dez, 5 de dez de 2025 */
export const shortDay = (value, now = new Date()) => { const day = dayOf(value); return day ? `${format(day, "d 'de' MMM", { locale: ptBR })}${yearOf(day, now)}` : '' }

export const COLORS = { late: 'var(--ds-red-500)', today: 'var(--ds-amber-500)', next: 'var(--ds-blue-500)', paid: 'var(--ds-emerald-500)', canceled: 'var(--ds-slate-400)' }
export const isOwed = ({ status, remainingAmountCents }) => status !== 'CANCELED' && remainingAmountCents > 0

/** Situação de hoje: vencida só a partir do dia seguinte ao vencimento. */
export function accountState(account, now = new Date()) {
  if (account.status === 'CANCELED') return { key: 'canceled', text: 'Cancelada' }
  if (!isOwed(account)) return { key: 'paid', text: account.type === 'PAYABLE' ? 'Paga' : 'Recebida' }
  const days = differenceInCalendarDays(dayOf(account.dueDate) || now, now)
  if (days < 0) return { key: 'late', text: days === -1 ? 'Venceu ontem' : `Venceu há ${-days} dias` }
  if (!days) return { key: 'today', text: 'Vence hoje' }
  return { key: 'next', text: days === 1 ? 'Vence amanhã' : days <= 30 ? `Vence em ${days} dias` : `Vence em ${shortDay(account.dueDate, now)}` }
}

/** Título do grupo da lista. */
export function dueGroup(account, now = new Date()) {
  const { key } = accountState(account, now)
  if (key === 'late') return 'Vencidas'
  const day = dayOf(account.dueDate)
  if (!day) return 'Sem vencimento'
  const today = startOfDay(now)
  if (+day === +today) return 'Hoje'
  if (day > today && day <= endOfWeek(today, { weekStartsOn: 1 })) return 'Esta semana'
  if (day > today && isSameMonth(day, today)) return 'Até o fim do mês'
  return capital(`${format(day, 'MMMM', { locale: ptBR })}${yearOf(day, now)}`)
}

/**
 * Pedidos à API, na ordem em que a lista mostra: o que venceu, o que vem pela frente e, por último, o que já passou.
 * `keep` tira o que a API não sabe separar. Pedido sem nenhum dia dentro do período não é feito.
 */
export function accountRequests(status, [start, end], now = new Date()) {
  const all = { dueStart: isoDay(start), dueEnd: isoDay(end) }
  const today = isoDay(now)
  const from = day => ({ ...all, dueStart: all.dueStart > day ? all.dueStart : day })
  const until = day => ({ ...all, dueEnd: all.dueEnd < day ? all.dueEnd : day })
  const late = { params: { ...until(isoDay(addDays(now, -1))), status: 'OVERDUE' } }
  const plans = {
    OVERDUE: [late],
    TODAY: [{ params: { ...from(today), dueEnd: today < all.dueEnd ? today : all.dueEnd }, keep: isOwed }],
    NEXT: [{ params: from(isoDay(addDays(now, 1))), keep: isOwed }],
    OPEN: [{ params: from(today), keep: isOwed }],
    PAID: [{ params: { ...all, status: 'PAID', sort: '-dueDate' } }, { params: { ...all, status: 'PARTIAL' } }],
    PARTIAL: [{ params: { ...all, status: 'PARTIAL' } }],
    CANCELED: [{ params: { ...all, status: 'CANCELED' } }],
  }
  const everything = [late, { params: from(today) }, { params: { ...until(isoDay(addDays(now, -1))), sort: '-dueDate' }, keep: account => !isOwed(account) }]
  return (plans[status] || everything).filter(({ params }) => params.dueStart <= params.dueEnd)
}

/** Quanto há em cada situação, das somas da API. As quatro partes fecham com o total do período. */
export function situationCents({ totalCents = 0, openCents = 0, overdueCents = 0, dueTodayCents = 0 } = {}) {
  return { OVERDUE: overdueCents, TODAY: dueTodayCents, NEXT: Math.max(0, openCents - overdueCents - dueTodayCents), PAID: Math.max(0, totalCents - openCents) }
}

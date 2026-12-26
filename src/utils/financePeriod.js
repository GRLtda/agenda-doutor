// Período do Financeiro: sempre [primeiro dia, último dia], na hora do computador.
import { addDays, addMonths, differenceInCalendarDays, differenceInCalendarMonths, endOfMonth, format, isSameDay, startOfDay, startOfMonth } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { periodLabel } from './periodLabel.js'

const capital = text => text.replace(/^./, letter => letter.toUpperCase())
const monthName = date => format(date, 'MMMM', { locale: ptBR })
const withYear = (text, date, now) => (date.getFullYear() === now.getFullYear() ? text : `${text} de ${date.getFullYear()}`)
const dayAndMonth = date => format(date, "d 'de' MMM", { locale: ptBR })
export const isoDay = date => format(date, 'yyyy-MM-dd')

export const monthPeriod = (date, months = 1) => [startOfMonth(addMonths(date, 1 - months)), startOfDay(endOfMonth(date))]
export const yearPeriod = date => [new Date(date.getFullYear(), 0, 1), new Date(date.getFullYear(), 11, 31)]
export const samePeriod = (a, b) => isSameDay(a[0], b[0]) && isSameDay(a[1], b[1])

/** Quantos meses cheios o período tem; 0 quando não começa no dia 1 ou não termina no último dia. */
export function fullMonths([start, end]) {
  return isSameDay(start, startOfMonth(start)) && isSameDay(end, endOfMonth(end)) ? differenceInCalendarMonths(end, start) + 1 : 0
}

/** O mesmo tamanho de período, uma vez para trás (-1) ou para a frente (1). */
export function stepPeriod(period, direction) {
  const [start, end] = period
  const months = fullMonths(period)
  if (months) return [addMonths(start, months * direction), startOfDay(endOfMonth(addMonths(start, months * direction + months - 1)))]
  const days = differenceInCalendarDays(end, start) + 1
  return [addDays(start, days * direction), addDays(end, days * direction)]
}

/** Dezembro, Outubro a dezembro, 2026, 10 a 18 de dez */
export function periodName(period, now = new Date()) {
  const [start, end] = period
  const months = fullMonths(period)
  if (months === 1) return capital(withYear(monthName(start), start, now))
  if (months === 12 && start.getMonth() === 0) return String(start.getFullYear())
  if (months) return capital(`${start.getFullYear() === end.getFullYear() ? monthName(start) : withYear(monthName(start), start, now)} a ${withYear(monthName(end), end, now)}`)
  return periodLabel(period, now)
}

/** "em dezembro", "em 2026"; datas soltas viram "neste período". */
export const inPeriod = (period, now = new Date()) => (fullMonths(period) ? `em ${periodName(period, now).toLowerCase()}` : 'neste período')

/**
 * Com o que comparar. Período que ainda não acabou só se compara com a mesma parte do anterior: dezembro até o dia 26
 * contra novembro até o dia 26. Período que ainda não começou não tem comparação.
 * `label` completa "R$ 500 a mais que …".
 */
export function comparisonFor(period, now = new Date()) {
  const today = startOfDay(now)
  if (period[0] > today) return null
  const [start, last] = stepPeriod(period, -1)
  const isRunning = period[1] > today
  const months = fullMonths(period)
  const elapsed = months > 1 ? null : differenceInCalendarDays(today, period[0])
  let end = last
  if (isRunning) end = elapsed === null ? addMonths(today, -months) : addDays(start, elapsed)
  if (end > last) end = last
  const partial = isRunning && end < last
  let label
  if (months === 1) label = partial ? `em ${monthName(start)} até o dia ${end.getDate()}` : `em ${withYear(monthName(start), start, now)}`
  else if (partial && months === 12 && start.getMonth() === 0) label = `em ${start.getFullYear()} até ${dayAndMonth(end)}`
  else if (partial) label = `entre ${dayAndMonth(start)} e ${dayAndMonth(end)}${end.getFullYear() === now.getFullYear() ? '' : ` de ${end.getFullYear()}`}`
  else if (months === 12 && start.getMonth() === 0) label = `em ${start.getFullYear()}`
  else if (months) label = `nos ${months} meses anteriores`
  else { const days = differenceInCalendarDays(period[1], period[0]) + 1; label = days === 1 ? 'no dia anterior' : `nos ${days} dias anteriores` }
  return { period: [start, end], label }
}

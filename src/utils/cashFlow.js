// Contas do gráfico de entrada e saída: junta os dias em barras, acumula o saldo e desenha a linha.
import { addDays, addMonths, addWeeks, differenceInCalendarDays, format, min, startOfDay, startOfMonth, startOfWeek } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { isoDay } from './financePeriod.js'

/** Uma barra por dia até um mês e meio, por semana até seis meses, por mês daí em diante. */
export function flowUnit([start, end]) {
  const days = differenceInCalendarDays(end, start) + 1
  if (days <= 45) return 'day'
  return days <= 190 ? 'week' : 'month'
}

const NEXT = { day: date => addDays(date, 1), week: date => startOfWeek(addWeeks(date, 1), { weekStartsOn: 1 }), month: date => startOfMonth(addMonths(date, 1)) }

/**
 * `daily` só traz dias com movimento; os outros entram zerados. `balanceCents` é o saldo somado desde o começo do período
 * e fica vazio no que ainda não chegou.
 */
export function flowBars(daily, period, now = new Date()) {
  const unit = flowUnit(period)
  const today = startOfDay(now)
  const lastMovement = daily.reduce((last, { date }) => (date > last ? date : last), '')
  const bars = []
  let balanceCents = 0
  for (let start = startOfDay(period[0]); start <= period[1]; start = NEXT[unit](start)) {
    const end = min([addDays(NEXT[unit](start), -1), period[1]])
    const [from, to] = [isoDay(start), isoDay(end)]
    const days = daily.filter(({ date }) => date >= from && date <= to)
    const inCents = days.reduce((sum, day) => sum + day.inCents, 0)
    const outCents = days.reduce((sum, day) => sum + day.outCents, 0)
    balanceCents += inCents - outCents
    const isAhead = start > today && from > lastMovement
    bars.push({ key: from, start, end, inCents, outCents, balanceCents: isAhead ? null : balanceCents, isNow: start <= today && end >= today })
  }
  return bars
}

const day = (date, pattern) => format(date, pattern, { locale: ptBR }).replace('.', '')
/** Nome completo da barra, para quem passa o mouse. */
export function barName({ start, end }, unit) {
  if (unit === 'day') return day(start, "EEEEEE, d 'de' MMMM").replace(/^./, letter => letter.toUpperCase())
  if (unit === 'month') return day(start, "MMMM 'de' yyyy").replace(/^./, letter => letter.toUpperCase())
  if (isoDay(start) === isoDay(end)) return day(start, "d 'de' MMMM")
  return start.getMonth() === end.getMonth() ? `${start.getDate()} a ${day(end, "d 'de' MMMM")}` : `${day(start, "d 'de' MMM")} a ${day(end, "d 'de' MMM")}`
}
export const barTick = ({ start }, unit, isFirst) => (unit === 'month' ? day(start, 'MMM') : unit === 'week' || isFirst || start.getDate() === 1 ? day(start, 'd MMM') : String(start.getDate()))

/** Régua que sempre inclui o zero, com linhas em números redondos e sem sobra vazia depois do maior valor. */
export function niceScale(low, high, lines = 4) {
  const from = Math.min(low, 0)
  const to = Math.max(high, 0) || (from ? 0 : 100000)
  const rough = (to - from) / lines
  const power = 10 ** Math.floor(Math.log10(rough))
  let step = [1, 2, 2.5, 5, 10].map(factor => factor * power).find(value => value >= rough)
  // Todo lado que ocupa um bom pedaço da régua ganha pelo menos uma linha com número.
  const smallest = Math.min(...[to, -from].filter(side => side > (to - from) / 5))
  if (step > smallest) step /= 2
  const first = Math.ceil(from / step)
  return { from, to, ticks: Array.from({ length: Math.floor(to / step) - first + 1 }, (_, i) => (first + i) * step || 0) }
}

/** Curva suave que nunca passa dos valores medidos: sem pico nem vale que não existiu. */
export function smoothPath(points) {
  if (!points.length) return ''
  const slopes = points.slice(1).map((point, i) => (point.y - points[i].y) / (point.x - points[i].x))
  const tangents = points.map((_, i) => {
    const [before, after] = [slopes[i - 1], slopes[i]]
    if (before === undefined || after === undefined) return before ?? after ?? 0
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after)
  })
  return points.reduce((path, point, i) => {
    if (!i) return `M${point.x},${point.y}`
    const last = points[i - 1]
    const third = (point.x - last.x) / 3
    return `${path}C${last.x + third},${last.y + tangents[i - 1] * third} ${point.x - third},${point.y - tangents[i] * third} ${point.x},${point.y}`
  }, '')
}

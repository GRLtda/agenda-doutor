/** Contas da grade do Calendário, sem Vue. Horas em minutos desde a meia-noite. */
const DAY = 24 * 60
const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

export function timeToMinutes(text) {
  const [hours, minutes] = String(text || '').split(':').map(Number)
  return Number.isInteger(hours) && Number.isInteger(minutes) ? hours * 60 + minutes : null
}

export function dayKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** Pedaço de [start, end] que cai no dia, em minutos; null quando não toca o dia. */
export function clipToDay(start, end, day) {
  const midnight = new Date(day.getFullYear(), day.getMonth(), day.getDate())
  const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
  if (!(end > start) || end <= midnight || start >= next) return null
  const minutes = date => date.getHours() * 60 + date.getMinutes()
  return { from: start < midnight ? 0 : minutes(start), to: end >= next ? DAY : minutes(end) }
}

function openHours(clinic) {
  if (!clinic || clinic.allowAppointmentsOutsideWorkingHours === true || !Array.isArray(clinic.workingHours)) return null
  const open = clinic.workingHours
    .filter(day => day.isOpen)
    .map(day => ({ day: day.day, from: timeToMinutes(day.startTime), to: timeToMinutes(day.endTime) }))
    .filter(({ from, to }) => from !== null && to !== null && to > from)
  return open.length ? open : null
}

/** Horas que a grade mostra: o expediente, esticado para caber atendimento marcado fora dele. Sempre em horas cheias. */
export function visibleRange(clinic, spans = []) {
  const open = openHours(clinic)
  if (!open) return { from: 0, to: DAY }
  const from = Math.min(...open.map(day => day.from), ...spans.map(span => span.from))
  const to = Math.max(...open.map(day => day.to), ...spans.map(span => span.to))
  return { from: Math.floor(from / 60) * 60, to: Math.ceil(to / 60) * 60 }
}

/** Trechos do dia em que a clínica está fechada, dentro das horas visíveis. */
export function closedSpans(clinic, date, range) {
  const open = openHours(clinic)
  if (!open) return []
  const today = open.find(({ day }) => day === WEEKDAYS[date.getDay()])
  if (!today) return [{ ...range }]
  return [{ from: range.from, to: today.from }, { from: today.to, to: range.to }].filter(({ from, to }) => to > from)
}

/**
 * Horários que se cruzam ficam lado a lado; quem tem espaço livre à direita ocupa esse espaço.
 * Recebe [{ from, to }] e devolve os mesmos itens com `left` e `width` em %.
 */
export function placeEvents(items) {
  const sorted = [...items].sort((a, b) => a.from - b.from || b.to - a.to)
  const placed = []
  let group = []
  let groupEnd = -1
  const flush = () => {
    const count = Math.max(0, ...group.map(item => item.column + 1))
    for (const item of group) {
      let span = 1
      const busy = column => group.some(other => other.column === column && other.from < item.to && other.to > item.from)
      while (item.column + span < count && !busy(item.column + span)) span += 1
      placed.push({ ...item, left: (item.column / count) * 100, width: (span / count) * 100 })
    }
    group = []
  }
  for (const item of sorted) {
    if (item.from >= groupEnd) { flush(); groupEnd = -1 }
    let column = 0
    while (group.some(other => other.column === column && other.to > item.from)) column += 1
    group.push({ ...item, column })
    groupEnd = Math.max(groupEnd, item.to)
  }
  flush()
  return placed
}

/** Início ao apontar um lugar vago (de 15 em 15 min); null se a clínica está fechada ou o horário já passou. */
export function slotAt(minutes, { date, closed, now = new Date() }) {
  const from = Math.floor(minutes / 15) * 15
  if (from < 0 || from >= DAY || closed.some(span => from >= span.from && from < span.to)) return null
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), Math.floor(from / 60), from % 60)
  return start < now ? null : { from, start }
}

/**
 * Barra dividida por cores como um fundo só, com 2px de respiro entre elas. Em peças separadas, o zoom da tela
 * (125%, 150%) desenhava uma mais baixa que a outra.
 */
export function barBackground(parts) {
  const total = parts.reduce((sum, part) => sum + part.count, 0)
  if (!total) return undefined
  let done = 0
  const stops = parts.map(({ color, count }, index) => {
    const from = index ? `calc(${(done / total) * 100}% + 1px)` : '0%'
    done += count
    const to = index < parts.length - 1 ? `calc(${(done / total) * 100}% - 1px)` : '100%'
    const gap = index < parts.length - 1 ? `, transparent ${to} calc(${(done / total) * 100}% + 1px)` : ''
    return `${color} ${from} ${to}${gap}`
  })
  return `linear-gradient(90deg, ${stops.join(', ')})`
}

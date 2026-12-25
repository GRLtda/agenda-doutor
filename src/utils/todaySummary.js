/** Contas do Resumo sobre os atendimentos de hoje. Sem Vue, para testar sozinho. */
const WAITING = ['Agendado', 'Confirmado']
const time = appointment => new Date(appointment.startTime).getTime()

export function summarizeDay(appointments, now = new Date()) {
  const list = appointments.filter(({ status }) => status !== 'Cancelado').sort((a, b) => time(a) - time(b))
  const waiting = list.filter(({ status }) => WAITING.includes(status))
  const current = list.find(({ status }) => status === 'Iniciado') || null
  return {
    list,
    current,
    next: waiting.find(item => time(item) >= now.getTime()) || null,
    late: waiting.filter(item => time(item) < now.getTime()),
    toConfirm: waiting.filter(item => item.status === 'Agendado' && time(item) >= now.getTime()),
  }
}

/** "agora", "em 25 min", "em 2h", "em 1h10". */
export function timeUntil(value, now = new Date()) {
  const minutes = Math.round((new Date(value) - now) / 60000)
  if (minutes < 1) return 'agora'
  if (minutes < 60) return `em ${minutes} min`
  const rest = minutes % 60
  return `em ${Math.floor(minutes / 60)}h${rest ? String(rest).padStart(2, '0') : ''}`
}

export function greeting(now = new Date()) {
  const hour = now.getHours()
  if (hour < 5) return 'Boa noite'
  if (hour < 12) return 'Bom dia'
  return hour < 18 ? 'Boa tarde' : 'Boa noite'
}

/** Parte do dia que a lista fechada mostra: um atendimento antes de quem é a vez e os seguintes, sempre `limit` itens. */
export function dayWindow(list, limit) {
  const turn = list.findIndex(({ status }) => status === 'Iniciado' || WAITING.includes(status))
  const start = Math.max(0, Math.min(turn < 0 ? list.length : turn - 1, list.length - limit))
  return list.slice(start, start + limit)
}

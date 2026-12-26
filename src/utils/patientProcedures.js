// Procedimentos já feitos, juntos por procedimento: quantas vezes, quando foi a última e quanto foi usado.
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

/** "42 un.", "0,5 ml". Uma unidade só não diz nada, então fica vazio. */
export const quantityLabel = ({ quantity, unitType }) => (quantity > 1 || unitType === 'ML' ? `${number.format(quantity || 1)} ${unitType === 'ML' ? 'ml' : 'un.'}` : '')

export const procedureKey = ({ procedureId, name }) => String(procedureId || name || '').trim().toLowerCase()

/** visits: atendimentos do paciente; a data da visita vale mais que a do lançamento, para bater com o Histórico. */
export function groupProcedures(procedures = [], visits = []) {
  const visitById = new Map(visits.map(visit => [String(visit._id), visit]))
  const groups = new Map()
  for (const item of procedures || []) {
    const visit = visitById.get(String(item.appointmentId))
    const time = { ...item, visit, date: visit?.startTime || item.assignedAt }
    const key = procedureKey(item)
    if (groups.has(key)) groups.get(key).times.push(time)
    else groups.set(key, { key, times: [time] })
  }
  const newest = (a, b) => new Date(b.date || 0) - new Date(a.date || 0)
  return [...groups.values()].map(group => {
    const times = group.times.sort(newest)
    return { ...group, times, name: times[0].name || 'Procedimento', last: times[0], total: times.reduce((sum, { finalValue }) => sum + (Number(finalValue) || 0), 0) }
  }).sort((a, b) => newest(a.last, b.last))
}

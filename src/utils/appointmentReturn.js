// Tipo do atendimento e retorno recomendado. Tipos iguais aos da API (appointments.schema.ts).

export const APPOINTMENT_TYPES = ['Primeira Consulta', 'Consulta de Avaliação', 'Retorno', 'Consulta Normal', 'Outro']

/** '' deixa a API decidir pelo histórico do paciente. */
export const appointmentTypeOptions = [
  { value: '', label: 'Definir pelo histórico do paciente' },
  ...APPOINTMENT_TYPES.map((type) => ({ value: type, label: type })),
]

export const appointmentTypeLabel = (appointment) =>
  appointment?.type || (appointment?.isReturn ? 'Retorno' : 'Consulta')

export const returnOptions = [
  { value: 0, label: 'Sem retorno definido' },
  ...[7, 15, 30, 60, 90, 180].map((days) => ({ value: days, label: `Em ${days} dias` })),
  { value: 365, label: 'Em 1 ano' },
]

export function returnDate(days, from = new Date()) {
  const date = new Date(from)
  date.setDate(date.getDate() + days)
  return date
}

/** "Em 30 dias (22/01/2027)", ou vazio quando não há recomendação. */
export function returnLabel(appointment) {
  const days = Number(appointment?.returnInDays) || 0
  if (days <= 0) return ''
  return `Em ${days} dias (${returnDate(days, appointment.startTime).toLocaleDateString('pt-BR')})`
}

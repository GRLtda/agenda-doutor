// Dados inventados da prévia do sistema.
const names = ['Carla Nunes', 'Paulo Sérgio Alves', 'Renata Lima', 'Tiago Reis', 'Luciana Melo', 'Beatriz Campos', 'Marcos Vinícius Prado', 'Fernanda Rocha', 'Joana Teixeira', 'Rodrigo Barros', 'Helena Duarte', 'Samuel Castilho']
const at = (hour, minutes = 0, day = 0) => { const d = new Date(); d.setDate(d.getDate() + day); d.setHours(hour, minutes, 0, 0); return d.toISOString() }
const days = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
const doctor = { _id: 'u3', id: 'u3', name: 'Dr. Carlos Mendes', role: 'medico' }
const doctors = [doctor, { _id: 'u4', id: 'u4', name: 'Dra. Paula Freire', role: 'medico' }]

export const clinic = { _id: 'cl1', id: 'cl1', name: 'Clínica Aurora', plan: 'premium', themeColor: '#FFFFFF', staff: doctors, owner: { _id: 'me', name: 'Ana Souza' }, workingHours: days.map(day => ({ day, startTime: '08:00', endTime: day === 'Sábado' ? '13:00' : '19:00', isOpen: day !== 'Domingo' })) }

const patients = names.map((name, i) => ({ _id: `p${i}`, id: `p${i}`, name, phone: `8190000${String(1000 + i)}`, countryCode: '55', email: `paciente${i}@exemplo.test`, cpf: '', gender: i % 3 ? 'Feminino' : 'Masculino', birthDate: `19${70 + i}-0${1 + (i % 9)}-12`, createdAt: at(9, 0, -i * 6), lastAppointment: i % 4 ? { startTime: at(10, 0, -i - 2) } : null, nextAppointment: i % 2 ? { startTime: at(14, 0, i) } : null }))
const status = ['Realizado', 'Realizado', 'Iniciado', 'Confirmado', 'Agendado', 'Agendado', 'Não Compareceu', 'Confirmado', 'Agendado', 'Agendado']
const appointments = Array.from({ length: 70 }, (_, i) => ({ _id: `a${i}`, status: i < 10 ? status[i] : i % 3 ? 'Agendado' : 'Confirmado', startTime: at(8 + (i % 10), i % 2 ? 30 : 0, Math.floor(i / 10)), endTime: at(9 + (i % 10), i % 2 ? 15 : 0, Math.floor(i / 10)), patient: patients[i % 12], doctor: doctors[i % 3 ? 0 : 1], sendReminder: i % 2 === 0, notes: ['Retorno do preenchimento labial', '', 'Avaliação para toxina', 'Quer conhecer o bioestimulador'][i % 4] })).filter((_, i) => i % 10 < [10, 7, 0, 9, 5, 8, 4][Math.floor(i / 10)])
// Dias que já passaram e um cancelado, para o Calendário mostrar a semana e o mês cheios.
const past = ['Realizado', 'Realizado', 'Realizado', 'Não Compareceu', 'Realizado', 'Cancelado', 'Realizado']
for (let day = 1; day <= 24; day += 1) {
  if (new Date(at(8, 0, -day)).getDay() === 0) continue
  for (let i = 0; i < 2 + (day * 5) % 6; i += 1) {
    const hour = 8 + i + (i > 3 ? 1 : 0)
    appointments.push({ _id: `a${100 + day * 10 + i}`, status: past[(i + day) % 7], startTime: at(hour, i % 2 ? 30 : 0, -day), endTime: at(hour + 1, i % 2 ? 15 : 0, -day), patient: patients[(i + day) % 12], doctor: doctors[(i + day) % 3 ? 0 : 1], sendReminder: false })
  }
}
const weekday = (target, hour) => { const today = new Date().getDay() || 7; return at(hour, 0, target - today) }
const blocks = [...doctors.map((who, i) => ({ _id: `b${i}`, title: 'Reunião da equipe', doctor: who, startAt: weekday(2, 17), endAt: weekday(2, 19) })), { _id: 'b2', title: 'Curso', doctor: doctors[1], startAt: at(16), endAt: at(17) }]
const procedures = ['Toxina botulínica', 'Preenchimento labial', 'Bioestimulador', 'Limpeza de pele', 'Peeling químico', 'Skinbooster'].map((name, i) => ({ _id: `pr${i}`, name, price: 350 + i * 240, duration: 30 + i * 10, isActive: true, category: 'Harmonização facial', description: '' }))
const contas = names.slice(0, 9).map((name, i) => ({ _id: `c${i}`, id: `c${i}`, type: 'RECEIVABLE', description: procedures[i % 6].name, contactName: name, patient: patients[i], amount: 48000 + i * 21000, amountCents: 48000 + i * 21000, remainingCents: 48000 + i * 21000, settledCents: 0, dueDate: at(12, 0, i - 3), status: ['PAID', 'OVERDUE', 'PENDING'][i % 3], category: { _id: 'k', name: 'Procedimentos' } }))
const feed = names.slice(0, 7).map((name, i) => ({ id: `f${i}`, type: ['ANAMNESIS_FILLED', 'NEW_PATIENT', 'APPOINTMENT_REASON_UPDATED'][i % 3], title: ['Anamnese Respondida', 'Novo Paciente', 'Motivo do agendamento editado'][i % 3], description: [`${name} respondeu "Anamnese facial"`, `${name} foi cadastrado`, `${name} teve o motivo/queixa atualizado`][i % 3], date: new Date(Date.now() - (i + 1) * 2700000).toISOString() }))

const page = total => ({ page: 1, pages: 1, limit: 20, total })
const routes = [
  // Balão de novidade já visto: não cobre a tela na revisão nem na gravação.
  [/\/feature-notices$/, () => ({ notices: { 'cargos-permissoes': { dismissedAt: at(8), openedAt: at(8) } } })],
  [/\/summary$/, () => ({ stats: { pendingAnamnesis: 4, expiringAnamnesis: 1, appointmentsToday: 10, totalPatients: 312, birthdaysMonth: 7 }, alerts: [{ level: 'warning', message: '3 pacientes ainda não confirmaram a consulta de amanhã.' }, { level: 'info', message: '2 orçamentos vencem nesta semana.' }], feed })],
  [/\/patients(\/birthdays)?$/, () => ({ patients, pagination: page(patients.length) })],
  [/\/patients\/p\d+$/, url => ({ patient: patients.find(p => url.endsWith(`/${p._id}`)) })],
  [/\/appointments$/, (url, { startDate, endDate } = {}) => { const list = appointments.filter(a => { const day = new Date(a.startTime).toLocaleDateString('sv'); return !startDate || (day >= startDate && day <= (endDate || startDate)) }); return { appointments: list, pagination: page(list.length) } }],
  [/\/appointments\/patient\/\w+$/, () => ({ appointments, pagination: page(appointments.length) })],
  [/\/appointments\/a\d+$/, url => ({ appointment: appointments.find(a => url.endsWith(`/${a._id}`)) })],
  [/\/schedule-blocks$/, () => ({ scheduleBlocks: blocks, pagination: page(blocks.length) })],
  [/\/procedures$/, () => ({ procedures, pagination: page(6) })],
  [/financeiro\/contas$/, () => ({ contas, accounts: contas, items: contas, pagination: page(9) })],
  [/clinics?\/(me|cl1)$/, () => ({ clinic, ...clinic })],
]
/** Rota sem dado próprio devolve listas vazias: a tela mostra o estado vazio real. */
export function respond({ url = '', params, method, data }) {
  const path = url.split('?')[0]
  // Mudar a situação vale enquanto a página estiver aberta.
  const edited = method === 'patch' && appointments.find(a => path.endsWith(`/appointments/${a._id}`))
  if (edited) Object.assign(edited, JSON.parse(data || '{}'))
  const match = routes.find(([pattern]) => pattern.test(path))
  return match ? match[1](path, params) : { pagination: page(0), items: [], data: [], units: [], templates: [], settings: [], notifications: [], scheduleBlocks: [] }
}

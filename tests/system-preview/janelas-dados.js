// Dados inventados e jeito de abrir cada janela da prévia (janelas.js).
import { useClinicStore } from '@/stores/clinic'
import { usePatientsStore } from '@/stores/patients'
import { useCrmStore } from '@/stores/crm'

const at = (hour, minutes = 0, day = 0) => { const date = new Date(); date.setDate(date.getDate() + day); date.setHours(hour, minutes, 0, 0); return date.toISOString() }
const doctors = [{ _id: 'u3', name: 'Dr. Carlos Mendes', role: 'medico' }, { _id: 'u4', name: 'Dra. Paula Freire', role: 'medico' }]
const patient = { _id: 'p1', name: 'Paulo Sérgio Alves', phone: '81900001001', countryCode: '55', email: 'paulo@exemplo.test' }
const units = [
  { _id: 'un1', name: 'Boa Viagem', isDefault: true, address: { street: 'Av. Conselheiro Aguiar', number: '1472', neighborhood: 'Boa Viagem', city: 'Recife', state: 'PE' } },
  { _id: 'un2', name: 'Casa Forte', address: { street: 'Rua das Acácias', number: '80', neighborhood: 'Casa Forte', city: 'Recife', state: 'PE' } },
]
const questions = [{ qId: 'q1', title: 'Tem alguma alergia?', questionType: 'yes_no', options: [], conditionalQuestions: [] }]
const anamnesisTemplates = ['Anamnese facial', 'Pele e hábitos', 'Avaliação inicial', 'Gestantes e lactantes', 'Retorno de preenchimento', 'Capilar', 'Corporal', 'Laser e manchas', 'Pós-procedimento'].map((name, i) => ({ _id: `t${i}`, name, questions: Array.from({ length: 6 + i * 3 }, () => questions[0]) }))
const termTemplates = [['Toxina botulínica', { suggested: true }], ['Preenchimento com ácido hialurônico', { suggested: true, signed: true, lastSignedAt: at(9, 0, -40) }], ['Uso de imagem', {}], ['Bioestimulador de colágeno', {}], ['Peeling químico', {}], ['Laser para manchas', {}], ['Microagulhamento', {}]].map(([name, extra], i) => ({ _id: `mt${i}`, name, updatedAt: at(9, 0, -30 - i), ...extra }))
const timeline = [
  { _id: 'h1', action: 'CREATED', timestamp: at(9, 12, -4), user: { _id: 'me', name: 'Ana Souza' }, description: 'Agendamento criado.' },
  { _id: 'h2', action: 'REMINDER_SENT', timestamp: at(10, 0, -1), description: 'Lembrete enviado pelo WhatsApp.' },
  { _id: 'h3', action: 'UPDATED', timestamp: at(15, 40, -1), user: doctors[0], description: 'Horário alterado de 14:00 para 15:30.' },
]
const visit = (extra = {}) => ({ _id: 'a5', status: 'Agendado', startTime: at(15, 30, 1), endTime: at(16, 15, 1), patient, doctor: doctors[0], type: 'Consulta Normal', notes: 'Quer suavizar as linhas da testa antes de um casamento.', timeline, unitId: 'un1', sendReminder: true, ...extra })
const eventOf = item => ({ start: item.startTime, end: item.endTime, originalEvent: item })
const done = [
  { _id: 'd1', procedureId: 'pr0', name: 'Toxina botulínica', quantity: 1, unitType: 'FIXED', originalValue: 1200, finalValue: 1080, discountValue: 120 },
  { _id: 'd2', procedureId: 'pr1', name: 'Preenchimento labial', quantity: 1, unitType: 'ML', originalValue: 1450, finalValue: 1450, discountValue: 0 },
]
const conflicts = [
  { appointmentId: 'c1', patientName: 'Tiago Reis', doctorId: 'u3', doctorName: 'Dr. Carlos Mendes', status: 'Confirmado', notes: 'Retorno do preenchimento', startTime: at(14, 0, 2), endTime: at(15, 0, 2) },
  { appointmentId: 'c2', patientName: 'Luciana Melo', doctorId: 'u3', doctorName: 'Dr. Carlos Mendes', status: 'Agendado', startTime: at(15, 30, 2), endTime: at(16, 0, 2) },
]

const none = { pagination: { page: 1, pages: 1, limit: 20, total: 0 }, templates: [], budgets: [], procedures: [], patients: [], units: [], kits: [], items: [] }
/** O que só estas janelas pedem. Sem resposta aqui, vale a da prévia geral (data.js). */
export function answerFor({ url = '', method, params = {}, data }, state) {
  if (method !== 'get') {
    if (/\/preview-conflicts$/.test(url)) return { conflictSummary: { conflicts: state === 'ocupado' ? conflicts : [] } }
    const [, kind, id] = url.match(/\/(consent-terms|anamneses)\/patient\/(\w+)$/) || []
    if (kind === 'anamneses') return { anamnesis: { _id: 'n9', patient: id, patientAccessToken: 'previa-anamnese', patientAccessTokenExpires: at(10, 0, 7), template: anamnesisTemplates[0], answers: [], status: 'Pendente' } }
    if (kind) return { term: { _id: 'tc0', status: 'Pendente', deliveryChannel: JSON.parse(data).channel, patientAccessToken: 'previa-termo', patientAccessTokenExpires: at(10, 0, 7), createdAt: at(10, 0), signLink: 'https://exemplo.test/termo/previa-termo' } }
    return null
  }
  if (/\/consent-terms\/patient\/\w+\/\w+\/status$/.test(url)) return { status: 'Pendente', notifiedAt: at(10, 0), createdAt: at(10, 0), expiresAt: at(10, 0, 7) }
  if (/\/consent-terms\/patient\/\w+\/options$/.test(url)) return { patient, procedureNames: params.appointmentId ? ['Toxina botulínica'] : [], templates: state === 'vazio' ? [] : termTemplates }
  if (state === 'vazio' && /(anamnesis-templates|procedures|budgets|patients|budgets\/patient\/\w+)$/.test(url)) return none
  if (/\/anamnesis-templates$/.test(url)) return { templates: anamnesisTemplates }
  if (/\/units$/.test(url)) return { units, defaultUnitId: 'un1' }
  if (/\/check-conflict$/.test(url)) return state === 'ocupado' ? { conflict: true, reason: 'doctor_busy', message: 'O profissional já tem um paciente nesse horário.' } : { conflict: false }
  if (/kits\/sugestao/.test(url)) return { sugestao: { itens: [
    { produtoId: 'e1', nomeProduto: 'Toxina botulínica 100U', quantidadeSugerida: 1, unidadeMedida: 'un', saldoSuficiente: state !== 'ocupado', lotesSugeridos: [{ id: 'l1', loteId: 'l1', numeroLote: 'BTX-2291', dataValidade: at(9, 0, 18), saldoAtual: 4, quantidadeSugeridaNesteLote: 1, vencimentoProximo: true }] },
    { produtoId: 'e2', nomeProduto: 'Agulha 30G', quantidadeSugerida: 2, unidadeMedida: 'un', saldoSuficiente: true, lotesSugeridos: [{ id: 'l3', numeroLote: 'AG-10', dataValidade: at(9, 0, 400), saldoAtual: 180, quantidadeSugeridaNesteLote: 2 }] },
  ], itensSemLote: [] } }
  if (/lotes\/disponiveis/.test(url)) return { lotes: [{ loteId: 'l1', numeroLote: 'BTX-2291', dataValidade: at(9, 0, 18), saldoAtual: 4 }, { loteId: 'l2', numeroLote: 'BTX-2304', dataValidade: at(9, 0, 210), saldoAtual: 12 }, { loteId: 'l4', numeroLote: 'BTX-2310', dataValidade: at(9, 0, 260), saldoAtual: 0 }] }
  if (/\/appointments\/a5$/.test(url)) return { appointment: visit() }
  return null
}

const openClinic = () => { Object.assign(useClinicStore().currentClinic, { workingHours: useClinicStore().currentClinic.workingHours.map(day => ({ ...day, isOpen: day.day !== 'Domingo' })) }) }
const connect = () => { useCrmStore().getInitialStatus = async () => { useCrmStore().status = 'connected' } }
const detail = (extra, props = {}) => ({ load: () => import('@/components/pages/dashboard/AppointmentDetailsModal.vue'), props: state => ({ event: eventOf(visit(extra)), hasPrevious: true, hasNext: true, currentIndex: 2, totalCount: 9, loading: state === 'carregando', error: state === 'erro' ? 'O agendamento não carregou. Confira a internet e tente de novo.' : '', ...props }) })
const schedule = props => ({ load: () => import('@/components/pages/dashboard/CreateAppointmentModal.vue'), before: async () => { openClinic(); await usePatientsStore().fetchAllPatients(1, 100) }, props: () => props })
const answers = [
  { qId: 'q1', title: 'Tem alguma alergia?', questionType: 'yes_no', conditionalQuestions: [{ showWhenAnswerIs: true, questions: [{ qId: 'q1a', title: 'Alergia a quê?', questionType: 'text' }] }] },
  { qId: 'q2', title: 'Já fez algum procedimento no rosto?', questionType: 'yes_no' }, { qId: 'q3', title: 'O que mais incomoda hoje?', questionType: 'text' },
  { qId: 'q4', title: 'Usa remédio todos os dias?', questionType: 'yes_no' }, { qId: 'q5', title: 'Tipo de pele', questionType: 'multiple_choice', options: ['Seca', 'Mista', 'Oleosa'] },
]
const answered = isEditing => ({ load: () => import('@/components/pages/dashboard/AnamnesisAnswersModal.vue'), props: state => ({ isOpen: true, isEditing, anamnesis: { _id: 'n1', patient, updatedAt: at(9, 0, -2), template: { _id: 't1', name: 'Anamnese facial', questions: state === 'vazio' ? undefined : answers }, answers: state === 'vazio' ? [] : [{ qId: 'q1', answer: true }, { qId: 'q1a', answer: 'Dipirona' }, { qId: 'q2', answer: false }, { qId: 'q3', answer: 'Linhas da testa quando sorrio e um pouco de olheira.' }, { qId: 'q5', answer: 'Mista' }] } }) })
const reading = termId => ({ load: () => import('@/components/pages/pacientes/modals/ViewConsentTermModal.vue'), props: () => ({ patientId: 'p1', termId }) })
export const windows = {
  respostas: answered(false),
  responder: answered(true),
  lerTermo: reading('tc0'),
  lerTermoPendente: reading('tc1'),
  pdf: { load: () => import('@/components/pages/pacientes/modals/PdfPreviewModal.vue'), props: () => ({ pdfUrl: 'about:blank', fileName: 'Prontuário de Paulo Sérgio Alves.pdf' }) },
  anamnese: { load: () => import('@/components/pages/pacientes/modals/AssignAnamnesisModal.vue'), before: connect, props: () => ({ patientId: 'p1', patientName: 'Paulo Sérgio Alves' }) },
  anamneseSemWhatsapp: { load: () => import('@/components/pages/pacientes/modals/AssignAnamnesisModal.vue'), props: () => ({ patientId: 'p1' }) },
  termo: { load: () => import('@/components/pages/pacientes/modals/AssignConsentTermModal.vue'), before: connect, props: () => ({ patientId: 'p1' }) },
  termoAtendimento: { load: () => import('@/components/pages/pacientes/modals/AssignConsentTermModal.vue'), props: () => ({ patientId: 'p1', appointmentId: 'a5' }) },
  agendar: schedule({}),
  agendarNoHorario: schedule({ initialData: { date: at(14, 0, 1), startTime: '14:00' } }),
  remarcar: schedule({ initialData: { ...visit(), _mode: 'rebook' } }),
  retorno: schedule({ initialData: { ...visit(), date: at(9, 0, 15), _mode: 'reschedule' } }),
  detalhes: detail({}),
  detalhesConfirmado: detail({ status: 'Confirmado' }),
  detalhesRealizado: detail({ status: 'Realizado', startTime: at(9, 0, -3), endTime: at(10, 0, -3), returnInDays: 15 }, { totalCount: 0 }),
  detalhesCancelado: detail({ status: 'Cancelado', cancellationReason: 'Paciente desistiu', notes: '', timeline: [] }),
  orcamento: { load: () => import('@/components/modals/BudgetModal.vue'), props: () => ({ patientId: 'p1' }) },
  importar: { load: () => import('@/components/modals/ImportBudgetModal.vue'), props: () => ({ patientId: 'p1', appointmentId: 'a5' }) },
  procedimento: { load: () => import('@/components/modals/AddProcedureModal.vue'), props: () => ({ appointmentId: 'a5', subtitle: 'Paulo Sérgio Alves · hoje, 14:00', existingProcedureIds: ['pr1'] }), on: { save: (own, _, state, draw) => { own.isLoading = true; setTimeout(() => { own.isLoading = false; own.submitError = state === 'erroEnviar' ? { message: 'O servidor não respondeu. Tente de novo.' } : null; draw() }, 900) } } },
  finalizar: { load: () => import('@/components/modals/CheckoutModal.vue'), before: openClinic, props: () => ({ procedures: done, patientId: 'p1', appointmentId: 'a5', patientName: patient.name, appointmentDate: new Date().toLocaleDateString('pt-BR'), appointmentTime: '14:00', agreedPayments: [{ method: 'PIX', amountCents: 150000 }, { method: 'CARTAO_CREDITO', amountCents: 103000, installments: 3 }] }), on: { confirm: (own, _, state, draw) => { own.isLoading = true; setTimeout(() => { own.isLoading = false; own.submitError = state === 'erroEnviar' ? 'A conexão caiu antes de salvar. Tente de novo.' : ''; draw() }, 900) } } },
  bloqueio: { load: () => import('@/components/pages/calendario/ScheduleBlockModal.vue'), before: openClinic },
  editarBloqueio: { load: () => import('@/components/pages/calendario/ScheduleBlockModal.vue'), before: openClinic, props: () => ({ initialData: { _id: 'b1', title: 'Curso', doctor: doctors[1], startAt: at(9, 0, 3), endAt: at(12, 0, 3), notes: 'Congresso em São Paulo' } }) },
  conflitos: { load: () => import('@/components/pages/calendario/ScheduleBlockConflictResolutionDrawer.vue'), before: openClinic, props: () => ({ blockId: 'b1', blockTitle: 'Curso', initialConflicts: conflicts }) },
}

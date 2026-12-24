import { reactive, ref } from 'vue'
const now = () => new Date().toISOString()
const history = () => [
  { id: 'agenda', title: 'Minha agenda de hoje', lastMessagePreview: 'Vamos organizar os atendimentos de hoje.', updatedAt: now() },
  { id: 'retornos', title: 'Retornos dos pacientes', lastMessagePreview: 'Pacientes para acompanhamento administrativo.', updatedAt: now() },
  { id: 'resultados', title: 'Resultados da clínica', lastMessagePreview: 'Um panorama do período consultado.', updatedAt: new Date(Date.now() - 86400000).toISOString() },
]
const question = text => ({ id: 'q-' + Date.now(), role: 'user', content: text, createdAt: now() })
const answer = (content, metadata = {}) => ({ id: 'a-' + Date.now(), role: 'assistant', content, metadata, createdAt: now() })
const auth = reactive({ user: { _id: 'preview', name: 'Guilherme Exemplo', role: 'owner', clinic: 'preview' } })
const context = ref(null)
const reportPage = (page = 1) => ({ type: 'patient_list', entityType: 'patient', title: 'Pacientes por último procedimento', value: 23, definition: 'Exemplo fictício: última realização há mais de três meses.', items: Array.from({ length: page === 3 ? 3 : 10 }, (_, index) => ({ id: String((page - 1) * 10 + index + 1).padStart(24, '0'), name: `Paciente exemplo ${(page - 1) * 10 + index + 1}`, lastProcedureAt: '2026-01-15T15:00:00Z' })), exportId: 'preview-report', report: { id: 'preview-report', version: 1, total: 23, page, pageSize: 10, columns: [{ key: 'name', label: 'Paciente', type: 'patient' }, { key: 'lastProcedureAt', label: 'Realizado em', type: 'date' }] } })
const appointmentReportPage = (page = 1) => ({
  type: 'appointment_list', entityType: 'patient', title: 'Atendimentos em aberto',
  definition: '01/11/2026 a 30/11/2026. Agendados, confirmados e iniciados.',
  items: Array.from({ length: page === 1 ? 10 : 2 }, (_, index) => ({
    id: String(index % 3 + 1).padStart(24, '0'), rowId: String((page - 1) * 10 + index + 100).padStart(24, '0'),
    name: `Paciente exemplo ${index % 3 + 1}`, professional: 'Dra. Exemplo',
    startLabel: `${String((page - 1) * 10 + index + 1).padStart(2, '0')}/11/2026 09:00`,
    status: ['Agendado', 'Confirmado', 'Iniciado'][index % 3],
  })),
  report: { id: 'preview-appointments', page, pageSize: 10, total: 12, entityLabel: 'atendimento', entityPlural: 'atendimentos', columns: [{ key: 'name', label: 'Paciente', type: 'patient' }, { key: 'startLabel', label: 'Atendimento', type: 'appointment' }, { key: 'professional', label: 'Profissional', type: 'text' }, { key: 'status', label: 'Situação', type: 'text' }] },
})
export const state = reactive({ isAvailable: true, isOpen: true, isSending: false, isLoading: false, isLoadingMore: false, error: null, messages: [], conversations: history(), activeConversationId: null, nextCursor: null, messagesCursor: null,
  async initialize() {},
  async loadReportPage(_conversationId, reportId, page) { return reportId === 'preview-appointments' ? appointmentReportPage(page) : reportPage(page) },
  async searchConversations(search = '') { return { conversations: state.conversations.filter(item => item.title.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))), nextCursor: null } },
  async updateConversation(id, changes) { const item = state.conversations.find(item => item.id === id); if (item) { Object.assign(item, changes.title ? { title: changes.title } : { pinnedAt: changes.pinned ? now() : null }); state.conversations.sort((a, b) => Number(!!b.pinnedAt) - Number(!!a.pinnedAt)); } return item },
  startNewConversation() { state.messages = []; state.activeConversationId = null; state.error = null },
  async selectConversation(id) { state.activeConversationId = id; state.messages = [question('Como está a minha agenda hoje?'), answer('Vamos organizar seu dia. Posso consultar sua agenda, buscar pacientes e ajudar com os resultados da clínica.\n\nEsta é uma **prévia com dados fictícios**.')] },
  async deleteConversation(id) { state.conversations = state.conversations.filter(item => item.id !== id); if (state.activeConversationId === id) state.startNewConversation() },
  async sendMessage(text) {
    state.messages.push(question(text)); state.isSending = true
    await new Promise(resolve => setTimeout(resolve, 1200))
    state.messages.push(answer('Tudo pronto para cuidar da sua rotina.\n\nNa versão integrada, consulto os dados da clínica de acordo com as suas permissões. Esta prévia é somente visual.'))
    state.isSending = false
  },
  async retryMessage() {}, async loadMore() {}, async loadMessages() {}, async loadOlderMessages() {},
  async confirmAction(message, confirmation) { confirmation.status = 'success' },
  async cancelAction(message, confirmation) { confirmation.status = 'cancelled' },
})
export const useAuthStore = () => auth
export const useLiaStore = () => state
export const useLiaPageContext = () => context
// Prévia visual: tudo liberado, sem permissão real.
export const usePermissionsStore = () => ({ isReady: true, can: () => true, canAny: () => true, canAll: () => true })
export const submitLiaFeedback = async (_conversationId, _messageId, feedback) => ({ data: { feedback: { kind: feedback.kind, vote: feedback.vote, status: 'new' } } })
export const downloadLiaReport = async (_conversationId, _reportId, format) => { await new Promise(resolve => setTimeout(resolve, 900)); if (format === 'pdf') throw { response: { status: 403, data: { message: 'Exemplo: seu acesso atual não permite baixar este relatório.' } } }; return { data: new Blob(['Arquivo fictício da prévia']) } }
export const transcribeLiaAudio = async () => ({ data: { text: 'Como está minha agenda hoje? Esta é uma transcrição fictícia da prévia.' } })
export function scenario(name) {
  state.startNewConversation(); state.conversations = history(); state.isOpen = true
  if (name === 'empty-history') { state.conversations = []; return }
  if (name === 'conversation') { void state.selectConversation('agenda'); return }
  if (name === 'report') { state.activeConversationId = 'retornos'; state.messages = [question('Quero um relatório por procedimento e período.'), answer('Confira o resultado abaixo.', { analyticsCards: [reportPage()], suggestions: [{ label: 'Ver outro período', prompt: 'Quero consultar outro período.' }, { label: 'Consultar agenda', prompt: 'Como está minha agenda de hoje?' }] })]; return }
  if (name === 'files') { state.activeConversationId = 'resultados'; state.messages = [question('Baixa isso em planilha.'), answer('Baixando **Relatório da clínica** em planilha. Se o download não começar, use o botão abaixo.', { exports: [{ reportId: 'preview-files', format: 'xlsx', title: 'Relatório da clínica' }] })]; return }
  if (name === 'clinic-report') { state.activeConversationId = 'resultados'; state.messages = [question('Faz o relatório completo de novembro.'), answer('Pronto. Relatório da clínica, 01/11/2026 a 30/11/2026. Abaixo está o resumo; as tabelas completas vão na planilha ou no PDF.\n\nFicou de fora: funil (o funil está desligado nesta clínica).', { analyticsCards: [{ type: 'clinic_report', title: 'Relatório da clínica', exportId: 'preview-clinic', period: { label: 'custom', from: '2026-11-01T03:00:00Z', to: '2026-12-01T02:59:59Z' }, sections: [
    { key: 'atendimentos', title: 'Atendimentos', metrics: [{ label: 'Total', value: 148, type: 'number', previous: 131 }, { label: 'Realizados', value: 124, type: 'number', previous: 112 }, { label: 'Faltas', value: 9, type: 'number', previous: 12 }, { label: 'Taxa de faltas', value: 6.8, type: 'percent' }] },
    { key: 'financeiro', title: 'Recebimentos', metrics: [{ label: 'Recebido de pacientes', value: 4820000, type: 'currency_cents', previous: 4390000 }, { label: 'Saldo a receber do período', value: 910000, type: 'currency_cents' }], note: 'Recebido é o que entrou menos estornos.' },
    { key: 'contas_pagar', title: 'Contas a pagar', metrics: [{ label: 'Pago no período', value: 1730000, type: 'currency_cents' }] },
    { key: 'estoque', title: 'Estoque', metrics: [{ label: 'Abaixo do mínimo', value: 3, type: 'number' }], note: 'Posição de hoje; o estoque não depende do período escolhido.' },
  ] }] })]; return }
  if (name === 'appointment-report') { state.activeConversationId = 'agenda'; state.messages = [question('Liste os atendimentos do mês abertos e não finalizados.'), answer('Confira os atendimentos em aberto do período.', { analyticsCards: [appointmentReportPage()] })]; return }
  if (name === 'product-help') { state.activeConversationId = 'ajuda'; state.messages = [question('Como configuro um modelo de termo novo?'), answer('**Modelos de termos**\n\n1. Abra Configurações → Termos de Consentimento e clique em Criar Novo Modelo.\n2. Preencha Nome do Modelo e Conteúdo do Termo.\n3. Confira o conteúdo e clique em Criar Modelo.', { navigation: [{ id: 'consent-templates', label: 'Abrir Modelos de Termos', to: '/?settings=1&tab=termos' }, { id: 'consent-template-create', label: 'Criar modelo de termo', to: '/?settings=1&tab=termos&create=1' }] })]; return }
  if (name === 'chart') state.messages = [question('Como foram os atendimentos neste período?'), answer('Aqui está a distribuição por data dos atendimentos retornados pela consulta.', { analyticsCards: [
    { type: 'ranking', title: 'Atendimentos realizados', total: 124, period: { from: '2026-11-01T03:00:00Z', to: '2026-11-07T02:59:59Z' }, items: [{ name: '2026-11-01', value: 12 }, { name: '2026-11-02', value: 24 }, { name: '2026-11-03', value: 18 }, { name: '2026-11-04', value: 30 }, { name: '2026-11-05', value: 17 }, { name: '2026-11-06', value: 23 }], source: 'Dados inteiramente fictícios para prévia visual.' },
    { type: 'ranking', title: 'Recebido por paciente', total: 1480000, unit: 'BRL_CENTS', period: { label: 'all_time' }, items: [{ id: '1', name: 'Paciente exemplo A', value: 650000 }, { id: '2', name: 'Paciente exemplo B', value: 480000 }, { id: '3', name: 'Paciente exemplo C', value: 350000 }] },
  ] })]
  if (name === 'action') state.messages = [question('Prepare um atendimento para a paciente exemplo.'), answer('Confira os detalhes. O atendimento só será criado depois da sua confirmação.', { confirmation: { id: 'preview-action', status: 'pending', type: 'create_appointment', patientName: 'Paciente de demonstração', professionalName: 'Profissional exemplo', startAt: '2030-01-15T17:00:00Z', timezone: 'America/Sao_Paulo' } })]
  if (name === 'error') { state.messages = [question('Ver minha agenda')]; state.error = 'Exemplo de indisponibilidade temporária. Tente novamente em instantes.' }
}

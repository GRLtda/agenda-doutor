import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHashHistory } from 'vue-router'
import '@/assets/css/global.css'
import { useAuthStore } from '@/stores/auth'
import { usePermissionsStore } from '@/stores/permissions'
import { useClinicStore } from '@/stores/clinic'
import apiClient from '@/api'
import { clickOutside } from '@/directives/click-outside'
import Preview from './Preview.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/marketing/chat' },
    { path: '/marketing/chat', name: 'marketing-chat', component: () => import('@/views/pages/marketing/pages/ChatView.vue') },
    { path: '/marketing/chat/depuracao', name: 'marketing-chat-debug', component: () => import('@/views/pages/marketing/pages/ChatDebugView.vue') },
    { path: '/marketing/funil', name: 'marketing-funil', component: () => import('@/views/pages/marketing/pages/FunnelView.vue'), meta: { padded: true } },
    { path: '/marketing/mensagens', name: 'marketing-mensagens', component: () => import('@/views/pages/marketing/pages/MessagesTab.vue'), meta: { padded: true } },
    { path: '/marketing/modelos', name: 'marketing-modelos', component: () => import('@/views/pages/marketing/pages/TemplatesTab.vue'), meta: { padded: true } },
    { path: '/marketing/logs', name: 'marketing-logs', component: { render: () => h('div', 'Histórico fora da prévia.') } },
    // Referências visuais: Workflows para mensagens, Atendimentos para o funil.
    { path: '/workflows', name: 'workflows', component: () => import('@/views/pages/workflows/WorkflowsListView.vue'), meta: { padded: true } },
    { path: '/atendimentos', name: 'atendimentos', component: () => import('@/views/pages/atendimentos/AppointmentsView.vue'), meta: { padded: true } },
    { path: '/outra', name: 'outra', component: { render: () => h('div', { style: 'padding:2rem' }, [h('h1', { style: 'font-size:1.5rem;font-weight:700' }, 'Outra tela do CRM'), h('p', 'O balão do chat fica no canto inferior direito.')]) } },
    { path: '/:rest(.*)*', component: { render: () => h('div', { style: 'padding:2rem' }, 'Fora da prévia.') } },
  ],
})

const app = createApp(Preview)
const pinia = createPinia()
app.use(pinia)
app.use(router)
app.directive('click-outside', clickOutside)

const auth = useAuthStore()
auth.user = { id: 'me', _id: 'me', name: 'Ana Souza', role: 'owner', clinic: { plan: 'premium' } }
auth.accessToken = 'preview'
auth.isTokenExpiringSoon = () => false // sessão falsa nunca vence
// Perfil dono: libera Agendar e Cadastrar paciente na prévia.
usePermissionsStore().applyFromServer({ isOwner: true, permissions: ['atendimentos.create', 'atendimentos.view', 'atendimentos.edit', 'atendimentos.cancelar', 'atendimentos.iniciar', 'marketing.conexao', 'marketing.view', 'marketing.edit', 'workflows.view', 'workflows.edit', 'pacientes.create', 'pacientes.view', 'funil.view', 'funil.edit', 'financeiro.valores', 'chat.read'] })
// Nada sai do PC: toda chamada fora do chat (ex.: tela de agendamento) recebe uma resposta vazia.
// ?encaixe=1: todo horário aparece com o profissional ocupado, para ver o aviso de encaixe.
const busy = new URLSearchParams(location.search).has('encaixe')
const at = hour => { const d = new Date(); d.setHours(hour, 0, 0, 0); return d.toISOString() }
const appointments = [['Carla Nunes', 'Agendado', 9], ['Paulo Sérgio', 'Agendado', 10], ['Renata Lima', 'Confirmado', 11], ['Tiago Reis', 'Iniciado', 13], ['Luciana Melo', 'Realizado', 14], ['Beatriz Campos', 'Não Compareceu', 15]]
  .map(([name, status, hour], i) => ({ _id: `a${i}`, status, startTime: at(hour), endTime: at(hour + 1), sendReminder: i === 1, patient: { _id: `p${i}`, name, phone: '81900000000', countryCode: '55' } }))
const names = { APPOINTMENT_CONFIRMATION: 'Consulta Confirmada', APPOINTMENT_1_DAY_BEFORE: 'Lembrete 1 Dia Antes', APPOINTMENT_2_HOURS_BEFORE: 'Lembrete 2 Horas Antes', APPOINTMENT_RESCHEDULE_CONFLICT: 'Mensagem de Reagendamento', PATIENT_BIRTHDAY: 'Feliz Aniversário', ANAMNESIS_ASSIGNMENT: 'Mensagem Anamnese', CONSENT_TERM_ASSIGNMENT: 'Envio de Termo de Consentimento', BUDGET_WHATSAPP: 'Envio de Orçamento' }
const messageTemplates = Object.values(names).map((name, i) => ({ _id: `m${i}`, name, content: 'Olá, {primeiro_nome}!\nSua consulta com {nome_medico} é em {data_consulta} às {hora_consulta}.\n\nEndereço: {endereco_clinica}', interactive: { enabled: i === 1, type: 'buttons', buttons: [{ displayText: 'Confirmar presença' }] } }))
const messageSettings = Object.keys(names).map((type, i) => ({ _id: `s${i}`, type, isActive: i !== 4, template: messageTemplates[i] }))
const workflows = ['Retorno após procedimento', 'Boas-vindas ao agendar', 'Convite para remarcar'].map((name, i) => ({ _id: `w${i}`, name, description: 'Fluxo de exemplo da prévia.', status: i ? 'inactive' : 'active' }))
const crm = config => {
  if (/\/crm\/templates$/.test(config.url)) return { templates: messageTemplates, pagination: { pages: 1 } }
  if (/\/workflows\/definitions$/.test(config.url)) return workflows
  if (!/\/crm\/settings$/.test(config.url)) return null
  if (config.method !== 'post') return { availableTypes: [...Object.keys(names), 'WORKFLOW_AUTOMATION'], settings: messageSettings }
  const { type, templateId, isActive } = JSON.parse(config.data)
  return { setting: { type, isActive, template: messageTemplates.find(item => item._id === templateId) } }
}
apiClient.defaults.adapter = async config => crm(config) ? ({ data: { success: true, data: crm(config) }, status: 200, statusText: 'OK', headers: {}, config }) : /\/appointments$/.test(config.url) ? ({ data: { success: true, data: { appointments, pagination: { page: 1, pages: 1 } } }, status: 200, statusText: 'OK', headers: {}, config }) : ({ data: { data: busy && /check-conflict/.test(config.url) ? { conflict: true, reason: 'doctor_busy' } : [], units: [] }, status: 200, statusText: 'OK', headers: {}, config })
useClinicStore().currentClinic = { _id: 'cl1', name: 'Clínica da prévia', staff: [{ _id: 'u3', name: 'Dr. Carlos Mendes', role: 'medico' }], workingHours: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'].map(day => ({ day, startTime: '00:00', endTime: '23:59', isOpen: true })) }
app.mount('#app')

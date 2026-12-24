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
    // Referência visual do funil.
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
usePermissionsStore().applyFromServer({ isOwner: true, permissions: ['atendimentos.create', 'atendimentos.view', 'atendimentos.edit', 'atendimentos.cancelar', 'atendimentos.iniciar', 'marketing.conexao', 'pacientes.create', 'pacientes.view', 'funil.view', 'funil.edit', 'financeiro.valores', 'chat.read'] })
// Nada sai do PC: toda chamada fora do chat (ex.: tela de agendamento) recebe uma resposta vazia.
// ?encaixe=1: todo horário aparece com o profissional ocupado, para ver o aviso de encaixe.
const busy = new URLSearchParams(location.search).has('encaixe')
const at = hour => { const d = new Date(); d.setHours(hour, 0, 0, 0); return d.toISOString() }
const appointments = [['Carla Nunes', 'Agendado', 9], ['Paulo Sérgio', 'Agendado', 10], ['Renata Lima', 'Confirmado', 11], ['Tiago Reis', 'Iniciado', 13], ['Luciana Melo', 'Realizado', 14], ['Beatriz Campos', 'Não Compareceu', 15]]
  .map(([name, status, hour], i) => ({ _id: `a${i}`, status, startTime: at(hour), endTime: at(hour + 1), sendReminder: i === 1, patient: { _id: `p${i}`, name, phone: '81900000000', countryCode: '55' } }))
apiClient.defaults.adapter = async config => /\/appointments$/.test(config.url) ? ({ data: { success: true, data: { appointments, pagination: { page: 1, pages: 1 } } }, status: 200, statusText: 'OK', headers: {}, config }) : ({ data: { data: busy && /check-conflict/.test(config.url) ? { conflict: true, reason: 'doctor_busy' } : [], units: [] }, status: 200, statusText: 'OK', headers: {}, config })
useClinicStore().currentClinic = { _id: 'cl1', name: 'Clínica da prévia', staff: [{ _id: 'u3', name: 'Dr. Carlos Mendes', role: 'medico' }], workingHours: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'].map(day => ({ day, startTime: '00:00', endTime: '23:59', isOpen: true })) }
app.mount('#app')

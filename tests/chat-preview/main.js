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
    { path: '/marketing/funil', name: 'marketing-funil', component: () => import('@/views/pages/marketing/pages/FunnelView.vue') },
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
usePermissionsStore().applyFromServer({ isOwner: true, permissions: ['atendimentos.create', 'marketing.conexao', 'pacientes.create', 'pacientes.view', 'funil.view', 'funil.edit', 'financeiro.valores', 'chat.read'] })
// Nada sai do PC: toda chamada fora do chat (ex.: tela de agendamento) recebe uma resposta vazia.
// ?encaixe=1: todo horário aparece com o profissional ocupado, para ver o aviso de encaixe.
const busy = new URLSearchParams(location.search).has('encaixe')
apiClient.defaults.adapter = async config => ({ data: { data: busy && /check-conflict/.test(config.url) ? { conflict: true, reason: 'doctor_busy' } : [], units: [] }, status: 200, statusText: 'OK', headers: {}, config })
useClinicStore().currentClinic = { _id: 'cl1', name: 'Clínica da prévia', staff: [{ _id: 'u3', name: 'Dr. Carlos Mendes', role: 'medico' }], workingHours: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'].map(day => ({ day, startTime: '00:00', endTime: '23:59', isOpen: true })) }
app.mount('#app')

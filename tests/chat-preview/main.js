import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHashHistory } from 'vue-router'
import '@/assets/css/global.css'
import { useAuthStore } from '@/stores/auth'
import { clickOutside } from '@/directives/click-outside'
import Preview from './Preview.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/marketing/chat' },
    { path: '/marketing/chat', name: 'marketing-chat', component: () => import('@/views/pages/marketing/pages/ChatView.vue') },
    { path: '/marketing/chat/depuracao', name: 'marketing-chat-debug', component: () => import('@/views/pages/marketing/pages/ChatDebugView.vue') },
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
app.mount('#app')

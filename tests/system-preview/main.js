import axios from 'axios'
import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHashHistory, RouterView } from 'vue-router'
import { autoAnimatePlugin } from '@formkit/auto-animate/vue'
import '@/assets/css/normalize.css'
import '@/assets/css/global.css'
import dashboardRoutes from '@/router/dashboard'
import apiClient from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useClinicStore } from '@/stores/clinic'
import { usePermissionsStore } from '@/stores/permissions'
import { ALL_PERMISSION_KEYS } from '@/permissions/catalog'
import { clickOutside } from '@/directives/click-outside'
import { phoneMask } from '@/directives/phone-mask'
import { cpfMask } from '@/directives/cpf-mask'
import { cnpjMask } from '@/directives/cnpj-mask'
import { cepMask } from '@/directives/cep-mask'
import { vCan } from '@/directives/can'
import { clinic, respond } from './data.js'

// Nada sai do PC: toda chamada recebe uma cópia da resposta em memória, como numa API de verdade.
// A espera imita a internet, para dar para ver o carregamento. `window.espera = 5000` no console deixa mais lento.
window.espera = +sessionStorage.getItem('espera') || 900
sessionStorage.removeItem('espera')
// Endereços é a única rota lida direto do corpo, sem o `data` no meio.
const envelope = data => ({ success: true, data, ...(data?.units && data) })
apiClient.defaults.adapter = async config => (await new Promise(done => setTimeout(done, window.espera)), { data: envelope(structuredClone(respond(config))), status: 200, statusText: 'OK', headers: {}, config })

// CEP também é inventado: 50000-000 acha, qualquer outro não.
axios.defaults.adapter = async config => { await new Promise(done => setTimeout(done, window.espera)); if (config.url.endsWith('/50000000')) return { data: { street: 'Rua das Acácias', neighborhood: 'Boa Vista', city: 'Recife', state: 'PE' }, status: 200, statusText: 'OK', headers: {}, config }; throw new Error('CEP não encontrado (prévia)') }

const app = createApp({ render: () => h(RouterView) })
app.use(createPinia())
app.use(autoAnimatePlugin)
for (const [name, directive] of Object.entries({ 'click-outside': clickOutside, 'phone-mask': phoneMask, 'cpf-mask': cpfMask, 'cnpj-mask': cnpjMask, 'cep-mask': cepMask, can: vCan })) app.directive(name, directive)

const auth = useAuthStore()
auth.user = { id: 'me', _id: 'me', name: 'Ana Souza', email: 'ana@exemplo.test', role: 'owner', clinic }
auth.accessToken = 'preview'
auth.isTokenExpiringSoon = () => false
usePermissionsStore().applyFromServer({ isOwner: true, permissions: ALL_PERMISSION_KEYS })
useClinicStore().currentClinic = clinic

const router = createRouter({ history: createWebHashHistory(), routes: [...dashboardRoutes, { path: '/:rest(.*)*', component: { render: () => h('p', 'Fora da prévia.') } }] })
app.use(router)
app.mount('#app')
setTimeout(() => { window.espera = Math.min(window.espera, 900) }, 5500)

// Conversa com a página de antes e depois (comparar.js): tela, rolagem e teclas.
if (window.parent !== window) {
  const shell = 'http://127.0.0.1:5191'
  const send = (type, value) => window.parent.postMessage({ type, value }, shell)
  const scroller = () => document.querySelector('.main-content')
  router.afterEach(to => send('rota', `#${to.fullPath}`))
  // Só a versão sob o mouse manda a rolagem, senão uma puxaria a outra de volta.
  document.addEventListener('scroll', event => { if (event.target === scroller() && document.documentElement.matches(':hover')) send('rolagem', event.target.scrollTop) }, true)
  document.addEventListener('keydown', event => { if (!event.target.closest('input, textarea, select, [contenteditable]') && /^[123h]$/i.test(event.key)) send('tecla', event.key) })
  addEventListener('message', event => {
    if (event.origin !== shell) return
    if (event.data.type === 'rota' && event.data.value !== `#${router.currentRoute.value.fullPath}`) router.replace(event.data.value.slice(1))
    if (event.data.type === 'carregamento') { sessionStorage.setItem('espera', 5000); location.reload() }
    if (event.data.type === 'rolagem') scroller()?.scrollTo({ top: event.data.value })
  })
}

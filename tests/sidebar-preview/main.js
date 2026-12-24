import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import '@/assets/css/global.css'
import { useAuthStore } from '@/stores/auth'
import { useLayoutStore } from '@/stores/layout'
import { useCrmStore } from '@/stores/crm'
import { clickOutside } from '@/directives/click-outside'
import Preview from './Preview.vue'

const params = new URLSearchParams(window.location.search)

// Todas as rotas da sidebar apontam para uma página vazia; só importa qual está ativa.
const Page = { template: '<div></div>' }
const paths = [
  '/', '/calendario', '/atendimentos', '/pacientes', '/anamneses', '/termos', '/galeria',
  '/procedimentos', '/financeiro', '/financeiro/receber', '/financeiro/pagar', '/financeiro/caixa',
  '/marketing/mensagens', '/marketing/modelos', '/marketing/conexao', '/marketing/logs',
  '/workflows', '/estoque', '/estoque/produtos', '/estoque/lotes', '/estoque/movimentacoes',
  '/estoque/kits', '/suporte',
]
const router = createRouter({
  history: createMemoryHistory(),
  routes: paths.map(path => ({
    path,
    name: path === '/' ? 'resumo-dashboard' : path,
    component: Page,
  })),
})
router.push(params.get('rota') || '/')

const app = createApp(Preview)
const pinia = createPinia()
app.use(pinia)
app.use(router)
app.directive('click-outside', clickOutside)

const auth = useAuthStore()
auth.user = {
  _id: 'me',
  name: 'Ana Souza',
  email: 'ana@exemplo.com',
  role: 'owner',
  clinic: { name: 'Clínica Exemplo', plan: 'premium' },
  novidades: { versao: '1.10.0', data: '2026-12-23', nova: params.get('nova') === '1' },
}
useLayoutStore().isSidebarCollapsed = params.get('recolhida') !== '0'
if (params.get('erro-whatsapp') === '1') useCrmStore().connectionError = 'preview'

app.mount('#app')

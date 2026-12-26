// Monta uma tela de estoque com a rota e a loja de verdade; só a API é trocada. Cada teste passa o seu `api` (vi.hoisted).
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { grantAllPermissions } from './grantAllPermissions'

const DAY = 86400000
/** Validade daqui a tantos dias, gravada como a API grava. */
export const inDays = days => { const now = new Date(); return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12) + days * DAY).toISOString() }
export const product = (_id, nome, extra = {}) => ({ _id, nome, unidadeMedida: 'UNIDADE', aceitaFracao: false, ativo: true, quantidadeMinima: 10, ...extra })
export const lot = (_id, produtoId, saldoAtual, days, extra = {}) => ({ _id, produtoId, numeroLote: _id.toUpperCase(), saldoAtual, saldoInicial: 20, status: 'ATIVO', dataValidade: inDays(days), ...extra })
export const page = (key, items, pages = 1) => ({ data: { success: true, data: { [key]: items, pagination: { page: 1, limit: 100, total: items.length, pages } } } })
export const refuse = (status, error) => Object.assign(new Error('x'), { response: { status, data: { success: false, error } } })

const stubs = {
  StepDrawer: { props: ['title', 'error'], template: '<div class="drawer"><b>{{ title }}</b><slot /><p>{{ error }}</p><button class="finish" @click="$emit(\'finish\')" /></div>' },
  AppDropdownActions: { template: '<div><slot :close="() => {}" /></div>' },
  Teleport: true,
}
export async function openStock(view, path) {
  setActivePinia(createPinia())
  grantAllPermissions()
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [['/estoque', 'estoque-dashboard'], ['/estoque/produtos', 'estoque-produtos'], ['/estoque/produtos/:id', 'estoque-produto-detalhe'], ['/estoque/lotes', 'estoque-lotes'], ['/estoque/movimentacoes', 'estoque-movimentacoes'], ['/estoque/kits', 'estoque-kits']]
      .map(([address, name]) => ({ path: address, name, component: view })),
  })
  router.push(path)
  await router.isReady()
  const wrapper = mount(view, { attachTo: document.body, global: { plugins: [router], stubs } })
  await flushPromises()
  return { wrapper, router }
}
export const buttonOf = (wrapper, text) => wrapper.findAll('button').find(button => button.text() === text)

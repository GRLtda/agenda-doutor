// Monta Contas e Caixa com a API simulada, endereço de verdade (simulado) e janelas que só repassam os eventos.
import { vi } from 'vitest'
import { reactive } from 'vue'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'

export const answer = data => ({ data: { data: structuredClone(data) } })
export const money = text => text.replace(/\s/g, ' ')
export const owner = { _id: 'owner', name: 'Dra. Ana', role: 'owner' }
export const doctor = { _id: 'doctor', name: 'Dr. Bruno', role: 'medico' }

export function prepareBrowser() {
  vi.useFakeTimers({ now: new Date(2026, 11, 26, 10), toFake: ['Date'] })
  window.matchMedia = query => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} }
}
/** Rota simulada: replace muda o endereço, como o roteador faz. */
export function fakeRouter(name, query = {}) {
  const route = reactive({ name, query })
  return { route, replace: vi.fn(({ query: next }) => { route.query = next }) }
}
export async function openScreen(component, props = {}) {
  const pass = (name, props, emits) => ({ name, props, emits, template: '<div />' })
  const wrapper = mount(component, {
    props, attachTo: document.body,
    global: {
      directives: { 'auto-animate': {} },
      stubs: {
        RouterLink: RouterLinkStub,
        PopoverPortal: { template: '<div><slot /></div>' },
        AppConfirmDialog: { name: 'AppConfirmDialog', props: ['modelValue', 'title', 'description', 'loading'], emits: ['confirm', 'update:modelValue'], template: '<div v-if="modelValue"><slot /></div>' },
        AppDropdownActions: { props: ['disabled'], template: '<div class="menu-stub"><slot :close="() => {}" /></div>' },
        FinanceiroContaDrawer: pass('FinanceiroContaDrawer', ['tipo', 'conta', 'categorias', 'loading', 'errors', 'error'], ['save', 'close']),
        FinanceiroBaixaDrawer: pass('FinanceiroBaixaDrawer', ['conta', 'loading', 'error'], ['save', 'close']),
      },
    },
  })
  await flushPromises()
  return wrapper
}

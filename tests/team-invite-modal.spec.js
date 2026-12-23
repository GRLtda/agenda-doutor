// InviteEmployeeModal: convite criado com a mesma celebração da anamnese anexada.
// Documentação: docs/equipe.md
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/api/employees', () => ({
  getEmployeesAndInvites: vi.fn().mockResolvedValue({ data: { activeEmployees: [], pendingInvitations: [] } }),
  inviteEmployee: vi.fn(),
  deactivateEmployee: vi.fn(),
  updateEmployeeRole: vi.fn(),
  cancelInvitation: vi.fn(),
}))
// Sem cargos da clínica o convite usa os modelos (recepcionista, médico, gerente).
vi.mock('@/api/permissions', () => ({ fetchRoles: vi.fn().mockRejectedValue(new Error('offline')) }))
vi.mock('@/services/firebase', () => ({ messaging: null, messagingReady: Promise.resolve(), getToken: vi.fn(), onMessage: vi.fn() }))
// O SideDrawer real usa Teleport e ResizeObserver; aqui só importa o contrato dos slots.
vi.mock('@/components/global/SideDrawer.vue', () => ({
  default: {
    name: 'SideDrawer',
    emits: ['close'],
    setup(_, { slots, emit }) {
      const close = () => emit('close')
      return () => h('div', { class: 'drawer-stub' }, [
        slots.header?.({ close }),
        h('div', { class: 'drawer-body' }, slots.default?.({ close })),
        slots.footer?.({ close }),
      ])
    },
  },
}))
vi.mock('@/components/global/LottieAnimation.vue', () => ({
  __esModule: true, // a tela carrega a animação sob demanda
  default: { props: ['name'], template: '<div class="lottie-stub" :data-name="name" />' },
}))

const api = await import('@/api/employees')
const { useAuthStore } = await import('@/stores/auth')
const { default: InviteEmployeeModal } = await import('@/components/pages/configuracoes/modals/InviteEmployeeModal.vue')

const directives = Object.fromEntries(['phone-mask', 'cpf-mask', 'cnpj-mask', 'cep-mask'].map((n) => [n, {}]))

async function build() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().user = { clinic: { plan: 'premium' } }
  const wrapper = mount(InviteEmployeeModal, { global: { plugins: [pinia], directives } })
  await wrapper.find('input[type="email"]').setValue('maria@clinica.test')
  return wrapper
}

const primary = (wrapper) => wrapper.find('.sd-primary')

async function generate(wrapper) {
  api.inviteEmployee.mockResolvedValue({ data: { invitation: { token: 'abc123' } } })
  await primary(wrapper).trigger('click')
  await flushPromises()
  await nextTick()
}

describe('InviteEmployeeModal: convite criado', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getEmployeesAndInvites.mockResolvedValue({ data: { activeEmployees: [], pendingInvitations: [] } })
  })

  it('mostra a celebração com check, "Tudo pronto", título e detalhes do convite', async () => {
    const wrapper = await build()
    expect(wrapper.find('.success-lottie').exists()).toBe(false)

    await generate(wrapper)

    expect(wrapper.find('.sd-title h2').text()).toBe('Convite criado')
    expect(wrapper.find('.lottie-stub').attributes('data-name')).toBe('check.json')
    expect(wrapper.find('.eyebrow').text()).toBe('Tudo pronto')
    expect(wrapper.find('.confirmation-copy h3').text()).toBe('Convite criado com sucesso')
    expect(wrapper.find('.details-card').text()).toContain('maria@clinica.test')
    expect(wrapper.find('.details-card').text()).toContain('Recepcionista')
  })

  it('mostra o link em campo somente leitura (não é input nativo solto)', async () => {
    const wrapper = await build()
    await generate(wrapper)

    const input = wrapper.find('.link-wrapper input')
    expect(input.element.value).toBe(`${window.location.origin}/e/abc123`)
    expect(input.element.readOnly).toBe(true)
  })

  it('troca de etapa com a transição ds-step', async () => {
    const wrapper = await build()
    expect(wrapper.findComponent({ name: 'Transition' }).props('name')).toBe('ds-step')
  })

  it('copiar muda o botão do cartão e o do rodapé para "Copiado"', async () => {
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const wrapper = await build()
    await generate(wrapper)
    expect(primary(wrapper).text()).toContain('Copiar link')

    await wrapper.find('.link-wrapper button').trigger('click')
    await flushPromises()

    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/e/abc123`)
    expect(wrapper.find('.link-wrapper button').text()).toBe('Copiado')
    expect(primary(wrapper).text()).toContain('Copiado')
    expect(wrapper.find('.info').text()).toContain('Link copiado para a área de transferência.')
  })

  it('erro da API aparece no campo de e-mail e não mostra a celebração', async () => {
    const wrapper = await build()
    api.inviteEmployee.mockRejectedValue({ response: { data: { message: 'Já existe um convite pendente para este e-mail.' } } })
    await primary(wrapper).trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Já existe um convite pendente para este e-mail.')
    expect(wrapper.find('.eyebrow').exists()).toBe(false)
    expect(wrapper.find('.sd-title h2').text()).toBe('Convidar novo membro')
  })
})

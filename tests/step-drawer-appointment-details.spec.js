// Detalhes do agendamento no StepDrawer: ID, contador, ordem dos botões e rodapé.
// Documentação: docs/sidebar-etapas.md
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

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
vi.mock('@/composables/usePermissions', () => ({ usePermissions: () => ({ can: () => true }) }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/api/units', () => ({
  listUnits: vi.fn().mockResolvedValue({ data: { units: [], defaultUnitId: null } }),
  getUnit: vi.fn(),
  formatUnitAddress: () => '',
}))
vi.mock('@/api/workflows', () => ({ default: { getRuns: vi.fn().mockResolvedValue({ data: { data: { pagination: { total: 2 } } } }) } }))
vi.mock('@/composables/useWorkflowPolling', async () => {
  const { ref } = await import('vue')
  return { useWorkflowPolling: () => ({ data: ref({ pagination: { total: 2 } }), refresh: vi.fn() }) }
})
vi.mock('@/stores/appointments', () => ({ useAppointmentsStore: () => ({}) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { clinic: { config: {} } } }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }) }))
vi.mock('@/composables/useStatusBadge.js', () => ({ useStatusBadge: () => ({ badgeClass: '', badgeStyle: {}, displayText: 'Agendado' }) }))

const { default: AppointmentDetailsModal } = await import('@/components/pages/dashboard/AppointmentDetailsModal.vue')

const event = (status = 'Agendado') => ({
  start: '2026-12-07T13:30:00Z',
  originalEvent: {
    _id: '65a1b2c3d4e5f6a7b8c3b3066'.slice(-24),
    status,
    startTime: '2026-12-07T13:30:00Z',
    patient: { _id: 'p1', name: 'Gui', phone: '15555555555' },
    timeline: [],
  },
})

let wrapper
afterEach(() => { wrapper?.unmount(); wrapper = null })
async function build(props = {}) {
  wrapper = mount(AppointmentDetailsModal, {
    props: { event: event(), totalCount: 3, currentIndex: 0, hasNext: true, ...props },
    global: { stubs: { PatientPhoneDisplay: true, CancelAppointmentSheet: true, WorkflowRunsTable: true, WorkflowRunDetails: true, AppSkeleton: true } },
  })
  await flushPromises()
  return wrapper
}

describe('Detalhes do agendamento', () => {
  it('mostra dia e horário sob o título, sem código interno', async () => {
    await build()
    expect(wrapper.find('.sd-title h2').text()).toBe('Detalhes do agendamento')
    expect(wrapper.find('.sd-title p').text()).toMatch(/^07\/12\/2026 às \d{2}:\d{2}$/)
    expect(wrapper.text()).not.toContain('3B3066')
    expect(wrapper.find('.sd-title p').classes()).toContain('is-badge')
  })

  it('não mostra "1 de 0" nem as setas quando não há lista de agendamentos', async () => {
    await build({ totalCount: 0 })
    expect(wrapper.find('.details-count').exists()).toBe(false)
    expect(wrapper.find('[aria-label="Agendamento anterior"]').exists()).toBe(false)
    // As execuções continuam disponíveis.
    expect(wrapper.find('.executions-toggle').exists()).toBe(true)
  })

  it('põe contador, anterior, próximo e ver execuções lado a lado, execuções por último', async () => {
    await build()
    expect(wrapper.find('.details-count').text()).toBe('1 de 3')
    const labels = wrapper.findAll('.details-nav button').map((b) => b.attributes('aria-label'))
    expect(labels).toEqual(['Agendamento anterior', 'Próximo agendamento', 'Ver execuções'])
  })

  it('rodapé: Confirmar, Cancelar e Excluir lado a lado, sem botão Fechar', async () => {
    await build()
    expect(wrapper.find('.sd-back').exists()).toBe(false)
    expect(wrapper.find('.sd-row').classes()).toContain('is-actions')
    expect(wrapper.find('.sd-primary').text()).toContain('Confirmar')
    const actions = wrapper.findAll('.sd-middle .sd-action')
    expect(actions.map((a) => a.attributes('aria-label'))).toEqual(['Cancelar agendamento', 'Excluir agendamento'])
    expect(actions[0].text()).toBe('Cancelar')
    expect(actions[1].text()).toBe('')
  })

  it('agendamento realizado mostra só Excluir', async () => {
    await build({ event: event('Realizado') })
    expect(wrapper.find('.sd-primary').exists()).toBe(false)
    expect(wrapper.findAll('.sd-middle .sd-action').map((a) => a.attributes('aria-label'))).toEqual(['Excluir agendamento'])
  })

  it('Excluir pede confirmação com um segundo toque', async () => {
    await build()
    const del = () => wrapper.findAll('.sd-middle .sd-action').at(-1)
    await del().trigger('click')
    expect(del().attributes('aria-label')).toBe('Confirmar exclusão do agendamento')
    expect(del().text()).toBe('Confirmar?')
  })
})

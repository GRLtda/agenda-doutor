// Planejamento da ficha: marcar no rosto, salvar sozinho, finalizar e criar. docs/detalhes-paciente.md#planejamento
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const { store, toast, denied } = vi.hoisted(() => ({
  store: { plannings: [], error: '' },
  toast: { success: vi.fn(), error: vi.fn() },
  denied: new Set(),
}))
vi.mock('@/stores/facialPlannings', async () => { const { reactive } = await import('vue'); const shared = reactive(store); return { useFacialPlanningsStore: () => shared } })
vi.mock('@/composables/usePermissions', () => ({ usePermissions: () => ({ can: key => !denied.has(key) }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => toast }))
import { useFacialPlanningsStore } from '@/stores/facialPlannings'
import FacialMap from '@/components/pages/pacientes/FacialMap.vue'
import PatientPlanningTab from '@/components/pages/pacientes/PatientPlanningTab.vue'
import { productTotals } from '@/components/pages/pacientes/facialPlanning'

const point = (values = {}) => ({ _id: 'm1', procedureType: 'BOTULINUM_TOXIN', procedureLabel: 'Toxina Botulínica', unit: 'UI', x: 50, y: 27, quantity: 4, region: 'Frontal', ...values })
const planning = (values = {}) => ({ _id: 'f1', title: 'Testa', status: 'DRAFT', updatedAt: '2026-12-01T13:00:00Z', points: [point()], notes: '', author: { _id: 'u1', name: 'Dr. Carlos' }, ...values })
const box = { left: 0, top: 0, width: 200, height: 300 }
/** Toque ou arraste no rosto, em pixels de um mapa de 200 x 300. */
function press(target, from, to = from) {
  const send = (type, [clientX, clientY], el = target) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, clientY }))
  send('pointerdown', from)
  if (to !== from) send('pointermove', to)
  send('pointerup', to)
}
let shared
async function open(plannings, props = {}) {
  shared.plannings = plannings
  const wrapper = mount(PatientPlanningTab, { props: { patientId: 'p1', ...props }, global: { stubs: { RouterLink: { template: '<a><slot /></a>' }, FacialPlanningNameDrawer: true, AppDropdownActions: { template: '<div><slot :close="() => {}" /></div>' } } } })
  await flushPromises()
  return wrapper
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(box)
  denied.clear()
  shared = useFacialPlanningsStore()
  shared.fetchByPatient = vi.fn(async () => ({ success: true }))
  shared.save = vi.fn(async (payload, id) => {
    const saved = { ...planning(), ...payload, _id: id || 'novo' }
    const index = shared.plannings.findIndex(({ _id }) => _id === id)
    if (index >= 0) shared.plannings[index] = saved
    else shared.plannings.unshift(saved)
    return { success: true, data: saved }
  })
  shared.finalize = vi.fn(async id => { Object.assign(shared.plannings.find(({ _id }) => _id === id), { status: 'FINALIZED' }); return { success: true } })
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('Planejamento da ficha', () => {
  it('soma só os produtos marcados', () => {
    expect(productTotals([point(), point({ quantity: 2.5 }), point({ procedureType: 'FILLER', quantity: .1 })]).map(({ short, quantity, points }) => [short, quantity, points])).toEqual([['Toxina', 6.5, 2], ['Preenchimento', .1, 1]])
    expect(productTotals([])).toEqual([])
  })

  it('um toque marca o produto escolhido e salva sozinho, uma vez só', async () => {
    const wrapper = await open([planning()])
    await wrapper.findAll('.products button.product')[1].trigger('click')
    press(wrapper.find('.stage').element, [100, 180])
    press(wrapper.find('.stage').element, [60, 150])
    await flushPromises()
    expect(wrapper.findAll('.point')).toHaveLength(3)
    expect(shared.save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    expect(shared.save).toHaveBeenCalledTimes(1)
    const [payload, id] = shared.save.mock.calls[0]
    expect(id).toBe('f1')
    expect(payload.points[1]).toMatchObject({ procedureType: 'FILLER', x: 50, y: 60, region: 'Lábios', quantity: .1, unit: 'ml' })
    expect(payload.points[0]).not.toHaveProperty('localId')
    expect(wrapper.text()).toContain('Salvo')
  })

  it('muda a quantidade, repete no próximo ponto e ignora valor vazio', async () => {
    const wrapper = await open([planning()])
    press(wrapper.find('.point').element, [100, 81])
    await flushPromises()
    await wrapper.find('.amount input').setValue('7,5')
    await wrapper.find('.amount input').setValue('')
    expect(wrapper.find('.point').text()).toBe('7,5')
    await wrapper.find('.amount input').trigger('focusout')
    expect(wrapper.find('.amount input').element.value).toBe('7,5')
    press(wrapper.find('.stage').element, [100, 200])
    await flushPromises()
    expect(wrapper.findAll('.point')[1].text()).toBe('7,5')
    await wrapper.find('[aria-label="Tirar ponto"]').trigger('click')
    expect(wrapper.findAll('.point')).toHaveLength(1)
  })

  it('arrastar move o ponto e corrige a região, sem criar outro', async () => {
    const wrapper = await open([planning()])
    press(wrapper.find('.point').element, [100, 81], [100, 180])
    await flushPromises()
    expect(wrapper.findAll('.point')).toHaveLength(1)
    expect(wrapper.find('.point').attributes('aria-label')).toContain('Lábios')
  })

  it('trocar de planejamento manda antes o que faltava salvar', async () => {
    const wrapper = await open([planning(), planning({ _id: 'f2', title: 'Outro' })])
    press(wrapper.find('.stage').element, [100, 200])
    await wrapper.findAll('.split-row')[1].trigger('click')
    await flushPromises()
    expect(shared.save).toHaveBeenCalledTimes(1)
    expect(shared.save.mock.calls[0][1]).toBe('f1')
    expect(shared.save.mock.calls[0][0]).toMatchObject({ title: 'Testa' })
    expect(shared.save.mock.calls[0][0].points).toHaveLength(2)
  })

  it('quando não salva, avisa, guarda os pontos e deixa tentar de novo', async () => {
    const wrapper = await open([planning(), planning({ _id: 'f2', title: 'Outro' })])
    const works = shared.save
    shared.save = vi.fn(async () => ({ success: false, error: 'Confira sua conexão e tente de novo.' }))
    press(wrapper.find('.stage').element, [100, 200])
    await vi.advanceTimersByTimeAsync(1000)
    expect(toast.error).toHaveBeenCalled()
    await wrapper.findAll('.split-row')[1].trigger('click')
    await wrapper.findAll('.split-row')[0].trigger('click')
    expect(wrapper.findAll('.point')).toHaveLength(2)
    await wrapper.findAll('button').find(item => item.text() === 'Finalizar').trigger('click')
    await flushPromises()
    expect(shared.finalize).not.toHaveBeenCalled()
    shared.save = works
    await wrapper.find('.answer button').trigger('click')
    await flushPromises()
    expect(wrapper.find('.answer').exists()).toBe(false)
  })

  it('finalizar salva antes e trava o rosto', async () => {
    const wrapper = await open([planning()])
    press(wrapper.find('.stage').element, [100, 200])
    await flushPromises()
    await wrapper.findAll('button').find(item => item.text() === 'Finalizar').trigger('click')
    await flushPromises()
    expect(shared.save).toHaveBeenCalledTimes(1)
    expect(shared.finalize.mock.calls[0][1].points).toHaveLength(2)
    press(wrapper.find('.stage').element, [100, 220])
    await flushPromises()
    expect(wrapper.findAll('.point')).toHaveLength(2)
    expect(wrapper.text()).toContain('Total usado')
    expect(wrapper.text()).toContain('Reabrir para editar')
  })

  it('o de atendimento não finaliza aqui e quem só vê não edita', async () => {
    const linked = await open([planning({ appointment: 'a1' })])
    expect(linked.text()).toContain('Faz parte de um atendimento.')
    expect(linked.text()).not.toContain('Finalizar')
    denied.add('planejamento_facial.edit')
    const wrapper = await open([planning()])
    expect(wrapper.text()).not.toMatch(/Novo|Finalizar/)
    expect(wrapper.find('textarea').exists()).toBe(false)
    expect((await open([])).find('button').exists()).toBe(false)
  })

  it('cria, abre o novo e mostra o motivo quando não cria', async () => {
    const wrapper = await open([])
    await wrapper.find('button').trigger('click')
    const works = shared.save
    shared.save = vi.fn(async () => ({ success: false, error: 'Sem conexão.' }))
    await wrapper.findComponent({ name: 'FacialPlanningNameDrawer' }).vm.$emit('confirm', 'Lábios')
    await flushPromises()
    expect(wrapper.findComponent({ name: 'FacialPlanningNameDrawer' }).props('error')).toBe('Sem conexão.')
    shared.save = works
    await wrapper.findComponent({ name: 'FacialPlanningNameDrawer' }).vm.$emit('confirm', 'Lábios')
    await flushPromises()
    expect(shared.save.mock.calls.at(-1)[0]).toMatchObject({ patientId: 'p1', title: 'Lábios', points: [] })
    expect(wrapper.find('.is-current').text()).toContain('Lábios')
  })

  it('com o rosto perto, arrastar mexe a imagem em vez de marcar', async () => {
    const wrapper = mount(FacialMap, { props: { points: [], type: 'FILLER', canEdit: true } })
    await wrapper.find('[aria-label="Aproximar"]').trigger('click')
    press(wrapper.find('.stage').element, [100, 100], [120, 130])
    await flushPromises()
    expect(wrapper.emitted('add')).toBeUndefined()
    expect(wrapper.find('img').attributes('style')).toContain('translate(20px, 30px) scale(1.5)')
  })
})

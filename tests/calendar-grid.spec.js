import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import CalendarGrid from '@/components/pages/calendario/CalendarGrid.vue'
import CalendarMonth from '@/components/pages/calendario/CalendarMonth.vue'

vi.mock('@/components/global/TeamAvatar.vue', () => ({ default: { template: '<i />' } }))

const now = new Date(2026, 9, 16, 16, 0)
const source = { title: 'Carla Nunes' }
const event = { id: 'a1', from: 600, to: 660, title: 'Carla Nunes', start: '10:00', time: '10:00 até 11:00', statusLabel: 'Agendado', color: 'blue', kind: 'open', source }
const block = { id: 'b1', from: 720, to: 780, title: 'Almoço', source: { _id: 'b1' } }
const column = { key: '2026-10-17', date: new Date(2026, 9, 17), name: 'Sáb', number: 17, isToday: false, events: [event], blocks: [block], closed: [{ from: 1080, to: 1140 }], parts: [], count: 1 }
const HOUR = 80
const wrappers = []
const render = (props = {}) => {
  const wrapper = mount(CalendarGrid, { props: { columns: [column], range: { from: 480, to: 1140 }, now, canCreate: true, canEditBlocks: true, ...props } })
  wrappers.push(wrapper)
  return wrapper
}
// jsdom não mede: o topo da coluna fica em 0 e a grade começa às 08:00.
const clickAt = (wrapper, minutes) => wrapper.get('.column').trigger('click', { clientY: ((minutes - 480) / 60) * HOUR })

beforeEach(() => vi.useFakeTimers({ now }))
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()); vi.useRealTimers() })

it('horário vago abre o agendamento no dia, na hora e com o profissional da coluna', async () => {
  const wrapper = render({ columns: [{ ...column, doctorId: 'u3' }] })
  await clickAt(wrapper, 14 * 60 + 37)
  expect(wrapper.emitted('create')).toEqual([[{ date: new Date(2026, 9, 17, 14, 30), doctor: 'u3' }]])
})

it('não cria em horário fechado, no passado ou sem permissão', async () => {
  const closed = render()
  await clickAt(closed, 18 * 60 + 5)
  const past = render({ columns: [{ ...column, date: new Date(2026, 9, 16) }] })
  await clickAt(past, 9 * 60)
  const denied = render({ canCreate: false })
  await clickAt(denied, 14 * 60)
  for (const wrapper of [closed, past, denied]) expect(wrapper.emitted('create')).toBeUndefined()
})

it('atendimento, bloqueio e cabeçalho abrem o que é deles, sem criar agendamento', async () => {
  const wrapper = render()
  await wrapper.get('.event').trigger('click')
  await wrapper.get('.block').trigger('click')
  await wrapper.get('.head').trigger('click')
  expect(wrapper.emitted('open')[0][0]).toEqual(source)
  expect(wrapper.emitted('block')).toEqual([[block.source]])
  expect(wrapper.emitted('day')).toEqual([[column.date]])
  expect(wrapper.emitted('create')).toBeUndefined()
})

it('sem permissão de bloqueio, o bloqueio aparece mas não é botão', async () => {
  const wrapper = render({ canEditBlocks: false })
  expect(wrapper.get('.block').element.tagName).toBe('DIV')
  await wrapper.get('.block').trigger('click')
  expect(wrapper.emitted('block')).toBeUndefined()
})

it('carregando mostra o skeleton no lugar dos atendimentos', () => {
  const wrapper = render({ loading: true })
  expect(wrapper.attributes('aria-busy')).toBe('true')
  expect(wrapper.findAll('.loading').length).toBeGreaterThan(0)
  expect(wrapper.find('.event').exists()).toBe(false)
})

it('no mês, o nome abre o atendimento e o resto do dia abre o dia', async () => {
  const events = [1, 2, 3, 4, 5].map(id => ({ ...event, id }))
  const wrapper = mount(CalendarMonth, { props: { days: [{ ...column, label: '17 de outubro', events, count: 5 }] } })
  wrappers.push(wrapper)
  await wrapper.get('li button').trigger('click')
  expect(wrapper.emitted('open')[0][0]).toEqual(source)
  expect(wrapper.emitted('day')).toBeUndefined()
  await wrapper.get('.day').trigger('click')
  expect(wrapper.emitted('day')).toEqual([[column.date]])
  expect(wrapper.get('.rest').text()).toBe('mais 3')
})

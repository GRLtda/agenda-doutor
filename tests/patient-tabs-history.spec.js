// Aba Histórico da ficha. Documentação: docs/detalhes-paciente.md
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import PatientHistoryTab from '@/components/pages/pacientes/PatientHistoryTab.vue'
import { historyOf } from '@/utils/patientSituation'
import { grantAllPermissions } from './helpers/grantAllPermissions'

vi.mock('@/services/firebase', () => ({ default: {}, auth: {} }))
const visits = [
  { _id: 'v1', status: 'Realizado', startTime: '2026-12-10T13:00:00Z', endTime: '2026-12-10T14:15:00Z', doctor: { name: 'Dra. Bia' }, procedures: [{ name: 'Toxina', finalValue: 1000, quantity: 40 }, { name: 'Peeling', finalValue: 250 }] },
  { _id: 'v2', status: 'Cancelado', startTime: '2026-11-10T13:00:00Z', endTime: '2026-11-10T14:00:00Z', cancellationReason: 'Viagem', procedures: [] },
]
const stubs = { AppDropdownActions: { template: '<div class="menu"><slot :close="() => {}" /></div>' }, DeletedAppointments: true }
const open = (props = {}) => { grantAllPermissions(); return mount(PatientHistoryTab, { props: { patientId: 'p1', visits, canOpenRecord: true, canReopen: true, canDelete: true, ...props }, global: { stubs } }) }
const button = (wrapper, text) => wrapper.findAll('button').find(item => item.text().includes(text))

describe('Histórico', () => {
  it('abre a visita mais nova com o que foi feito e o total', () => {
    const text = open().text().replace(/\u00a0/g, ' ')
    for (const part of ['Realizado · 2 procedimentos', 'Dra. Bia', '1h 15min', '40 un.', 'R$ 1.000,00', 'Total', 'R$ 1.250,00']) expect(text).toContain(part)
  })
  it('troca de visita e só oferece o que serve para a situação dela', async () => {
    const wrapper = open()
    await button(wrapper, 'Abrir prontuário').trigger('click')
    await button(wrapper, 'Reabrir').trigger('click')
    expect(wrapper.emitted('record')[0][0]._id).toBe('v1')
    expect(wrapper.emitted('reopen')[0][0]._id).toBe('v1')
    await button(wrapper, 'Cancelado').trigger('click')
    expect(wrapper.text()).toContain('Viagem')
    expect(button(wrapper, 'Abrir prontuário')).toBeUndefined()
    expect(button(wrapper, 'Reabrir')).toBeUndefined()
    await button(wrapper, 'Excluir').trigger('click')
    expect(wrapper.emitted('delete')[0][0]._id).toBe('v2')
  })
  it('sem visita convida a agendar', async () => {
    const wrapper = open({ visits: [], canSchedule: true })
    await button(wrapper, 'Agendar visita').trigger('click')
    expect(wrapper.emitted('schedule')).toHaveLength(1)
  })
  it('horário marcado para frente não é histórico', () => {
    const at = (_id, status, startTime) => ({ _id, status, startTime })
    const list = [at('a', 'Confirmado', '2026-12-30'), at('b', 'Realizado', '2026-10-01'), at('c', 'Agendado', '2026-12-01'), at('d', 'Cancelado', '2026-12-29')]
    expect(historyOf(list, new Date('2026-12-25')).map(item => item._id)).toEqual(['d', 'c', 'b'])
  })
})

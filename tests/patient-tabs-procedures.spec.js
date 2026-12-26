// Procedimentos da ficha: juntos por procedimento, com a data da visita. docs/detalhes-paciente.md
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const money = vi.hoisted(() => ({ visible: true }))
vi.mock('@/composables/useMoneyMask', () => ({ useMoneyMask: () => ({ canSeeValues: () => money.visible }) }))
import PatientProceduresTab from '@/components/pages/pacientes/PatientProceduresTab.vue'
import { groupProcedures, procedureKey, quantityLabel } from '@/utils/patientProcedures'

const visit = { _id: 'v1', startTime: '2026-12-01T13:00:00Z', doctor: { name: 'Dr. Carlos' } }
const groups = groupProcedures([
  { _id: '1', procedureId: 'bt', name: 'Botox', quantity: 38, unitType: 'UNIT', originalValue: 1000, finalValue: 900, assignedAt: '2026-03-01T13:00:00Z' },
  { _id: '2', procedureId: 'bt', appointmentId: 'v1', name: 'Toxina botulínica', quantity: 42, unitType: 'UNIT', originalValue: 1200, finalValue: 1200, assignedAt: '2026-12-09T13:00:00Z' },
  { _id: '3', name: 'Limpeza de pele', finalValue: 280, assignedAt: '2026-12-05T13:00:00Z' },
], [visit])

describe('Procedimentos da ficha', () => {
  it('junta por procedimento, do mais recente para o mais antigo, com o nome atual e a data da visita', () => {
    expect(groups.map(({ name, times }) => [name, times.length])).toEqual([['Limpeza de pele', 1], ['Toxina botulínica', 2]])
    expect(groups[1].last.date).toBe(visit.startTime)
    expect(groups[1].total).toBe(2100)
    expect(procedureKey({ procedureId: 'bt' })).toBe(groups[1].key)
    expect(groupProcedures(undefined)).toEqual([])
  })

  it('mostra a quantidade em português', () => {
    expect(quantityLabel({ quantity: .5, unitType: 'ML' })).toBe('0,5 ml')
    expect(quantityLabel({ quantity: 42, unitType: 'UNIT' })).toBe('42 un.')
    expect(quantityLabel({ quantity: 1 })).toBe('')
  })

  it('abre a visita de quem tem visita e esconde os valores sem permissão', async () => {
    const wrapper = mount(PatientProceduresTab, { props: { groups, selected: 'bt' } })
    expect(wrapper.find('s').text()).toContain('1.000,00')
    expect(wrapper.findAll('button.time')).toHaveLength(1)
    await wrapper.find('button.time').trigger('click')
    expect(wrapper.emitted('view')[0][0]).toMatchObject(visit)
    money.visible = false
    const hidden = mount(PatientProceduresTab, { props: { groups, selected: 'bt' } })
    expect(hidden.text()).not.toContain('R$')
    money.visible = true
  })

  it('sem procedimentos convida a adicionar só quem pode', () => {
    expect(mount(PatientProceduresTab, { props: { canAdd: true } }).text()).toContain('Adicionar procedimento')
    expect(mount(PatientProceduresTab).find('button').exists()).toBe(false)
  })
})

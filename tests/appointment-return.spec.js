// Tipo do atendimento e retorno recomendado. docs/atendimento.md
import { expect, it, vi } from 'vitest'

vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: null }) }))
import { APPOINTMENT_TYPES, appointmentTypeLabel, returnDate, returnLabel } from '@/utils/appointmentReturn'
import { checkPlanAccess } from '@/composables/usePlanAccess'

it('usa os mesmos tipos da API e mostra o tipo gravado', () => {
  // TYPES de api-clinic/src/v2/agenda/appointments/appointments.schema.ts
  expect(APPOINTMENT_TYPES).toEqual(['Primeira Consulta', 'Consulta de Avaliação', 'Retorno', 'Consulta Normal', 'Outro'])
  expect(appointmentTypeLabel({ type: 'Primeira Consulta' })).toBe('Primeira Consulta')
  expect(appointmentTypeLabel({ isReturn: true })).toBe('Retorno')
  expect(appointmentTypeLabel({})).toBe('Consulta')
})

it('calcula a data do retorno e some quando não há recomendação', () => {
  expect(returnDate(30, new Date(2026, 11, 23)).toLocaleDateString('pt-BR')).toBe('22/01/2027')
  expect(returnLabel({ returnInDays: 30, startTime: new Date(2026, 11, 23, 10) })).toBe('Em 30 dias (22/01/2027)')
  expect(returnLabel({ returnInDays: 0 })).toBe('')
})

it('Enterprise Plus tem acesso ao Financeiro', () => {
  for (const plan of ['basic', 'premium', 'enterprise', 'enterprise_plus']) expect(checkPlanAccess(plan, 'finance')).toBe(true)
  expect(checkPlanAccess('enterprise_plus', 'recurso-novo')).toBe(true)
})

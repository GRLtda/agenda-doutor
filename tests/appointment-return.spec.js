// Tipo do atendimento e retorno recomendado. docs/atendimento.md
import { expect, it, vi } from 'vitest'

import { APPOINTMENT_TYPES, appointmentTypeLabel, returnDate, returnLabel } from '@/utils/appointmentReturn'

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

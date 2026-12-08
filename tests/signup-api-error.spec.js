// Leitura dos dois formatos de erro da API (src/utils/apiError.js).
import { expect, it } from 'vitest'
import { parseApiError } from '@/utils/apiError'

it('sem resposta é falta de conexão', () => {
  expect(parseApiError({}).offline).toBe(true)
  expect(parseApiError(undefined).code).toBe('OFFLINE')
})

it('formato plano e envelope chegam no mesmo objeto', () => {
  expect(parseApiError({ response: { status: 409, data: { code: 'TRIAL_ACTIVE', message: 'Teste ativo.' } } })).toMatchObject({ status: 409, code: 'TRIAL_ACTIVE', message: 'Teste ativo.', retryable: undefined })
  expect(parseApiError({ response: { status: 503, data: { error: { code: 'CHECKOUT_UNAVAILABLE', message: 'm', details: { action: 'retry', retryable: true, retryAfterSeconds: 5 } } } } })).toMatchObject({ code: 'CHECKOUT_UNAVAILABLE', action: 'retry', retryable: true, retryAfterSeconds: 5 })
})

it('5xx sem detalhes é tentável de novo; corpo vazio não quebra', () => {
  expect(parseApiError({ response: { status: 500, data: '' } })).toMatchObject({ retryable: true, action: 'retry', message: '' })
})

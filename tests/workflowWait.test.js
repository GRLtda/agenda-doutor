import { test } from 'node:test'
import assert from 'node:assert/strict'
import { waitFromApi, waitToApi } from '../src/utils/workflowWait.js'

test('Campos de espera juntos somam na menor unidade', () => {
  assert.deepEqual(waitToApi({ days: 1, hours: 2 }), { amount: 26, unit: 'hours' })
  assert.deepEqual(waitToApi({ days: 1, hours: 2, minutes: 30 }), { amount: 1590, unit: 'minutes' })
  assert.deepEqual(waitToApi({ months: 1, days: 5 }), { amount: 35, unit: 'days' })
})

test('Um campo só continua na própria unidade', () => {
  assert.deepEqual(waitToApi({ months: 6, days: 0, hours: '' }), { amount: 6, unit: 'months' })
  assert.deepEqual(waitToApi({ hours: 2 }), { amount: 2, unit: 'hours' })
  assert.deepEqual(waitToApi({}), { amount: 1, unit: 'days' })
})

test('Trocar horas por dias não guarda a unidade antiga', () => {
  assert.deepEqual(waitToApi({ ...waitFromApi({ amount: 2, unit: 'hours' }), hours: '', days: 3 }), { amount: 3, unit: 'days' })
})

test('A tela mostra o que a API executa', () => {
  assert.deepEqual(waitFromApi({ amount: 1, unit: 'hours', days: 1, hours: 2 }), { amount: 1, unit: 'hours', hours: 1 })
  assert.deepEqual(waitToApi(waitFromApi({ amount: 2, unit: 'weeks' })), { amount: 14, unit: 'days' })
  assert.deepEqual(waitToApi(waitFromApi({ amount: 26, unit: 'hours' })), { amount: 26, unit: 'hours' })
})

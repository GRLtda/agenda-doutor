// Texto curto do período (docs/Design System/controles.md#período-appdaterangepicker).
import test from 'node:test'
import assert from 'node:assert/strict'
import { periodLabel } from '../src/utils/periodLabel.js'

const now = new Date(2026, 11, 25, 15, 30)
const day = (y, m, d, h = 0) => new Date(y, m - 1, d, h)

test('um dia só usa Ontem, Hoje e Amanhã, em qualquer hora', () => {
  assert.equal(periodLabel([day(2026, 12, 25, 23), day(2026, 12, 25)], now), 'Hoje, 25 de dez')
  assert.equal(periodLabel([day(2026, 12, 24), day(2026, 12, 24)], now), 'Ontem, 24 de dez')
  assert.equal(periodLabel([day(2026, 12, 26), null], now), 'Amanhã, 26 de dez')
  assert.equal(periodLabel([day(2026, 12, 10), day(2026, 12, 10)], now), '10 de dez')
})
test('período mostra as duas pontas e só escreve o ano quando é outro', () => {
  assert.equal(periodLabel([day(2026, 12, 10), day(2026, 12, 18)], now), '10 a 18 de dez')
  assert.equal(periodLabel([day(2026, 11, 28), day(2026, 12, 3)], now), '28 de nov a 3 de dez')
  assert.equal(periodLabel([day(2026, 12, 28), day(2027, 1, 3)], now), '28 de dez a 3 de jan de 2027')
})
test('texto de data não troca de dia pelo fuso; vazio ou inválido devolve vazio', () => {
  assert.equal(periodLabel(['2026-12-25', '2026-12-25'], now), 'Hoje, 25 de dez')
  assert.equal(periodLabel(null, now), '')
  assert.equal(periodLabel(['x', 'y'], now), '')
})

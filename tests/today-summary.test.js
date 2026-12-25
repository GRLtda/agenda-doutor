// Regras do Resumo (src/utils/todaySummary.js).
import test from 'node:test'
import assert from 'node:assert/strict'
import { dayWindow, greeting, summarizeDay, timeUntil } from '../src/utils/todaySummary.js'

const now = new Date(2026, 11, 25, 14, 0)
const item = (id, status, hour, minutes = 0) => ({ _id: id, status, startTime: new Date(2026, 11, 25, hour, minutes).toISOString() })

test('separa o dia: ordem, atual, próximo, atrasados e a confirmar', () => {
  const day = summarizeDay([item('e', 'Agendado', 16), item('a', 'Realizado', 8), item('x', 'Cancelado', 9), item('b', 'Agendado', 12), item('c', 'Iniciado', 13, 30), item('d', 'Confirmado', 15)], now)
  assert.deepEqual(day.list.map(i => i._id), ['a', 'b', 'c', 'd', 'e'])
  assert.equal(day.current._id, 'c')
  assert.equal(day.next._id, 'd')
  assert.deepEqual(day.late.map(i => i._id), ['b'])
  assert.deepEqual(day.toConfirm.map(i => i._id), ['e'])
})
test('dia vazio não quebra', () => {
  assert.deepEqual(summarizeDay([], now), { list: [], current: null, next: null, late: [], toConfirm: [] })
})
test('tempo até o próximo', () => {
  assert.equal(timeUntil(new Date(2026, 11, 25, 14, 0, 10), now), 'agora')
  assert.equal(timeUntil(new Date(2026, 11, 25, 14, 25), now), 'em 25 min')
  assert.equal(timeUntil(new Date(2026, 11, 25, 16, 0), now), 'em 2h')
  assert.equal(timeUntil(new Date(2026, 11, 25, 15, 5), now), 'em 1h05')
})
test('saudação pelo horário', () => {
  const at = hour => greeting(new Date(2026, 11, 25, hour))
  assert.deepEqual([at(3), at(8), at(12), at(18)], ['Boa noite', 'Bom dia', 'Boa tarde', 'Boa noite'])
})
test('lista fechada começa um antes de quem é a vez e sempre completa o limite', () => {
  const list = ['Realizado', 'Realizado', 'Realizado', 'Iniciado', 'Agendado', 'Agendado', 'Agendado'].map((status, i) => item(i, status, 8 + i))
  const ids = (items, limit) => dayWindow(items, limit).map(i => i._id)
  assert.deepEqual(ids(list, 3), [2, 3, 4])
  assert.deepEqual(ids(list, 6), [1, 2, 3, 4, 5, 6])
  assert.deepEqual(ids(list.slice(0, 3), 2), [1, 2])
  assert.deepEqual(ids(list.slice(0, 2), 6), [0, 1])
})

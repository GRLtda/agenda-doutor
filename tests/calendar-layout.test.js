// Contas da grade do Calendário (src/utils/calendarLayout.js).
import test from 'node:test'
import assert from 'node:assert/strict'
import { barBackground, clipToDay, closedSpans, placeEvents, slotAt, timeToMinutes, visibleRange } from '../src/utils/calendarLayout.js'

const friday = new Date(2026, 11, 25)
const sunday = new Date(2026, 11, 27)
const clinic = { workingHours: [{ day: 'Sexta', isOpen: true, startTime: '08:30', endTime: '18:00' }, { day: 'Sábado', isOpen: true, startTime: '08:00', endTime: '12:00' }, { day: 'Domingo', isOpen: false }] }
const range = { from: 480, to: 1080 }

test('horas visíveis: expediente em horas cheias, esticado por quem está fora dele', () => {
  assert.equal(timeToMinutes('08:30'), 510)
  assert.equal(timeToMinutes(''), null)
  assert.deepEqual(visibleRange(clinic), range)
  assert.deepEqual(visibleRange(clinic, [{ from: 430, to: 1100 }]), { from: 420, to: 1140 })
  assert.deepEqual(visibleRange({ ...clinic, allowAppointmentsOutsideWorkingHours: true }), { from: 0, to: 1440 })
  assert.deepEqual(visibleRange(null), { from: 0, to: 1440 })
})
test('trechos fechados do dia', () => {
  assert.deepEqual(closedSpans(clinic, friday, range), [{ from: 480, to: 510 }])
  assert.deepEqual(closedSpans(clinic, sunday, range), [range])
  assert.deepEqual(closedSpans(null, sunday, range), [])
})
test('recorta pelo dia o que atravessa a meia-noite', () => {
  const start = new Date(2026, 11, 24, 22), end = new Date(2026, 11, 26, 9, 30)
  assert.deepEqual(clipToDay(start, end, friday), { from: 0, to: 1440 })
  assert.deepEqual(clipToDay(start, end, new Date(2026, 11, 26)), { from: 0, to: 570 })
  assert.equal(clipToDay(start, end, sunday), null)
  assert.equal(clipToDay(end, start, friday), null)
})
test('horários que se cruzam dividem a largura e quem tem espaço cresce', () => {
  const place = items => placeEvents(items).map(({ id, left, width }) => [id, Math.round(left), Math.round(width)])
  assert.deepEqual(place([{ id: 'a', from: 0, to: 60 }, { id: 'b', from: 60, to: 90 }]), [['a', 0, 100], ['b', 0, 100]])
  assert.deepEqual(place([{ id: 'a', from: 0, to: 60 }, { id: 'b', from: 30, to: 90 }]), [['a', 0, 50], ['b', 50, 50]])
  assert.deepEqual(place([{ id: 'a', from: 0, to: 120 }, { id: 'b', from: 0, to: 30 }, { id: 'c', from: 0, to: 30 }, { id: 'd', from: 60, to: 90 }]), [['a', 0, 33], ['b', 33, 33], ['c', 67, 33], ['d', 33, 67]])
})
test('lugar vago: de 15 em 15, sem horário fechado nem passado', () => {
  const now = new Date(2026, 11, 25, 10, 0), options = { date: friday, closed: [{ from: 480, to: 510 }], now }
  assert.equal(slotAt(629, options).from, 615)
  assert.equal(slotAt(629, options).start.getHours(), 10)
  assert.equal(slotAt(490, options), null)
  assert.equal(slotAt(599, options), null)
  assert.equal(slotAt(1440, options), null)
})
test('barra de cores é um fundo só, do começo ao fim', () => {
  assert.equal(barBackground([]), undefined)
  assert.equal(barBackground([{ color: 'red', count: 3 }]), 'linear-gradient(90deg, red 0% 100%)')
  assert.equal(barBackground([{ color: 'red', count: 1 }, { color: 'blue', count: 3 }]), 'linear-gradient(90deg, red 0% calc(25% - 1px), transparent calc(25% - 1px) calc(25% + 1px), blue calc(25% + 1px) 100%)')
})

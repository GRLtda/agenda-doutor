// Caixa de entrada de notificações: agrupamento visual, tempos e ícone
// (docs/notificacoes.md). O print que motivou a refação tinha 12x
// "WhatsApp reconectado" repetidas — aqui elas viram um grupo só.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  groupNotifications,
  formatNotificationTime,
  notificationGroupKey,
  notificationIconKey,
} from '../src/utils/notifications.js'

const agora = new Date('2026-12-18T15:00:00')
const reconectado = (minutosAtras, extra = {}) => ({
  id: `n${minutosAtras}`,
  title: 'WhatsApp reconectado',
  message: 'Mensagens pendentes e válidas serão enviadas automaticamente.',
  type: 'success',
  isRead: false,
  time: new Date(agora.getTime() - minutosAtras * 60000).toISOString(),
  data: { scope: 'whatsapp_reconnection', connectionId: 'conn1' },
  ...extra,
})

test('repetições idênticas recentes viram um grupo com a contagem somada', () => {
  const groups = groupNotifications([
    reconectado(4 * 24 * 60 + 28),
    reconectado(4 * 24 * 60 + 26),
    reconectado(4 * 24 * 60 + 22),
    reconectado(4 * 24 * 60 + 19),
  ])
  assert.equal(groups.length, 1)
  assert.equal(groups[0].count, 4)
  assert.deepEqual(groups[0].ids.length, 4)
  assert.equal(groups[0].isUnread, true)
  // Representante é a mais recente; firstTime é a mais antiga.
  assert.ok(groups[0].lastTime > groups[0].firstTime)
})

test('registro coalescido pelo backend conta pelas ocorrências dele', () => {
  const groups = groupNotifications([
    {
      id: 'c1', title: 'WhatsApp reconectado', message: 'seq', type: 'success', isRead: false,
      time: agora.toISOString(), occurredCount: 12, dedupeKey: 'whatsapp:conn1:reconnected',
      data: { scope: 'whatsapp_reconnection' },
    },
  ])
  assert.equal(groups.length, 1)
  assert.equal(groups[0].count, 12)
})

test('iguais a mais de 24h da mais antiga abrem grupo novo', () => {
  const base = agora.getTime()
  const groups = groupNotifications([
    reconectado(0),
    { ...reconectado(30 * 60), time: new Date(base - 25 * 60 * 60000).toISOString() },
  ])
  assert.equal(groups.length, 2)
})

test('títulos diferentes não se misturam; grupo misto lê como não lido se algum item é', () => {
  const groups = groupNotifications([
    reconectado(10),
    { ...reconectado(5), title: 'WhatsApp desconectado', type: 'warning', isRead: true, data: { scope: 'whatsapp_disconnection', connectionId: 'conn1' } },
    { ...reconectado(1), isRead: true },
  ])
  assert.equal(groups.length, 2)
  const reconectados = groups.find(g => g.notification.title === 'WhatsApp reconectado')
  assert.equal(reconectados.count, 2)
  assert.equal(reconectados.isUnread, true)
})

test('chave prefere dedupeKey; sem ela, material igual com conexão diferente separa', () => {
  assert.equal(notificationGroupKey({ dedupeKey: 'k', title: 'A', message: 'B' }), 'dedupe:k')
  const a = notificationGroupKey({ ...reconectado(0), dedupeKey: null, data: { scope: 's', connectionId: 'c1' } })
  const b = notificationGroupKey({ ...reconectado(0), dedupeKey: null, data: { scope: 's', connectionId: 'c2' } })
  assert.notEqual(a, b)
})

test('ordena pela última ocorrência, mesmo se a lista veio fora de ordem', () => {
  const groups = groupNotifications([
    { id: 'velho', title: 'Novo atendimento', message: 'x', type: 'info', isRead: true, time: new Date(agora.getTime() - 30 * 60000).toISOString(), data: {} },
    reconectado(2),
  ])
  assert.equal(groups[0].notification.title, 'WhatsApp reconectado')
})

test('formatNotificationTime: hoje, ontem, dias e data antiga por dia corrido', () => {
  assert.equal(formatNotificationTime('2026-12-18T12:28:00', agora), 'Hoje às 12:28')
  assert.equal(formatNotificationTime('2026-12-18T00:01:00', agora), 'Hoje às 00:01')
  assert.equal(formatNotificationTime('2026-12-17T23:59:00', agora), 'Ontem às 23:59')
  assert.equal(formatNotificationTime('2026-12-12T12:28:00', agora), 'Há 6 dias às 12:28')
  assert.equal(formatNotificationTime('2026-12-01T09:00:00', agora), '01/12/2026 às 09:00')
  assert.equal(formatNotificationTime('invalid', agora), '')
  assert.equal(formatNotificationTime(null, agora), '')
})

test('ícone: escopo WhatsApp vence o tipo; demais seguem o tipo', () => {
  assert.equal(notificationIconKey(reconectado(0)), 'whatsapp')
  assert.equal(notificationIconKey({ type: 'warning', data: {} }), 'warning')
  assert.equal(notificationIconKey({ type: 'success', data: {} }), 'success')
  assert.equal(notificationIconKey({ type: 'error', data: {} }), 'error')
  assert.equal(notificationIconKey({ type: 'info', data: {} }), 'info')
  assert.equal(notificationIconKey({}), 'info')
})

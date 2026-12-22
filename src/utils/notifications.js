// Agrupamento e formatação das notificações da caixa de entrada (sino da
// TopBar). Lógica pura e testável em tests/notifications.test.js — contrato
// em docs/notificacoes.md.
//
// Dois níveis de agrupamento:
// 1. Backend (api-agendadoutor/docs/NOTIFICATIONS.md): repetições não lidas
//    do mesmo `dedupeKey` em 24h viram UM registro com `occurredCount`.
// 2. Aqui: registros antigos/iguais já existentes (ex.: as várias
//    "WhatsApp reconectado" geradas antes da coalescência) são reunidos em
//    uma linha só, com a contagem somada.

export const NOTIFICATION_GROUP_WINDOW_MS = 24 * 60 * 60 * 1000

function timeMs(value) {
  const ms = value ? new Date(value).getTime() : NaN
  return Number.isFinite(ms) ? ms : null
}

// Chave de agrupamento visual: a chave do emissor quando existe; senão o
// conteúdo visível (tipo + título + mensagem + escopo/conexão), para os
// avisos idênticos gravados antes da coalescência caírem no mesmo grupo.
export function notificationGroupKey(notif) {
  if (notif?.dedupeKey) return `dedupe:${notif.dedupeKey}`
  const data = notif?.data || {}
  if (data.dedupeKey) return `dedupe:${data.dedupeKey}`
  return [
    notif?.type || 'info',
    notif?.title || '',
    notif?.message || '',
    data.scope || '',
    data.connectionId || '',
  ].join('|')
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

/**
 * "Hoje às 12:28" / "Ontem às 12:19" / "Há 6 dias às 12:22" / "02/12/2026 às 09:00".
 * Diferença por dia corrido (não por 24h): 23:59 de ontem é "Ontem", mesmo
 * que tenha sido há 2 minutos. Horário inválido => ''.
 */
export function formatNotificationTime(isoString, now = new Date()) {
  const ms = timeMs(isoString)
  if (ms === null) return ''
  const date = new Date(ms)
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / 86400000)
  if (dayDiff === 0) return `Hoje às ${time}`
  if (dayDiff === 1) return `Ontem às ${time}`
  if (dayDiff > 1 && dayDiff < 7) return `Há ${dayDiff} dias às ${time}`
  const day = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
  return `${day} às ${time}`
}

/**
 * Reúne avisos iguais em grupos dentro de uma janela de 24h (em cadeia:
 * cada ocorrência precisa estar a até 24h da mais antiga do grupo).
 * A lista é reordenada pela hora exibida (`time`, última ocorrência)
 * decrescente — o backend pode ordenar pelo cadastro, mas um aviso
 * coalescido volta ao topo pela última ocorrência.
 *
 * Retorna [{ key, notification (a mais recente), items, ids, count,
 *             isUnread, firstTime, lastTime }]
 * `count` soma `occurredCount` dos itens (registro coalescido já traz a
 * contagem; registros antigos contam 1 cada).
 */
export function groupNotifications(notifications, { windowMs = NOTIFICATION_GROUP_WINDOW_MS } = {}) {
  const sorted = [...(notifications || [])].sort((a, b) => {
    const ta = timeMs(a?.time) ?? -Infinity
    const tb = timeMs(b?.time) ?? -Infinity
    return tb - ta
  })

  const groups = []
  for (const notif of sorted) {
    const key = notificationGroupKey(notif)
    const ms = timeMs(notif?.time)
    const firstMs = timeMs(notif?.firstTime) ?? ms
    const group = groups.find((candidate) => {
      if (candidate.key !== key) return false
      if (ms === null || candidate.oldestMs === null) return false
      return ms >= candidate.oldestMs - windowMs
    })

    if (group) {
      group.items.push(notif)
      group.ids.push(notif.id)
      group.count += notif?.occurredCount || 1
      group.isUnread = group.isUnread || !notif?.isRead
      if (firstMs !== null && (group.firstMs === null || firstMs < group.firstMs)) group.firstMs = firstMs
      if (ms !== null && ms < group.oldestMs) group.oldestMs = ms
    } else {
      groups.push({
        key,
        notification: notif,
        items: [notif],
        ids: [notif.id],
        count: notif?.occurredCount || 1,
        isUnread: !notif?.isRead,
        oldestMs: ms,
        firstMs,
      })
    }
  }

  return groups.map(({ oldestMs, firstMs, ...group }) => ({
    ...group,
    firstTime: firstMs !== null ? new Date(firstMs).toISOString() : group.notification?.time,
    lastTime: group.notification?.time,
  }))
}

// Ícone por ocasião (o componente mapeia para o Lucide): WhatsApp tem ícone
// próprio porque é ação do usuário (reconectar); os demais seguem o tipo.
export function notificationIconKey(notif) {
  const scope = String(notif?.data?.scope || '')
  if (scope.includes('whatsapp')) return 'whatsapp'
  if (notif?.type === 'success') return 'success'
  if (notif?.type === 'warning') return 'warning'
  if (notif?.type === 'error') return 'error'
  return 'info'
}

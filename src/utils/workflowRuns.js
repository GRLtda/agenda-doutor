export const runStatusLabels = { queued: 'Na fila', running: 'Em execução', waiting: 'Aguardando', completed: 'Concluída', failed: 'Falhou', canceled: 'Cancelada', interrupted: 'Interrompida', restarted: 'Reiniciada', pending: 'Pendente', success: 'Concluída', skipped: 'Ignorada' }
export const activeRunStatuses = ['queued', 'running', 'waiting']
export const formatRunDate = value => value ? new Date(value).toLocaleString('pt-BR') : '—'

/** As quatro situações do topo das execuções e o que cada uma junta na API. */
export const RUN_GROUPS = [
  { key: 'active', label: 'Em andamento', short: 'Andando', color: 'var(--ds-blue-500)', statuses: ['queued', 'running', 'waiting'] },
  { key: 'completed', label: 'Concluídas', short: 'Prontas', color: 'var(--ds-emerald-500)', statuses: ['completed'] },
  { key: 'failed', label: 'Falharam', short: 'Falhou', color: 'var(--ds-red-500)', statuses: ['failed'] },
  { key: 'stopped', label: 'Paradas', short: 'Paradas', color: 'var(--ds-slate-400)', statuses: ['canceled', 'interrupted', 'restarted'] },
]
export const runGroup = status => RUN_GROUPS.find(({ statuses }) => statuses.includes(status)) || RUN_GROUPS[3]

/** Cor de um passo da execução. */
export const runStepColor = status => ({ success: 'var(--ds-emerald-500)', failed: 'var(--ds-red-500)', running: 'var(--ds-blue-500)', waiting: 'var(--ds-blue-500)', pending: 'var(--ds-blue-500)' })[status] || 'var(--ds-slate-400)'

/**
 * Por que parou, em português simples. A API não manda o motivo técnico, só o passo que falhou:
 * mensagem que não saiu leva ao histórico de envios, onde o motivo fica gravado.
 */
export function runProblem(steps = []) {
  const failed = steps.findLast(({ status }) => status === 'failed')
  if (!failed) return { text: 'Algo deu errado no meio do caminho e os passos seguintes não aconteceram.' }
  if (['send.whatsapp_template', 'request.media', 'send_message', 'request_media'].includes(failed.nodeType)) return { isMessage: true, text: 'A mensagem do WhatsApp não saiu, por isso os passos seguintes não aconteceram.' }
  return { text: `O passo “${failed.label || 'sem nome'}” não funcionou, por isso os seguintes não aconteceram.` }
}

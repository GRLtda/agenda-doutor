// Histórico de envios: em que pé está cada mensagem, de onde ela veio e por que não saiu. Docs: docs/historico-de-envios.md
import { messageName } from '@/stores/crmSettings'
import { phoneLabel } from '@/utils/patientSituation'

export interface MessageLog {
  _id: string; status: string; actionType?: string; settingType?: string; messageContent?: string; errorMessage?: string; recipientPhone?: string; createdAt: string
  sentAt?: string; deliveredAt?: string; readAt?: string; failedAt?: string; cancelledAt?: string
  metadata?: { recipientRole?: string; countryCode?: string }
  patient?: { _id: string; name: string; phone?: string } | null; template?: { name: string } | null
}

const UNSURE = /resultado incerto/i
/** Pode ter chegado: a API guarda como erro, mas não é uma falha certa. */
export const isUnsure = ({ status, errorMessage = '' }: Pick<MessageLog, 'status' | 'errorMessage'>) => status === 'ERROR_WHATSAPP' && UNSURE.test(errorMessage)

interface LogGroup { key: string; label: string; short: string; color: string; statuses: string[]; rest?: boolean; keep?: (log: Pick<MessageLog, 'status' | 'errorMessage'>) => boolean }
/** As situações do topo e o que cada uma junta na API. "rest" fica com o que não é das outras; "keep" separa as que dividem a mesma situação da API. */
export const LOG_GROUPS: LogGroup[] = [
  { key: 'read', label: 'Lidas', short: 'Lidas', color: 'var(--ds-emerald-500)', statuses: ['READ'] },
  { key: 'delivered', label: 'Entregues', short: 'Chegou', color: 'var(--ds-blue-500)', statuses: ['DELIVERED'] },
  { key: 'sent', label: 'Enviadas', short: 'Saiu', color: 'var(--ds-violet-500)', statuses: ['SENT'] },
  { key: 'waiting', label: 'Na fila', short: 'Na fila', color: 'var(--ds-amber-500)', statuses: ['PENDING', 'PENDING_CONNECTION', 'SENT_ATTEMPT'], rest: true },
  { key: 'failed', label: 'Falharam', short: 'Falhou', color: 'var(--ds-red-500)', statuses: ['ERROR_WHATSAPP', 'ERROR_SYSTEM', 'ERROR_INVALID_NUMBER', 'EXPIRED'], keep: log => !isUnsure(log) },
  { key: 'other', label: 'Outras', short: 'Outras', color: 'var(--ds-slate-400)', statuses: ['CANCELLED', 'ERROR_WHATSAPP'], keep: log => log.status === 'CANCELLED' || isUnsure(log) },
]
const WORDS: Record<string, string> = { READ: 'Lida', DELIVERED: 'Entregue', SENT: 'Enviada', CANCELLED: 'Cancelada' }

/** { key, color, word }: a situação de uma mensagem. */
export function logSituation(log: Pick<MessageLog, 'status' | 'errorMessage'>) {
  const { key, color } = LOG_GROUPS.find(({ statuses, keep }) => statuses.includes(log.status) && (!keep || keep(log))) || LOG_GROUPS[3]
  if (isUnsure(log)) return { key, color: 'var(--ds-amber-500)', word: 'Incerta' }
  return { key, color, word: WORDS[log.status] || (key === 'failed' ? 'Falhou' : 'Na fila') }
}

/** O aviso de remarcação também vai para o profissional, no registro do mesmo paciente. */
export const isToProfessional = ({ metadata }: MessageLog) => metadata?.recipientRole === 'professional'

/** O número que recebeu. O código do país só aparece quando a API guardou qual é. */
export function logPhone(log: MessageLog) {
  const digits = String(log.recipientPhone || (isToProfessional(log) ? '' : log.patient?.phone) || '').replace(/\D/g, '')
  const country = log.metadata?.countryCode || (/^55\d{10,11}$/.test(digits) ? '55' : '')
  if (country) return phoneLabel({ phone: digits.startsWith(country) ? digits.slice(country.length) : digits, countryCode: country })
  if (digits.length > 11) return `+${digits}`
  return digits.replace(/^(\d{2})(9\d{4})(\d{4})$/, '($1) $2-$3')
}

/** De onde a mensagem veio: a automática pelo nome dela; as outras, pelo modelo. */
export function logOrigin(log: MessageLog) {
  const { settingType, actionType, template } = log
  if (settingType && settingType !== 'WORKFLOW_AUTOMATION') return `${messageName(settingType)}${isToProfessional(log) ? ', ao profissional' : ''}`
  if (actionType === 'AUTOMATIC_BIRTHDAY') return messageName('PATIENT_BIRTHDAY')
  if (actionType === 'AUTOMATIC_WORKFLOW') return template?.name ? `Workflow: ${template.name}` : 'Workflow'
  return template?.name || 'Mensagem avulsa'
}

// unsure: pode ter chegado, então a tela não diz que o paciente não recebeu.
interface Problem { text: string; unsure?: boolean; fix?: 'connection' | 'patient'; raw?: string }
// Textos gravados pela API (envio, fila e webhook), na ordem em que valem.
const PROBLEMS: [RegExp, Problem][] = [
  [UNSURE, { unsure: true, text: 'Não deu para confirmar se chegou. Olhe a conversa no celular antes de mandar de novo.' }],
  [/(atendimento|consulta) mudou/i, { text: 'A consulta foi cancelada ou mudou de horário antes do envio, então a mensagem não precisou sair.' }],
  [/remarca/i, { text: 'O horário mudou de novo antes do envio. Só o aviso mais novo é enviado.' }],
  [/desconectad|qr ?code|not connected|disconnected|nenhum(a)? .*conectad/i, { text: 'O WhatsApp da clínica estava desconectado na hora do envio.', fix: 'connection' }],
  [/n[uú]mero.*inv[aá]lid|inv[aá]lid.*n[uú]mero|invalid.*(number|phone|jid)|(não|nao) (tem|possui|está no) whatsapp|(não|nao) (est[aá] )?registrad[oa] no whatsapp/i, { text: 'O número não é um WhatsApp válido. Confira o telefone na ficha do paciente.', fix: 'patient' }],
  [/não tem registro/i, { text: 'O WhatsApp não encontrou esta mensagem. Mande de novo se ainda precisar.' }],
]
const BY_STATUS: Record<string, Problem> = {
  ERROR_INVALID_NUMBER: { text: 'O número não é um WhatsApp válido. Confira o telefone na ficha do paciente.', fix: 'patient' },
  EXPIRED: { text: 'A mensagem não conseguiu sair a tempo e perdeu a validade.', fix: 'connection' },
  CANCELLED: { text: 'O envio foi cancelado antes de sair.' },
}

/** Por que não saiu, em português simples. Motivo desconhecido leva o texto original em "raw", para o suporte. */
export function logProblem(log: MessageLog): Problem | null {
  const { status, errorMessage = '' } = log
  if (!['failed', 'other'].includes(logSituation(log).key)) return null
  const problem = PROBLEMS.find(([pattern]) => status !== 'EXPIRED' && pattern.test(errorMessage))?.[1] || BY_STATUS[status] || { text: 'O WhatsApp não conseguiu mandar esta mensagem.', raw: errorMessage }
  return isToProfessional(log) ? { ...problem, text: problem.text.replace('na ficha do paciente', 'no cadastro do profissional') } : problem
}

/** Os três passos do envio com o horário de cada um; "done" vale mesmo sem horário gravado. */
export function logSteps({ status, sentAt, deliveredAt, readAt }: MessageLog) {
  const reached = ['SENT', 'DELIVERED', 'READ'].indexOf(status) + 1
  return [['Enviada', sentAt], ['Entregue', deliveredAt], ['Lida', readAt]].map(([label, at], i) => ({ label, at, done: i < reached }))
}

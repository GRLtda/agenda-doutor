// Textos e regras de tela do funil, sem Vue (docs/funil.md).
import { chatDateParts, chatErrorMessage, dayLabel, shortDate, timeHM } from '@/features/chat/chatFormat'

export type FunnelStage = 'new' | 'talking' | 'scheduled' | 'deciding' | 'won'
export type LostReason = 'price' | 'no_answer' | 'competitor' | 'gave_up' | 'other'
export interface FunnelCard {
  id: string; stage: FunnelStage; open: boolean; outcome: string | null; source: string
  name: string; photoUrl: string | null; phone: string | null; phoneFormatted: string | null
  contactId: string | null; conversationId: string | null; patientId: string | null
  interest: string | null; note: string | null; valueCents: number | null; estimateCents: number | null
  appointmentAt: string | null; missedAt: string | null; budgetRejected: boolean; waitingSince: string | null
  lostReason: LostReason | null; lostNote: string | null
  openedAt: string; stageChangedAt: string; closedAt: string | null
}
export interface HistoryItem { from: string | null; to: string; reason: string; at: string; by: string | null }
export interface FunnelCardDetail extends FunnelCard { history: HistoryItem[] }
export interface FunnelColumn { stage: FunnelStage; total: number; valueCents: number | null; cards: FunnelCard[] }
export interface BoardData { settings: { enabled: boolean; startedAt: string | null }; columns: FunnelColumn[] }
export interface ContactCard { enabled: boolean; notLead: boolean; card: FunnelCard | null }
/** `text` é a frase inteira (detalhes e chat); `lead` é a mesma coisa em destaque + complemento (cartão e lista). */
export interface CardAlert { tone: 'danger' | 'warning' | 'info' | 'success'; text: string; lead: [string, string]; waiting?: true }

export const STAGES: ReadonlyArray<{ key: FunnelStage; label: string; empty: string }> = [
  { key: 'new', label: 'Novo contato', empty: 'Quem chamar no WhatsApp e não for paciente aparece aqui.' },
  { key: 'talking', label: 'Em conversa', empty: 'Vem para cá quando a clínica responde.' },
  { key: 'scheduled', label: 'Agendado', empty: 'Vem para cá quando alguém marca um horário.' },
  { key: 'deciding', label: 'Decidindo', empty: 'Veio na avaliação ou recebeu orçamento e ainda não fechou.' },
  { key: 'won', label: 'Fechou', empty: 'Aprovou o orçamento ou fez o procedimento. Fica aqui por 30 dias.' },
]
export const stageLabel = (key: string): string => STAGES.find(stage => stage.key === key)?.label || ''

export const LOST_REASONS: ReadonlyArray<{ value: LostReason; label: string }> = [
  { value: 'price', label: 'Achou caro' },
  { value: 'no_answer', label: 'Parou de responder' },
  { value: 'competitor', label: 'Fechou em outro lugar' },
  { value: 'gave_up', label: 'Desistiu' },
  { value: 'other', label: 'Outro motivo' },
]
export const lostLabel = (key: string | null): string => LOST_REASONS.find(item => item.value === key)?.label || 'Sem motivo'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const PARKED_DAYS = 2
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
export const money = (cents: number | null): string => (cents === null ? '' : currency.format(cents / 100))

/** `+55 (81) 90000-0000`, como em Atendimentos. */
export const phoneText = (card: FunnelCard): string => (!card.phoneFormatted ? 'Sem telefone' : card.phone?.startsWith('55') && !card.phoneFormatted.startsWith('+') ? `+55 ${card.phoneFormatted}` : card.phoneFormatted)

export function elapsed(since: string, now = Date.now()): string {
  const ms = Math.max(0, now - new Date(since).getTime())
  if (ms < HOUR) return `${Math.max(1, Math.floor(ms / MINUTE))} min`
  if (ms < DAY) return `${Math.floor(ms / HOUR)} h`
  const days = Math.floor(ms / DAY)
  return days === 1 ? '1 dia' : `${days} dias`
}

function appointmentDay(at: string, now: number): string {
  const day = chatDateParts(at)
  const today = chatDateParts(new Date(now))
  return day && today && day.days - today.days === 1 ? 'Amanhã' : dayLabel(at, new Date(now))
}

const isParked = (card: FunnelCard, now: number): boolean =>
  !card.waitingSince && !card.missedAt && ['talking', 'deciding'].includes(card.stage) && now - new Date(card.stageChangedAt).getTime() >= PARKED_DAYS * DAY

/** Avisos do cartão, do mais urgente para o menos. A cor nunca vem sozinha: sempre há texto. */
export function cardAlerts(card: FunnelCard, now = Date.now()): CardAlert[] {
  const alerts: CardAlert[] = []
  if (card.stage === 'won') return card.closedAt ? [{ tone: 'success', text: `Fechou em ${shortDate(card.closedAt).slice(0, 9)}`, lead: [shortDate(card.closedAt).slice(0, 9), 'fechou'] }] : []
  if (card.missedAt && card.stage === 'talking') alerts.push({ tone: 'danger', text: 'Faltou ou cancelou', lead: ['Faltou', 'ou cancelou'] })
  if (card.budgetRejected && card.stage === 'deciding') alerts.push({ tone: 'danger', text: 'Recusou o orçamento', lead: ['Recusou', 'o orçamento'] })
  if (card.waitingSince) {
    const waited = now - new Date(card.waitingSince).getTime()
    if (waited < 5 * MINUTE) alerts.push({ tone: 'info', text: 'Chamou agora', lead: ['Agora', 'chamou'], waiting: true })
    else alerts.push({ tone: waited >= HOUR ? 'danger' : 'warning', text: `Sem resposta há ${elapsed(card.waitingSince, now)}`, lead: [elapsed(card.waitingSince, now), 'sem resposta'], waiting: true })
  }
  if (card.appointmentAt && card.stage === 'scheduled') {
    const past = new Date(card.appointmentAt).getTime() < now
    const day = appointmentDay(card.appointmentAt, now)
    const time = timeHM(card.appointmentAt)
    alerts.push(past ? { tone: 'warning', text: 'O horário passou. Veio?', lead: [time, `${day.toLowerCase()}. Veio?`] } : { tone: 'info', text: `${day}, ${time}`, lead: [time, day.toLowerCase()] })
  }
  if (!alerts.length && isParked(card, now)) {
    alerts.push({ tone: 'warning', text: `Parado há ${elapsed(card.stageChangedAt, now)}`, lead: [elapsed(card.stageChangedAt, now), 'parado'] })
  }
  return alerts.slice(0, 2)
}

/** O que se lê primeiro no cartão e na lista. Quem espera resposta vem antes; sem aviso nenhum, há quanto tempo está na etapa. */
export function cardLead(card: FunnelCard, now = Date.now()): { lead: string; hint: string; tone: CardAlert['tone'] | ''; also: string } {
  const alerts = cardAlerts(card, now)
  const main = alerts.find(alert => alert.waiting) ?? alerts[0]
  const [lead, hint] = main?.lead ?? [elapsed(card.stageChangedAt, now), 'na etapa']
  return { lead, hint, tone: main?.tone ?? '', also: alerts.find(alert => alert !== main)?.text ?? '' }
}

/** Filtros do topo: quem precisa de uma ação da clínica. */
export type FunnelFilter = 'waiting' | 'rebook' | 'parked'
export const FILTERS: ReadonlyArray<{ key: FunnelFilter; label: string }> = [
  { key: 'waiting', label: 'Sem resposta' },
  { key: 'rebook', label: 'Remarcar' },
  { key: 'parked', label: 'Parados' },
]
export function matchesFilter(card: FunnelCard, filter: FunnelFilter, now = Date.now()): boolean {
  if (!card.open) return false
  if (filter === 'waiting') return Boolean(card.waitingSince)
  if (filter === 'rebook') return Boolean(card.missedAt) && card.stage === 'talking'
  return isParked(card, now)
}

const REASONS: Record<string, string> = {
  contact_arrived: 'Chamou no WhatsApp',
  contact_returned: 'Chamou de novo no WhatsApp',
  clinic_replied: 'A clínica respondeu',
  appointment_booked: 'Horário marcado',
  appointment_done: 'Veio ao atendimento',
  appointment_missed: 'Faltou ao atendimento',
  appointment_canceled: 'Atendimento cancelado',
  agenda_cleared: 'Atendimento ou orçamento apagado',
  budget_sent: 'Orçamento enviado',
  budget_rejected: 'Orçamento recusado',
  budget_approved: 'Orçamento aprovado',
  procedure_done: 'Procedimento feito',
  added_by_team: 'Colocado no funil',
  lost_by_team: 'Marcado como perdido',
  not_a_lead: 'Tirado do funil',
}
export function historyText(item: HistoryItem): string {
  if (item.reason === 'moved_by_team') return `Movido para ${stageLabel(item.to)}`
  if (item.reason === 'reopened_by_team') return `Voltou para ${stageLabel(item.to)}`
  return REASONS[item.reason] || 'Cartão atualizado'
}

const plain = (value: string | null): string => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export function matchesSearch(card: FunnelCard, term: string): boolean {
  const wanted = plain(term).trim()
  if (!wanted) return true
  const digits = wanted.replace(/\D/g, '')
  return [card.name, card.interest].some(value => plain(value).includes(wanted)) || (digits.length >= 4 && Boolean(card.phone?.includes(digits)))
}

export const funnelErrorMessage = (error: unknown, fallback: string): string => chatErrorMessage(error, fallback)
/** Erro da API por campo. A v2 manda uma lista `[{ field, message }]`. */
export function funnelFieldErrors(error: unknown): Record<string, string> {
  const fields = (error as { response?: { data?: { error?: { details?: { fields?: Array<{ field: string; message: string }> } } } } })?.response?.data?.error?.details?.fields
  return Array.isArray(fields) ? Object.fromEntries(fields.map(item => [item.field, item.message])) : {}
}

// Mensagens automáticas: ordem, ícone e quando cada uma sai. Os envios acontecem na API
// (scheduler.service, appointment-notification.service, budgets.service). Docs: docs/mensagens-automaticas.md
import type { Component } from 'vue'
import { Bell, Cake, Calendar, CalendarSync, CheckCircle, ClipboardCheck, Clock, FileText, ReceiptText } from 'lucide-vue-next'

interface AutomaticMessage { type: string; icon: Component; when: string; note?: string }

const REMINDER_NOTE = 'Só sai nos agendamentos com os lembretes automáticos ligados.'
const MESSAGES: AutomaticMessage[] = [
  { type: 'APPOINTMENT_CONFIRMATION', icon: CheckCircle, when: 'Assim que o agendamento é criado', note: REMINDER_NOTE },
  { type: 'APPOINTMENT_1_DAY_BEFORE', icon: Calendar, when: '24 horas antes da consulta', note: REMINDER_NOTE },
  { type: 'APPOINTMENT_2_HOURS_BEFORE', icon: Clock, when: '2 horas antes da consulta', note: REMINDER_NOTE },
  { type: 'APPOINTMENT_RESCHEDULE_CONFLICT', icon: CalendarSync, when: 'Quando a consulta muda de horário', note: 'O profissional também recebe um aviso, com texto próprio, no celular do cadastro dele. Se desligar, nenhum dos dois recebe.' },
  { type: 'ANAMNESIS_ASSIGNMENT', icon: FileText, when: 'Quando uma anamnese é enviada ao paciente' },
  { type: 'CONSENT_TERM_ASSIGNMENT', icon: ClipboardCheck, when: 'Quando um termo é enviado para assinar' },
  { type: 'BUDGET_WHATSAPP', icon: ReceiptText, when: 'Ao enviar um orçamento pelo WhatsApp', note: 'Vai junto com o PDF. Desligada, o orçamento não pode ser enviado pelo WhatsApp.' },
  { type: 'PATIENT_BIRTHDAY', icon: Cake, when: 'No aniversário do paciente, às 10h' },
]
// Tipos que a API lista, mas que não são configurados aqui.
const HIDDEN = ['APPOINTMENT_3_MINS_BEFORE', 'WORKFLOW_AUTOMATION']

/** Mensagens que a API oferece, na ordem da jornada do paciente. Tipo novo entra no fim. */
export function automaticMessages(types: string[]): AutomaticMessage[] {
  const known = MESSAGES.filter(item => types.includes(item.type))
  const unknown = types.filter(type => !HIDDEN.includes(type) && !MESSAGES.some(item => item.type === type))
  return [...known, ...unknown.map(type => ({ type, icon: Bell, when: '' }))]
}

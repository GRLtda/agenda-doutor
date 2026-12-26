// Mensagens automáticas na ordem do caminho do paciente. Os envios acontecem na API
// (scheduler.service, appointment-notification.service, budgets.service). Docs: docs/mensagens-automaticas.md
// stage: parte do caminho. when: quando sai. moment e time: como aparece na conversa de exemplo, com consulta às 14:30.
interface AutomaticMessage { type: string; stage: string; when: string; moment: string; time: string; note?: string }

const REMINDER_NOTE = 'Só sai nos agendamentos com os lembretes ligados.'
const MESSAGES: AutomaticMessage[] = [
  { type: 'APPOINTMENT_CONFIRMATION', stage: 'Ao marcar', when: 'Assim que o agendamento é criado', moment: 'Quando marca', time: '09:12', note: REMINDER_NOTE },
  { type: 'APPOINTMENT_RESCHEDULE_CONFLICT', stage: 'Ao marcar', when: 'Quando a consulta muda de horário', moment: 'Se o horário mudar', time: '11:40', note: 'O profissional também recebe um aviso no celular dele. Se desligar, nenhum dos dois recebe.' },
  { type: 'ANAMNESIS_ASSIGNMENT', stage: 'Antes da consulta', when: 'Quando a clínica envia uma anamnese', moment: 'Quando recebe a anamnese', time: '16:05' },
  { type: 'APPOINTMENT_1_DAY_BEFORE', stage: 'Antes da consulta', when: '24 horas antes', moment: 'Um dia antes', time: '14:30', note: REMINDER_NOTE },
  { type: 'APPOINTMENT_2_HOURS_BEFORE', stage: 'Antes da consulta', when: '2 horas antes', moment: 'No dia', time: '12:30', note: REMINDER_NOTE },
  { type: 'CONSENT_TERM_ASSIGNMENT', stage: 'No atendimento', when: 'Quando a clínica envia um termo', moment: 'Quando recebe o termo', time: '14:41' },
  { type: 'BUDGET_WHATSAPP', stage: 'No atendimento', when: 'Quando a clínica envia um orçamento', moment: 'Quando recebe o orçamento', time: '15:20', note: 'Vai junto com o PDF. Desligada, o orçamento não pode ser enviado pelo WhatsApp.' },
  { type: 'PATIENT_BIRTHDAY', stage: 'Depois', when: 'No aniversário, às 10h', moment: 'No aniversário', time: '10:00' },
]
// Tipos que a API lista, mas que não são configurados aqui.
const HIDDEN = ['APPOINTMENT_3_MINS_BEFORE', 'WORKFLOW_AUTOMATION']

/** Mensagens que a API oferece, na ordem do caminho do paciente. Tipo novo entra no fim. */
export function automaticMessages(types: string[]): AutomaticMessage[] {
  const known = MESSAGES.filter(item => types.includes(item.type))
  const unknown = types.filter(type => !HIDDEN.includes(type) && !MESSAGES.some(item => item.type === type))
  return [...known, ...unknown.map(type => ({ type, stage: 'Outras', when: '', moment: '', time: '' }))]
}

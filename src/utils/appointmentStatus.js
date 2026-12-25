import { AlertCircle, Ban, CalendarDays, Check, CheckCircle, Play } from 'lucide-vue-next'

/** Situações do atendimento, na ordem do dia, com o nome, o ícone e a cor usados no quadro e no Resumo. */
export const APPOINTMENT_STATUSES = [
  { key: 'Agendado', label: 'Agendado', icon: CalendarDays, color: '#3b82f6', tone: 'blue', text: 600, bgColor: '#eff6ff' },
  { key: 'Confirmado', label: 'Confirmado', icon: CheckCircle, color: '#22c55e', tone: 'green', text: 700, bgColor: '#f0fdf4' },
  { key: 'Iniciado', label: 'Em Atendimento', icon: Play, color: '#8b5cf6', tone: 'violet', text: 600, bgColor: '#f5f3ff' },
  { key: 'Realizado', label: 'Realizado', icon: Check, color: '#10b981', tone: 'emerald', text: 700, bgColor: '#ecfdf5' },
  { key: 'Não Compareceu', label: 'Não Compareceu', icon: AlertCircle, color: '#f59e0b', tone: 'amber', text: 700, bgColor: '#fffbeb' },
  { key: 'Cancelado', label: 'Cancelado', icon: Ban, color: '#ef4444', tone: 'red', text: 600, bgColor: '#fef2f2' },
]
export const statusOf = key => APPOINTMENT_STATUSES.find(status => status.key === key) || APPOINTMENT_STATUSES[0]

/** Tons puros da paleta para pintar cartão e etiqueta da situação. Misturar a cor com cinza ou preto deixa ela apagada. */
export const statusTones = ({ color, tone, text }) => ({
  '--status-color': color,
  '--status-soft': `var(--ds-${tone}-50)`,
  '--status-fill': `var(--ds-${tone}-100)`,
  '--status-line': `var(--ds-${tone}-200)`,
  '--status-text': `var(--ds-${tone}-${text})`,
})

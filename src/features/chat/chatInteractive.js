// Botões e listas do chat: modelos prontos, validação local (espelha os limites do WhatsApp) e corpo da requisição.
// Contrato e ações: api-clinic/docs/chat/BOTOES.md

const opt = (label, action = {}, extra = {}) => ({
  label, description: '', kind: 'reply', url: '', phone: '', action: { type: 'none', text: '', appointmentId: '', ...action }, ...extra,
})
const base = (over) => ({ kind: 'buttons', title: '', body: '', footer: '', buttonText: 'Ver opções', options: [], ...over })

export const INTERACTIVE_PRESETS = [
  {
    id: 'info',
    label: 'Informações da clínica',
    build: () => base({
      title: 'Nossa clínica', body: 'Como podemos ajudar? Toque em uma opção.',
      options: [opt('Endereço', { type: 'info' }), opt('Horários', { type: 'info' }), opt('Falar com a recepção', { type: 'handoff' })],
    }),
  },
  {
    id: 'appointment',
    label: 'Confirmar consulta',
    needsAppointment: true,
    build: ({ appointmentId = '' } = {}) => base({
      title: 'Sua consulta', body: 'Você confirma sua presença na consulta agendada?',
      options: [
        opt('Confirmar', { type: 'confirm_appointment', appointmentId }),
        opt('Remarcar', { type: 'reschedule_request', appointmentId }),
        opt('Cancelar', { type: 'cancel_appointment', appointmentId }),
      ],
    }),
  },
  {
    id: 'care',
    label: 'Preparo e cuidados',
    build: () => base({
      title: 'Orientações', body: 'Escolha o que você quer saber.',
      options: [opt('Preparo', { type: 'info' }), opt('Pós-atendimento', { type: 'info' }), opt('Orçamento', { type: 'handoff' })],
    }),
  },
  {
    id: 'rating',
    label: 'Avaliação do atendimento',
    build: () => base({
      kind: 'list', title: 'Avaliação', body: 'Como foi o seu atendimento? Sua opinião nos ajuda a melhorar.', buttonText: 'Avaliar',
      options: [5, 4, 3, 2, 1].map(n => opt(`${n} ${n === 1 ? 'estrela' : 'estrelas'}`, { type: 'info', text: n >= 4 ? 'Muito obrigado pela avaliação! Ficamos felizes em atender você.' : 'Obrigado pelo retorno. Vamos usar sua opinião para melhorar o atendimento.' })),
    }),
  },
  {
    id: 'link',
    label: 'Link e telefone',
    build: () => base({ title: 'Fale conosco', body: 'Use uma das opções abaixo.', options: [opt('Abrir link', {}, { kind: 'url' })] }),
  },
  { id: 'custom', label: 'Personalizada', build: () => base({ options: [opt('')] }) },
]

export const needsAppointment = preset => preset.needsAppointment === true
const APPOINTMENT_ACTIONS = ['confirm_appointment', 'cancel_appointment', 'reschedule_request']

/** Primeira mensagem que impede o envio, ou ''. A API valida de novo. */
export function interactiveError(form, { patientLinked = true, appointments = [] } = {}) {
  const isList = form.kind === 'list'
  if (!form.title.trim()) return 'Informe o título da mensagem.'
  if (form.title.trim().length > 60) return 'O título pode ter até 60 caracteres.'
  if (!form.body.trim()) return 'Escreva o texto da mensagem.'
  if (form.body.trim().length > 1024) return 'O texto pode ter até 1024 caracteres.'
  if (form.footer.trim().length > 60) return 'O rodapé pode ter até 60 caracteres.'
  if (isList && form.buttonText.trim().length > 20) return 'O texto que abre a lista pode ter até 20 caracteres.'
  if (!form.options.length) return 'Adicione pelo menos um botão.'
  const limit = isList ? 24 : 20
  const seen = new Set()
  for (const [i, o] of form.options.entries()) {
    const n = i + 1
    const label = o.label.trim()
    if (!label) return `Escreva o texto do ${isList ? 'item' : 'botão'} ${n}.`
    if (label.length > limit) return `O texto "${label.slice(0, 12)}…" passa de ${limit} caracteres.`
    if (seen.has(label.toLowerCase())) return `Há dois ${isList ? 'itens' : 'botões'} com o texto "${label}". Use textos diferentes.`
    seen.add(label.toLowerCase())
    if (o.kind === 'url' && !/^https:\/\/\S+$/i.test(o.url.trim())) return `O link de "${label}" precisa começar com https://.`
    if (o.kind === 'call' && !/^\d{10,15}$/.test(o.phone.replace(/\D/g, ''))) return `Informe um telefone válido para "${label}".`
    if (o.kind === 'reply' && o.action.type === 'info' && !o.action.text.trim()) return `Escreva o texto que "${label}" envia quando o paciente tocar.`
    if (o.kind === 'reply' && APPOINTMENT_ACTIONS.includes(o.action.type)) {
      if (!patientLinked) return 'Vincule esta conversa a um paciente antes de usar botões de consulta.'
      if (!appointments.length || !o.action.appointmentId) return `Escolha a consulta de "${label}". O paciente precisa ter uma consulta futura.`
    }
  }
  if (!isList) {
    if (form.options.length > 3) return 'O WhatsApp aceita até 3 botões. Use uma lista para mais opções.'
    if (new Set(form.options.map(o => o.kind)).size > 1) return 'Não dá para misturar botões de resposta, link e ligação na mesma mensagem.'
  }
  return ''
}

export function buildInteractivePayload(form) {
  const isList = form.kind === 'list'
  return {
    kind: form.kind,
    title: form.title.trim(),
    body: form.body.trim(),
    ...(form.footer.trim() ? { footer: form.footer.trim() } : {}),
    ...(isList ? { buttonText: form.buttonText.trim() || 'Ver opções' } : {}),
    options: form.options.map(o => {
      const kind = isList ? 'reply' : o.kind
      const type = kind === 'reply' ? o.action.type : 'none'
      return {
        label: o.label.trim(),
        ...(isList && o.description.trim() ? { description: o.description.trim() } : {}),
        kind,
        ...(kind === 'url' ? { url: o.url.trim() } : {}),
        ...(kind === 'call' ? { phone: o.phone.replace(/\D/g, '') } : {}),
        action: {
          type,
          ...(type === 'info' ? { text: o.action.text.trim() } : {}),
          ...(APPOINTMENT_ACTIONS.includes(type) ? { appointmentId: o.action.appointmentId } : {}),
        },
      }
    }),
  }
}

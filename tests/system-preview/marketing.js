// Marketing inventado da prévia: modelos, mensagens automáticas, histórico e conexão. Nada é enviado.
// Para ver outros estados, acrescente ao endereço: &estado=vazio, erro, desligado, caindo, qr ou semtexto (uma mensagem sem modelo).
const state = new URLSearchParams(location.search).get('estado')
const ago = (days, hour, minutes = 0) => { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(hour, minutes, 0, 0); return d }
const minutesAfter = (date, minutes) => new Date(+date + minutes * 60e3).toISOString()

const reply = (...names) => ({ enabled: true, type: 'buttons', buttons: names.map((displayText, i) => ({ type: 'reply', displayText, id: `b${i}`, action: 'none' })) })
let templates = [
  ['Consulta Confirmada', '*Olá, {primeiro_nome}!*\nSua consulta com *{nome_medico}* está *confirmada*. ✅\n\n📅 *Data:* {data_consulta}\n⏰ *Horário:* {hora_consulta}\n📍 *Endereço:* {endereco_clinica}\n\nSe não puder comparecer, avise com 24h de antecedência.', ['Agendamento']],
  ['Envio de Orçamento', '📋 *Orçamento: {orcamento_nome}*\n\nOlá {primeiro_nome}! Segue seu orçamento.\n\n💰 *Total: {orcamento_total}*\n\nDúvidas? Entre em contato conosco!', ['Orçamento']],
  ['Envio de Termo de Consentimento', 'Olá, {primeiro_nome}! 😊\nPor gentileza, assine o *Termo de Consentimento* no link abaixo.\nÉ rápido e seguro:\n\nhttps://{link_termos}', ['Termo']],
  ['Feliz Aniversário', '*Parabéns, {primeiro_nome} 🎂*\n\nHoje é o seu dia, e desejamos muita *luz, saúde e felicidade!*\n\nCom carinho,\n*{nome_medico}*', ['Aniversário']],
  ['Lembrete 1 Dia Antes', '*Olá, {primeiro_nome}!*\nPassando para lembrar da sua consulta com a *{nome_medico}*, *amanhã* ({data_consulta}) às *{hora_consulta}*.\n\n📍 *Endereço:* {endereco_clinica}\n\nPodemos contar com você?', ['Lembrete'], reply('Confirmar', 'Preciso remarcar')],
  ['Lembrete 2 Horas Antes', '*Olá, {primeiro_nome}!*\nFaltam *2 horas* para sua consulta com a *{nome_medico}*.\n\nSe puder, chegue *10 min antes* para um atendimento mais tranquilo.', ['Lembrete']],
  ['Mensagem Anamnese', 'Olá, {primeiro_nome}!\n\nAntes da sua consulta, preencha nossa ficha de anamnese. Leva menos de 2 minutos.\n\n👉 https://{link_anamnese}', ['Anamnese']],
  ['Mensagem de Reagendamento', 'Olá {primeiro_nome}, seu agendamento na {clinica} foi remarcado para {data_consulta} às {hora_consulta} com {nome_medico}. Em caso de dúvidas, responda esta mensagem.', ['Agenda']],
  ['Cuidados depois da toxina', '*{primeiro_nome}, que bom ter você aqui hoje!*\n\nNas próximas 4 horas:\n- Não deite\n- Não massageie o rosto\n- Evite sol e exercício\n\nQualquer dúvida, é só responder.', ['Pós', 'Toxina']],
  ['Retorno em 15 dias', 'Oi, {primeiro_nome}! Já faz 15 dias da sua aplicação. Vamos marcar o retorno para conferir o resultado?', ['Retorno'], reply('Quero marcar', 'Agora não')],
  ['Pedido de avaliação no Google', 'Oi, {primeiro_nome}! Gostou do atendimento? Sua opinião ajuda muita gente a escolher bem. 💙', ['Avaliação'], { enabled: true, type: 'buttons', buttons: [{ type: 'url', displayText: 'Avaliar agora', url: 'https://exemplo.test/avaliar' }] }],
  ['Horário de fim de ano', 'Olá, {primeiro_nome}! Nos dias 31/12 e 01/01 a {clinica} não abre. Voltamos no dia 02/01, às 8h.', []],
].map(([name, content, tags, interactive], i) => ({ _id: `mt${i}`, name, content, tags, title: i === 10 ? 'Como foi sua visita?' : '', footer: i === 9 ? 'Responda SAIR para não receber mais' : '', interactive: interactive || { enabled: false, buttons: [] }, updatedAt: ago(i * 9 + 1, 10).toISOString() }))
const byName = name => templates.find(item => item.name === name)

const AUTO = [['APPOINTMENT_CONFIRMATION', 'Consulta Confirmada', true], ['APPOINTMENT_1_DAY_BEFORE', 'Lembrete 1 Dia Antes', true], ['APPOINTMENT_2_HOURS_BEFORE', 'Lembrete 2 Horas Antes', false], ['APPOINTMENT_RESCHEDULE_CONFLICT', 'Mensagem de Reagendamento', true], ['PATIENT_BIRTHDAY', 'Feliz Aniversário', true], ['ANAMNESIS_ASSIGNMENT', 'Mensagem Anamnese', true], ['CONSENT_TERM_ASSIGNMENT', 'Envio de Termo de Consentimento', true], ['BUDGET_WHATSAPP', 'Envio de Orçamento', false]]
let settings = AUTO.map(([type, name, isActive], i) => ({ _id: `ms${i}`, type, isActive, template: { _id: byName(name)._id, name } })).filter(({ type }) => state !== 'semtexto' || type !== 'PATIENT_BIRTHDAY')
const flows = [['mt8', 'Depois da aplicação', true], ['mt9', 'Depois da aplicação', true], ['mt10', 'Avaliação no Google', false]]
const withUsages = item => ({ ...item, usages: [...settings.filter(({ template }) => template._id === item._id).map(({ _id, type, isActive }) => ({ source: 'automatic_message', id: _id, type, name: type, isActive })), ...flows.filter(([id]) => id === item._id).map(([, name, isActive], i) => ({ source: 'workflow', id: `wf${i}`, name: `Workflow: ${name}`, isActive }))] })

// Histórico: três semanas de envios, com as falhas que a API grava de verdade.
const FAILS = [
  ['ERROR_INVALID_NUMBER', 'Número de telefone inválido.'],
  ['ERROR_SYSTEM', 'Instancia WhatsApp desconectada. Escaneie o QR Code novamente.'],
  ['ERROR_WHATSAPP', 'Resultado incerto: o envio pode ter sido aceito pelo WhatsApp antes de uma falha do servidor. Confirme no WhatsApp antes de reenviar.'],
  ['EXPIRED', 'Expirada: a validade da mensagem terminou enquanto o gateway estava indisponível.'],
  ['CANCELLED', 'Cancelada: o atendimento mudou (cancelado/remarcado) antes do envio.'],
  ['ERROR_SYSTEM', 'connect ETIMEDOUT 10.0.0.4:443'],
]
const KINDS = [['AUTOMATIC_REMINDER', 'APPOINTMENT_1_DAY_BEFORE', 'mt4'], ['AUTOMATIC_REMINDER', 'APPOINTMENT_CONFIRMATION', 'mt0'], ['MANUAL_SEND', null, null], ['AUTOMATIC_REMINDER', 'ANAMNESIS_ASSIGNMENT', 'mt6'], ['AUTOMATIC_WORKFLOW', 'WORKFLOW_AUTOMATION', 'mt8'], ['AUTOMATIC_REMINDER', 'CONSENT_TERM_ASSIGNMENT', 'mt2'], ['AUTOMATIC_BIRTHDAY', 'PATIENT_BIRTHDAY', 'mt3']]
let logs
function buildLogs(people) {
  return Array.from({ length: 164 }, (_, i) => {
    const patient = people[(i * 7) % people.length]
    const [actionType, settingType, templateId] = KINDS[(i * 5 + Math.floor(i / 4)) % KINDS.length]
    const day = Math.floor(i / 8)
    const createdAt = day ? ago(day, 18 - (i % 8), (i * 13) % 60) : new Date(Date.now() - (i * 41 + 2) * 60e3)
    const fail = i % 11 === 6 && FAILS[Math.floor(i / 11) % FAILS.length]
    const status = fail ? fail[0] : i === 0 ? 'PENDING_CONNECTION' : i === 1 ? 'PENDING' : ['READ', 'READ', 'DELIVERED', 'READ', 'SENT'][i % 5]
    const reached = { SENT: 1, DELIVERED: 2, READ: 3 }[status] || 0
    const template = templates.find(({ _id }) => _id === templateId)
    const name = patient.name.split(' ')[0]
    const text = template ? template.content : ['Oi, {primeiro_nome}! Consegui um horário na quinta às 15h. Fica bom para você?', 'Olá, {primeiro_nome}! Seu comprovante já está na ficha. Qualquer coisa, é só chamar.'][i % 2]
    return {
      _id: `lg${i}`, patient: i === 20 ? null : { _id: patient._id, name: patient.name, phone: patient.phone }, recipientPhone: patient.phone, status, actionType, settingType, template: template && { _id: template._id, name: template.name },
      messageContent: text.replace('{primeiro_nome}', name).replace(/{nome_medico}/g, 'Dr. Carlos Mendes').replace('{data_consulta}', ago(day - 1, 9).toLocaleDateString('pt-BR')).replace('{hora_consulta}', '14:30').replace('{endereco_clinica}', 'Rua das Flores, 123').replace('{clinica}', 'Clínica Aurora').replace(/{link_\w+}/, 'exemplo.test/a8f2'),
      ...(i === 6 && { settingType: 'APPOINTMENT_RESCHEDULE_CONFLICT', recipientPhone: '5581900004321', metadata: { recipientRole: 'professional', countryCode: '55' }, messageContent: `Aviso da agenda da Clínica Aurora: o atendimento de ${patient.name} foi reagendado para 28/12/2026 às 15:00.` }),
      errorMessage: fail ? fail[1] : undefined, createdAt: createdAt.toISOString(), queuedAt: createdAt.toISOString(),
      ...(reached > 0 && { sentAt: minutesAfter(createdAt, 1) }), ...(reached > 1 && { deliveredAt: minutesAfter(createdAt, 1.2) }), ...(reached > 2 && { readAt: minutesAfter(createdAt, 6 + (i % 9) * 11) }),
      ...(fail && { [status === 'CANCELLED' ? 'cancelledAt' : 'failedAt']: minutesAfter(createdAt, 3) }),
    }
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}
const paged = (list, { page = 1, limit = 25 } = {}) => ({ items: list.slice((page - 1) * limit, page * limit), pagination: { page: +page, limit: +limit, total: list.length, pages: Math.ceil(list.length / limit) || 1 } })

const QR = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h29v29H0z"/>${Array.from({ length: 441 }, (_, i) => ((i * 7 + Math.floor(i / 21) * 5) % 11 < 5 ? `<path d="M${4 + (i % 21)} ${4 + Math.floor(i / 21)}h1v1h-1z"/>` : '')).join('')}</svg>`)}`
let connection = { desligado: 'DISCONNECTED', caindo: 'DISCONNECTED', qr: 'QRCODE' }[state] || 'CONNECTED'
const connectionNow = () => ({
  status: connection, reconnecting: state === 'caindo' && connection === 'DISCONNECTED', ...(connection === 'QRCODE' && { qr: { base64: QR } }),
  ...(connection === 'CONNECTED' && { createdAt: ago(47, 9, 20).toISOString(), profile: { phoneNumber: '5581900001234', verifiedName: 'Clínica Aurora', business: { category: 'Estética' }, status: { message: 'Atendimento com hora marcada.\nSegunda a sábado, das 8h às 19h.' } } }),
})

/** Devolve a resposta das rotas de Marketing ou nada, quando a rota é de outra tela. */
export function marketingRoutes(path, method, params, data, people) {
  if (!/\/v2\/(crm|whatsapp\/connection)/.test(path)) return undefined
  if (state === 'erro') throw new Error('Falha inventada da prévia')
  const body = JSON.parse(data || '{}')
  const id = path.split('/').pop()
  if (path.includes('/whatsapp/connection')) {
    if (path.endsWith('/disconnect')) connection = 'DISCONNECTED'
    else if (path.endsWith('/pairing-code')) { connection = 'QRCODE'; return { pairingCode: 'A1B2C3D4', expiresAtMs: 90_000 } }
    else if (method === 'post') connection = 'QRCODE'
    return connectionNow()
  }
  if (path.endsWith('/appointment-confirmation/access')) return { enabled: false }
  if (path.endsWith('/templates/variables')) return {}
  if (path.endsWith('/templates')) {
    if (method === 'post') { const template = { ...body, _id: `mt${Date.now()}`, updatedAt: new Date().toISOString() }; templates.push(template); return { template } }
    const { items, pagination } = paged(state === 'vazio' ? [] : [...templates].sort((a, b) => a.name.localeCompare(b.name, 'pt')).map(withUsages), params)
    return { templates: items, pagination }
  }
  if (path.includes('/templates/')) {
    if (method === 'delete') { templates = templates.filter(({ _id }) => _id !== id); settings = settings.filter(({ template }) => template._id !== id); return { id } }
    const template = templates.find(({ _id }) => _id === id)
    if (method === 'put') Object.assign(template, body, { updatedAt: new Date().toISOString() })
    return { template }
  }
  if (path.endsWith('/settings')) {
    if (method !== 'post') return { availableTypes: [...AUTO.map(([type]) => type), 'APPOINTMENT_3_MINS_BEFORE', 'WORKFLOW_AUTOMATION'], settings }
    const { name } = templates.find(({ _id }) => _id === body.templateId)
    const setting = { _id: `ms${Date.now()}`, type: body.type, isActive: body.isActive, template: { _id: body.templateId, name } }
    settings = [...settings.filter(({ type }) => type !== body.type), setting]
    return { setting }
  }
  if (path.endsWith('/logs')) {
    logs ||= state === 'vazio' ? [] : buildLogs(people)
    const { items, pagination } = paged(logs.filter(log => (!params?.status || log.status === params.status) && (!params?.patientId || log.patient?._id === params.patientId)), params)
    return { logs: items, pagination }
  }
  return {}
}

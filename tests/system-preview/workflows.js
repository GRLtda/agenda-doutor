// Automações inventadas da prévia: passos, situações e execuções que combinam entre si, na forma da API. Nada roda nem é enviado.
// Para ver outros estados, acrescente ao endereço: &estado=vazio, erro (a lista falha) ou passos (só os passos falham).
const state = new URLSearchParams(location.search).get('estado')
const MINUTE = 60e3
const since = minutes => new Date(Date.now() - minutes * MINUTE).toISOString()
// Sorteio fixo: a prévia mostra sempre a mesma coisa.
let seed = 7919
const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const pick = list => list[Math.floor(chance() * list.length)]

const trigger = (type, label, config = {}) => ({ family: 'trigger', type, label, config })
const wait = (amount, unit, label) => ({ family: 'wait', type: 'duration', label, config: { amount, unit } })
const send = (templateId, label) => ({ family: 'action', type: 'send.whatsapp_template', label, config: { templateId } })
const reply = (label, amount = 3, unit = 'days') => ({ family: 'wait', type: 'for_event', label, config: { eventType: 'whatsapp.inbound', timeoutAmount: amount, timeoutUnit: unit } })
const check = (label, condition) => ({ family: 'condition', type: 'rules.match', label, config: { logic: 'AND', conditions: [condition] } })
const end = { family: 'control', type: 'end', label: 'Encerrar', config: {} }
/** Uma linha só, um passo depois do outro. "links" troca as ligações: [de, para, saída] */
const graph = (steps, links = steps.slice(1).map((_, i) => [i, i + 1])) => ({
  nodes: steps.map((step, i) => ({ key: `n${i}`, ...step, position: { x: 400, y: 60 + i * 230 } })),
  edges: links.map(([from, to, sourceHandle]) => ({ key: `n${from}-n${to}`, source: `n${from}`, target: `n${to}`, ...(sourceHandle && { sourceHandle }) })),
})

const FLOWS = [
  ['Retorno depois do procedimento', 'Seis meses depois, convida o paciente para voltar.', 'active', graph([trigger('procedure.completed', 'Procedimento realizado', { procedureIds: [] }), wait(6, 'months', 'Esperar 6 meses'), send('mt9', 'Convidar para retornar'), end])],
  ['Cuidados e retorno da toxina', 'Manda os cuidados no dia e chama para conferir o resultado.', 'active', graph([trigger('procedure.completed', 'Procedimento realizado', { procedureIds: ['pr0'] }), send('mt8', 'Enviar cuidados'), wait(15, 'days', 'Esperar 15 dias'), send('mt9', 'Chamar para o retorno'), reply('Esperar resposta'), end, send('mt4', 'Lembrar de novo'), { ...end }], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5, 'received'], [4, 6, 'timeout'], [6, 7]])],
  ['Pedido de avaliação', 'Agradece e pede a opinião no Google.', 'active', graph([trigger('appointment.completed', 'Consulta realizada'), wait(1, 'hours', 'Esperar 1 hora'), send('mt10', 'Pedir avaliação'), end])],
  ['Convite para remarcar', 'Quem cancelou recebe ajuda para achar outro dia.', 'active', graph([trigger('appointment.canceled', 'Agendamento cancelado'), wait(1, 'days', 'Esperar 1 dia'), send('mt7', 'Oferecer nova data'), end])],
  ['Boas-vindas ao marcar', '', 'active', graph([trigger('appointment.created', 'Agendamento criado'), send('mt0', 'Enviar boas-vindas'), end, send('mt2', 'Enviar orientações'), { ...end }], [[0, 1], [1, 2], [0, 3], [3, 4]])], // a segunda ligação do começo não roda
  ['Recebimento da anamnese', 'Avisa que a ficha chegou.', 'active', graph([trigger('anamnesis.completed', 'Anamnese respondida'), send('mt6', 'Confirmar recebimento'), end])],
  ['Acompanhamento de preenchimento labial', 'Confere se a consulta aconteceu antes de escrever para o paciente e pede uma foto uma semana depois.', 'draft', graph([trigger('appointment.completed', 'Consulta realizada'), check('Consulta aconteceu?', { field: 'event.data.status', operator: 'equals', value: 'Realizado' }), wait(7, 'days', 'Esperar 7 dias'), { family: 'action', type: 'request.media', label: 'Pedir foto', config: { templateId: '' } }, end, { ...end }], [[0, 1], [1, 2, 'true'], [2, 3], [3, 4], [1, 5, 'false']])],
  ['Campanha de verão', '', 'draft', { nodes: [], edges: [] }],
  ['Resposta automática fora do horário', 'Responde quem escreve à noite.', 'inactive', graph([trigger('whatsapp.inbound', 'Mensagem recebida no WhatsApp'), send('mt11', 'Avisar horário'), end])],
  ['Termo assinado', 'Confirma que o termo chegou.', 'inactive', graph([trigger('consent.signed', 'Termo assinado'), send('mt2', 'Enviar orientações'), end])],
  ['Chamada manual para retorno', '', 'inactive', graph([trigger('manual.started', 'Início manual'), send('mt9', 'Convidar para retornar'), end])],
]
let definitions = state === 'vazio' ? [] : FLOWS.map(([name, description, status, draftGraph], i) => ({ _id: `wf${i}`, clinicId: 'cl1', name, description, status, draftGraph, runPolicy: {}, continueExistingRuns: i === 8, ...(status !== 'draft' && { activeVersionId: `${Math.floor((Date.now() - (3000 + i * 2100 + (i === 2 ? 900 : 0)) * MINUTE) / 1000).toString(16)}${'0'.repeat(15)}${i.toString(16)}` }), createdAt: since(90000 - i * 800), updatedAt: since(3000 + i * 2100) }))

// Quantas vezes cada uma rodou, nas últimas quatro semanas.
const LIVES = ['queued', 'running', 'waiting']
let runs = null
function buildRuns(people) {
  const weights = [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 4, 4, 4, 5, 8, 9]
  return Array.from({ length: definitions.length ? 96 : 0 }, (_, i) => {
    const definition = definitions[pick(weights)]
    const { nodes, edges } = definition.draftGraph
    const age = Math.round(i * i * 4.4 + chance() * 50) + 3
    const status = i === 1 ? 'running' : i % 11 === 3 ? 'failed' : i % 13 === 5 ? 'canceled' : i % 29 === 7 ? 'restarted' : nodes.some(({ type }) => type === 'for_event' || type === 'duration') && i % 3 === 0 ? 'waiting' : 'completed'
    // Segue o caminho até onde a execução chegou.
    const stopAt = status === 'failed' ? ({ family }) => family === 'action' : status === 'waiting' ? ({ family }) => family === 'wait' : status === 'canceled' || status === 'running' ? ({ family }) => family !== 'trigger' : () => false
    const steps = []
    for (let node = nodes[0]; node; node = nodes.find(({ key }) => key === edges.find(({ source }) => source === node.key)?.target)) {
      const isLast = stopAt(node)
      const at = since(age + (isLast ? 0 : 6 - steps.length))
      steps.push({ _id: `st${i}-${steps.length}`, nodeKey: node.key, nodeFamily: node.family, nodeType: node.type, label: node.label, status: isLast ? { failed: 'failed', waiting: 'waiting', canceled: 'canceled', running: 'running' }[status] : 'success', attempt: isLast && status === 'failed' ? 3 : 1, startedAt: at, createdAt: at, ...(isLast && status === 'waiting' && { wait: { mode: node.type === 'duration' ? 'duration' : 'event' }, dueAt: since(age - 3 * 24 * 60) }), error: isLast && status === 'failed' ? 'Não foi possível concluir esta etapa.' : null })
      if (isLast) break
    }
    const isLive = LIVES.includes(status)
    const person = pick(people)
    const last = steps.at(-1)
    return {
      steps, _id: `run${i}`, definitionId: definition._id, versionId: `v${definition._id}`, status, workflowName: definition.name, patientName: i === 40 ? null : person.name,
      appointment: i % 4 === 2 ? null : { _id: `a${i % 70}`, startTime: since(age + 90) }, startedAt: steps[0].startedAt, finishedAt: isLive ? undefined : since(age), lastActivityAt: since(age),
      currentNodeKeys: isLive ? [last.nodeKey] : [], currentNodes: isLive ? [{ key: last.nodeKey, label: last.label }] : [],
    }
  })
}
const summary = ({ steps, ...run }) => run
const stop = run => { Object.assign(run, { status: 'canceled', finishedAt: since(0), lastActivityAt: since(0), currentNodeKeys: [], currentNodes: [] }); Object.assign(run.steps.at(-1), { status: 'canceled' }) }
const stopAll = id => { const live = runs.filter(run => run.definitionId === id && LIVES.includes(run.status)); live.forEach(stop); return live.length }

const starter = (id, name, category, description, eventType, start, message, pause) => ({ id, name, category, description, eventType, preview: [{ family: 'trigger', label: start }, ...(pause ? [{ family: 'wait', label: pause }] : []), { family: 'action', label: message }] })
const catalog = {
  messageVariableSupport: {},
  templates: [
    starter('procedure-return', 'Retorno após procedimento', 'Retorno', 'Seis meses após um procedimento, convide o paciente para agendar um retorno.', 'procedure.completed', 'Procedimento realizado', 'Convidar para retornar', 'Esperar 6 meses'),
    starter('visit-followup', 'Acompanhamento após consulta', 'Acompanhamento', 'Uma semana após a consulta, entre em contato para saber como o paciente está.', 'appointment.completed', 'Consulta realizada', 'Oferecer acompanhamento', 'Esperar 7 dias'),
    starter('booking-welcome', 'Boas-vindas ao agendar', 'Agendamento', 'Ao criar um agendamento, envie uma mensagem de boas-vindas e informações da clínica.', 'appointment.created', 'Agendamento criado', 'Enviar boas-vindas'),
    starter('cancel-rebook', 'Convite para remarcar', 'Agendamento', 'Um dia após o cancelamento, ofereça ajuda para escolher uma nova data.', 'appointment.canceled', 'Agendamento cancelado', 'Oferecer nova data', 'Esperar 1 dia'),
  ],
}

function create(data) {
  const definition = { _id: `wfn${definitions.length}`, status: 'draft', description: '', draftGraph: { nodes: [], edges: [] }, createdAt: since(0), updatedAt: since(0), ...data }
  definitions = [definition, ...definitions]
  return { definition }
}
function change(id, action, mode) {
  const definition = definitions.find(({ _id }) => _id === id)
  if (action === 'archive' || (action === 'deactivate' && mode !== 'new_only')) stopAll(id)
  if (action === 'archive') definitions = definitions.filter(({ _id }) => _id !== id)
  else Object.assign(definition, { status: action === 'activate' ? 'active' : 'inactive', continueExistingRuns: mode === 'new_only', updatedAt: since(0) })
  return { id, success: true }
}

/** Responde às rotas de /v2/workflows; as outras voltam vazias (undefined). */
export function workflowRoutes(path, method, params = {}, data, people) {
  if (!path.includes('/v2/workflows/')) return undefined
  runs ??= buildRuns(people)
  const body = data ? JSON.parse(data) : {}
  if (path.endsWith('/catalog')) return catalog
  const model = path.match(/\/catalog\/([\w-]+)\/instantiate$/)
  if (model) { const { name, description } = catalog.templates.find(({ id }) => id === model[1]); return create({ name, description, draftGraph: graph([trigger('appointment.completed', 'Consulta realizada'), send(body.templateId, 'Enviar mensagem'), end]) }) }
  if (path.endsWith('/definitions/bulk')) return { results: body.ids.map(id => change(id, body.action, body.deactivationMode)) }
  if (path.endsWith('/definitions')) {
    if (method === 'post') return create({ name: body.name, description: body.description })
    if (state === 'erro') throw new Error('Falha inventada da prévia')
    return { definitions: definitions.map(({ draftGraph, runPolicy, ...item }) => { const [last] = runs.filter(run => run.definitionId === item._id).sort((a, b) => b.startedAt.localeCompare(a.startedAt)); return { ...item, lastExecution: last ? { id: last._id, startedAt: last.startedAt, finishedAt: last.finishedAt, status: last.status } : null } }) }
  }
  const [, id, action] = path.match(/\/definitions\/(\w+)(?:\/([\w/]+))?$/) || []
  if (id) {
    if (action === 'runs/cancel') return { canceledCount: stopAll(id) }
    const definition = definitions.find(({ _id }) => _id === id)
    if (!definition || state === 'passos') throw new Error('Falha inventada da prévia')
    if (action === 'draft') { const { graph: draftGraph, ...rest } = body; Object.assign(definition, rest, draftGraph && { draftGraph }, { updatedAt: since(0) }) }
    if (action === 'publish') Object.assign(definition, { status: 'active', updatedAt: since(0) })
    return { definition }
  }
  if (state === 'erro') throw new Error('Falha inventada da prévia')
  if (path.endsWith('/runs')) {
    const { definitionId, appointmentId, status, from, to, page = 1, limit = 10 } = params
    const scope = runs.filter(run => (!definitionId || run.definitionId === definitionId) && (!appointmentId || run.appointment?._id === appointmentId) && (!from || run.startedAt >= from) && (!to || run.startedAt <= to))
    const found = scope.filter(run => !status || run.status === status).sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt))
    return { runs: found.slice((page - 1) * limit, page * limit).map(summary), activeCount: scope.filter(run => LIVES.includes(run.status)).length, pagination: { page, limit, total: found.length, pages: Math.max(1, Math.ceil(found.length / limit)) } }
  }
  const run = runs.find(({ _id }) => path.includes(`/runs/${_id}`) && path.split('/runs/')[1].split('/')[0] === _id)
  if (path.endsWith('/cancel')) { stop(run); return { run: summary(run) } }
  const { draftGraph } = definitions.find(({ _id }) => _id === run.definitionId) || {}
  return { run: summary(run), graph: draftGraph || null, version: 1, steps: run.steps, stopReason: null, error: run.status === 'failed' ? 'A execução falhou. Consulte o suporte para investigar.' : null }
}

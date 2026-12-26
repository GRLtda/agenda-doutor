// Uma automação dita em português: a frase "Quando X, faz Y" e o caminho dela em passos. Lê o grafo como a API guarda.
// Documentação: docs/listagem-workflows.md
import { ignoredEdges, ignoredStarts } from './workflowEditor.js'

/** As três situações da lista. A API chama de active, draft e inactive. */
export const WORKFLOW_SITUATIONS = [
  { key: 'active', label: 'Ligadas', short: 'Ligadas', word: 'Ligada', color: 'var(--ds-emerald-500)' },
  { key: 'draft', label: 'Rascunhos', short: 'Rascunhos', word: 'Rascunho', color: 'var(--ds-amber-500)' },
  { key: 'inactive', label: 'Desligadas', short: 'Desligadas', word: 'Desligada', color: 'var(--ds-slate-400)' },
]
export const workflowSituation = ({ status, isActive }) => WORKFLOW_SITUATIONS.find(({ key }) => key === (isActive ? 'active' : status)) || WORKFLOW_SITUATIONS[2]

/** O que faz a automação começar, para o filtro. */
export const START_KINDS = [
  { value: 'appointment', label: 'Consulta' },
  { value: 'procedure', label: 'Procedimento' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'anamnesis', label: 'Anamnese' },
  { value: 'consent', label: 'Termo' },
  { value: 'manual', label: 'À mão' },
]

const EVENTS = {
  'appointment.created': 'uma consulta é marcada',
  'appointment.updated': 'uma consulta é alterada',
  'appointment.confirmed': 'uma consulta é confirmada',
  'appointment.completed': 'uma consulta termina',
  'appointment.canceled': 'uma consulta é cancelada',
  'appointment.rescheduled': 'uma consulta muda de horário',
  'anamnesis.completed': 'o paciente responde a anamnese',
  'consent.signed': 'o paciente assina o termo',
  'whatsapp.inbound': 'o paciente manda uma mensagem',
  'whatsapp.button.clicked': 'o paciente toca em um botão da mensagem',
  'whatsapp.list.selected': 'o paciente escolhe uma opção da lista',
  'patient.birthday': 'é aniversário do paciente',
  'manual.started': 'alguém da equipe começa à mão',
}
const UNITS = { minutes: ['minuto', 'minutos'], hours: ['hora', 'horas'], days: ['dia', 'dias'], weeks: ['semana', 'semanas'], months: ['mês', 'meses'] }
const STATUS = { Agendado: 'marcada', Confirmado: 'confirmada', Realizado: 'realizada', Cancelado: 'cancelada' }
const join = (parts, last = 'e') => (parts.length < 2 ? parts[0] || '' : `${parts.slice(0, -1).join(', ')} ${last} ${parts.at(-1)}`)
const capital = text => text.replace(/^./, letter => letter.toUpperCase())
const duration = (amount, unit = 'days') => { const total = Number(amount) || 1; return `${total} ${(UNITS[unit] || UNITS.days)[total === 1 ? 0 : 1]}` }

/** "names" troca os códigos por nomes: { templates: { id: nome }, procedures: { id: nome } } */
function eventText(type, config = {}, names = {}) {
  // O editor guarda appointment_created dentro das etapas; a API, appointment.created.
  const event = String(type || '').replace(/_/g, '.')
  if (event !== 'procedure.completed') return EVENTS[event] || 'algo acontece'
  const ids = config.procedureIds?.length ? config.procedureIds : config.procedure_codes || []
  const known = ids.map(id => names.procedures?.[id]).filter(Boolean)
  if (!ids.length) return 'um procedimento é realizado'
  return known.length === ids.length ? `o paciente faz ${join(known)}` : ids.length === 1 ? 'um procedimento escolhido é realizado' : 'os procedimentos escolhidos são realizados'
}

const NOT = ['not_equals', '!=', 'not_contains', 'not_exists']
const HAS = ['contains', 'not_contains']
function conditionText({ conditions = [], logic } = {}, names) {
  const texts = conditions.map(({ field, operator = 'equals', value }) => {
    const no = NOT.includes(operator) ? 'não ' : ''
    if (['>', '<', 'greater_than', 'less_than'].includes(operator)) return 'a regra foi atendida'
    if (field === 'patient.isInvalidWhatsapp') return `o WhatsApp do paciente é ${Boolean(no) === (String(value) === 'false') ? 'inválido' : 'válido'}`
    if (operator.endsWith('exists')) return field === 'event.data.body' ? `o paciente ${no}respondeu` : 'a regra foi atendida'
    if (field === 'event.data.status') return `a consulta ${no}está ${STATUS[value] || value || '…'}`
    if (field === 'event.data.buttonId') return `o paciente ${no}tocou no botão “${value || '…'}”`
    if (field === 'event.data.body') return `a resposta ${no}${HAS.includes(operator) ? 'tem' : 'é'} “${value || '…'}”`
    if (field === 'event.data.procedureCodes') return `o procedimento ${no}foi ${names?.procedures?.[value] || 'o escolhido'}`
    return 'a regra foi atendida'
  })
  return join(texts, logic === 'OR' ? 'ou' : 'e') || 'a regra foi atendida'
}

const SKIPPED = 'Este passo ainda não funciona e é pulado.'
/** Um passo: "text" entra na frase, "missing" diz o que falta preencher, "skipped" é o que a API ainda não faz. */
export function stepOf(node, names = {}) {
  const { family, type, config = {}, label } = node
  const step = (text, more = {}) => ({ key: node.key, family, type, text, title: capital(text), missing: '', ...more })
  const skip = text => step(text, { missing: SKIPPED, skipped: true })
  if (family === 'trigger') return step(eventText(type, config, names), { title: `Quando ${eventText(type, config, names)}` })
  if (type === 'send.whatsapp_template' || type === 'request.media') {
    const name = names.templates?.[config.templateId] || config.templateName
    const verb = type === 'request.media' ? 'pede uma foto' : 'manda'
    const isEmpty = !config.templateId && !config.templateName && !config.message
    if (name) return step(type === 'request.media' ? `${verb} com “${name}” no WhatsApp` : `${verb} “${name}” no WhatsApp`)
    return step(type === 'request.media' ? `${verb} no WhatsApp` : `${verb} uma mensagem no WhatsApp`, { missing: isEmpty ? 'Falta escolher a mensagem.' : '' })
  }
  if (type === 'patient.add_tag') return skip('põe uma etiqueta no paciente')
  if (type === 'team.notify') return skip('avisa a equipe')
  if (family === 'action') return skip(label || 'faz uma ação')
  if (type === 'for_event') {
    const event = eventText(config.eventType || 'whatsapp.inbound', config, names)
    return step(Number(config.timeoutAmount) > 0 ? `espera até ${duration(config.timeoutAmount, config.timeoutUnit)} para ver se ${event}` : `espera o momento em que ${event}`)
  }
  // Horário de atendimento e data combinada ainda não existem na API: ela espera o prazo, ou 1 dia se não houver.
  if (family === 'wait') return step(`espera ${duration(config.amount, config.unit)}`)
  if (type === 'rules.match') return step(`confere se ${conditionText(config, names)}`, { missing: config.conditions?.length ? '' : 'Falta escolher a regra.' })
  if (type === 'switch.value') return step('escolhe o caminho por uma regra')
  if (family === 'condition') return step('confere uma regra', { missing: 'Este passo ainda não confere nada: segue sempre pelo “sim”.', skipped: true })
  if (type === 'restart') return step('recomeça do primeiro passo')
  if (type === 'restart_on_event') return step(`para se ${eventText(config.eventType, config, names)}`, { missing: config.eventType ? '' : 'Falta escolher o que faz parar.', isRule: true })
  if (type === 'end') return step('termina')
  if (type === 'cancel_other_runs') return step('para as outras vezes em que esta automação está andando para o mesmo paciente')
  if (type === 'jump') return step('vai para outro passo', { skipped: true })
  return step(label || 'segue para o próximo passo')
}

const CASES = { true: 'Se sim', false: 'Se não', received: 'Se acontecer', timeout: 'Se o prazo acabar', default: 'Nos outros casos' }
/** As saídas que a API conhece, na ordem em que aparecem na tela. As que ela não segue vêm com "off". */
function exitsOf({ key, family, type, config = {} }, edges) {
  if (['end', 'restart'].includes(type)) return []
  if (type === 'jump') return config.targetNodeKey ? [{ target: config.targetNodeKey }] : []
  const off = new Set(ignoredEdges(edges))
  const out = edges.filter(({ source }) => source === key).map(edge => ({ sourceHandle: edge.sourceHandle, target: edge.target, off: off.has(edge) }))
  const by = (...handles) => handles.flatMap(handle => out.filter(({ sourceHandle }) => sourceHandle === handle))
  if (type === 'for_event') return by('received', ...(Number(config.timeoutAmount) > 0 ? ['timeout'] : []))
  if (type === 'rules.match') return by('true', 'false')
  if (type === 'switch.value') return out.filter(({ sourceHandle }) => sourceHandle)
  if (family === 'condition') return by('true')
  return out.filter(({ sourceHandle }) => !sourceHandle || sourceHandle === 'default').map(({ target, off }) => ({ target, off }))
}

const OFF = 'Não roda: só o primeiro caminho é seguido'
function walk(first, read, seen) {
  const { nodes, edges, names, shown } = read
  const steps = []
  for (let next = first; next;) {
    const step = stepOf(nodes.get(next), names)
    if (seen.has(next)) return [...steps, { ...step, again: true }]
    seen.add(next)
    shown.add(next)
    steps.push(step)
    const exits = exitsOf(nodes.get(next), edges).filter(({ target }) => nodes.has(target))
    // Com saída marcada (sim, não), um dos lados acontece. Sem marca, a API segue só a primeira.
    if (exits.length > 1 || exits[0]?.sourceHandle) {
      step.isQuestion = Boolean(exits[0].sourceHandle)
      step.branches = exits.map(({ sourceHandle, target, off }) => {
        // O que não roda não conta como visto: o passo pode ser alcançado de verdade por outro lado.
        const inside = walk(target, read, off ? new Set(seen) : seen)
        if (off && inside.every(({ isRule }) => isRule)) return { label: 'Vale o tempo todo', steps: inside }
        const label = sourceHandle ? CASES[sourceHandle] || `Se for “${sourceHandle}”` : 'Primeiro caminho'
        return { label: off ? OFF : label, steps: inside, off }
      })
      return steps
    }
    next = exits[0]?.target
  }
  return steps
}
const readGraph = (graph, names) => ({ nodes: new Map((graph?.nodes || []).map(node => [node.key, node])), edges: graph?.edges || [], names, shown: new Set() })
const startsOf = ({ nodes }) => [...nodes.values()].filter(({ family }) => family === 'trigger')
/** Os códigos dos começos que a API não segue. */
const offStarts = read => new Set(ignoredStarts(startsOf(read).map(node => ({
  key: node.key, type: node.type, ids: (node.config?.procedureIds || []).map(String), first: exitsOf(node, read.edges)[0]?.target,
}))).map(({ key }) => key))

/**
 * O caminho em passos. Onde ele se divide, o passo leva "branches": [{ label, steps }]. Passo que já apareceu vem com "again"; saída ou começo que a API não segue, com "off".
 * "loose" conta os que não aparecem em nenhum caminho; "para se…" vale mesmo sem ligação.
 */
export function workflowPath(graph, names = {}) {
  const read = readGraph(graph, names)
  const seen = new Set()
  const off = offStarts(read)
  const paths = startsOf(read).map(({ key }) => {
    if (!off.has(key)) return walk(key, read, seen)
    const [first, ...steps] = walk(key, read, new Set(seen))
    return [{ ...first, off: true, missing: 'Não roda: outro começo igual vem antes, e só o primeiro é seguido' }, ...steps]
  })
  return { paths, loose: [...read.nodes.values()].filter(({ key, type }) => !read.shown.has(key) && type !== 'restart_on_event').length }
}

/** Os passos de um caminho em fila, até a primeira pergunta. "total" conta também o que vem depois dela. */
function flatten(steps) {
  const texts = []
  let total = 0
  let isSplit = false
  ;(function read(list) {
    for (const { type, text, again, skipped, isRule, isQuestion, branches = [] } of list) {
      if (!again && !skipped && !isRule && type !== 'end') {
        total += 1
        if (!isSplit) texts.push(text)
      }
      if (isQuestion && !skipped) isSplit = true
      branches.filter(({ off }) => !off).forEach(branch => read(branch.steps))
    }
  })(steps)
  return { texts, total, isSplit }
}
const MAX = 3
function actionsText(steps) {
  const { texts, total, isSplit } = flatten(steps)
  if (!total) return 'ainda não faz nada'
  const shown = texts.slice(0, MAX)
  const rest = total - shown.length
  const isCut = texts.length > MAX || (rest > 0 && shown.length === MAX)
  const said = isCut ? shown.join(', ') : join(shown)
  if (isCut) return `${said} e segue por mais ${rest === 1 ? '1 passo' : `${rest} passos`}`
  return isSplit ? `${said}; depois segue conforme o caso` : said
}

/** "Se X" no meio do caminho a API para a execução; ela só recomeça se X também for o começo. */
function ruleText({ config = {} }, starts, names) {
  const ids = ({ procedureIds = [] } = {}) => procedureIds.map(String)
  const isStart = starts.some(({ type, config: start }) => type === config.eventType && ids(start).every(id => ids(config).includes(id)))
  return ` Se ${eventText(config.eventType, config, names)} no meio do caminho, ela ${isStart ? 'recomeça do início' : 'para'}.`
}

/** "Quando uma consulta termina, espera 7 dias e manda “Retorno” no WhatsApp." Começos que não levam ao mesmo lugar viram frases separadas. */
export function workflowSentence(graph, names = {}) {
  if (!graph?.nodes?.length) return 'Ainda não tem nenhum passo.'
  const read = readGraph(graph, names)
  const starts = startsOf(read)
  if (!starts.length) return 'Falta dizer quando ela começa.'
  const groups = new Map() // o que faz: [quando]
  const off = offStarts(read)
  for (const start of starts.filter(({ key }) => !off.has(key))) {
    const [first, ...steps] = walk(start.key, read, new Set())
    const text = actionsText([{ ...first, isRule: true }, ...steps])
    // O texto pode ser igual em caminhos diferentes; aí também cabe uma frase só, porque ela continua certa para os dois.
    groups.set(text, [...(groups.get(text) || []), first.text])
  }
  const rules = graph.nodes.filter(({ type, config }) => type === 'restart_on_event' && config?.eventType).map(node => ruleText(node, starts, names))
  return [...groups].map(([text, whens]) => `Quando ${join([...new Set(whens)], 'ou')}, ${text}.`).join(' ') + [...new Set(rules)].join('')
}

/**
 * A API não diz se os passos mudaram depois de publicar, só quando a automação mudou por último. A data da publicação
 * vem do código da versão no ar (os 8 primeiros caracteres são o horário). A folga cobre o tempo de publicar.
 */
export function changedAfterPublishing({ isActive, activeVersionId, updatedAt }) {
  if (!isActive || !/^[a-f\d]{24}$/i.test(activeVersionId || '') || !updatedAt) return false
  return new Date(updatedAt).getTime() - parseInt(activeVersionId.slice(0, 8), 16) * 1000 > 15e3
}

/** Que tipos de começo a automação tem: ['appointment', 'whatsapp'] */
export const startKinds = graph => (graph?.nodes || []).filter(({ family }) => family === 'trigger').map(({ type }) => type.split(/[._]/)[0])

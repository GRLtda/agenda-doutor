import { describe, it, expect } from 'vitest'
import { changedAfterPublishing, startKinds, workflowPath, workflowSentence, workflowSituation } from '@/utils/workflowSummary'
import { runProblem } from '@/utils/workflowRuns'

const names = { templates: { m1: 'Retorno', m2: 'Lembrete' }, procedures: { p1: 'Toxina' } }
const node = (key, family, type, config = {}) => ({ key, family, type, config, label: type })
const start = node('a', 'trigger', 'appointment.completed')
const wait = node('b', 'wait', 'duration', { amount: 7, unit: 'days' })
const send = node('c', 'action', 'send.whatsapp_template', { templateId: 'm1' })
const end = node('z', 'control', 'end')
const link = (source, target, sourceHandle) => ({ key: source + target, source, target, sourceHandle })
const chain = (...nodes) => ({ nodes, edges: nodes.slice(1).map((item, i) => link(nodes[i].key, item.key)) })

describe('A automação dita em português', () => {
  it('diz quando começa e o que faz, sem o passo de encerrar', () => {
    expect(workflowSentence(chain(start, wait, send, end), names)).toBe('Quando uma consulta termina, espera 7 dias e manda “Retorno” no WhatsApp.')
  })

  it('usa o singular e segue sem os nomes que a pessoa não pode ver', () => {
    const one = node('b', 'wait', 'duration', { amount: 1, unit: 'months' })
    expect(workflowSentence(chain(start, one, send))).toBe('Quando uma consulta termina, espera 1 mês e manda uma mensagem no WhatsApp.')
  })

  it('diz o procedimento pelo nome só quando conhece todos', () => {
    const by = procedureIds => chain(node('a', 'trigger', 'procedure.completed', { procedureIds }), send)
    expect(workflowSentence(by(['p1']), names)).toContain('Quando o paciente faz Toxina,')
    expect(workflowSentence(by([]), names)).toContain('Quando um procedimento é realizado,')
    expect(workflowSentence(by(['p1', 'apagado']), names)).toContain('Quando os procedimentos escolhidos são realizados,')
  })

  it('avisa o que falta em um rascunho', () => {
    expect(workflowSentence({ nodes: [], edges: [] })).toBe('Ainda não tem nenhum passo.')
    expect(workflowSentence(chain(send))).toBe('Falta dizer quando ela começa.')
    expect(workflowSentence(chain(start, end))).toBe('Quando uma consulta termina, ainda não faz nada.')
  })

  it('encurta o caminho comprido', () => {
    const many = [start, wait, send, { ...wait, key: 'd' }, { ...send, key: 'e' }]
    expect(workflowSentence(chain(...many), names)).toMatch(/espera 7 dias e segue por mais 1 passo\.$/)
  })
})

it('quando o caminho se divide, a frase avisa e conta os dois lados', () => {
  const ask = node('q', 'condition', 'rules.match', { conditions: [{ field: 'event.data.body', operator: 'exists' }] })
  expect(workflowSentence({ nodes: [start, ask, send], edges: [link('a', 'q'), link('q', 'c', 'true')] }, names)).toBe('Quando uma consulta termina, confere se o paciente respondeu; depois segue conforme o caso.')
  const long = { nodes: [start, wait, send, { ...wait, key: 'd' }, ask, { ...send, key: 'e' }, { ...send, key: 'f' }], edges: [link('a', 'b'), link('b', 'c'), link('c', 'd'), link('d', 'q'), link('q', 'e', 'true'), link('q', 'f', 'false')] }
  expect(workflowSentence(long, names)).toMatch(/e segue por mais 3 passos\.$/)
})

describe('Começos, saídas e regras como a API executa', () => {
  const other = { ...send, key: 'd', config: { templateId: 'm2' } }
  const canceled = node('k', 'trigger', 'appointment.canceled')
  const say = (nodes, edges) => workflowSentence({ nodes, edges }, names)

  it('junta os começos com "ou" só quando levam ao mesmo lugar', () => {
    expect(say([start, canceled, send], [link('a', 'c'), link('k', 'c')])).toBe('Quando uma consulta termina ou uma consulta é cancelada, manda “Retorno” no WhatsApp.')
    expect(say([start, canceled, send, other], [link('a', 'c'), link('k', 'd')])).toBe('Quando uma consulta termina, manda “Retorno” no WhatsApp. Quando uma consulta é cancelada, manda “Lembrete” no WhatsApp.')
    expect(say([start, canceled, wait, send], [link('a', 'b'), link('b', 'c'), link('k', 'c')])).toBe('Quando uma consulta termina, espera 7 dias e manda “Retorno” no WhatsApp. Quando uma consulta é cancelada, manda “Retorno” no WhatsApp.')
  })

  const OFF = 'Não roda: só o primeiro caminho é seguido'
  it('de duas saídas sem marca só a primeira ligação entra na frase; a outra aparece apagada', () => {
    expect(say([start, send, other], [link('a', 'd'), link('a', 'c')])).toBe('Quando uma consulta termina, manda “Lembrete” no WhatsApp.')
    expect(say([start, wait, send, other], [link('a', 'b'), link('b', 'c'), link('b', 'd')])).toBe('Quando uma consulta termina, espera 7 dias e manda “Retorno” no WhatsApp.')
    const { paths: [[first]], loose } = workflowPath({ nodes: [start, send, other], edges: [link('a', 'c'), link('a', 'd')] }, names)
    expect(first.branches.map(({ label, off }) => [label, Boolean(off)])).toEqual([['Primeiro caminho', false], [OFF, true]])
    expect(loose).toBe(0)
  })

  it('duas ligações no mesmo "sim": também só a primeira', () => {
    const ask = node('q', 'condition', 'rules.match', { conditions: [{ field: 'event.data.body', operator: 'exists' }] })
    const { paths: [[, question]] } = workflowPath({ nodes: [start, ask, send, other, end], edges: [link('a', 'q'), link('q', 'c', 'true'), link('q', 'd', 'true'), link('q', 'z', 'false')] }, names)
    expect(question.branches.map(({ label }) => label)).toEqual(['Se sim', OFF, 'Se não'])
  })

  it('"para se" na segunda saída continua valendo', () => {
    const rule = node('r', 'control', 'restart_on_event', { eventType: 'appointment.canceled' })
    const { paths: [[first]] } = workflowPath({ nodes: [start, send, rule], edges: [link('a', 'c'), link('a', 'r')] }, names)
    expect(first.branches[1]).toMatchObject({ label: 'Vale o tempo todo' })
    expect(first.branches[1].off).toBeFalsy()
  })

  it('de dois começos do mesmo evento só o primeiro roda; procedimentos diferentes seguem cada um o seu', () => {
    const graph = { nodes: [start, { ...start, key: 'k' }, send, other], edges: [link('a', 'c'), link('k', 'd')] }
    expect(workflowSentence(graph, names)).toBe('Quando uma consulta termina, manda “Retorno” no WhatsApp.')
    expect(workflowPath(graph, names).paths.map(([first]) => Boolean(first.off))).toEqual([false, true])
    const done = (key, ...procedureIds) => node(key, 'trigger', 'procedure.completed', { procedureIds })
    const offs = (...starts) => workflowPath({ nodes: [...starts, send, other], edges: graph.edges }, names).paths.map(([first]) => Boolean(first.off))
    expect(offs(done('a', 'p1'), done('k', 'p2'))).toEqual([false, false])
    expect(offs(done('a'), done('k', 'p2'))).toEqual([false, true])
    expect(offs(done('a', 'p1'), done('k'))).toEqual([false, false])
  })

  it.each([
    [{ field: 'event.data.status', operator: 'not_equals', value: 'Cancelado' }, 'a consulta não está cancelada'],
    [{ field: 'event.data.body', operator: 'not_contains', value: 'sair' }, 'a resposta não tem “sair”'],
    [{ field: 'event.data.body', operator: 'contains', value: 'sim' }, 'a resposta tem “sim”'],
    [{ field: 'event.data.body', operator: 'not_exists' }, 'o paciente não respondeu'],
    [{ field: 'event.data.buttonId', operator: 'not_equals', value: 'ok' }, 'o paciente não tocou no botão “ok”'],
    [{ field: 'patient.isInvalidWhatsapp', operator: 'equals', value: true }, 'o WhatsApp do paciente é inválido'],
    [{ field: 'patient.isInvalidWhatsapp', operator: 'not_equals', value: true }, 'o WhatsApp do paciente é válido'],
    [{ field: 'patient.isInvalidWhatsapp', operator: 'equals', value: false }, 'o WhatsApp do paciente é válido'],
  ])('a regra %o vira texto com o "não" no lugar', (condition, text) => {
    expect(workflowSentence(chain(start, node('q', 'condition', 'rules.match', { conditions: [condition] })), names)).toBe(`Quando uma consulta termina, confere se ${text}.`)
  })

  it('não promete o que a API pula, mas mostra no caminho', () => {
    for (const type of ['team.notify', 'patient.add_tag']) {
      const graph = chain(start, node('t', 'action', type), send)
      expect(workflowSentence(graph, names)).toBe('Quando uma consulta termina, manda “Retorno” no WhatsApp.')
      expect(workflowPath(graph, names).paths[0][1].missing).toContain('é pulado')
    }
    expect(workflowSentence(chain(start, node('t', 'action', 'team.notify')))).toBe('Quando uma consulta termina, ainda não faz nada.')
  })

  it('horário de atendimento e data combinada esperam o prazo, ou 1 dia', () => {
    for (const type of ['business_hours', 'until_date']) {
      expect(workflowSentence(chain(start, node('w', 'wait', type), send), names)).toContain('espera 1 dia e')
      expect(workflowSentence(chain(start, node('w', 'wait', type, { amount: 2, unit: 'hours' }), send), names)).toContain('espera 2 horas e')
    }
  })

  it('"parar as outras" vale para a mesma automação e o mesmo paciente', () => {
    expect(workflowSentence(chain(start, node('o', 'control', 'cancel_other_runs')))).toContain('esta automação está andando para o mesmo paciente')
  })

  it('recomeçar volta ao começo e nada depois dele acontece', () => {
    const graph = chain(start, wait, node('r', 'control', 'restart'), send)
    expect(workflowSentence(graph, names)).toBe('Quando uma consulta termina, espera 7 dias e recomeça do primeiro passo.')
    expect(workflowPath(graph, names).loose).toBe(1)
  })

  it('"recomeçar quando acontecer" para, e só recomeça se for também o começo', () => {
    const rule = eventType => node('r', 'control', 'restart_on_event', { eventType })
    const graph = eventType => ({ nodes: [start, send, rule(eventType)], edges: [link('a', 'c')] })
    expect(workflowSentence(graph('appointment.canceled'), names)).toMatch(/ Se uma consulta é cancelada no meio do caminho, ela para\.$/)
    expect(workflowSentence(graph('appointment.completed'), names)).toMatch(/ela recomeça do início\.$/)
    expect(workflowPath(graph('appointment.canceled'), names).loose).toBe(0)
  })

  it('sem prazo, a saída do prazo nunca acontece', () => {
    const listen = node('q', 'wait', 'for_event', { eventType: 'whatsapp.inbound' })
    expect(workflowPath({ nodes: [start, listen, send], edges: [link('a', 'q'), link('q', 'c', 'timeout')] }, names).loose).toBe(1)
  })
})

it('avisa que mudou depois de publicar só quando está ligada', () => {
  const published = Date.parse('2026-12-20T10:00:00Z')
  const workflow = { isActive: true, activeVersionId: `${(published / 1000).toString(16)}${'0'.repeat(16)}` }
  expect(changedAfterPublishing({ ...workflow, updatedAt: new Date(published + 900).toISOString() })).toBe(false)
  expect(changedAfterPublishing({ ...workflow, updatedAt: new Date(published + 6e4).toISOString() })).toBe(true)
  expect(changedAfterPublishing({ ...workflow, isActive: false, updatedAt: new Date(published + 6e4).toISOString() })).toBe(false)
  expect(changedAfterPublishing({ isActive: true, updatedAt: '1' })).toBe(false)
})

describe('O caminho em passos', () => {
  it('abre os dois lados da pergunta, com o sim primeiro', () => {
    const ask = node('q', 'condition', 'rules.match', { conditions: [{ field: 'event.data.status', operator: 'equals', value: 'Realizado' }] })
    const { paths: [[, question]], loose } = workflowPath({ nodes: [start, ask, send, end], edges: [link('a', 'q'), link('q', 'z', 'false'), link('q', 'c', 'true')] }, names)
    expect(question.title).toBe('Confere se a consulta está realizada')
    expect(question.branches.map(({ label, steps }) => [label, steps[0].title])).toEqual([['Se sim', 'Manda “Retorno” no WhatsApp'], ['Se não', 'Termina']])
    expect(loose).toBe(0)
  })

  it('não entra em volta sem fim e conta o passo solto', () => {
    const graph = chain(start, wait, send)
    graph.nodes.push(end)
    graph.edges.push(link('c', 'b'))
    const { paths: [steps], loose } = workflowPath(graph, names)
    expect(steps.map(({ key, again }) => [key, Boolean(again)])).toEqual([['a', false], ['b', false], ['c', false], ['b', true]])
    expect(loose).toBe(1)
  })

  it('mostra a mensagem que falta escolher', () => {
    const { paths: [steps] } = workflowPath(chain(start, node('c', 'action', 'send.whatsapp_template')), names)
    expect(steps[1].missing).toBe('Falta escolher a mensagem.')
  })
})

it('separa por situação e pelo que faz começar', () => {
  expect(workflowSituation({ status: 'active', isActive: true }).key).toBe('active')
  expect(workflowSituation({ status: 'draft', isActive: false }).key).toBe('draft')
  expect(startKinds(chain(start, send))).toEqual(['appointment'])
  expect(startKinds(null)).toEqual([])
})

it('explica a falha sem inventar motivo', () => {
  expect(runProblem([{ status: 'failed', nodeType: 'send.whatsapp_template' }])).toMatchObject({ isMessage: true })
  expect(runProblem([{ status: 'failed', nodeType: 'team.notify', label: 'Avisar equipe' }]).text).toContain('“Avisar equipe” não funcionou')
  expect(runProblem([]).isMessage).toBeUndefined()
})

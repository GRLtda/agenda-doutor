// Estoque inventado da prévia: produtos, lotes, 60 dias de movimentações e kits que combinam entre si, na forma da API.
// Para ver os outros estados: sessionStorage.estoque = 'vazio' ou 'erro' no console, e recarregar.
const midnight = (offset = 0) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset) }
const at = (day, hour, minutes = 0) => { const d = midnight(day); d.setHours(hour, minutes); return d.toISOString() }
const validity = days => { const d = midnight(days); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12)).toISOString() }
// Sorteio fixo: a prévia mostra sempre os mesmos números no mesmo dia.
let seed = 4177
const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const pick = list => list[Math.floor(chance() * list.length)]

// nome, categoria, fabricante, medida, fração, mínimo, lotes [validade em dias, saldo, entrou, situação], usos em 30 dias
const CATALOG = [
  ['Toxina botulínica 100U', 'Toxina Botulínica', 'Laboratório Aster', 'UNIDADE', false, 10, [[24, 2, 10], [160, 4, 12], [-200, 0, 15, 'ZERADO']], 14],
  ['Ácido hialurônico para lábios 1 mL', 'Preenchimento', 'Dermavita', 'SERINGA', false, 8, [[11, 2, 6], [210, 9, 12]], 9],
  ['Ácido hialurônico volumizador 1 mL', 'Preenchimento', 'Dermavita', 'SERINGA', false, 6, [[74, 5, 10]], 6],
  ['Bioestimulador de colágeno', 'Preenchimento', 'Collagène', 'UNIDADE', false, 4, [[-9, 1, 4], [320, 6, 6]], 3],
  ['Skinbooster 2 mL', 'Skinbooster', 'Dermavita', 'SERINGA', false, 4, [[-60, 0, 6, 'ZERADO']], 5],
  ['Fio de sustentação espiculado', 'Fio', 'Lineal', 'UNIDADE', false, 10, [[400, 22, 30]], 4],
  ['Fio liso 30G', 'Fio', 'Lineal', 'UNIDADE', false, 20, [[280, 64, 100]], 10],
  ['Lidocaína 2% sem vasoconstritor', 'Anestésico', 'Farmanova', 'ML', true, 60, [[19, 12.5, 40], [95, 40, 40]], 16],
  ['Anestésico tópico', 'Anestésico', 'Farmanova', 'ML', true, 50, [[130, 86.5, 150]], 18],
  ['Soro fisiológico 0,9%', 'Material cirúrgico', 'Farmanova', 'ML', true, 500, [[210, 1850, 2500]], 22],
  ['Água estéril', 'Material cirúrgico', 'Farmanova', 'ML', true, 100, [[88, 240, 300]], 4],
  ['Cânula 22G', 'Descartáveis', 'MedSul', 'UNIDADE', false, 15, [[600, 34, 50]], 6],
  ['Cânula 25G', 'Descartáveis', 'MedSul', 'UNIDADE', false, 20, [[600, 6, 50]], 11],
  ['Agulha 30G', 'Descartáveis', 'MedSul', 'UNIDADE', false, 100, [[720, 140, 300], [900, 200, 200]], 24],
  ['Seringa 1 mL', 'Descartáveis', 'MedSul', 'UNIDADE', false, 80, [[650, 118, 200]], 20],
  ['Luva de nitrilo M', 'Descartáveis', 'MedSul', 'UNIDADE', false, 200, [[500, 90, 400]], 26],
  ['Gaze estéril', 'Descartáveis', 'MedSul', 'UNIDADE', false, 100, [[430, 380, 500]], 22],
  ['Máscara calmante', 'Outros', 'Derme Viva', 'UNIDADE', false, 10, [[-3, 4, 20], [58, 14, 20]], 12],
  ['Protetor solar 60 g', 'Outros', 'Derme Viva', 'UNIDADE', false, 6, [[240, 11, 12]], 3],
  ['Hialuronidase', 'Outros', 'Laboratório Aster', 'UNIDADE', false, 2, [], 0],
  ['Clorexidina alcoólica', 'Material cirúrgico', '', 'ML', true, 200, [[170, 900, 1000]], 15],
  ['Ácido hialurônico linha antiga', 'Preenchimento', 'Dermavita', 'SERINGA', false, 0, [[-120, 0, 5, 'DESCARTADO']], 0, false],
]
const USED = { UNIDADE: [1, 1, 2], SERINGA: [1, 1, 2], ML: [1.5, 2.5, 5] }
const SUPPLIERS = ['Distribuidora Vitalis', 'MedSul Suprimentos', 'Farmácia Central']
let products = CATALOG.map(([nome, categoria, fabricante, unidadeMedida, aceitaFracao, quantidadeMinima, , , ativo = true], i) => ({
  _id: `sp${i}`, nome, categoria, fabricante, unidadeMedida, aceitaFracao, quantidadeMinima, ativo, createdAt: at(-300 + i, 10),
  ...(i === 19 && { descricao: 'Para emergência: manter sempre duas em casa, na geladeira.' }),
}))
let lots = CATALOG.flatMap(([, , , , , , list], i) => list.map(([days, saldoAtual, saldoInicial, status], n) => ({
  _id: `sl${i}x${n}`, produtoId: `sp${i}`, numeroLote: `${'ABCDEFGHJKLMNPQRSTUVWX'[i]}${2600 + i * 13 + n}`, dataValidade: validity(days), saldoAtual, saldoInicial,
  status: status || (days < 0 ? 'VENCIDO' : 'ATIVO'), fornecedor: SUPPLIERS[i % 3], notaFiscal: (i + n) % 4 ? `NF-${1200 + i * 7 + n}` : '', createdAt: at(-40 - i, 9),
})))
const team = [{ _id: 'u3', name: 'Dr. Carlos Mendes' }, { _id: 'u4', name: 'Dra. Paula Freire' }, { _id: 'me', name: 'Ana Souza' }]
let moves = []
const move = (day, hour, minutes, produtoId, loteId, extra) => moves.push({ _id: `sm${moves.length}`, createdAt: at(day, hour, minutes), produtoId, loteId, ...extra })
/** Uso, entradas e baixas dos últimos 60 dias. Só na primeira chamada, quando os pacientes já existem. */
function buildMoves(patients) {
  if (moves.length || !products.length) return
  CATALOG.forEach(([, , , unit, , , , uses], i) => {
    const mine = lots.filter(lot => lot.produtoId === `sp${i}`)
    for (const lot of mine) move(-Math.min(58, 33 + i), 9, (i * 7) % 60, `sp${i}`, lot._id, { tipo: 'ENTRADA', quantidade: lot.saldoInicial, saldoAntes: 0, saldoDepois: lot.saldoInicial, usuario: team[2] })
    for (let n = 0; n < uses * 2 && mine.length; n += 1) {
      const quantidade = pick(USED[unit]) * (/Luva|Gaze|Agulha/.test(CATALOG[i][0]) ? 4 : 1)
      const day = -Math.floor(chance() * 59)
      if (!midnight(day).getDay()) continue
      const left = Math.round((mine[0].saldoAtual + -day * quantidade / 3) * 2) / 2
      move(day, day ? 9 + Math.floor(chance() * 9) : Math.max(0, new Date().getHours() - 1 - Math.floor(chance() * 3)), Math.floor(chance() * 59), `sp${i}`, mine[0]._id, { tipo: 'SAIDA_USO', motivoSaida: 'USO_PACIENTE', quantidade, saldoAntes: left + quantidade, saldoDepois: left, usuario: pick(team.slice(0, 2)), paciente: pick(patients), atendimentoId: 'a0' })
    }
  })
  move(-1, 17, 40, 'sp15', 'sl15x0', { tipo: 'SAIDA_ADMINISTRATIVA', motivoSaida: 'AVARIA', quantidade: 12, saldoAntes: 102, saldoDepois: 90, usuario: team[2], observacao: 'Caixa molhou no armário de baixo.' })
  move(-6, 8, 15, 'sp17', 'sl17x0', { tipo: 'SAIDA_ADMINISTRATIVA', motivoSaida: 'VENCIMENTO', quantidade: 3, saldoAntes: 7, saldoDepois: 4, usuario: team[2] })
  move(-8, 18, 5, 'sp13', 'sl13x0', { tipo: 'SAIDA_ADMINISTRATIVA', motivoSaida: 'AJUSTE_INVENTARIO', quantidade: 5, saldoAntes: 160, saldoDepois: 155, usuario: team[1], observacao: 'Contagem do mês.' })
  move(-2, 11, 30, 'sp1', 'sl1x1', { tipo: 'ENTRADA', motivoSaida: 'COMPENSACAO', quantidade: 1, saldoAntes: 8, saldoDepois: 9, usuario: team[0], paciente: patients[2], observacao: 'Procedimento removido do atendimento' })
  move(-1, 9, 10, 'sp13', 'sl13x1', { tipo: 'ENTRADA', quantidade: 200, saldoAntes: 0, saldoDepois: 200, usuario: team[2] })
}
const kit = (_id, procedimentoId, nome, items, extra = {}) => ({ _id, procedimentoId, nome, ativo: true, ...extra, itens: items.map(([index, quantidadePadrao]) => ({ produtoId: `sp${index}`, nomeProduto: CATALOG[index][0], quantidadePadrao, unidadeMedida: CATALOG[index][3] })) })
let kits = [
  kit('k0', 'pr0', 'Kit toxina', [[0, 1], [9, 2.5], [13, 3], [15, 2]]),
  kit('k1', 'pr1', 'Kit lábios', [[1, 1], [12, 1], [8, 5], [15, 2]], { descricao: 'Para uma seringa. Se usar duas, ajuste no atendimento.' }),
  kit('k3', 'pr2', 'Kit bioestimulador', [[3, 1], [10, 8], [11, 2], [7, 1.5]]),
  kit('k2', 'pr3', 'Kit limpeza', [[17, 1], [16, 6], [15, 2]]),
  kit('k4', 'pr5', 'Kit skinbooster', [[4, 1], [8, 4], [13, 2]]),
  kit('k5', 'pr9', 'Kit olheiras', [[2, 1], [12, 1], [7, 1]]),
  kit('k6', 'pr1', 'Kit lábios antigo', [[21, 1], [12, 1]], { ativo: false }),
]

const paged = (key, list, { page = 1, limit = 20 } = {}) => ({ [key]: list.slice((page - 1) * limit, page * limit), pagination: { page: +page, limit: +limit, total: list.length, pages: Math.ceil(list.length / limit) } })
const productOf = id => products.find(({ _id }) => _id === id)
const withProduct = lot => ({ ...lot, produto: productOf(lot.produtoId), produtoId: productOf(lot.produtoId) })
const refuse = (status, error) => { throw Object.assign(new Error(error.message), { response: { status, data: { success: false, error } } }) }
const inside = (value, from, to) => (!from || value >= from) && (!to || value <= to)

export function stockRoutes(path, method = 'get', params = {}, body = {}, patients = []) {
  const state = sessionStorage.getItem('estoque')
  if (state === 'erro') refuse(500, { message: 'O estoque não respondeu. Confira a internet e tente de novo.' })
  if (state === 'vazio') { products = []; lots = []; moves = []; kits = [] }
  buildMoves(patients)
  const id = path.split('/').pop()
  if (path.endsWith('/produtos')) {
    if (method === 'post') { const produto = { ativo: true, ...body, _id: `sp${Date.now()}` }; products.push(produto); return { produto } }
    return paged('produtos', products.filter(p => (params.ativo === undefined || p.ativo === (String(params.ativo) === 'true'))).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')), params)
  }
  if (path.includes('/produtos/')) {
    const produto = productOf(id)
    if (method === 'patch') return { produto: Object.assign(produto, body) }
    if (method !== 'delete') return { produto }
    const stock = lots.filter(lot => lot.produtoId === id && lot.status === 'ATIVO').reduce((sum, lot) => sum + lot.saldoAtual, 0)
    if (stock && !params?.confirmar) refuse(409, { code: 'PRODUTO_EM_USO', message: `Este produto ainda tem ${stock} no estoque. Se excluir, ele deixa de aparecer nas baixas e nos kits.` })
    products = products.filter(item => item !== produto)
    return {}
  }
  if (path.endsWith('/lotes')) {
    if (method === 'post') {
      if (lots.some(lot => lot.produtoId === body.produtoId && lot.numeroLote === body.numeroLote)) refuse(409, { code: 'LOTE_DUPLICADO', message: 'Lote repetido', details: { fields: [{ field: 'numeroLote', message: `O lote "${body.numeroLote}" já está no estoque deste produto.` }] } })
      const lote = { ...body, _id: `sl${Date.now()}`, saldoAtual: body.saldoInicial, status: 'ATIVO', createdAt: new Date().toISOString() }
      lots.push(lote)
      moves.push({ _id: `sm${Date.now()}`, createdAt: lote.createdAt, produtoId: body.produtoId, loteId: lote._id, tipo: 'ENTRADA', quantidade: body.saldoInicial, saldoAntes: 0, saldoDepois: body.saldoInicial, usuario: team[2] })
      return { lote }
    }
    return paged('lotes', lots.filter(lot => productOf(lot.produtoId) && (!params.status || lot.status === params.status) && (!params.produtoId || lot.produtoId === params.produtoId)).sort((a, b) => a.dataValidade.localeCompare(b.dataValidade)).map(withProduct), params)
  }
  if (path.endsWith('/status')) return { lote: Object.assign(lots.find(lot => path.includes(`/${lot._id}/`)), body) }
  if (path.endsWith('/administrativa')) {
    const lot = lots.find(({ _id }) => _id === body.loteId)
    const saldoAntes = lot.saldoAtual
    lot.saldoAtual -= body.quantidade
    if (!lot.saldoAtual) lot.status = 'ZERADO'
    moves.push({ _id: `sm${Date.now()}`, createdAt: new Date().toISOString(), produtoId: body.produtoId, loteId: lot._id, tipo: 'SAIDA_ADMINISTRATIVA', motivoSaida: body.motivo, quantidade: body.quantidade, saldoAntes, saldoDepois: lot.saldoAtual, usuario: team[2], observacao: body.observacao })
    return {}
  }
  if (path.endsWith('/movimentacoes')) {
    const { tipo, produtoId, dataInicio, dataFim } = params
    return paged('movimentacoes', moves.filter(m => (!tipo || m.tipo === tipo) && (!produtoId || m.produtoId === produtoId) && inside(m.createdAt, dataInicio, dataFim)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(m => ({ ...m, produto: productOf(m.produtoId), lote: lots.find(({ _id }) => _id === m.loteId) })), params)
  }
  if (path.endsWith('/kits')) {
    if (method === 'post') { const created = { ativo: true, ...body, _id: `k${Date.now()}`, itens: named(body.itens) }; kits.push(created); return { kit: created } }
    return paged('kits', kits.filter(k => params.ativo === undefined || k.ativo === (String(params.ativo) === 'true')).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')), params)
  }
  if (path.includes('/kits/')) {
    const found = kits.find(({ _id }) => _id === id)
    if (method === 'delete') { found.ativo = false; return {} }
    if (method === 'put') return { kit: Object.assign(found, body, { itens: named(body.itens) }) }
    return { kit: found }
  }
  return {}
}
const named = items => items.map(item => ({ ...item, nomeProduto: productOf(item.produtoId)?.nome, unidadeMedida: productOf(item.produtoId)?.unidadeMedida }))

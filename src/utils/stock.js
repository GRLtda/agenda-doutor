// Contas do estoque, iguais em todas as telas: quanto tem, o que falta, o que vence e quanto tempo dura. Documentação: docs/estoque.md
const DAY = 86400000
const MEASURES = { UNIDADE: ['unidade', 'unidades'], ML: ['mL', 'mL'], SERINGA: ['seringa', 'seringas'] }
const round = value => Math.round((Number(value) || 0) * 1000) / 1000
const plain = value => String(value || '').trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export const byName = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR')

export const formatAmount = value => round(value).toLocaleString('pt-BR', { maximumFractionDigits: 3 })
export const measureOf = (unit, amount = 2) => (MEASURES[unit] || [unit || '', unit || ''])[!amount || Math.abs(amount) >= 2 ? 1 : 0]
/** 1 seringa, 12 unidades, 2,5 mL */
export const amountLabel = (value, unit) => `${formatAmount(value)} ${measureOf(unit, value)}`.trim()
/** Cada palavra aparece em algum dos textos, sem ligar para acento e maiúscula. */
export function matchesText(texts, search) {
  const target = plain(texts.filter(Boolean).join(' '))
  return plain(search).split(/\s+/).every(word => target.includes(word))
}

// ---- Validade ---- É um dia do calendário, guardado em UTC: não pode mudar com o fuso de quem lê.
const dayOf = value => { const date = new Date(value); return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) }
export const daysLeft = (validity, now = new Date()) => Math.round((dayOf(validity) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY)
export const validityLabel = validity => (validity ? new Date(validity).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : 'Sem validade')
/** Dezembro; de outro ano, Janeiro de 2027 */
export function monthLabel(validity, now = new Date()) {
  const date = new Date(validity)
  const name = date.toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' }).replace(/^./, letter => letter.toUpperCase())
  return date.getUTCFullYear() === now.getFullYear() ? name : `${name} de ${date.getUTCFullYear()}`
}

export const LOT_STAGES = [
  { key: 'expired', label: 'Vencidos', short: 'Vencidos', color: 'var(--ds-red-500)' },
  { key: 'soon', label: 'Até 30 dias', title: 'Vencem em até 30 dias', short: '30 dias', color: 'var(--ds-orange-500)' },
  { key: 'quarter', label: '31 a 90 dias', title: 'Vencem de 31 a 90 dias', short: '90 dias', color: 'var(--ds-amber-400)' },
  { key: 'later', label: 'Mais de 90 dias', title: 'Vencem depois de 90 dias', short: 'Depois', color: 'var(--ds-emerald-500)' },
]
const CLOSED = { ZERADO: 'empty', DESCARTADO: 'discarded' }
export function lotStage({ status, saldoAtual, dataValidade }, now = new Date()) {
  if (CLOSED[status]) return CLOSED[status]
  if (!(saldoAtual > 0)) return 'empty'
  const days = daysLeft(dataValidade, now)
  if (status === 'VENCIDO' || days < 0) return 'expired'
  return days <= 30 ? 'soon' : days <= 90 ? 'quarter' : 'later'
}
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`
/** Vence hoje, Vence em 12 dias, Vence em 5 meses, Venceu há 3 dias; lote fechado diz como terminou. */
export function lotDeadline(lot, now = new Date()) {
  const stage = lotStage(lot, now)
  if (stage === 'empty') return 'Usado até o fim'
  if (stage === 'discarded') return 'Descartado'
  const days = daysLeft(lot.dataValidade, now)
  const size = Math.abs(days)
  const text = size > 90 ? plural(Math.round(size / 30.4), 'mês', 'meses') : plural(size, 'dia', 'dias')
  if (stage === 'expired') return days < 0 ? `Venceu há ${text}` : 'Venceu hoje'
  return days < 2 ? `Vence ${days ? 'amanhã' : 'hoje'}` : `Vence em ${text}`
}

/** O que o descarte faz com o lote: "4 unidades vencidas serão descartadas". */
export function discardLabel(lot, unit = lot.product?.unidadeMedida) {
  const many = lot.saldoAtual >= 2
  const end = `${unit === 'ML' ? 'o' : 'a'}${many ? 's' : ''}`
  return `${amountLabel(lot.saldoAtual, unit)}${lot.stage === 'expired' ? ` vencid${end}` : ''} ${many ? 'serão' : 'será'} descartad${end}`
}

// ---- Produtos ----
export const PRODUCT_SITUATIONS = [
  { key: 'out', label: 'Sem estoque', short: 'Acabou', color: 'var(--ds-violet-500)' },
  { key: 'low', label: 'Abaixo do mínimo', short: 'Baixo', color: 'var(--ds-orange-500)' },
  { key: 'ok', label: 'Em dia', short: 'Em dia', color: 'var(--ds-emerald-500)' },
  { key: 'inactive', label: 'Inativos', short: 'Inativos', color: 'var(--ds-slate-400)' },
]
export function productSituation({ ativo, balance, quantidadeMinima }) {
  if (ativo === false) return 'inactive'
  if (!(balance > 0)) return 'out'
  return balance < (quantidadeMinima || 0) ? 'low' : 'ok'
}
const idOf = value => String(value?._id || value || '')
export const productIdOf = item => idOf(item.produtoId) || idOf(item.produto)
/**
 * Cada produto com o que tem em casa. `balance` soma só o que dá para usar, como nos avisos da API;
 * o que venceu e ainda está na prateleira fica em `expired`.
 */
export function buildCatalog({ produtos = [], lotes = [] } = {}, now = new Date()) {
  const found = new Map(produtos.map(product => [idOf(product), { ...product, balance: 0, expired: 0, lots: [] }]))
  const lots = []
  for (const lot of lotes) {
    const stage = lotStage(lot, now)
    const product = found.get(productIdOf(lot))
    if (!product || stage === 'empty' || stage === 'discarded') continue
    const item = { ...lot, stage, product }
    lots.push(item)
    product.lots.push(item)
    const target = stage === 'expired' ? 'expired' : 'balance'
    product[target] = round(product[target] + lot.saldoAtual)
  }
  const soonest = (a, b) => new Date(a.dataValidade) - new Date(b.dataValidade)
  for (const product of found.values()) { product.lots.sort(soonest); product.situation = productSituation(product) }
  return { products: [...found.values()].sort(byName), lots: lots.sort(soonest) }
}
export const countBy = (items, field, keys) => Object.fromEntries(keys.map(({ key }) => [key, items.filter(item => item[field] === key).length]))
/** Separa na ordem das situações, sem as vazias: [{ key, label, color, items }] */
export const groupBy = (items, field, keys) => keys.map(group => ({ ...group, items: items.filter(item => item[field] === group.key) })).filter(({ items }) => items.length)

/** O que pede atenção hoje: vencidos, em falta e o que vence em até `days` dias. O mesmo produto pode entrar por dois motivos. */
export function attention({ products, lots }, days = 30, now = new Date()) {
  const falling = key => products.filter(({ situation }) => situation === key).map(product => ({ id: `${key}${product._id}`, product }))
  const ending = test => lots.filter(({ product, stage, dataValidade }) => product.ativo !== false && test(stage, daysLeft(dataValidade, now))).map(lot => ({ id: lot._id, product: lot.product, lot }))
  return [
    { key: 'expired', label: 'Vencidos', short: 'Vencidos', color: 'var(--ds-red-500)', items: ending(stage => stage === 'expired') },
    { key: 'out', label: 'Sem estoque', short: 'Acabou', color: 'var(--ds-violet-500)', items: falling('out') },
    { key: 'low', label: 'Abaixo do mínimo', short: 'Baixo', color: 'var(--ds-orange-500)', items: falling('low') },
    { key: 'soon', label: 'A vencer', short: 'A vencer', color: 'var(--ds-amber-400)', items: ending((stage, left) => stage !== 'expired' && left <= days) },
  ]
}

// ---- Movimentações ----
export const MOVE_KINDS = [
  { key: 'ENTRADA', label: 'Entradas', short: 'Entradas', color: 'var(--ds-emerald-500)' },
  { key: 'SAIDA_USO', label: 'Uso em pacientes', short: 'Uso', color: 'var(--ds-red-500)' },
  { key: 'SAIDA_ADMINISTRATIVA', label: 'Outras saídas', short: 'Outras', color: 'var(--ds-orange-500)' },
]
const REASONS = { USO_PACIENTE: 'Uso em paciente', VENCIMENTO: 'Vencido', AVARIA: 'Avaria', AJUSTE_INVENTARIO: 'Ajuste de estoque', PERDA: 'Perda', COMPENSACAO: 'Voltou para o estoque' }
export const isEntry = ({ tipo }) => tipo === 'ENTRADA'
export const moveReason = ({ tipo, motivoSaida }) => REASONS[motivoSaida] || (tipo === 'ENTRADA' ? 'Lote novo' : tipo === 'SAIDA_USO' ? REASONS.USO_PACIENTE : 'Outra saída')

/** Quantos dias o que tem em casa dura, no ritmo de uso em pacientes dos últimos `days` dias. Só entra quem tem saldo e foi usado. */
export function coverage(products, moves, days = 30, now = new Date()) {
  const used = new Map()
  const first = new Map()
  for (const move of moves) {
    const known = first.get(productIdOf(move))
    if (!known || new Date(move.createdAt) < new Date(known.createdAt)) first.set(productIdOf(move), move)
    // Uso desfeito volta como entrada: não conta como consumo.
    const sign = move.tipo === 'SAIDA_USO' ? 1 : move.motivoSaida === 'COMPENSACAO' ? -1 : 0
    if (sign) used.set(productIdOf(move), (used.get(productIdOf(move)) || 0) + sign * move.quantidade)
  }
  // Produto que chegou no meio do período é medido desde a chegada: não havia o que usar antes.
  const start = now - days * DAY
  const spanOf = ({ _id, lots = [] }) => {
    const move = first.get(_id)
    const isArrival = move.tipo === 'ENTRADA' && move.motivoSaida !== 'COMPENSACAO' && lots.every(({ createdAt }) => new Date(createdAt) >= start)
    return isArrival ? Math.min(days, Math.max(1, (now - new Date(move.createdAt)) / DAY)) : days
  }
  return products
    .filter(({ _id, balance, ativo }) => ativo !== false && balance > 0 && used.get(_id) > 0)
    .map(product => {
      const perDay = used.get(product._id) / spanOf(product)
      return { product, perWeek: perDay * 7, days: Math.floor(product.balance / perDay) }
    })
    .sort((a, b) => a.days - b.days)
}

export const KIT_SITUATIONS = [
  { key: 'missing', label: 'Falta produto', short: 'Falta', color: 'var(--ds-red-500)' },
  { key: 'ready', label: 'Prontos para usar', short: 'Prontos', color: 'var(--ds-emerald-500)' },
  { key: 'inactive', label: 'Inativos', short: 'Inativos', color: 'var(--ds-slate-400)' },
]
/** Quantas vezes o kit pode ser usado com o que tem em casa, e o produto que acaba primeiro. */
export function kitCapacity({ itens = [] }, products) {
  const known = new Map(products.map(product => [product._id, product]))
  // O mesmo produto em duas linhas gasta do mesmo saldo.
  const needs = new Map()
  for (const item of itens) needs.set(productIdOf(item), (needs.get(productIdOf(item)) || 0) + (item.quantidadePadrao || 0))
  const items = itens.map(item => {
    const need = needs.get(productIdOf(item))
    const product = known.get(productIdOf(item))
    const balance = product && product.ativo !== false ? product.balance : 0
    return { ...item, product, balance, times: need > 0 ? Math.floor(round(balance / need)) : 0 }
  })
  const first = items.reduce((least, item) => (!least || item.times < least.times ? item : least), null)
  return { items, times: first?.times || 0, first }
}

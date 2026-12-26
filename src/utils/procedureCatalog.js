/** Nome na lista: a categoria diferencia procedimentos com o mesmo nome. */
export const procedureLabel = (procedure) => {
  const name = procedure?.name || ''
  return procedure?.category ? `${name} · ${procedure.category}` : name
}

/** Outro procedimento do catálogo com o mesmo nome (ignora maiúsculas, acentos e espaços). */
export const hasSameName = (procedures, procedure) => {
  const clean = (value) => String(value || '').trim().replace(/\s+/g, ' ')
  const name = clean(procedure?.name)
  if (!name) return false
  return (procedures || []).some((other) => other._id !== procedure._id && clean(other.name).localeCompare(name, 'pt-BR', { sensitivity: 'base' }) === 0)
}

/**
 * Preço de venda do catálogo em reais. Aparece para quem monta o atendimento ou o
 * orçamento, com ou sem `financeiro.valores` (custo e comissão não).
 */
export const formatCatalogPrice = (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0)

const PER_USE = { UNIT: 'por unidade', ML: 'por mL' }
/** "por unidade" ou "por mL"; preço fechado não tem complemento. */
export const priceUnit = ({ pricingType } = {}) => PER_USE[pricingType] || ''

/**
 * Para onde vai o preço, em centavos. Mesma conta da API (procedure-cost.helper.js), para uma aplicação.
 * `profit` só existe com custo cadastrado e na mesma medida do preço: preço por unidade com custo
 * fechado depende de quantas unidades foram usadas (`dependsOnQuantity`).
 */
export function procedureMoney(procedure = {}) {
  const price = Math.round(Number(procedure.baseValue || procedure.pricePerUnit || 0) * 100)
  const costType = procedure.costType || procedure.pricingType || 'FIXED'
  const costUnit = PER_USE[costType] || ''
  const cost = Number((costUnit ? procedure.costPerUnitCents : procedure.defaultCostCents) || 0)
  const rate = Number(procedure.professionalCommissionValue || 0)
  const isFixedCommission = procedure.professionalCommissionType === 'FIXED'
  const commission = Math.round(isFixedCommission ? rate : procedure.professionalCommissionType === 'PERCENT' ? price * rate / 100 : 0)
  const unit = priceUnit(procedure)
  const dependsOnQuantity = (cost > 0 && costUnit !== unit) || (isFixedCommission && commission > 0 && Boolean(unit))
  const profit = cost > 0 && price > 0 && !dependsOnQuantity ? price - cost - commission : null
  return { price, cost, costUnit, commission, dependsOnQuantity, profit, margin: profit === null ? null : Math.round(profit / price * 100) }
}

const plain = value => String(value || '').trim().replace(/\s+/g, ' ').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const MAX_TILES = 6
const TONES = ['sky', 'orange', 'emerald', 'pink', 'violet', 'amber', 'blue'].map(name => `var(--ds-${name}-500)`)
const QUIET = 'var(--ds-slate-400)'
const NONE = '*sem'
const REST = '*outras'

/** Cada nome tem a sua cor, em qualquer ordem. Se dois visíveis pedem a mesma, o segundo no alfabeto fica com a próxima livre. */
function tonesFor(keys) {
  const used = new Map()
  for (const key of keys.filter(name => name !== NONE).sort()) {
    let tone = [...key].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 0) % TONES.length
    while ([...used.values()].includes(TONES[tone])) tone = (tone + 1) % TONES.length
    used.set(key, TONES[tone])
  }
  return used
}

/**
 * Catálogo separado por categoria, da maior para a menor e as sem categoria no fim.
 * `sections` são os títulos da lista; `tiles`, os quadros que filtram (no máximo seis: o resto vira "Outras").
 */
export function catalogByCategory(procedures = []) {
  const found = new Map()
  for (const procedure of procedures) {
    const key = plain(procedure.category) || NONE
    if (!found.has(key)) found.set(key, { key, name: key === NONE ? 'Sem categoria' : procedure.category.trim(), items: [] })
    found.get(key).items.push(procedure)
  }
  const sections = [...found.values()].sort((a, b) => (a.key === NONE) - (b.key === NONE) || b.items.length - a.items.length || a.name.localeCompare(b.name, 'pt-BR'))
  const shown = sections.length > MAX_TILES ? MAX_TILES - 1 : sections.length
  const tones = tonesFor(sections.slice(0, shown).map(({ key }) => key))
  sections.forEach((section, index) => {
    section.items.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    section.tile = index < shown ? section.key : REST
    section.color = tones.get(section.key) || QUIET
  })
  const tiles = sections.slice(0, shown).map(({ key, name, items, color }) => ({ key, name, color, count: items.length }))
  if (shown < sections.length) tiles.push({ key: REST, name: 'Outras', color: QUIET, count: sections.slice(shown).reduce((sum, { items }) => sum + items.length, 0) })
  return { sections, tiles }
}

/** Busca por nome, categoria ou descrição, sem ligar para acento e maiúscula. */
export const matchesProcedure = (procedure, text) => {
  const target = plain([procedure.name, procedure.category, procedure.description].filter(Boolean).join(' '))
  return plain(text).split(' ').every(word => target.includes(word))
}

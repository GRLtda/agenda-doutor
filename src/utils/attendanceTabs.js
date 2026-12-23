// Regras de exibição das abas Procedimentos e Termos do atendimento (sem Vue,
// testadas em tests/attendance-tabs.spec.js). Documentação: docs/atendimento.md#aba-procedimentos

export const brl = (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0)
// Sem `financeiro.valores` (docs/permissoes.md) a API remove os valores: a tela mostra "*".
export const MASK = '*'
const moneyFn = (showValues) => (showValues ? brl : () => MASK)
const time = (date) => (date ? new Date(date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '')
const dayMonth = (date) => (date ? new Date(date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '')
const fullDate = (date) => (date ? new Date(date).toLocaleDateString('pt-BR') : '')
const num = (n) => Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })

const UNIT_LABEL = { UNIT: 'U', ML: 'mL' }
const STOCK_UNIT = { UNIDADE: 'un', ML: 'mL', SERINGA: 'ser.' }

/** Linha da tabela de procedimentos, a partir do item do prontuário e dos detalhes da API. */
export function buildProcedureRow(entry, detail = null, { showValues = true } = {}) {
  const brl = moneyFn(showValues)
  const quantity = Number(entry.quantity) || 1
  const unit = UNIT_LABEL[entry.unitType] || null
  const original = Number(entry.originalValue ?? entry.finalValue) || 0
  const final = Number(entry.finalValue) || 0
  const discount = Math.max(0, Math.round((original - final) * 100) / 100)
  const category = detail?.category || entry.category || null
  const lots = (detail?.lots || []).map((l) => ({
    product: l.product,
    lot: l.lot || '—',
    expires: fullDate(l.expiresAt),
    qty: `${num(l.quantity)} ${STOCK_UNIT[l.unit] || l.unit || ''}`.trim(),
  }))
  const lotCount = detail ? lots.length : (entry.stockMovementIds || []).length
  const costCents = Number(entry.totalCostCents) || 0
  const profitCents = Number(entry.grossProfitCents ?? (final * 100 - costCents)) || 0
  const margin = final > 0 ? Math.round((profitCents / 100 / final) * 100) : 0
  const addedAt = time(entry.assignedAt)

  return {
    id: entry._id,
    name: entry.name || 'Procedimento',
    meta: [category, addedAt ? `adicionado às ${addedAt}` : null].filter(Boolean).join(' · '),
    qty: unit ? `${num(quantity)} ${unit}` : `${num(quantity)}×`,
    unitPrice: !showValues ? MASK : unit ? `${brl(original / quantity)}/${unit}` : brl(original / quantity),
    hasDiscount: showValues && discount > 0,
    discount: discount > 0 ? `−${brl(discount)}` : '',
    original: brl(original),
    final: brl(final),
    finalValue: final,
    discountValue: discount,
    originalValue: original,
    costValue: costCents / 100,
    profitValue: profitCents / 100,
    stockShort: lotCount ? `${lotCount} ${lotCount === 1 ? 'item baixado' : 'itens baixados'}` : 'Sem baixa de estoque',
    hasStock: lotCount > 0,
    lots,
    cost: !showValues ? MASK : costCents ? brl(costCents / 100) : 'Sem custo cadastrado',
    profit: !showValues ? MASK : costCents ? `${brl(profitCents / 100)} · ${margin}%` : brl(final),
    addedBy: [detail?.addedBy, addedAt].filter(Boolean).join(' · ') || '—',
    addedByPerson: detail?.addedBy ? { _id: detail.addedById, name: detail.addedBy } : null,
    removeText: lots.length
      ? `Os itens baixados (${lots.map((l) => `${l.qty} de ${l.product}`).join(', ')}) voltam para o estoque.`
      : lotCount
        ? 'Os itens baixados voltam para o estoque.'
        : 'Ele sai do atendimento e do checkout.',
  }
}

/** Os 4 resumos do topo da aba. */
export function buildProcedureSummary(rows, { showValues = true } = {}) {
  const brl = moneyFn(showValues)
  const total = rows.reduce((s, r) => s + r.finalValue, 0)
  const full = rows.reduce((s, r) => s + r.originalValue, 0)
  const discount = rows.reduce((s, r) => s + r.discountValue, 0)
  const cost = rows.reduce((s, r) => s + r.costValue, 0)
  const profit = rows.reduce((s, r) => s + r.profitValue, 0)
  const pct = (part, whole) => (whole > 0 ? (Math.round((part / whole) * 1000) / 10).toLocaleString('pt-BR') : '0')
  return [
    { id: 'total', label: 'Total do atendimento', value: brl(total), hint: `${rows.length} procedimento${rows.length === 1 ? '' : 's'}`, tone: 'default' },
    { id: 'discount', label: 'Descontos', value: discount ? `−${brl(discount)}` : brl(0), hint: discount ? `${pct(discount, full)}% do valor cheio` : 'sem desconto', tone: discount ? 'red' : 'default' },
    { id: 'cost', label: 'Custo estimado', value: brl(cost), hint: cost ? 'insumos e profissional' : 'sem custo cadastrado', tone: 'default' },
    { id: 'profit', label: 'Lucro estimado', value: brl(profit), hint: `margem de ${total > 0 ? Math.round((profit / total) * 100) : 0}%`, tone: 'green' },
  ]
}

/** Orçamento aprovado e ainda não importado, mostrado com a aba vazia. */
export function pickApprovedBudget(budgets = [], { showValues = true } = {}) {
  const brl = moneyFn(showValues)
  const budget = budgets.find((b) => b.status === 'APPROVED')
  if (!budget) return null
  const count = budget.procedures?.length || 0
  return {
    id: budget._id,
    title: `Orçamento aprovado em ${dayMonth(budget.decidedAt || budget.updatedAt || budget.createdAt)}`,
    text: `com ${count} procedimento${count === 1 ? '' : 's'}${showValues ? ` (${brl(budget.totalFinal)})` : ''}. Importe para não digitar de novo.`,
  }
}

const CHANNEL = { device: 'Neste aparelho', whatsapp: 'WhatsApp', link: 'Só o link' }

/** Estado de um termo do atendimento: signed | opened | waiting | expired. */
export function termState(term, now = Date.now()) {
  if (term.status === 'Assinado') return 'signed'
  const expires = term.patientAccessTokenExpires ? new Date(term.patientAccessTokenExpires).getTime() : null
  if (expires !== null && expires < now) return 'expired'
  return term.openedAt ? 'opened' : 'waiting'
}

/** Linha da tabela de termos com o andamento Criado › Aberto › Assinado. */
export function buildTermRow(term, now = Date.now()) {
  const state = termState(term, now)
  const signedAt = term.signature?.signedAt || term.signedAt || null
  const createdLabel = new Date(term.createdAt).toDateString() === new Date(now).toDateString() ? time(term.createdAt) : dayMonth(term.createdAt)
  const status = { signed: 'Assinado', opened: 'Aberto, falta assinar', waiting: 'Aguardando', expired: 'Link expirado' }[state]
  const valid = state === 'signed'
    ? `Assinado às ${time(signedAt)}`
    : state === 'expired'
      ? `Expirou em ${dayMonth(term.patientAccessTokenExpires)}`
      : term.patientAccessTokenExpires ? `Até ${fullDate(term.patientAccessTokenExpires)}` : '—'
  return {
    id: term._id,
    templateId: term.template?._id || term.template || null,
    name: term.template?.name || 'Termo',
    state,
    status,
    channelKind: term.deliveryChannel || 'link',
    channel: CHANNEL[term.deliveryChannel] || CHANNEL.link,
    valid,
    token: term.patientAccessToken || null,
    steps: [
      { id: 'created', label: 'Criado', done: true, time: createdLabel },
      { id: 'opened', label: 'Aberto', done: !!term.openedAt || state === 'signed', time: term.openedAt ? time(term.openedAt) : '—' },
      { id: 'signed', label: 'Assinado', done: state === 'signed', time: signedAt ? time(signedAt) : '—' },
    ],
  }
}

/** Aviso do topo: sugeridos pelos procedimentos que ainda não têm termo válido neste atendimento. */
export function buildTermSuggestion(options = [], rows = []) {
  const suggested = options.filter((t) => t.suggested)
  if (!suggested.length) return null
  const covered = new Set(rows.filter((r) => r.state !== 'expired').map((r) => String(r.templateId)))
  const missing = suggested.filter((t) => !covered.has(String(t._id)))
  if (!missing.length) return { kind: 'covered', text: suggested.length === 1 ? 'O termo sugerido para este atendimento já foi aplicado.' : `Os ${suggested.length} termos sugeridos para este atendimento já foram aplicados.` }
  const names = missing.map((t) => t.name)
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}` : names[0]
  return { kind: 'missing', templateId: missing[0]._id, title: 'Sugeridos para este atendimento:', text: `${list}, pelos procedimentos adicionados.` }
}

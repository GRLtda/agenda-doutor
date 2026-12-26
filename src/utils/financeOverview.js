// Junta as respostas da API nas linhas que a visão geral e o relatório do Financeiro mostram.
export const METHOD_LABELS = { DINHEIRO: 'Dinheiro', PIX: 'Pix', CARTAO_CREDITO: 'Cartão de crédito', CARTAO_DEBITO: 'Cartão de débito', BOLETO: 'Boleto', TRANSFERENCIA: 'Transferência', OUTRO: 'Outro' }

export const categoryRows = list => (list || []).map(({ _id, category, amountCents }) => ({ key: String(_id || 'none'), label: category?.name || 'Sem categoria', cents: amountCents }))
export const methodRows = list => (list || []).map(({ method, inCents }) => ({ key: method, label: METHOD_LABELS[method] || method, cents: inCents })).filter(({ cents }) => cents > 0)

/**
 * Uma linha por procedimento, do que mais trouxe para o que menos trouxe. O custo vem das contas finalizadas;
 * o que só aparece na análise (sem custo, ou para quem não vê custos) entra sem a parte de quanto sobrou.
 */
export function procedureRows({ profit, byProcedure }) {
  const rows = new Map()
  for (const { _id, revenueCents, costCents, grossProfitCents, marginPercent, quantity } of profit) {
    const name = _id?.name || 'Procedimento'
    const row = rows.get(name) || { key: name, name, quantity: 0, revenueCents: 0, costCents: 0, profitCents: 0 }
    row.quantity += quantity || 0
    row.revenueCents += revenueCents || 0
    row.costCents += costCents || 0
    row.profitCents += grossProfitCents || 0
    row.marginPercent = rows.has(name) && row.revenueCents ? (row.profitCents / row.revenueCents) * 100 : marginPercent || 0
    rows.set(name, row)
  }
  for (const { _id, totalRevenue, count } of byProcedure) {
    const name = _id || 'Procedimento'
    // Numa venda parcelada, a lucratividade repete a quantidade em cada parcela; a análise conta cada venda uma vez.
    if (rows.has(name)) rows.get(name).quantity = count || rows.get(name).quantity
    else rows.set(name, { key: name, name, quantity: count || 0, revenueCents: Math.round((totalRevenue || 0) * 100), costCents: 0, profitCents: 0, marginPercent: 0 })
  }
  return [...rows.values()].map(row => ({ ...row, quantity: row.quantity || 1, hasCost: row.costCents > 0 })).sort((a, b) => b.revenueCents - a.revenueCents)
}

/** Porcentagens inteiras que somam 100: o que sobra do arredondamento vai para quem perdeu mais. */
export function sharesOf(values) {
  const total = values.reduce((sum, value) => sum + value, 0)
  if (!total) return values.map(() => 0)
  const exact = values.map(value => (value / total) * 100)
  const shares = exact.map(Math.floor)
  const order = exact.map((value, i) => [value - shares[i], i]).sort((a, b) => b[0] - a[0])
  for (let i = 0, left = 100 - shares.reduce((sum, value) => sum + value, 0); i < left; i += 1) shares[order[i][1]] += 1
  return shares
}

/** Entrou e saiu já sem os estornos, para a conta fechar com o saldo. API antiga, sem os dias, usa os totais. */
export function cashTotals(cash) {
  if (!cash.daily) return { inCents: cash.receivedCents || 0, outCents: cash.paidCents || 0 }
  return { inCents: cash.daily.reduce((sum, day) => sum + day.inCents, 0), outCents: cash.daily.reduce((sum, day) => sum + day.outCents, 0) }
}

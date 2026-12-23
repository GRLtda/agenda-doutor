/**
 * Regras do orçamento usadas pela lista, pelo formulário, pelos detalhes, pela importação e pelo checkout.
 * A API confere tudo de novo (api-clinic/docs/ORCAMENTOS_V2.md).
 */
export const BUDGET_PAYMENT_METHODS = [
  { value: 'DINHEIRO', label: 'Dinheiro' },
  { value: 'PIX', label: 'Pix' },
  { value: 'CARTAO_CREDITO', label: 'Cartão de crédito' },
  { value: 'CARTAO_DEBITO', label: 'Cartão de débito' },
  { value: 'BOLETO', label: 'Boleto' },
  { value: 'TRANSFERENCIA', label: 'Transferência' },
  { value: 'OUTRO', label: 'Outra forma' },
]
export const MAX_INSTALLMENTS = 12

export const BUDGET_STATUS = {
  DRAFT: { text: 'Rascunho', class: 'status-draft' },
  SENT: { text: 'Enviado', class: 'status-sent' },
  APPROVED: { text: 'Aprovado', class: 'status-approved' },
  REJECTED: { text: 'Rejeitado', class: 'status-rejected' },
  IMPORTED: { text: 'Importado', class: 'status-imported' },
}

export const toCents = (value) => Math.round((Number(value) || 0) * 100)
export const paymentMethodLabel = (method) => BUDGET_PAYMENT_METHODS.find((item) => item.value === method)?.label || 'Forma de pagamento'

/** Data sem horário (validade e vencimento): lida em UTC para não voltar um dia. */
export function formatDay(value) {
  if (!value) return ''
  const [year, month, day] = String(value).slice(0, 10).split('-')
  return `${day}/${month}/${year}`
}

const todayKey = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

/** Vale até o fim do dia da validade. Importado não vence mais. */
export function isBudgetExpired(budget, now = new Date()) {
  return Boolean(budget?.validUntil) && budget.status !== 'IMPORTED' && String(budget.validUntil).slice(0, 10) < todayKey(now)
}

/** Quanto falta (positivo) ou sobra (negativo), em centavos. `null` quando nenhuma forma tem valor. */
export function paymentDifference(payments, totalCents) {
  if (!payments.some((payment) => payment.amountCents > 0)) return null
  return totalCents - payments.reduce((sum, payment) => sum + (payment.amountCents || 0), 0)
}

/** Erros por forma: { index: { amountCents, installments } }. Mesmas regras da API. */
export function paymentErrors(payments) {
  const errors = {}
  const anyAmount = payments.some((payment) => payment.amountCents > 0)
  payments.forEach((payment, index) => {
    if (anyAmount && !(payment.amountCents > 0)) errors[index] = { amountCents: 'Informe o valor desta forma de pagamento.' }
  })
  return errors
}

/** Tira o que não vale para a forma escolhida antes de enviar. */
export function paymentPayload(payment) {
  return {
    method: payment.method,
    installments: payment.method === 'CARTAO_CREDITO' ? Number(payment.installments) || 1 : 1,
    ...(payment.amountCents > 0 ? { amountCents: payment.amountCents } : {}),
    isDownPayment: Boolean(payment.isDownPayment),
    ...(payment.dueDate ? { dueDate: String(payment.dueDate).slice(0, 10) } : {}),
    ...(payment.description?.trim() ? { description: payment.description.trim() } : {}),
  }
}

/** "3x de R$ 233,33" ou vazio. `money` recebe reais. */
export function installmentText(payment, money) {
  const count = Number(payment.installments) || 1
  if (payment.method !== 'CARTAO_CREDITO' || count < 2) return ''
  return payment.amountCents > 0 ? `${count}x de ${money(payment.amountCents / 100 / count)}` : `até ${count}x`
}

/** Formas combinadas nos orçamentos importados para este atendimento. */
export function agreedPayments(budgets, appointmentId) {
  return (budgets || [])
    .filter((budget) => String(budget.importedToAppointment?._id || budget.importedToAppointment || '') === String(appointmentId))
    .flatMap((budget) => budget.paymentMethods || [])
}

/**
 * Formatos únicos de data, hora e dinheiro da tela (pt-BR). Data sem valor ou inválida mostra `empty`.
 * Datas do Financeiro usam utils/financialDate.js, que fixa o fuso da clínica.
 */
const dateFormat = new Intl.DateTimeFormat('pt-BR')
const timeFormat = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })
const currencyFormat = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

const toDate = (value) => {
  if (value === null || value === undefined || value === '') return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** 25/12/2026 */
export function formatDate(value, empty = '-') {
  const date = toDate(value)
  return date ? dateFormat.format(date) : empty
}

/** 14:30 */
export function formatTime(value, empty = '') {
  const date = toDate(value)
  return date ? timeFormat.format(date) : empty
}

/** 25/12/2026 às 14:30 */
export function formatDateTime(value, empty = '-') {
  const date = toDate(value)
  return date ? `${dateFormat.format(date)} às ${timeFormat.format(date)}` : empty
}

/** R$ 1.234,50 (valor em reais) */
export function formatCurrency(value) {
  return currencyFormat.format(Number(value) || 0)
}

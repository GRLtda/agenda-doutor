// Dinheiro guardado em centavos, do jeito que o Financeiro mostra.
const whole = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const exact = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const short = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })
const amount = cents => Math.round(Number(cents) || 0)

/** R$ 1.234 quando é redondo, R$ 1.234,50 quando não é. */
export const formatCents = cents => (amount(cents) % 100 ? exact : whole).format(amount(cents) / 100)

/** 5 mil: para a régua dos gráficos. */
export const shortCents = cents => short.format(amount(cents) / 100)

/** Partes para escrever o número grande e o resto menor. */
export function centsParts(cents) {
  const value = amount(cents)
  const parts = (value % 100 ? exact : whole).formatToParts(Math.abs(value) / 100)
  const pick = (...types) => parts.filter(({ type }) => types.includes(type)).map(part => part.value).join('')
  return { sign: value < 0 ? '−' : '', number: pick('integer', 'group'), decimals: pick('decimal', 'fraction') }
}

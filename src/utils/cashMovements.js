// Movimento do caixa: de que lado ele fica e como é escrito.
import { formatCents } from './cents.js'

/** Lado da conta do movimento. Conta excluída vem sem `accountId`, só com `accountType`; vazio quando a API não diz. */
export function sideOf({ type, accountId, accountType }) {
  if (type !== 'REVERSAL') return type === 'PAYMENT' ? 'PAYABLE' : 'RECEIVABLE'
  return accountId?.type ?? accountType ?? ''
}
/** 'in' ou 'out'; o estorno faz o contrário da conta dele. Vazio: não dá para saber. */
export function flowOf(movement) {
  const side = sideOf(movement)
  if (!side) return ''
  return (side === 'RECEIVABLE') === (movement.type === 'REVERSAL') ? 'out' : 'in'
}
export const signedCents = cents => `${cents < 0 ? '−' : '+'} ${formatCents(Math.abs(cents))}`
export function movementAmount(movement) {
  const flow = flowOf(movement)
  return flow ? signedCents(flow === 'in' ? movement.amountCents : -movement.amountCents) : formatCents(movement.amountCents)
}
export const movementTitle = ({ accountId }) => accountId?.party?.name || accountId?.title || 'Conta excluída'

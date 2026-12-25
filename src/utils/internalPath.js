/**
 * Caminho interno para voltar depois do login (?redirect=), ou '' se não servir.
 * Só aceita endereço do próprio app: nada de site externo, `//host` nem `/\\host`.
 */
export function internalPath(value) {
  return typeof value === 'string' && /^\/(?![/\\])/.test(value) ? value : ''
}

/**
 * Evita buscar a mesma lista várias vezes seguidas (docs/carregamento-telas.md).
 * Quem pede a mesma `key` enquanto ela está a caminho recebe a mesma resposta. Depois de gravar algo,
 * chame `changed()`: a resposta que já estava a caminho é antiga e a próxima busca vai ao servidor.
 */
export function createSharedRequest() {
  let current = null
  let latest = null
  let revision = 0

  return {
    changed() { revision += 1 },
    /**
     * Busca sem avisar a tela (docs/tempo-real.md#agenda). Devolve `{ list, isCurrent }`, `false` se a pessoa
     * gravou ou abriu outro período no meio do caminho, ou `null` se falhou. Confira `isCurrent()` antes de mostrar.
     */
    async peek(fetchList, isSame) {
      const before = revision
      const isCurrent = () => revision === before && isSame()
      if (!isCurrent()) return false
      try {
        const list = await fetchList()
        if (!isCurrent()) return false
        return Array.isArray(list) ? { list, isCurrent } : null
      } catch {
        return null
      }
    },
    /** `load(isLatest)`: use `isLatest()` antes de gravar o resultado, para uma busca antiga não sobrescrever a nova. */
    run(key, load) {
      if (current && current.key === key && current.revision === revision) return current.promise
      const entry = { key, revision }
      current = entry
      latest = entry
      entry.promise = Promise.resolve(load(() => latest === entry)).finally(() => {
        if (current === entry) current = null
      })
      return entry.promise
    },
  }
}

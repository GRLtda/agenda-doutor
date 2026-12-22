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

/**
 * Valores monetários que respeitam a permissão de ocultar valores (docs/permissoes.md).
 *
 *   const { maskMoney, canSeeValues } = useMoneyMask()
 *   {{ maskMoney(item.price, formatBRL) }}   // sem permissão: "*"
 *
 * Padrão: `financeiro.valores` (pacientes, atendimentos, prontuários, procedimentos).
 * Painel do Resumo usa `resumo.financeiro`: passe `'resumo.financeiro'` como 3º argumento.
 * A API já remove os campos; sem a permissão a tela mostra "*", nunca "R$ 0,00" nem vazio.
 */
import { usePermissions } from '@/composables/usePermissions'
import type { PermissionKey } from '@/permissions/catalog'

export const MASKED_VALUE = '*'

export function useMoneyMask(defaultKey: PermissionKey = 'financeiro.valores') {
  const { can } = usePermissions()
  const canSeeValues = (key: PermissionKey = defaultKey) => can(key)
  const maskMoney = (value: unknown, format: (v: any) => string, key: PermissionKey = defaultKey): string =>
    can(key) ? format(value) : MASKED_VALUE
  return { canSeeValues, maskMoney, MASKED_VALUE }
}

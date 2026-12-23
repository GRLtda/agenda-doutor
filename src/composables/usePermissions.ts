/**
 * Acesso às permissões nas telas (docs/permissoes.md).
 *
 *   const { can, canAny } = usePermissions()
 *   <AppButton v-if="can('atendimentos.iniciar')">Iniciar atendimento</AppButton>
 *
 * Use `v-if` (ou a diretiva `v-can`) para o elemento NÃO existir no DOM.
 * `disabled`, `v-show` ou CSS não servem para esconder algo proibido.
 */
import { storeToRefs } from 'pinia'
import { usePermissionsStore } from '@/stores/permissions'
import type { PermissionKey } from '@/permissions/catalog'

export function usePermissions() {
  const store = usePermissionsStore()
  const { isReady, isOwner, status } = storeToRefs(store)
  return {
    isReady,
    isOwner,
    status,
    can: (key: PermissionKey) => store.can(key),
    canAny: (...keys: PermissionKey[]) => store.canAny(keys),
    canAll: (...keys: PermissionKey[]) => store.canAll(keys),
    scopeOf: (key: PermissionKey) => store.scopeOf(key),
  }
}

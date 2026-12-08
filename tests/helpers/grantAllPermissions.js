// Dá todas as permissões do catálogo ao usuário do teste (equivale ao dono).
// Telas com `can(...)`/`v-can` precisam de um Pinia ativo com o store de permissões pronto.
import { createPinia, setActivePinia } from 'pinia'
import { ALL_PERMISSION_KEYS } from '@/permissions/catalog'
import { usePermissionsStore } from '@/stores/permissions'

export function grantAllPermissions(pinia = createPinia()) {
  setActivePinia(pinia)
  usePermissionsStore().applyFromServer({
    permissionsVersion: 'teste',
    permissions: [...ALL_PERMISSION_KEYS],
    permissionScopes: Object.fromEntries(ALL_PERMISSION_KEYS.map((key) => [key, 'all'])),
    isOwner: true,
  })
  return pinia
}

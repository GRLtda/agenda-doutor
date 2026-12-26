// Store de permissões para testes de tela que não tratam de RBAC: tudo liberado,
// exceto o que o teste negar com `permissionsMock.deny([...])`. Os testes de RBAC
// (tests/permissions-*.spec.ts) usam a store real. Ver docs/permissoes.md.
import { ref } from 'vue'

const denied = new Set()
export const permissionsMock = {
  deny(keys) { keys.forEach((k) => denied.add(k)) },
  reset() { denied.clear() },
}

const allowed = (key) => !denied.has(key)
const store = {
  isReady: ref(true), isOwner: ref(true), status: ref('ready'), roleName: ref('Proprietário'),
  can: (key) => allowed(key), mayRequest: (key) => allowed(key),
  canAny: (keys) => keys.some(allowed),
  canAll: (keys) => keys.length > 0 && keys.every(allowed),
  scopeOf: (key) => (allowed(key) ? 'all' : null),
  load: async () => true, ensureLoaded: async () => true, syncVersion: async () => false, applyFromServer: () => {}, reset: () => {},
}

export default { usePermissionsStore: () => store, permissionsMock }

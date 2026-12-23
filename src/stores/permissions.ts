/**
 * Permissões efetivas do membro logado (docs/permissoes.md).
 *
 * - Só fica `ready` depois de uma resposta do servidor nesta sessão: o perfil
 *   salvo no navegador NÃO libera nada (evita mostrar algo revogado no F5).
 * - Enquanto não está `ready`, `can()` responde `false`: nada protegido aparece.
 * - A API manda `X-Permissions-Version` nas respostas; quando muda, a store
 *   recarrega sozinha (acesso alterado pelo dono com a tela aberta).
 * - A tela só esconde. Quem barra é a API.
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { fetchMyPermissions } from '@/api/permissions'
import type { MyPermissions } from '@/api/permissions'
import { isPermissionKey } from '@/permissions/catalog'
import type { GrantedScope, PermissionKey } from '@/permissions/catalog'

export type PermissionsStatus = 'idle' | 'loading' | 'ready' | 'error'

interface ServerPayload {
  permissionsVersion?: string
  permissions?: unknown
  permissionScopes?: Partial<Record<string, GrantedScope>>
  isOwner?: boolean
  clinicRole?: { id: string | null; key: string; name: string; isSystem: boolean }
  role?: unknown
  unitIds?: string[]
}

export const usePermissionsStore = defineStore('permissions', () => {
  const granted = ref<ReadonlySet<PermissionKey>>(new Set())
  const scopes = ref<Partial<Record<PermissionKey, GrantedScope>>>({})
  const version = ref<string | null>(null)
  const isOwner = ref(false)
  const roleName = ref<string | null>(null)
  const status = ref<PermissionsStatus>('idle')
  const lastError = ref<string | null>(null)
  let pending: Promise<boolean> | null = null

  const isReady = computed(() => status.value === 'ready')

  function can(key: PermissionKey): boolean {
    return isReady.value && granted.value.has(key)
  }
  function canAny(keys: readonly PermissionKey[]): boolean {
    return isReady.value && keys.some((key) => granted.value.has(key))
  }
  function canAll(keys: readonly PermissionKey[]): boolean {
    return isReady.value && keys.length > 0 && keys.every((key) => granted.value.has(key))
  }
  /**
   * A API aceitaria esta consulta? Usado pelas stores de lista para nem pedir o
   * que o membro não vê: o 403 viraria o aviso "Seu acesso foi alterado" sem
   * nada ter mudado. Sem permissões carregadas, deixa a API decidir.
   */
  function mayRequest(...keys: PermissionKey[]): boolean {
    return !isReady.value || canAny(keys)
  }
  function scopeOf(key: PermissionKey): GrantedScope | null {
    return isReady.value ? scopes.value[key] ?? null : null
  }

  /** Aplica permissões vindas do servidor (`/v2/permissions/me` ou `/auth/me`). */
  function applyFromServer(payload: ServerPayload | MyPermissions | null | undefined): void {
    if (!payload || !Array.isArray(payload.permissions)) return
    const keys = (payload.permissions as unknown[]).filter(isPermissionKey)
    granted.value = new Set(keys)
    scopes.value = { ...(payload.permissionScopes ?? {}) } as Partial<Record<PermissionKey, GrantedScope>>
    version.value = payload.permissionsVersion ?? null
    isOwner.value = Boolean(payload.isOwner)
    const role = 'clinicRole' in payload && payload.clinicRole ? payload.clinicRole : ('role' in payload && typeof payload.role === 'object' ? payload.role as { name?: string } : null)
    roleName.value = role?.name ?? null
    status.value = 'ready'
    lastError.value = null
  }

  /** Busca no servidor. Retorna `false` se falhou (a tela mostra a recuperação). */
  async function load(): Promise<boolean> {
    if (pending) return pending
    if (status.value !== 'ready') status.value = 'loading'
    pending = fetchMyPermissions()
      .then((data) => { applyFromServer(data); return true })
      .catch((error: unknown) => {
        console.error('[permissions] falha ao carregar permissões', error)
        // Mantém o que já estava valendo; só bloqueia se nunca carregou.
        if (status.value !== 'ready') status.value = 'error'
        lastError.value = 'Não conseguimos conferir seus acessos agora. Verifique sua conexão e tente novamente.'
        return false
      })
      .finally(() => { pending = null })
    return pending
  }

  /** Garante uma carga nesta sessão (usado pelo guard do router). */
  async function ensureLoaded(): Promise<boolean> {
    if (status.value === 'ready') return true
    return load()
  }

  /** O servidor avisou que a versão mudou: recarrega. */
  async function syncVersion(serverVersion: string | null | undefined): Promise<boolean> {
    if (!serverVersion || !isReady.value || serverVersion === version.value) return false
    return load()
  }

  function reset(): void {
    granted.value = new Set()
    scopes.value = {}
    version.value = null
    isOwner.value = false
    roleName.value = null
    status.value = 'idle'
    lastError.value = null
  }

  return { granted, scopes, version, isOwner, roleName, status, lastError, isReady, can, canAny, canAll, mayRequest, scopeOf, applyFromServer, load, ensureLoaded, syncVersion, reset }
})

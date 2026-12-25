/**
 * "Front atrasado" (docs/permissoes.md#front-atrasado).
 *
 * O normal é o membro nunca ver erro de permissão: o que ele não pode já não
 * aparece. Mas se o acesso mudou com a tela aberta (cache, aba esquecida, deep
 * link), a API responde 403 `PERMISSION_DENIED`/`PERMISSION_SCOPE_DENIED`.
 * Aqui: (1) avisamos de forma amigável, (2) recarregamos as permissões,
 * (3) menu/botões se atualizam sozinhos e (4) se a tela atual ficou proibida,
 * levamos para a primeira tela permitida.
 */
// Store e router são importados sob demanda: este módulo é carregado pelo cliente
// HTTP (api/index.js), e import estático criaria ciclo de dependência.
import { firstAllowedRoute, routeAllows } from './routeAccess'

export const STALE_PERMISSION_CODES = ['PERMISSION_DENIED', 'PERMISSION_SCOPE_DENIED'] as const

interface ToastLike { warning(message: string, options?: Record<string, unknown>): unknown }
interface ApiErrorLike { response?: { status?: number; data?: { code?: string; error?: { code?: string; details?: { moduleLabel?: string | null } } } } }

const NOTICE_INTERVAL_MS = 4000
let lastNoticeAt = 0
let inFlight: Promise<void> | null = null

export const isStalePermissionError = (error: unknown): boolean => {
  const e = error as ApiErrorLike
  const code = e?.response?.data?.code ?? e?.response?.data?.error?.code
  return e?.response?.status === 403 && (STALE_PERMISSION_CODES as readonly string[]).includes(String(code))
}

export const staleAccessMessage = (moduleLabel?: string | null): string =>
  moduleLabel
    ? `Seu acesso a ${moduleLabel} foi alterado. Atualizamos sua tela.`
    : 'Seus acessos foram alterados. Atualizamos sua tela.'

async function defaultToast(): Promise<ToastLike | null> {
  try {
    const { useToast } = await import('@/lib/toast')
    return useToast() as unknown as ToastLike
  } catch {
    return null
  }
}

export async function handleStalePermission(error: unknown, deps: { toast?: ToastLike | null } = {}): Promise<void> {
  if (inFlight) return inFlight
  inFlight = (async () => {
    const moduleLabel = (error as ApiErrorLike)?.response?.data?.error?.details?.moduleLabel ?? null
    const now = Date.now()
    if (now - lastNoticeAt > NOTICE_INTERVAL_MS) {
      lastNoticeAt = now
      const toast = deps.toast === undefined ? await defaultToast() : deps.toast
      toast?.warning(staleAccessMessage(moduleLabel), { timeout: 6000 })
    }
    const { usePermissionsStore } = await import('@/stores/permissions')
    const store = usePermissionsStore()
    await store.load()
    const { useAuthStore } = await import('@/stores/auth')
    useAuthStore().markUserStale()
    const { default: router } = await import('@/router')
    const current = router.currentRoute.value
    if (current.meta.public || current.meta.skipPermissionGuard) return
    if (!routeAllows(current, store)) {
      await router.replace(firstAllowedRoute(router, store, current.name) ?? { name: 'sem-acesso' })
    }
  })().finally(() => { inFlight = null })
  return inFlight
}

export const resetStaleAccessForTests = (): void => { lastNoticeAt = 0; inFlight = null }

/**
 * Guard de permissão do router (docs/permissoes.md). Roda no `beforeEach`
 * depois das checagens de login, clínica, assinatura e plano.
 *
 * - Espera as permissões carregarem (F5/deep link): nada protegido é montado antes.
 * - Falha ao carregar → mantém a URL; o App.vue mostra a recuperação no lugar da
 *   tela (nenhum conteúdo protegido é montado) e "Tentar novamente" reavalia a rota.
 * - Sem permissão → primeira tela permitida (ou "Sem acesso"), sem revelar a pedida.
 * - Aba do paciente sem permissão → primeira aba permitida.
 */
import type { RouteLocationNormalized, RouteLocationRaw, Router } from 'vue-router'
import type { PermissionChecker } from './routeAccess'
import { firstAllowedRoute, patientTabRedirect, routeAllows } from './routeAccess'

export interface GuardStore extends PermissionChecker {
  ensureLoaded(): Promise<boolean>
}

export const NO_ACCESS_ROUTE = 'sem-acesso'

export async function permissionGuard(to: RouteLocationNormalized, router: Pick<Router, 'getRoutes'>, store: GuardStore): Promise<true | RouteLocationRaw> {
  if (to.meta.public || to.meta.skipPermissionGuard) return true
  if (!(await store.ensureLoaded())) return true
  if (!routeAllows(to, store)) {
    return firstAllowedRoute(router, store, to.name) ?? { name: NO_ACCESS_ROUTE }
  }
  if (to.name === 'detalhes-paciente') {
    const tab = typeof to.params.tab === 'string' && to.params.tab ? to.params.tab : undefined
    const decision = patientTabRedirect(tab, store)
    if (!decision.allowed) {
      if (!decision.fallbackParam && !store.can('pacientes.view')) return firstAllowedRoute(router, store, to.name) ?? { name: NO_ACCESS_ROUTE }
      return { name: 'detalhes-paciente', params: { ...to.params, tab: decision.fallbackParam ?? '' }, query: to.query }
    }
  }
  return true
}

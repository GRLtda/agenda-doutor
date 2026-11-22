/**
 * Regras de acesso das rotas e abas (docs/permissoes.md).
 *
 * Toda rota autenticada declara em `meta`:
 * - `permission: 'modulo.acao'`  → precisa dessa permissão;
 * - `permissionsAny: [...]`      → precisa de pelo menos uma;
 * - `anyMember: true`            → qualquer membro logado (ex.: Ajuda).
 * Rota autenticada sem declaração é negada (deny-by-default).
 */
import type { RouteLocationNormalized, RouteLocationRaw, Router } from 'vue-router'
import type { PermissionKey } from './catalog'

export interface PermissionChecker {
  can(key: PermissionKey): boolean
  canAny(keys: readonly PermissionKey[]): boolean
}

export interface PermissionMeta {
  public?: boolean
  anyMember?: boolean
  permission?: PermissionKey
  permissionsAny?: PermissionKey[]
}

type MetaSource = Pick<RouteLocationNormalized, 'meta'> | { meta?: Record<string, unknown> }

/** Junta a meta dos registros casados (pai + filhos) como o vue-router faz. */
const metaOf = (route: MetaSource): PermissionMeta => (route.meta ?? {}) as PermissionMeta

export function routeDeclaresAccess(meta: PermissionMeta): boolean {
  return Boolean(meta.public || meta.anyMember || meta.permission || meta.permissionsAny?.length)
}

export function routeAllows(route: MetaSource, checker: PermissionChecker): boolean {
  const meta = metaOf(route)
  if (meta.public || meta.anyMember) return true
  if (meta.permission) return checker.can(meta.permission)
  if (meta.permissionsAny?.length) return checker.canAny(meta.permissionsAny)
  return false
}

/**
 * Ordem de preferência ao redirecionar quem não pode ver a tela pedida.
 * A Ajuda (liberada a todos) fica de fora: sem nenhuma área, mostramos "Sem acesso".
 */
export const FALLBACK_ROUTE_ORDER = [
  'resumo-dashboard', 'calendario', 'atendimentos', 'pacientes', 'anamneses-list', 'termos-list', 'galeria-clinica',
  'procedimentos', 'financeiro-resumo', 'estoque-dashboard', 'marketing-mensagens', 'workflows-list',
] as const

export function firstAllowedRoute(router: Pick<Router, 'getRoutes'>, checker: PermissionChecker, except?: string | symbol | null): RouteLocationRaw | null {
  const records = router.getRoutes()
  for (const name of FALLBACK_ROUTE_ORDER) {
    if (name === except) continue
    const record = records.find((r) => r.name === name)
    if (record && routeAllows(record, checker)) return { name }
  }
  return null
}

/**
 * Abas do detalhe do paciente (valor interno da aba) e a permissão de cada uma.
 * A aba `history` é o histórico clínico (prontuário): sem `prontuarios.view` não aparece.
 */
export const PATIENT_TAB_PERMISSIONS: Readonly<Record<string, PermissionKey>> = {
  details: 'pacientes.view',
  anamneses: 'anamneses.view',
  history: 'prontuarios.view',
  procedures: 'pacientes.view',
  notes: 'pacientes.view',
  budgets: 'orcamentos.view',
  'facial-planning': 'planejamento_facial.view',
  termos: 'termos.view',
  media: 'galeria.view',
}

/** Parâmetro `:tab` da URL → valor interno da aba (sem parâmetro = detalhes). */
export const PATIENT_TAB_FROM_URL: Readonly<Record<string, string>> = {
  anamnese: 'anamneses', historico: 'history', procedimentos: 'procedures', anotacoes: 'notes',
  orcamentos: 'budgets', 'planejamento-facial': 'facial-planning', termos: 'termos', galeria: 'media',
}
export const PATIENT_TAB_TO_URL: Readonly<Record<string, string | undefined>> = Object.fromEntries(
  Object.entries(PATIENT_TAB_FROM_URL).map(([url, value]) => [value, url]),
)

export const canSeePatientTab = (tab: string, checker: PermissionChecker): boolean => {
  const key = PATIENT_TAB_PERMISSIONS[tab]
  return key ? checker.can(key) : false
}

export function allowedPatientTabs<T extends { value: string }>(tabs: readonly T[], checker: PermissionChecker): T[] {
  return tabs.filter((tab) => canSeePatientTab(tab.value, checker))
}

/** Aba pedida na URL é permitida? Se não, devolve o parâmetro da primeira permitida. */
export function patientTabRedirect(urlTab: string | undefined, checker: PermissionChecker): { allowed: boolean; fallbackParam?: string } {
  const value = urlTab ? PATIENT_TAB_FROM_URL[urlTab] ?? 'details' : 'details'
  if (canSeePatientTab(value, checker)) return { allowed: true }
  const first = Object.keys(PATIENT_TAB_PERMISSIONS).find((tab) => canSeePatientTab(tab, checker))
  return { allowed: false, ...(first ? { fallbackParam: PATIENT_TAB_TO_URL[first] } : {}) }
}

/** Permissões que abrem alguma aba de Configurações (para mostrar o atalho). */
export const SETTINGS_PERMISSIONS: readonly PermissionKey[] = [
  'configuracoes.geral', 'configuracoes.unidades', 'configuracoes.horarios', 'configuracoes.modelos', 'equipe.view', 'auditoria.view',
]
export const canOpenSettings = (checker: PermissionChecker): boolean => checker.canAny(SETTINGS_PERMISSIONS)

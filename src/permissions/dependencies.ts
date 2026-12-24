/**
 * Permissões que só funcionam junto de outra (docs/permissoes.md#permissões-que-dependem-de-outra).
 * Ex.: "Preencher e enviar anamneses" sem "Ver anamneses" não tem tela onde ser
 * usada. Só gera o aviso da tela de cargos: não concede nem barra acesso.
 */
import { getPermissionEntry, isScopedPermission, PERMISSION_CATALOG, PERMISSION_ENTRIES } from './catalog'
import type { GrantedScope, PermissionKey } from './catalog'
import type { PermissionMap } from './summary'

/** Basta uma de `any`. `why` completa a frase "Não vai funcionar: ...". */
interface Requirement { any: readonly PermissionKey[]; why: string; /** Sem ela, só uma parte deixa de funcionar. */ partial?: boolean }

const APPOINTMENTS: Requirement = { any: ['atendimentos.view', 'agenda.view'], why: 'a pessoa não vê os atendimentos nem a agenda' }
const PATIENTS: Requirement = { any: ['pacientes.view'], why: 'a pessoa não vê os pacientes' }
const PATIENT_FILE: Requirement = { any: ['pacientes.view', 'atendimentos.iniciar'], why: 'a pessoa não abre a ficha do paciente nem o atendimento' }
const IN_ATTENDANCE: Requirement = { any: ['atendimentos.iniciar'], why: 'isso só existe dentro do atendimento em andamento, que a pessoa não abre' }
const seeing = (key: PermissionKey, what: string): Requirement => ({ any: [key], why: `a pessoa não vê ${what}` })
const all = (keys: readonly PermissionKey[], ...rules: Requirement[]) => Object.fromEntries(keys.map((key) => [key, rules]))

export const PERMISSION_REQUIREMENTS: Partial<Record<PermissionKey, readonly Requirement[]>> = {
  ...all(['resumo.financeiro'], seeing('resumo.view', 'o painel de resumo')),
  ...all(['agenda.bloqueios_view'], seeing('agenda.view', 'a agenda')),
  ...all(['agenda.bloqueios_manage'], seeing('agenda.view', 'a agenda'), seeing('agenda.bloqueios_view', 'os bloqueios')),
  ...all(['atendimentos.create'], { any: ['pacientes.view'], why: 'a pessoa não consegue escolher o paciente ao agendar' }),
  ...all(['atendimentos.edit', 'atendimentos.iniciar', 'atendimentos.remarcar', 'atendimentos.cancelar', 'atendimentos.delete'], APPOINTMENTS),
  ...all(['atendimentos.finalizar', 'prontuarios.anexos'], IN_ATTENDANCE),
  ...all(['pacientes.create', 'pacientes.edit', 'pacientes.delete'], PATIENTS),
  ...all(['planejamento_facial.view'], PATIENT_FILE),
  ...all(['orcamentos.view'], PATIENTS),
  'prontuarios.view': [PATIENT_FILE, APPOINTMENTS],
  'prontuarios.edit': [seeing('prontuarios.view', 'o prontuário')],
  'prontuarios.refinar_ia': [seeing('prontuarios.view', 'o prontuário'), { any: ['prontuarios.edit'], why: 'a pessoa não escreve no prontuário' }],
  'anamneses.edit': [seeing('anamneses.view', 'as anamneses'), PATIENT_FILE],
  'termos.edit': [seeing('termos.view', 'os termos'), PATIENT_FILE],
  'galeria.edit': [seeing('galeria.view', 'a galeria')],
  'planejamento_facial.edit': [seeing('planejamento_facial.view', 'os planejamentos')],
  ...all(['orcamentos.edit', 'orcamentos.delete'], seeing('orcamentos.view', 'os orçamentos')),
  ...all(['procedimentos.edit', 'procedimentos.delete'], seeing('procedimentos.view', 'os procedimentos')),
  ...all(['financeiro.edit', 'financeiro.baixar', 'financeiro.estornar', 'financeiro.delete'], seeing('financeiro.view', 'o financeiro')),
  'financeiro.create': [seeing('financeiro.view', 'o financeiro'), { any: ['pacientes.view'], partial: true, why: 'a pessoa lança contas a pagar, mas não escolhe o paciente nas contas a receber' }],
  ...all(['estoque.edit', 'estoque.baixa'], seeing('estoque.view', 'o estoque')),
  'marketing.edit': [seeing('marketing.view', 'as mensagens')],
  ...all(['chat.send', 'chat.assign', 'chat.transfer', 'chat.media_download', 'chat.tags_manage', 'chat.quick_replies_manage', 'chat.debug'], seeing('chat.read', 'as conversas do WhatsApp')),
  'funil.edit': [seeing('funil.view', 'o funil')],
  'workflows.edit': [seeing('workflows.view', 'os workflows')],
  ...all(['equipe.invite', 'equipe.remove', 'equipe.change_role', 'equipe.manage_permissions'], seeing('equipe.view', 'a equipe')),
  'lia.relatorios': [{ any: ['lia.use'], why: 'a pessoa não abre a Lia' }],
}

const RANK: Record<GrantedScope, number> = { own: 1, unit: 2, all: 3 }

export interface PermissionIssue {
  key: PermissionKey
  /** `missing`: falta outra permissão. `scope`: a ação alcança mais registros do que a pessoa vê. */
  kind: 'missing' | 'scope'
  message: string
  /** O que ajustar e com que alcance: em `missing`, a permissão que falta; em `scope`, a própria ação, reduzida. */
  fix: PermissionKey
  fixScope: GrantedScope
}

/** "Ver anamneses", ou "Editar (Pacientes)" quando o nome sozinho não diz a área. */
export function permissionName(key: PermissionKey): string {
  const entry = getPermissionEntry(key)
  const repeated = PERMISSION_ENTRIES.some((e) => e.key !== key && e.label === entry.label)
  return repeated ? `${entry.label} (${PERMISSION_CATALOG[entry.module].label})` : entry.label
}

/** Conflitos do conjunto de permissões, na ordem do catálogo (no máximo um por permissão). */
export function findPermissionIssues(perms: PermissionMap): PermissionIssue[] {
  const issues: PermissionIssue[] = []
  for (const { key } of PERMISSION_ENTRIES) {
    const scope = perms[key]
    if (!scope) continue
    const rules = PERMISSION_REQUIREMENTS[key] ?? []
    const missing = rules.find((rule) => !rule.any.some((k) => perms[k]))
    if (missing) {
      const fix = missing.any[0]!
      issues.push({ key, kind: 'missing', fix, fixScope: isScopedPermission(key) && isScopedPermission(fix) ? scope : 'all', message: `${missing.partial ? 'Só vai funcionar em parte' : 'Não vai funcionar'}: ${missing.why}. Ligue também "${permissionName(fix)}".` })
      continue
    }
    if (!isScopedPermission(key)) continue
    for (const rule of rules) {
      const seen = rule.any.filter((k) => perms[k] && isScopedPermission(k))
      if (!seen.length) continue
      const widest = seen.reduce((best, k) => (RANK[perms[k]!] > RANK[perms[best]!] ? k : best))
      if (RANK[perms[widest]!] >= RANK[scope]) continue
      issues.push({ key, kind: 'scope', fix: key, fixScope: perms[widest]!, message: `O alcance é maior que o de "${permissionName(widest)}": na tela, a pessoa só chega aos registros que vê.` })
      break
    }
  }
  return issues
}

/**
 * Liga o que falta e reduz a ação que passa do que a pessoa vê (nunca amplia o que
 * ela vê: "só os próprios" costuma ser proposital). `grantable` diz até
 * onde quem edita pode conceder (null = não pode); o que não puder fica no aviso.
 */
export function fixPermissionIssues(perms: PermissionMap, grantable: (key: PermissionKey) => GrantedScope | null): PermissionMap {
  let next = { ...perms }
  // Ligar uma permissão pode revelar outra dependência (ex.: Ver orçamentos → Ver pacientes).
  for (let round = 0; round < PERMISSION_ENTRIES.length; round++) {
    const issue = findPermissionIssues(next).find((i) => canFixIssue(i, grantable))
    if (!issue) break
    next = { ...next, [issue.fix]: issue.fixScope }
  }
  return next
}

export function canFixIssue(issue: PermissionIssue, grantable: (key: PermissionKey) => GrantedScope | null): boolean {
  const max = grantable(issue.fix)
  return Boolean(max && RANK[max] >= RANK[issue.fixScope])
}

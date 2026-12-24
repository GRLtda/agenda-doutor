/**
 * Resumo em linguagem natural do que um cargo (ou membro) vê e faz.
 * Ex.: "Vê apenas os próprios atendimentos" · "Não acessa o financeiro".
 * Ver docs/permissoes.md#tela-de-gestão.
 */
import { PERMISSION_CATALOG, PERMISSION_ENTRIES } from './catalog'
import type { GrantedScope, PermissionKey, PermissionModule } from './catalog'

/** Como cada módulo é dito numa frase ("os pacientes", "o financeiro"). */
const NOUN: Readonly<Record<PermissionModule, string>> = {
  resumo: 'o painel de resumo',
  agenda: 'a agenda',
  atendimentos: 'os atendimentos',
  pacientes: 'os pacientes',
  prontuarios: 'os prontuários',
  anamneses: 'as anamneses',
  termos: 'os termos de consentimento',
  galeria: 'a galeria',
  planejamento_facial: 'os planejamentos faciais',
  orcamentos: 'os orçamentos',
  procedimentos: 'os procedimentos',
  financeiro: 'o financeiro',
  estoque: 'o estoque',
  marketing: 'o marketing',
  chat: 'o chat do WhatsApp',
  funil: 'o funil',
  workflows: 'os workflows',
  equipe: 'a equipe',
  configuracoes: 'as configurações da clínica',
  auditoria: 'o histórico de atividades',
  assinatura: 'a assinatura',
  retrospectiva: 'a retrospectiva',
  lia: 'a Lia',
}

const SCOPE_PHRASE: Record<GrantedScope, string> = {
  own: 'apenas os próprios registros',
  unit: 'apenas os registros das suas unidades',
  all: 'toda a clínica',
}

export type PermissionMap = Partial<Record<PermissionKey, GrantedScope>>

export interface ModuleSummary { module: PermissionModule; label: string; text: string; access: 'none' | 'partial' | 'full' }

export function summarizeModule(module: PermissionModule, perms: PermissionMap): ModuleSummary {
  const entries = PERMISSION_ENTRIES.filter((e) => e.module === module)
  const granted = entries.filter((e) => perms[e.key])
  const label = PERMISSION_CATALOG[module].label
  const noun = NOUN[module]
  if (!granted.length) return { module, label, text: `Não acessa ${noun}.`, access: 'none' }
  const view = entries.find((e) => e.action === 'view')
  const viewScope = view ? perms[view.key] : undefined
  const actions = granted.filter((e) => e.action !== 'view').map((e) => e.label.toLowerCase())
  const parts: string[] = []
  if (view && viewScope) parts.push(viewScope === 'all' ? `Vê ${noun} de toda a clínica` : `Vê ${noun}, ${SCOPE_PHRASE[viewScope]}`)
  else if (view) parts.push(`Não vê a lista de ${noun.replace(/^(o|a|os|as) /, '')}`)
  if (actions.length) parts.push(`pode ${actions.join(', ')}`)
  const access = granted.length === entries.length && granted.every((e) => perms[e.key] === 'all') ? 'full' : 'partial'
  return { module, label, text: `${parts.join('; ')}.`.replace(/^./, (c) => c.toUpperCase()), access }
}

/** Frases curtas para o topo do resumo (o que mais chama atenção). */
export function headlineSummary(perms: PermissionMap): string {
  const restricted: string[] = []
  const blocked: string[] = []
  for (const module of Object.keys(PERMISSION_CATALOG) as PermissionModule[]) {
    const s = summarizeModule(module, perms)
    if (s.access === 'none') blocked.push(NOUN[module])
    else {
      const view = PERMISSION_ENTRIES.find((e) => e.module === module && e.action === 'view')
      const scope = view ? perms[view.key] : undefined
      if (scope === 'own') restricted.push(`vê apenas os próprios ${NOUN[module].replace(/^(o|a|os|as) /, '')}`)
      if (scope === 'unit') restricted.push(`vê apenas ${NOUN[module].replace(/^(o|a|os|as) /, '')} das suas unidades`)
    }
  }
  const pieces: string[] = []
  if (restricted.length) pieces.push(restricted.join('; '))
  if (blocked.length) pieces.push(`não acessa ${blocked.length > 4 ? `${blocked.slice(0, 4).join(', ')} e mais ${blocked.length - 4} áreas` : blocked.join(', ')}`)
  if (!pieces.length) return 'Acessa todas as áreas da clínica.'
  const text = pieces.join('; ')
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`
}

/**
 * Apresentação da tela de cargos: agrupa as áreas do catálogo em blocos que a
 * pessoa reconhece e explica cada alcance. Não decide acesso (quem decide é o
 * catálogo e a API). Ver docs/permissoes.md#tela-de-gestão.
 */
import { PERMISSION_CATALOG } from './catalog'
import type { GrantedScope, PermissionModule } from './catalog'

export interface ModuleGroup { id: string; label: string; description: string; modules: PermissionModule[] }

export const MODULE_GROUPS: readonly ModuleGroup[] = [
  { id: 'dia', label: 'Dia a dia', description: 'O que a equipe usa o tempo todo', modules: ['resumo', 'agenda', 'atendimentos'] },
  { id: 'clinico', label: 'Pacientes e clínico', description: 'Cadastro, prontuário e documentos', modules: ['pacientes', 'prontuarios', 'anamneses', 'termos', 'galeria', 'planejamento_facial', 'orcamentos', 'procedimentos'] },
  { id: 'operacao', label: 'Operação', description: 'Dinheiro, estoque e comunicação', modules: ['financeiro', 'estoque', 'marketing', 'workflows'] },
  { id: 'admin', label: 'Administração', description: 'Equipe, clínica e assinatura', modules: ['equipe', 'configuracoes', 'auditoria', 'assinatura', 'retrospectiva', 'lia'] },
]

/** Garante que nenhuma área do catálogo fique de fora da tela (coberto por teste). */
export const GROUPED_MODULES: readonly PermissionModule[] = MODULE_GROUPS.flatMap((g) => g.modules)
export const UNGROUPED_MODULES = (Object.keys(PERMISSION_CATALOG) as PermissionModule[]).filter((m) => !GROUPED_MODULES.includes(m))

export const SCOPE_SHORT: Record<GrantedScope, string> = { own: 'Só os próprios', unit: 'Das unidades', all: 'Toda a clínica' }
export const SCOPE_TAG: Record<Exclude<GrantedScope, 'all'>, string> = { own: 'Próprios', unit: 'Unidades' }
export const SCOPE_NOTE: Record<GrantedScope, string> = {
  own: 'Só registros em que a pessoa é a responsável (ex.: os próprios pacientes e atendimentos).',
  unit: 'Só registros das unidades de atendimento em que o membro trabalha.',
  all: 'Todos os registros da clínica, de qualquer profissional ou unidade.',
}

/** Categorias de cargo (valor guardado → como aparece e o que significa). */
export const BASE_ROLE_CHOICES = [
  { value: 'recepcionista', label: 'Recepção', description: 'Equipe de atendimento e apoio. Não aparece como profissional na agenda.' },
  { value: 'medico', label: 'Profissional de saúde', description: 'Atende na agenda e responde pelos próprios pacientes.' },
  { value: 'gerente', label: 'Gestão', description: 'Administra a clínica e acompanha a equipe.' },
] as const

export const BASE_ROLE_LABELS: Record<string, string> = { owner: 'Proprietário', recepcionista: 'Recepção', medico: 'Profissional de saúde', gerente: 'Gestão' }

/**
 * Pontos de partida prontos do editor de cargo ("Começar de um modelo"). Valem
 * para qualquer clínica, inclusive as que já tinham o cargo de recepção antigo:
 * um clique aplica e o dono ajusta. "Recepção enxuta" é igual ao modelo da API
 * para clínicas novas (coberto por teste). Ver docs/permissoes.md.
 */
import type { PermissionKey } from './catalog'

export interface RolePreset { id: string; name: string; keys: readonly PermissionKey[] }

const RECEPTION: readonly PermissionKey[] = [
  'resumo.view',
  'agenda.view', 'agenda.bloqueios_view', 'agenda.bloqueios_manage',
  'atendimentos.view', 'atendimentos.create', 'atendimentos.edit', 'atendimentos.remarcar', 'atendimentos.cancelar',
  'pacientes.view', 'pacientes.create', 'pacientes.edit',
  'anamneses.view', 'anamneses.edit',
  'termos.view', 'termos.edit',
  'orcamentos.view',
  'procedimentos.view',
  'marketing.view', 'marketing.enviar',
  'chat.read', 'chat.send', 'chat.assign', 'chat.media_download',
  'funil.view', 'funil.edit',
  'lia.use',
]

export const ROLE_PRESETS: readonly RolePreset[] = [
  { id: 'pronto:recepcao', name: 'Recepção enxuta', keys: RECEPTION },
  {
    id: 'pronto:recepcao-caixa',
    name: 'Recepção e caixa',
    keys: [...RECEPTION, 'orcamentos.edit', 'financeiro.view', 'financeiro.valores', 'financeiro.create', 'financeiro.baixar', 'estoque.view', 'estoque.baixa'],
  },
]

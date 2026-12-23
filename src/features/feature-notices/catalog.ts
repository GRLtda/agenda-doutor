/**
 * Avisos de novidades: balão azul e tag "Novo" (docs/avisos-funcionalidades.md).
 * Novidade nova = um item aqui. A chave é definitiva: mudar a chave mostra o aviso de novo para todos.
 */
import type { Component } from 'vue'
import { ShieldCheck } from 'lucide-vue-next'
import type { PermissionKey } from '@/permissions/catalog'

export interface FeatureNotice {
  /** Minúsculas, números e hífen (3 a 60). Nunca reutilize. */
  key: string
  icon: Component
  title: string
  text: string
  actionLabel: string
  /** Endereço aberto pelo botão. Sem `path`, continua na tela atual e só soma a `query`. */
  to: { path?: string; query?: Record<string, string> }
  /** Só vê o aviso quem tem esta permissão. */
  permission: PermissionKey
  /** Valor de `data-notice-anchor` do elemento apontado, no computador e no celular. */
  anchor: { desktop: string; mobile: string }
  /** Último dia em que o aviso aparece (AAAA-MM-DD). No máximo um mês depois da publicação. */
  until: string
}

export const FEATURE_NOTICES: readonly FeatureNotice[] = [
  {
    key: 'cargos-permissoes',
    icon: ShieldCheck,
    title: 'Agora existem cargos e permissões',
    text: 'Você escolhe o que cada pessoa da equipe vê e faz. Por isso, alguns usuários podem notar telas ou botões diferentes.',
    actionLabel: 'Ver cargos e permissões',
    to: { query: { settings: '1', tab: 'cargos' } },
    // Nos cargos modelo, só o dono e o gerente têm esta permissão.
    permission: 'equipe.change_role',
    anchor: { desktop: 'clinic-menu', mobile: 'mobile-menu' },
    until: '2027-01-22',
  },
]

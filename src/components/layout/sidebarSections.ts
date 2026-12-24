/**
 * Itens do menu lateral, filtrados por PLANO (hasAccess) e por PERMISSÃO (can).
 * Plano e permissão se somam: o item só aparece com os dois. Subitem sem
 * permissão some; item cujos subitens sumiram some; seção vazia some inteira.
 * Ver docs/permissoes.md#menu-lateral.
 */
import type { PermissionKey } from '@/permissions/catalog'

export interface SidebarLink {
  text: string
  icon?: string
  to?: string
  key?: string
  action?: string
  feature?: string
  hasAlert?: boolean
  permission?: PermissionKey
  permissionsAny?: PermissionKey[]
  children?: SidebarLink[]
}

export interface SidebarSection { title: string | null; links: SidebarLink[] }

export interface SidebarDeps {
  hasAccess: (feature: string) => boolean
  can: (key: PermissionKey) => boolean
  canAny: (keys: readonly PermissionKey[]) => boolean
  hasWhatsappAlert?: boolean
}

const RAW_SECTIONS = (hasWhatsappAlert: boolean): SidebarSection[] => [
  {
    title: null,
    links: [
      { icon: 'dashboard', text: 'Resumo', to: '/', permission: 'resumo.view' },
      { icon: 'calendar-search', text: 'Calendário', to: '/calendario', permission: 'agenda.view' },
      { icon: 'calendar', text: 'Atendimentos', to: '/atendimentos', permission: 'atendimentos.view' },
    ],
  },
  {
    title: 'Gestão',
    links: [
      { icon: 'users', text: 'Pacientes', to: '/pacientes', permission: 'pacientes.view' },
      {
        icon: 'clipboard-list', text: 'Prontuário', key: 'prontuario',
        children: [
          { text: 'Anamneses', to: '/anamneses', icon: 'clipboard-list', permission: 'anamneses.view' },
          { text: 'Termos', to: '/termos', icon: 'template', permission: 'termos.view' },
          { text: 'Galeria', to: '/galeria', icon: 'image', permission: 'galeria.view' },
        ],
      },
      { icon: 'stethoscope', text: 'Procedimentos', to: '/procedimentos', permission: 'procedimentos.view' },
      {
        icon: 'dollar', text: 'Financeiro', key: 'financeiro', feature: 'finance',
        children: [
          { text: 'Resumo', to: '/financeiro', icon: 'dashboard', permission: 'financeiro.view' },
          { text: 'Receber', to: '/financeiro/receber', icon: 'dollar', permission: 'financeiro.view' },
          { text: 'Pagar', to: '/financeiro/pagar', icon: 'clipboard-list', permission: 'financeiro.view' },
          { text: 'Caixa', to: '/financeiro/caixa', icon: 'history', permission: 'financeiro.view' },
        ],
      },
    ],
  },
  {
    title: 'Automação',
    links: [
      {
        icon: 'megaphone', text: 'Marketing', key: 'marketing', hasAlert: hasWhatsappAlert,
        children: [
          { text: 'Chat', to: '/marketing/chat', icon: 'chat', feature: 'marketing_chat', permission: 'chat.read' },
          { text: 'Funil', to: '/marketing/funil', icon: 'funnel', feature: 'marketing_chat', permission: 'funil.view' },
          { text: 'Mensagens', to: '/marketing/mensagens', icon: 'message', feature: 'marketing_messages', permission: 'marketing.view' },
          { text: 'Modelos', to: '/marketing/modelos', icon: 'template', feature: 'marketing_templates', permission: 'marketing.view' },
          { text: 'Conexão', to: '/marketing/conexao', icon: 'link', feature: 'marketing_connection', permission: 'marketing.conexao' },
          { text: 'Histórico', to: '/marketing/logs', icon: 'history', feature: 'marketing_logs', permission: 'marketing.view' },
        ],
      },
      { icon: 'workflow', text: 'Workflows', to: '/workflows', feature: 'workflows', permission: 'workflows.view' },
    ],
  },
  {
    title: 'Operações',
    links: [
      {
        icon: 'inventory', text: 'Estoque', key: 'estoque',
        children: [
          { text: 'Visão Geral', to: '/estoque', icon: 'dashboard', permission: 'estoque.view' },
          { text: 'Produtos', to: '/estoque/produtos', icon: 'box', permission: 'estoque.view' },
          { text: 'Lotes', to: '/estoque/lotes', icon: 'layers', permission: 'estoque.view' },
          { text: 'Movimentações', to: '/estoque/movimentacoes', icon: 'history', permission: 'estoque.view' },
          { text: 'Kits', to: '/estoque/kits', icon: 'kit', permission: 'estoque.view' },
        ],
      },
    ],
  },
  {
    title: 'Aprender',
    links: [{ icon: 'video', text: 'Tutoriais', to: '/ajuda' }], // anyMember: sem permissão de módulo
  },
]

const allowed = (link: SidebarLink, deps: SidebarDeps): boolean => {
  if (link.feature && !deps.hasAccess(link.feature)) return false
  if (link.permission && !deps.can(link.permission)) return false
  if (link.permissionsAny?.length && !deps.canAny(link.permissionsAny)) return false
  return true
}

export function buildSidebarSections(deps: SidebarDeps): SidebarSection[] {
  return RAW_SECTIONS(Boolean(deps.hasWhatsappAlert))
    .map((section) => ({
      ...section,
      links: section.links.flatMap((link): SidebarLink[] => {
        if (!allowed(link, deps)) return []
        if (!link.children) return [link]
        const children = link.children.filter((child) => allowed(child, deps))
        return children.length ? [{ ...link, children }] : []
      }),
    }))
    .filter((section) => section.links.length > 0)
}

/**
 * Itens do menu lateral, filtrados pela PERMISSÃO do cargo (can)
 * (todos os planos têm as mesmas telas). Subitem sem permissão some; item cujos subitens sumiram some; seção vazia some inteira.
 * Ver docs/permissoes.md#menu-lateral.
 */
import type { PermissionKey } from '@/permissions/catalog'

export interface SidebarLink {
  text: string
  icon?: string
  to?: string
  key?: string
  action?: string
  hasAlert?: boolean
  permission?: PermissionKey
  permissionsAny?: PermissionKey[]
  children?: SidebarLink[]
}

/** Áreas da faixa lateral. O CRM reúne tudo o que passa pelo WhatsApp da clínica. */
export type SidebarArea = 'clinica' | 'crm'
export interface SidebarSection { area: SidebarArea; title: string | null; links: SidebarLink[] }

export const areaOfPath = (path: string): SidebarArea => (/^\/(marketing|workflows)(\/|$)/.test(path) ? 'crm' : 'clinica')

export interface SidebarDeps {
  can: (key: PermissionKey) => boolean
  canAny: (keys: readonly PermissionKey[]) => boolean
  hasWhatsappAlert?: boolean
}

const RAW_SECTIONS = (hasWhatsappAlert: boolean): SidebarSection[] => [
  {
    area: 'clinica',
    title: null,
    links: [
      { icon: 'dashboard', text: 'Resumo', to: '/', permission: 'resumo.view' },
      { icon: 'calendar-search', text: 'Calendário', to: '/calendario', permission: 'agenda.view' },
      { icon: 'calendar', text: 'Atendimentos', to: '/atendimentos', permission: 'atendimentos.view' },
    ],
  },
  {
    area: 'clinica',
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
        icon: 'dollar', text: 'Financeiro', key: 'financeiro',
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
    area: 'clinica',
    title: 'Operações',
    links: [
      {
        icon: 'inventory', text: 'Estoque', key: 'estoque',
        children: [
          { text: 'Resumo', to: '/estoque', icon: 'dashboard', permission: 'estoque.view' },
          { text: 'Produtos', to: '/estoque/produtos', icon: 'box', permission: 'estoque.view' },
          { text: 'Lotes', to: '/estoque/lotes', icon: 'layers', permission: 'estoque.view' },
          { text: 'Movimentações', to: '/estoque/movimentacoes', icon: 'history', permission: 'estoque.view' },
          { text: 'Kits', to: '/estoque/kits', icon: 'kit', permission: 'estoque.view' },
        ],
      },
    ],
  },
  {
    area: 'clinica',
    title: 'Aprender',
    links: [{ icon: 'video', text: 'Tutoriais', to: '/ajuda' }], // anyMember: sem permissão de módulo
  },
  {
    area: 'crm',
    title: null,
    links: [
      { icon: 'chat', text: 'Chat', to: '/marketing/chat', permission: 'chat.read' },
      { icon: 'funnel', text: 'Funil', to: '/marketing/funil', permission: 'funil.view' },
    ],
  },
  {
    area: 'crm',
    title: 'Automação',
    links: [
      { icon: 'message', text: 'Mensagens', to: '/marketing/mensagens', permission: 'marketing.view' },
      { icon: 'template', text: 'Modelos', to: '/marketing/modelos', permission: 'marketing.view' },
      { icon: 'workflow', text: 'Workflows', to: '/workflows', permission: 'workflows.view' },
    ],
  },
  {
    area: 'crm',
    title: 'WhatsApp',
    links: [
      { icon: 'link', text: 'Conexão', to: '/marketing/conexao', permission: 'marketing.conexao', hasAlert: hasWhatsappAlert },
      { icon: 'history', text: 'Histórico', to: '/marketing/logs', permission: 'marketing.view' },
    ],
  },
]

const allowed = (link: SidebarLink, deps: SidebarDeps): boolean => {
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

/**
 * Abas da barra do celular: as três primeiras telas que a pessoa pode abrir, na ordem do menu.
 * Quem não vê a agenda ganha as próximas (Pacientes, Procedimentos…), sem buraco na barra.
 */
import type { SidebarSection } from './sidebarSections'

export interface MobileTab { text: string; icon: string; to: string }

export function buildMobileTabs(sections: SidebarSection[]): MobileTab[] {
  return sections
    .flatMap((section) => section.links)
    .filter((link) => link.to && link.icon && link.to !== '/ajuda')
    .slice(0, 3)
    .map(({ text, icon, to }) => ({ text, icon: icon!, to: to! }))
}

/** Aba da tela aberta. Tela que não está na barra fica com o Menu, que é a última posição. */
export function activeTabIndex(tabs: MobileTab[], path: string): number {
  const index = tabs.findIndex(({ to }) => (to === '/' ? path === '/' : path === to || path.startsWith(`${to}/`)))
  return index < 0 ? tabs.length : index
}

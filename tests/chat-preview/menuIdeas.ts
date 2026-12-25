// SÓ PRÉVIA: menu em duas áreas (Clínica e CRM), em cima da sidebar real. Nada daqui vai para o sistema.
// A faixa das áreas nunca muda; as versões diferem só em como o menu minimiza:
//   ?menu=a vira ícones   ?menu=b some e abre ao passar o mouse   ?menu=c ícones com nome   ?menu=hoje sem mudança
import { ref } from 'vue'
import { buildSidebarSections as build } from '@/components/layout/sidebarSections'
import type { SidebarDeps, SidebarSection } from '@/components/layout/sidebarSections'

export type Area = 'clinica' | 'crm'
export type MenuVersion = 'hoje' | 'a' | 'b' | 'c'
export const version = ref(new URLSearchParams(location.search).get('menu') as MenuVersion | null)
// Área que o menu está mostrando. Na versão B pode ser diferente da área da tela, enquanto o mouse está na faixa.
export const area = ref<Area>('clinica')
export const isCrmPath = (path: string) => /^\/(marketing|workflows)/.test(path)

export function buildSidebarSections(deps: SidebarDeps): SidebarSection[] {
  const sections = build(deps)
  if (!version.value || version.value === 'hoje') return sections
  if (area.value === 'clinica') return sections.filter(item => item.title !== 'Automação')
  const links = sections.flatMap(section => section.links)
  const marketing = links.find(link => link.key === 'marketing')?.children ?? []
  const pick = (...names: string[]) => names.flatMap(name => [...marketing, ...links].filter(link => link.text === name))
  return [
    { title: null, links: pick('Chat', 'Funil') },
    { title: 'Automação', links: pick('Mensagens', 'Modelos', 'Workflows') },
    { title: 'WhatsApp', links: pick('Conexão', 'Histórico') },
  ].filter(item => item.links.length)
}

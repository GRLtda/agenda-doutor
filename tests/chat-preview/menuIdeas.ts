// SÓ PRÉVIA: menu em duas áreas (Clínica e CRM), em cima da sidebar real. Nada daqui vai para o sistema.
//   ?menu=1 bolas claras (fechado: só a faixa)   ?menu=2 faixa azul (fechado: faixa e ícones)
//   ?menu=3 compacto (fechado: tudo numa faixa só)   ?menu=0 como está hoje
import { ref } from 'vue'
import { buildSidebarSections as build } from '@/components/layout/sidebarSections'
import type { SidebarDeps, SidebarSection } from '@/components/layout/sidebarSections'

export type Area = 'clinica' | 'crm'
const requested = new URLSearchParams(location.search).get('menu')
export const model = ref<number | null>(requested === null ? null : Number(requested) || 0)
export const area = ref<Area>('clinica')
export const isCrmPath = (path: string) => /^\/(marketing|workflows)/.test(path)

export function buildSidebarSections(deps: SidebarDeps): SidebarSection[] {
  const sections = build(deps)
  if (!model.value) return sections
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

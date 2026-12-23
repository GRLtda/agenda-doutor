/**
 * Menu lateral por cargo: matriz cargo → itens visíveis, seção vazia some
 * inteira e o filtro de plano continua valendo (plano e permissão se somam).
 */
import { describe, expect, it } from 'vitest'
import { buildSidebarSections } from '@/components/layout/sidebarSections'
import type { SidebarSection } from '@/components/layout/sidebarSections'
import type { PermissionKey } from '@/permissions/catalog'
import { SYSTEM_ROLE_TEMPLATES } from '../../api-clinic/src/v2/acesso/permissions/permissions.catalog'

const build = (keys: readonly string[], hasAccess: (f: string) => boolean = () => true) =>
  buildSidebarSections({ hasAccess, can: (k: PermissionKey) => keys.includes(k), canAny: (ks) => ks.some((k) => keys.includes(k)) })
const texts = (sections: SidebarSection[]) => sections.flatMap((s) => s.links.flatMap((l) => [l.text, ...(l.children ?? []).map((c) => `${l.text}/${c.text}`)]))
const keysOf = (role: keyof typeof SYSTEM_ROLE_TEMPLATES) => SYSTEM_ROLE_TEMPLATES[role].permissions.map((p) => p.key)

describe('menu lateral', () => {
  it('owner vê tudo que o plano libera', () => {
    const items = texts(build(keysOf('owner')))
    for (const t of ['Resumo', 'Calendário', 'Atendimentos', 'Pacientes', 'Prontuário', 'Financeiro', 'Marketing', 'Workflows', 'Estoque']) expect(items).toContain(t)
  })
  it('matriz dos cargos modelo: cada item aparece só com a permissão do item', () => {
    for (const role of ['gerente', 'medico', 'recepcionista'] as const) {
      const keys = keysOf(role)
      const sections = build(keys)
      for (const section of sections) for (const link of section.links) {
        if (link.permission) expect(keys, `${role}: ${link.text}`).toContain(link.permission)
        for (const child of link.children ?? []) if (child.permission) expect(keys, `${role}: ${child.text}`).toContain(child.permission)
      }
    }
  })
  it('sem estoque, a seção "Operações" não existe', () => {
    const sections = build(keysOf('owner').filter((k) => !k.startsWith('estoque.')))
    expect(sections.map((s) => s.title)).not.toContain('Operações')
  })
  it('sem prontuários nem anamneses/termos/galeria, o grupo Prontuário some', () => {
    const keys = keysOf('owner').filter((k) => !['anamneses.view', 'termos.view', 'galeria.view'].includes(k))
    expect(texts(build(keys))).not.toContain('Prontuário')
  })
  it('subitem some sozinho e o grupo fica com o resto', () => {
    const keys = keysOf('owner').filter((k) => k !== 'marketing.conexao')
    const items = texts(build(keys))
    expect(items).toContain('Marketing/Mensagens')
    expect(items).not.toContain('Marketing/Conexão')
  })
  it('plano continua limitando por cima da permissão', () => {
    const items = texts(build(keysOf('owner'), (feature) => feature !== 'finance' && feature !== 'workflows'))
    expect(items).not.toContain('Financeiro')
    expect(items).not.toContain('Workflows')
  })
  it('"Médico restrito" sem financeiro não vê Financeiro', () => {
    const keys = keysOf('medico').filter((k) => !k.startsWith('financeiro.'))
    expect(texts(build(keys))).not.toContain('Financeiro')
  })
  it('sem nada liberado, só sobra a seção aberta a qualquer membro (Aprender)', () => {
    expect(build([]).map((section) => section.title)).toEqual(['Aprender'])
  })
})

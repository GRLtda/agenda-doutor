/**
 * Categoria profissional do membro (`user.role`: owner, gerente, medico,
 * recepcionista). NÃO é permissão: serve para rótulos e padrões de tela
 * (ex.: profissional de saúde agenda para si por padrão). Para decidir o que
 * aparece, use `can(...)`. Ver docs/permissoes.md.
 */
interface MemberLike { role?: string | null }

export const isHealthProfessional = (member: MemberLike | null | undefined): boolean =>
  member?.role === 'medico' || member?.role === 'owner'

export const MEMBER_CATEGORY_LABELS: Readonly<Record<string, string>> = {
  owner: 'Proprietário',
  gerente: 'Gerente',
  medico: 'Profissional de saúde',
  recepcionista: 'Recepção',
}

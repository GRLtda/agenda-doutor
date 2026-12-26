// Modelos de mensagem por situação: o que está saindo, o que está parado e o que ninguém usa.
import { messageName } from '@/stores/crmSettings'
import { plainText } from '@/features/chat/chatFormat'
import { sampleMessage, type MessageTemplate } from './messagePreview'

const GROUPS = [
  { key: 'on', label: 'Em uso', color: 'var(--ds-emerald-500)' },
  { key: 'off', label: 'Envio desligado', color: 'var(--ds-amber-500)' },
  { key: 'free', label: 'Sem uso', color: 'var(--ds-slate-400)' },
]
const situation = ({ usages = [] }: MessageTemplate) => (usages.some(({ isActive }) => isActive) ? 'on' : usages.length ? 'off' : 'free')

/** Onde o modelo é usado, com o mesmo nome que a pessoa vê em Mensagens automáticas e em Workflows. */
export const usagesOf = ({ usages = [] }: MessageTemplate) => usages.map(({ source, id, type, name, isActive }) => ({ id: `${source}-${id}`, name: type ? messageName(type) : name, isActive }))

/** O que para de sair se o modelo em uso for excluído; vazio quando ninguém usa. */
export function deleteWarning(template: MessageTemplate) {
  const places = usagesOf(template)
  if (!places.length) return ''
  const has = (source: string) => template.usages?.some(usage => usage.source === source)
  const effects = [
    has('automatic_message') && 'os envios automáticos ficam desligados até você escolher outro texto',
    has('workflow') && 'a mensagem do workflow para de sair até você trocar o texto nele',
  ].filter(Boolean).join(' e ')
  return `Usado em: ${places.map(({ name }) => name).join(', ')}. Se excluir, ${effects}.`
}

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Grupos com pelo menos um modelo que combina com a busca (nome, texto, etiqueta ou onde é usado). */
export function groupTemplates(templates: MessageTemplate[], search = '') {
  const wanted = plain(search.trim())
  const found = templates.filter(item => !wanted || plain([item.name, item.title, item.content, item.footer, ...(item.tags || []), ...usagesOf(item).map(({ name }) => name)].join(' ')).includes(wanted))
  return GROUPS.map(group => ({ ...group, items: found.filter(item => situation(item) === group.key) })).filter(({ items }) => items.length)
}

/** Linha menor da lista: onde é usado ou, sem uso, o começo do texto. */
export const templateDetail = (template: MessageTemplate) => usagesOf(template).map(({ name }) => name).join(', ') || plainText(sampleMessage(template, 'Sua clínica').content).replace(/\s+/g, ' ')

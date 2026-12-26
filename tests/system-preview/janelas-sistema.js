// Janelas de dinheiro, procedimentos, funil, chat, configurações e automações na prévia (janelas.js): dados inventados e como abrir cada uma.
import { useChatStore } from '@/stores/chat'
import { useCrmTemplatesStore } from '@/stores/crmTemplates'
import { usePatientsStore } from '@/stores/patients'
import { fetchMembers, fetchRoles } from '@/api/permissions'

const at = (day, hour = 9) => { const date = new Date(); date.setDate(date.getDate() + day); date.setHours(hour, 0, 0, 0); return date.toISOString() }
const categories = [['Consultas', true], ['Procedimentos', true], ['Produtos'], ['Aluguel e condomínio'], ['Fornecedores de insumos'], ['Marketing']].map(([name, isDefault], i) => ({ _id: `k${i}`, name, isDefault }))
const bill = extra => ({ _id: 'c1', title: 'Aluguel da sala 504', type: 'PAYABLE', status: 'OPEN', amountCents: 420000, remainingAmountCents: 420000, paidAmountCents: 0, dueDate: at(6), competenceDate: at(-3), categoryId: categories[3], expectedPaymentMethod: 'BOLETO', notes: 'Boleto chega por e-mail no dia 5.', party: { type: 'SUPPLIER', name: 'Imobiliária Beira-Mar' }, recurrence: { active: true }, ...extra })
const income = { title: 'Preenchimento labial', type: 'RECEIVABLE', status: 'PARTIAL', amountCents: 145000, remainingAmountCents: 95000, paidAmountCents: 50000, party: { type: 'PATIENT', patientId: { _id: 'p1', name: 'Paulo Sérgio Alves' }, name: 'Paulo Sérgio Alves' }, recurrence: null }
const catalog = [{ _id: 'x1', name: 'Toxina botulínica', category: 'Injetáveis' }, { _id: 'x2', name: 'Limpeza de pele', category: 'Pele' }, { _id: 'x3', name: 'Laser de manchas', category: 'Tecnologias' }]
const filler = { _id: 'x9', name: 'Preenchimento labial', category: 'Injetáveis', description: 'Ácido hialurônico, 1 mL, com cânula.', baseValue: 1450, pricingType: 'ML', costType: 'ML', costPerUnitCents: 52000, professionalCommissionType: 'PERCENT', professionalCommissionValue: 20 }
const drafts = [['Terço superior', 14, 'Dr. Carlos Mendes', -2], ['Harmonização completa, primeira avaliação do rosto inteiro', 31, 'Dra. Paula Freire', -9], ['Lábios', 1, null, -30]].map(([title, count, name, day], i) => ({ _id: `fp${i}`, title, points: Array(count).fill({}), author: name && { _id: `u${i}`, name }, updatedAt: at(day) }))
const question = (qId, title, questionType, extra = {}) => ({ _id: qId, qId, title, questionType, options: [], conditionalQuestions: [], ...extra })
const anamnesis = { _id: 't0', name: 'Anamnese facial', questions: [
  question('q1', 'Tem alguma alergia?', 'yes_no', { conditionalQuestions: [{ showWhenAnswerIs: true, questions: [question('q1a', 'Alergia a quê?', 'multiple_choice', { options: ['Látex', 'Anestésico', 'Dipirona'] }), question('q1b', 'O que acontece quando tem contato?', 'long_text')] }] }),
  question('q2', 'Tipo de pele', 'single_choice', { options: ['Seca', 'Mista', 'Oleosa'] }),
  question('q3', 'O que mais incomoda você no rosto hoje?', 'long_text'),
] }

const empty = { pagination: { page: 1, pages: 1, limit: 20, total: 0 }, templates: [], plannings: [], patients: [] }
export function answerForSystem({ url = '', method }, state) {
  if (method !== 'get') return null
  if (state === 'vazio' && /(workflows\/catalog|workflows\/node-types|importable|\/patients)$/.test(url)) return empty
  if (/\/importable$/.test(url)) return { plannings: drafts, pagination: { page: 1, pages: 1 } }
  if (/\/anamnesis-templates\/t0$/.test(url)) return { template: anamnesis, ...anamnesis }
  return null
}

const money = (tipo, conta) => ({ load: () => import('@/components/financeiro/FinanceiroContaDrawer.vue'), before: () => usePatientsStore().fetchAllPatients(1, 20), props: state => ({ tipo, conta, categorias: categories, error: state === 'erro' ? 'A conexão caiu antes de salvar. Tente de novo.' : '', loading: state === 'carregando' }) })
const settle = extra => ({ load: () => import('@/components/financeiro/FinanceiroBaixaDrawer.vue'), props: state => ({ conta: bill(extra), error: state === 'erro' ? 'A conexão caiu antes de salvar. Tente de novo.' : '', loading: state === 'carregando' }) })
const procedure = props => ({ load: () => import('@/components/pages/procedimentos/ProcedureFormDrawer.vue'), props: () => ({ catalog, ...props }) })
const funnel = (name, props) => ({ load: { card: () => import('@/features/funnel/components/FunnelCardDrawer.vue'), create: () => import('@/features/funnel/components/FunnelNewDrawer.vue'), lost: () => import('@/features/funnel/components/FunnelLostDrawer.vue') }[name], props })
let talk
const loadChat = async () => { const chat = useChatStore(); await chat.loadConversations(); talk = chat.conversations?.[0] || [...(chat.byId?.values?.() || [])][0] }
const chat = (load, props) => ({ load, before: loadChat, props })
const settings = (load, props, before) => ({ load, props, before })
let roles = []
let members = []
const loadTeam = async () => { roles = await fetchRoles(); members = await fetchMembers() }
const roleEditor = pick => settings(() => import('@/components/pages/configuracoes/permissions/RoleEditorDrawer.vue'), () => ({ role: pick(), roles }), loadTeam)
const member = extra => settings(() => import('@/components/pages/configuracoes/permissions/MemberAccessDrawer.vue'), () => ({ member: { ...members[3], ...extra }, roles }), loadTeam)
export const systemWindows = {
  receber: money('RECEIVABLE'),
  pagar: money('PAYABLE'),
  editarConta: money('PAYABLE', bill()),
  baixaReceber: settle(income),
  baixaPagar: settle(),
  novoProcedimento: procedure({}),
  editarProcedimento: procedure({ procedure: filler }),
  precoProcedimento: procedure({ procedure: filler, startAtPrice: true }),
  funilCartao: funnel('card', () => ({ cardId: 'f3' })),
  funilPaciente: funnel('card', () => ({ cardId: 'f5' })),
  funilNovo: funnel('create'),
  funilPerdidos: funnel('lost'),
  conversaNova: chat(() => import('@/features/chat/components/ChatNewConversationDrawer.vue')),
  vincular: chat(() => import('@/features/chat/components/ChatLinkPatientDrawer.vue'), () => ({ contact: talk.contact })),
  transferir: chat(() => import('@/features/chat/components/ChatTransferDrawer.vue'), () => ({ conversation: talk })),
  tags: chat(() => import('@/features/chat/components/ChatTagsDrawer.vue')),
  respostasRapidas: chat(() => import('@/features/chat/components/ChatQuickRepliesDrawer.vue')),
  botoes: chat(() => import('@/features/chat/components/ChatInteractiveDrawer.vue'), () => ({ conversation: talk })),
  convidar: settings(() => import('@/components/pages/configuracoes/modals/InviteEmployeeModal.vue')),
  modeloAnamnese: settings(() => import('@/components/pages/configuracoes/modals/CreateAnamnesisModal.vue')),
  editarModeloAnamnese: settings(() => import('@/components/pages/configuracoes/modals/CreateAnamnesisModal.vue'), () => ({ templateIdToEdit: 't0' })),
  modeloTermo: settings(() => import('@/components/pages/configuracoes/modals/CreateConsentTermModal.vue')),
  acessos: member({}),
  acessosLeitura: member({ canManage: false }),
  cargoNovo: roleEditor(() => null),
  cargo: roleEditor(() => roles.find(({ _id }) => _id === 'ro5')),
  cargoFixo: roleEditor(() => roles.find(({ isProtected }) => isProtected)),
  automacoes: settings(() => import('@/components/pages/workflows/WorkflowCatalog.vue'), undefined, () => useCrmTemplatesStore().fetchTemplates()),
  nomePlanejamento: settings(() => import('@/components/pages/pacientes/FacialPlanningNameDrawer.vue'), state => ({ error: state === 'erro' ? 'A conexão caiu. Tente de novo.' : '', loading: state === 'carregando' })),
  importarPlanejamento: settings(() => import('@/components/pages/appointments/ImportFacialPlanningDrawer.vue'), () => ({ patientId: 'p1', appointmentId: 'a5' })),
  outroDia: settings(() => import('@/components/pages/atendimentos/EarlyStartDialog.vue'), () => ({ early: { appointment: { value: { patient: { name: 'Paulo Sérgio Alves' }, startTime: at(3, 14) } }, answer() {} } })),
}

// Atalhos do console para percorrer uma janela: botao('Continuar'), preencher('Título', 'x') e rolar(300).
window.botao = (text, index = 0) => [...document.querySelectorAll('button')].filter(button => button.closest('body > :not(#app)') && [button.textContent.trim(), button.getAttribute('aria-label')].includes(text)).at(index).click()
window.preencher = (selector, value) => { const field = document.querySelector(selector); field.value = value; field.dispatchEvent(new Event('input', { bubbles: true })); field.dispatchEvent(new Event('change', { bubbles: true })); field.dispatchEvent(new Event('blur')) }
window.rolar = top => [...document.querySelectorAll('body > :not(#app) *')].find(item => item.querySelector('.panel') && /auto|scroll/.test(getComputedStyle(item).overflowY))?.scrollTo(0, top)
// Mede a janela aberta: o que passa da largura e, no celular, botões menores que 40px.
window.medir = () => {
  const items = [...document.querySelectorAll('body > :not(#app) *')].filter(item => item.closest('.panel, .body, .count') && item.getClientRects().length && !item.closest('svg, .sr-only, .tree-surface, .chat-msg, .editor-toolbar'))
  const name = item => `${item.tagName.toLowerCase()}.${item.className?.toString().slice(0, 30)} ${item.textContent.trim().slice(0, 24)}`
  const box = items[0]?.parentElement.getBoundingClientRect() // a janela pode ainda estar entrando: mede pela borda dela
  const edge = box ? box.right + 1 : innerWidth
  return {
    vazando: items.filter(item => item.getBoundingClientRect().right > edge + 1 || (item.scrollWidth > item.clientWidth + 2 && getComputedStyle(item).overflowX !== 'visible' && getComputedStyle(item).textOverflow !== 'ellipsis' && item.clientWidth > 2 && item.tagName !== 'INPUT')).map(name).slice(0, 5),
    pequenos: innerWidth > 768 ? [] : [...new Set(items.filter(item => item.tagName === 'BUTTON' && item.offsetHeight < 40).map(item => `${name(item)} ${item.offsetHeight}`))].slice(0, 6),
  }
}
// Abre várias janelas em seguida e devolve o texto de cada uma: bom para conferir vazio, erro e carregando.
window.textos = async names => {
  const found = {}
  for (const name of names) {
    try { await window.abrir(name) } catch (error) { found[name] = String(error); continue }
    await new Promise(resolve => setTimeout(resolve, 2200))
    found[name] = [...document.querySelectorAll('.panel, [role=alert], .state, .grid')].filter(item => !item.closest('#app') && !item.parentElement.closest('.panel, .grid')).map(item => item.innerText.replace(/\s+/g, ' ')).join(' | ').slice(0, 420) + ` esqueletos: ${document.querySelectorAll('body > :not(#app) [aria-busy=true]').length}`
  }
  return JSON.stringify(found, null, 1)
}

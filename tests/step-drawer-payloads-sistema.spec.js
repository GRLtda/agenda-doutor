// O que as janelas de dinheiro, procedimentos, funil, chat, configurações e automações mandam para a API.
// Retratos tirados antes do redesenho delas (26/12/2026): mexer no visual não pode mudar nada daqui. Documentação: docs/sidebar-etapas.md
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { nextTick } from 'vue'

const { client, writes, answers } = vi.hoisted(() => {
  process.env.TZ = 'America/Recife'
  const writes = []
  const answers = new Map() // trecho do endereço -> dado devolvido
  const reply = url => Promise.resolve({ headers: {}, data: { success: true, data: [...answers].filter(([part]) => url.includes(part)).sort(([a], [b]) => b.length - a.length)[0]?.[1] ?? {}, ...(url === '/v2/units' && answers.get('/units')) } })
  const write = method => (url, data) => { writes.push(data === undefined ? [method, url] : [method, url, JSON.parse(JSON.stringify(data))]); return reply(url) }
  return { writes, answers, client: { get: vi.fn(reply), post: write('post'), put: write('put'), patch: write('patch'), delete: url => write('delete')(url), defaults: {}, interceptors: { request: { use() {} }, response: { use() {} } } } }
})
vi.mock('@/api/index', () => ({ default: client, isGlobalOffline: { value: false } }))
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }), useRoute: () => ({ path: '/', query: {}, fullPath: '/' }), createRouter: () => ({}), createWebHistory: () => ({}) }))
vi.mock('@/lib/toast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }) }))
vi.mock('@/components/shared/EditorToolbar.vue', () => ({ default: { template: '<div />' } }))

import { permissionsMock } from './helpers/permissions-mock.js'
import { useClinicStore } from '@/stores/clinic'
import { useAuthStore } from '@/stores/auth'
import { usePatientsStore } from '@/stores/patients'
import { useProceduresStore } from '@/stores/procedures'
import { useChatStore } from '@/stores/chat'
import ContaDrawer from '@/components/financeiro/FinanceiroContaDrawer.vue'
import BaixaDrawer from '@/components/financeiro/FinanceiroBaixaDrawer.vue'
import ProcedureFormDrawer from '@/components/pages/procedimentos/ProcedureFormDrawer.vue'
import FunnelCardDrawer from '@/features/funnel/components/FunnelCardDrawer.vue'
import FunnelNewDrawer from '@/features/funnel/components/FunnelNewDrawer.vue'
import FunnelLostDrawer from '@/features/funnel/components/FunnelLostDrawer.vue'
import ChatNewConversationDrawer from '@/features/chat/components/ChatNewConversationDrawer.vue'
import ChatLinkPatientDrawer from '@/features/chat/components/ChatLinkPatientDrawer.vue'
import ChatTransferDrawer from '@/features/chat/components/ChatTransferDrawer.vue'
import ChatTagsDrawer from '@/features/chat/components/ChatTagsDrawer.vue'
import ChatQuickRepliesDrawer from '@/features/chat/components/ChatQuickRepliesDrawer.vue'
import ChatInteractiveDrawer from '@/features/chat/components/ChatInteractiveDrawer.vue'
import InviteEmployeeModal from '@/components/pages/configuracoes/modals/InviteEmployeeModal.vue'
import CreateAnamnesisModal from '@/components/pages/configuracoes/modals/CreateAnamnesisModal.vue'
import CreateConsentTermModal from '@/components/pages/configuracoes/modals/CreateConsentTermModal.vue'
import MemberAccessDrawer from '@/components/pages/configuracoes/permissions/MemberAccessDrawer.vue'
import RoleEditorDrawer from '@/components/pages/configuracoes/permissions/RoleEditorDrawer.vue'
import WorkflowCatalog from '@/components/pages/workflows/WorkflowCatalog.vue'
import FacialPlanningNameDrawer from '@/components/pages/pacientes/FacialPlanningNameDrawer.vue'
import ImportFacialPlanningDrawer from '@/components/pages/appointments/ImportFacialPlanningDrawer.vue'
import EarlyStartDialog from '@/components/pages/atendimentos/EarlyStartDialog.vue'

let pinia
let wrapper
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T12:07:00Z') })
  vi.spyOn(Math, 'random').mockReturnValue(0.123456789)
  writes.length = 0
  answers.clear()
  permissionsMock.reset()
  pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().user = { _id: 'me', name: 'Ana Souza', role: 'owner', clinic: { config: {} } }
  useClinicStore().currentClinic = { _id: 'cl1', plan: 'premium', staff: [], owner: { _id: 'me' } }
})
afterEach(() => { wrapper?.unmount(); vi.restoreAllMocks(); vi.useRealTimers() })

async function open(view, props = {}) {
  wrapper = shallowMount(view, { props, global: { plugins: [pinia], directives: { autoAnimate: {}, can: {} }, stubs: { StepDrawer: { template: '<div><slot /></div>' } } } })
  await flushPromises()
  return wrapper.vm.$.setupState
}
const pause = time => new Promise(done => setTimeout(done, time))

describe('Dinheiro', () => {
  const party = { type: 'PROFESSIONAL', userId: { _id: 'u1' }, name: 'Dra. Ana', phone: '81900000000' }
  const conta = { _id: 'c1', title: 'Aluguel', type: 'PAYABLE', amountCents: 123456, remainingAmountCents: 100000, paidAmountCents: 23456, status: 'OPEN', dueDate: '2030-01-10T15:00:00.000Z', competenceDate: '2030-01-01T15:00:00.000Z', categoryId: { _id: 'k1' }, expectedPaymentMethod: 'PIX', notes: 'Obs', party, recurrence: { active: true } }

  it('cria conta a receber', async () => {
    usePatientsStore().allPatients = [{ _id: 'p1', name: 'Paulo Alves' }]
    const state = await open(ContaDrawer, { tipo: 'RECEIVABLE' })
    state.submit()
    expect(wrapper.emitted('save')).toBeUndefined()
    expect(state.currentStep).toBe(1)
    Object.assign(state.form, { title: ' Consulta ', patientId: 'p1' })
    state.submit()
    expect(state.currentStep).toBe(2)
    Object.assign(state.form, { amount: '1.250,75', dueDate: '2027-01-10' })
    state.submit()
    expect(wrapper.emitted('save')).toMatchSnapshot()
  })

  it('cria despesa que repete, com e sem data final', async () => {
    const state = await open(ContaDrawer, { tipo: 'PAYABLE' })
    Object.assign(state.form, { title: 'Aluguel', partyName: ' Imobiliária ', categoryId: 'k1', amount: '3200.5', expectedPaymentMethod: 'BOLETO', notes: ' dia 10 ', recurrenceEnabled: true, recurrenceMonthsAhead: 24 })
    Object.assign(state.form, { dueDate: '2027-01-10', competenceDate: '2027-01-01' })
    state.submit()
    state.form.recurrenceEndDate = '2027-12-31'
    state.submit()
    expect(wrapper.emitted('save')).toMatchSnapshot()
  })

  it('edita a conta sem mudar nada, limpando campos e nas próximas', async () => {
    const state = await open(ContaDrawer, { tipo: 'PAYABLE', conta })
    state.submit()
    Object.assign(state.form, { categoryId: '', expectedPaymentMethod: '', notes: '', applyToNext: true })
    state.submit()
    expect(wrapper.emitted('save')).toMatchSnapshot()
  })

  it('cria, renomeia e exclui categoria', async () => {
    answers.set('categor', { _id: 'k9', name: 'Luz' })
    const state = await open(ContaDrawer, { tipo: 'PAYABLE' })
    state.openCategoryForm()
    state.newCategory.name = 'L'
    await state.saveCategory()
    expect(writes).toEqual([])
    state.newCategory.name = ' Luz '
    await state.saveCategory()
    state.openCategoryForm({ value: 'k1', label: 'Limpesa' })
    state.newCategory.name = 'Limpeza'
    await state.saveCategory()
    await state.deleteCategory({ value: 'k2', label: 'Outra' })
    await state.deleteCategory({ value: 'k3', label: 'Fixa', isDefault: true })
    expect(writes).toMatchSnapshot()
  })

  it('registra a baixa: valor cheio, parcial com vírgula e acima do limite', async () => {
    const state = await open(BaixaDrawer, { conta })
    state.submit()
    for (const [amount, settledAt] of [['250,5', '2026-12-20'], ['999999', '2026-12-20'], ['0', '2026-12-20'], ['10', '']]) {
      Object.assign(state.form, { amount, settledAt, method: 'DINHEIRO', notes: ' troco ' })
      state.normalizeAmountLimit({ target: { value: amount } })
      state.submit()
    }
    expect(wrapper.emitted('save')).toMatchSnapshot()
  })
})

describe('Procedimento', () => {
  const saved = { _id: 'pr1', name: 'Toxina', category: ' Injetáveis ', description: '', baseValue: 28, pricingType: 'UNIT', costType: 'UNIT', costPerUnitCents: 950, professionalCommissionType: 'PERCENT', professionalCommissionValue: 12.5 }

  it('cria com custo e comissão em reais', async () => {
    const state = await open(ProcedureFormDrawer)
    expect(state.validateStep(1)).toBe(false)
    Object.assign(state.selectedProcedure, { name: 'Limpeza', category: ' Pele ' })
    expect(state.validateStep(1)).toBe(true)
    expect(state.validateStep(2)).toBe(false)
    await state.handleSave()
    expect(writes).toEqual([])
    Object.assign(state.selectedProcedure, { baseValue: 280.9, defaultCostValue: 45.35, professionalCommissionType: 'FIXED', professionalCommissionFixedValue: 30.1 })
    await state.handleSave()
    expect(writes).toMatchSnapshot()
  })

  it.each([['com valores', []], ['sem permissão de valores', ['financeiro.valores']]])('edita %s', async (_, denied) => {
    permissionsMock.deny(denied)
    const state = await open(ProcedureFormDrawer, { procedure: saved })
    await state.handleSave()
    expect(writes).toMatchSnapshot()
  })
})

describe('Funil', () => {
  const card = { id: 'f1', name: 'Bia', phone: '81900000001', open: true, stage: 'new', openedAt: '2026-12-20T12:00:00Z', interest: 'Botox', note: '', estimateCents: 50000, valueCents: 50000, history: [], patientId: 'p1' }

  it('muda etapa, salva, marca perdido e tira do funil', async () => {
    answers.set('/cards/', { card })
    const state = await open(FunnelCardDrawer, { cardId: 'f1' })
    await state.changeStage('new')
    expect(writes).toEqual([])
    await state.changeStage('scheduled')
    Object.assign(state.form, { interest: ' ', note: ' ligar ', value: 780.55 })
    await state.save()
    await state.confirmLost()
    expect(state.lostError).toBeTruthy()
    Object.assign(state.lost, { reason: 'price', note: ' caro ' })
    await state.confirmLost()
    await state.confirmDismiss()
    expect(writes).toMatchSnapshot()
  })

  it.each([['com valores', []], ['sem valores', ['financeiro.valores']]])('coloca no funil %s', async (_, denied) => {
    permissionsMock.deny(denied)
    answers.set('/cards', { card })
    const state = await open(FunnelNewDrawer)
    await state.save()
    expect(writes).toEqual([])
    Object.assign(state, { name: ' Bia Lima ', phone: '(81) 90000-0001', interest: ' botox ', value: 99.9 })
    await state.save()
    Object.assign(state, { mode: 'patient', interest: '', value: 0 })
    await state.save()
    state.patient = { id: 'p1', name: 'Paulo' }
    await state.save()
    expect(writes).toMatchSnapshot()
  })

  it('lista quem não fechou, uma página por vez', async () => {
    answers.set('/lost', { items: [card], pagination: { page: 1, pages: 2, total: 2 } })
    const state = await open(FunnelLostDrawer)
    await state.more()
    expect(client.get.mock.calls.filter(([url]) => url.includes('/lost'))).toMatchSnapshot()
  })
})

describe('Chat', () => {
  const conversation = { id: 'cv1', contact: { id: 'ct1', name: 'Bia' }, assignedTo: { id: 'u1' } }
  beforeEach(() => { answers.set('/conversations', { id: 'cv1', contact: { id: 'ct1' }, lastMessageAt: null }); answers.set('/quick-replies', []) })

  it('abre conversa por celular e por paciente', async () => {
    const state = await open(ChatNewConversationDrawer)
    const chat = useChatStore()
    const sent = []
    chat.startConversation = async payload => { sent.push(JSON.parse(JSON.stringify(payload))); return { id: 'cv1' } }
    chat.sendText = (...args) => sent.push(args)
    expect(state.beforeNext(1)).toBe(false)
    state.patient = { id: 'p1', phone: '' }
    expect(state.beforeNext(1)).toBe(false)
    state.patient = { id: 'p1', phone: '81900000001' }
    expect(state.beforeNext(1)).toBe(true)
    await state.finish()
    state.mode = 'phone'
    state.phone = '8190'
    expect(state.beforeNext(1)).toBe(false)
    Object.assign(state, { phone: '(81) 90000-0001', name: ' Bia ', message: ' Olá ' })
    expect(state.beforeNext(1)).toBe(true)
    await state.finish()
    expect(sent).toMatchSnapshot()
  })

  it('vincula paciente e transfere', async () => {
    let state = await open(ChatLinkPatientDrawer, { contact: conversation.contact })
    await state.finish()
    expect(writes).toEqual([])
    state.patient = { id: 'p1', name: 'Paulo' }
    await state.finish()
    wrapper.unmount()
    answers.set('/employees', { activeEmployees: [{ _id: 'u1', name: 'Ana' }, { _id: 'u2', name: 'Bruno', role: 'medico' }] })
    state = await open(ChatTransferDrawer, { conversation })
    const before = writes.length
    await state.finish()
    expect(writes).toHaveLength(before)
    state.selected = 'u2'
    await state.finish()
    expect(writes).toMatchSnapshot()
  })

  it('cria, edita e apaga tag', async () => {
    answers.set('/tags', [{ id: 't1', name: 'Lead', colorKey: 'blue' }])
    const state = await open(ChatTagsDrawer)
    state.edit(null)
    await state.save()
    state.form.name = 'lead'
    await state.save()
    expect(writes).toEqual([])
    Object.assign(state.form, { name: ' Retorno ', colorKey: 'green' })
    await state.save()
    state.edit({ id: 't1', name: 'Lead', colorKey: 'blue' })
    state.form.name = 'Interessado'
    await state.save()
    state.toDelete = { id: 't1', name: 'Lead' }
    await state.confirmDelete()
    expect(writes).toMatchSnapshot()
  })

  it('cria, edita e apaga resposta rápida', async () => {
    answers.set('/quick-replies', [{ id: 'r1', shortcut: 'endereco', title: 'Endereço', text: 'Rua A' }])
    const state = await open(ChatQuickRepliesDrawer)
    state.edit(null)
    await state.save()
    expect(writes).toEqual([])
    state.normalizeShortcut('/Horário de Hoje!')
    Object.assign(state.form, { title: ' Horário ', text: ' Das 8 às 18 ' })
    await state.save()
    state.edit({ id: 'r1', shortcut: 'endereco', title: 'Endereço', text: 'Rua B' })
    await state.save()
    state.toDelete = { id: 'r1' }
    await state.confirmDelete()
    expect(writes).toMatchSnapshot()
  })

  it('monta botões, lista e consulta', async () => {
    answers.set('/conversations/cv1/appointments', [{ id: 'a1', startTime: '2026-12-30T17:00:00Z' }])
    const sent = []
    const send = async change => {
      const state = await open(ChatInteractiveDrawer, { conversation })
      useChatStore().sendInteractiveWithImage = async (...args) => { sent.push(JSON.parse(JSON.stringify(args))); return { ok: true } }
      change(state)
      await state.finish()
      wrapper.unmount()
      return state.error
    }
    expect(await send(() => {})).toBeTruthy()
    expect(sent).toEqual([])
    await send(state => { state.form.options[0].action.text = 'Rua A'; state.form.options[1].action.text = 'Das 8 às 18' })
    await send(state => state.choosePreset('appointment'))
    await send(state => { state.choosePreset('rating'); state.removeOption(4); state.addOption(); Object.assign(state.form.options[4], { label: 'Outro', description: 'Conte mais' }) })
    await send(state => { state.choosePreset('link'); state.form.options[0].url = 'https://exemplo.test'; state.addOption(); state.setOptionKind(state.form.options[1], 'call'); Object.assign(state.form.options[1], { label: 'Ligar', phone: '+5581900000001' }) })
    expect(sent).toMatchSnapshot()
  })
})

describe('Configurações', () => {
  const role = (extra = {}) => ({ _id: 'c1', key: 'c1', name: 'Recepção', description: 'Balcão', baseRole: 'recepcionista', systemKey: 'recepcionista', isSystem: true, isProtected: false, revision: 4, memberCount: 1, permissions: [{ key: 'agenda.view', scope: 'all' }], ...extra })

  it.each([['com cargos da clínica', [{ ...{ _id: 'g1', name: 'Gerência', baseRole: 'gerente' } }]], ['sem a lista de cargos', []]])('convida %s', async (_, roles) => {
    answers.set('/roles', roles)
    const state = await open(InviteEmployeeModal)
    await state.handleInvite()
    state.email = 'errado'
    await state.handleInvite()
    expect(writes).toEqual([])
    state.email = 'bia@exemplo.test'
    await state.handleInvite()
    expect(writes).toMatchSnapshot()
  })

  it('cria modelo de anamnese com opções e condição', async () => {
    const state = await open(CreateAnamnesisModal)
    await state.handleSubmit()
    expect(writes).toEqual([])
    state.templateName = 'Facial'
    Object.assign(state.questions[0], { title: 'Tem alergia?', questionType: 'yes_no' })
    state.addConditionalQuestionGroup(0)
    await state.handleSubmit()
    expect(writes).toEqual([])
    const [sub] = state.questions[0].conditionalQuestions[0].questions
    Object.assign(sub, { title: 'A quê?', questionType: 'multiple_choice' })
    state.addSubQuestionOption(0, 0, 0)
    sub.options[0] = 'Látex'
    state.addNewQuestion()
    Object.assign(state.questions[1], { title: 'Pele', questionType: 'single_choice' })
    state.addOption(1); state.addOption(1)
    state.questions[1].options[0] = 'Seca'
    state.removeOption(1, 1)
    state.addNewQuestion()
    state.removeQuestion(2)
    await state.handleSubmit()
    expect(writes).toMatchSnapshot()
  })

  it('edita e duplica modelo de anamnese', async () => {
    const template = { _id: 't1', name: 'Facial', questions: [{ _id: 'x1', qId: 'q1', title: 'Fuma?', questionType: 'yes_no', conditionalQuestions: [{ showWhenAnswerIs: true, questions: [{ _id: 'x2', qId: 'q2', title: 'Quanto?', questionType: 'text' }] }] }] }
    answers.set('anamnesis-templates', { template, ...template })
    let state = await open(CreateAnamnesisModal, { templateIdToEdit: 't1' })
    await state.handleSubmit()
    wrapper.unmount()
    state = await open(CreateAnamnesisModal, { templateToDuplicate: template })
    await state.handleSubmit()
    expect(writes).toMatchSnapshot()
  })

  it('cria e edita modelo de termo com variáveis', async () => {
    const template = { _id: 'm1', name: 'Toxina', content: '<p>Eu, {paciente}, <strong>autorizo</strong>.</p>', procedures: ['pr1'] }
    answers.set('templates', { template, ...template })
    let state = await open(CreateConsentTermModal)
    await pause(400)
    await state.handleSubmit()
    expect(writes).toEqual([])
    state.templateName = ' Novo '
    state.linkedProcedures = ['pr2']
    await state.handleSubmit()
    wrapper.unmount()
    state = await open(CreateConsentTermModal, { templateIdToEdit: 'm1' })
    await pause(400)
    await state.handleSubmit()
    expect(writes).toMatchSnapshot()
  })

  it('salva o acesso do membro', async () => {
    const member = { _id: 'u2', name: 'Bruno Lima', email: 'b@exemplo.test', baseRole: 'recepcionista', role: { id: 'c1', key: 'c1', name: 'Recepção' }, overrides: { grant: [{ key: 'estoque.view', scope: 'all' }], deny: ['agenda.view'] }, unitIds: ['un1'], effective: {}, canManage: true }
    answers.set('/units', { units: [{ _id: 'un1', name: 'Centro' }, { _id: 'un2', name: 'Sul' }] })
    const state = await open(MemberAccessDrawer, { member, roles: [role()] })
    state.setMode('agenda.view', 'role')
    state.setMode('pacientes.view', 'grant')
    state.setMode('funil.view', 'deny')
    state.unitIds = ['un2']
    await state.save()
    expect(writes).toMatchSnapshot()
  })

  it('cria e edita cargo', async () => {
    let state = await open(RoleEditorDrawer, { role: null, roles: [role()] })
    await state.save()
    expect(writes).toEqual([])
    Object.assign(state.form, { name: ' Apoio ', description: ' Ajuda ' })
    state.applyPreset('c1')
    state.toggleModule('estoque', true)
    state.setScope('agenda.view', 'unit')
    await state.save()
    wrapper.unmount()
    state = await open(RoleEditorDrawer, { role: role(), roles: [] })
    state.toggle('pacientes.view', true)
    state.setDoctor(true)
    await state.save()
    expect(writes).toMatchSnapshot()
  })
})

describe('Automações e planejamento', () => {
  it('usa um modelo pronto', async () => {
    answers.set('/workflows', { _id: 'w1', templates: [{ id: 'retorno', name: 'Retorno', description: '', category: 'Agenda', preview: [] }] })
    const state = await open(WorkflowCatalog)
    state.choose(state.workflowCatalog[0])
    await state.create()
    expect(writes).toEqual([])
    state.templateId = 'm1'
    await state.create()
    expect(writes).toMatchSnapshot()
  })

  it('dá nome, importa planejamento e confirma atendimento de outro dia', async () => {
    let state = await open(FacialPlanningNameDrawer)
    state.confirm()
    state.title = '  '
    state.confirm()
    state.title = ' Testa '
    state.confirm()
    expect(wrapper.emitted('confirm')).toMatchSnapshot()
    wrapper.unmount()
    answers.set('/importable', { plannings: [{ _id: 'fp1', title: 'Testa', points: [] }], pagination: { pages: 1 } })
    state = await open(ImportFacialPlanningDrawer, { patientId: 'p1', appointmentId: 'a1' })
    await state.importPlanning()
    expect(writes).toEqual([])
    state.selectedId = 'fp1'
    await state.importPlanning()
    expect(writes).toMatchSnapshot()
    wrapper.unmount()
    const early = { appointment: { value: { patient: { name: 'Paulo' }, startTime: '2026-12-30T17:00:00Z' } }, answer: vi.fn() }
    await open(EarlyStartDialog, { early })
    const dialog = wrapper.findComponent({ name: 'AppConfirmDialog' })
    dialog.vm.$emit('confirm')
    dialog.vm.$emit('update:modelValue', false)
    await nextTick()
    expect(early.answer.mock.calls).toEqual([[true], [false]])
  })
})

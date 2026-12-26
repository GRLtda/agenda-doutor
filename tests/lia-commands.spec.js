import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import { routerKey } from 'vue-router'
import LiaChatDrawer from '@/components/lia/LiaChatDrawer.vue'
import LiaAnalyticsCard from '@/components/lia/LiaAnalyticsCard.vue'
import { safeProductNavigation } from '@/components/lia/liaNavigation'

const mocks = vi.hoisted(() => ({ store: null, download: vi.fn(), mobile: false }))
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { _id: 'u', name: 'Pessoa Exemplo' } }) }))
vi.mock('@/stores/lia', () => ({ useLiaStore: () => mocks.store }))
vi.mock('@/composables/useLiaPageContext', () => ({ useLiaPageContext: () => ref(null) }))
vi.mock('@/api/lia', () => ({ downloadLiaReport: mocks.download, submitLiaFeedback: vi.fn(), transcribeLiaAudio: vi.fn() }))

const patients = { id: 'patients', label: 'Abrir Pacientes', to: '/pacientes' }
const reply = metadata => ({ id: 'r', role: 'assistant', content: 'Abrindo Pacientes.', metadata })
let wrapper, push, clicked
beforeEach(() => {
  mocks.mobile = false
  vi.stubGlobal('matchMedia', query => ({ matches: mocks.mobile, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  push = vi.fn().mockResolvedValue(); clicked = []
  URL.createObjectURL = vi.fn(() => 'blob:relatorio'); URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { clicked.push(this.download) })
  mocks.download.mockReset().mockResolvedValue({ data: new Blob(['x']) })
  mocks.store = reactive({ isAvailable: true, isLoading: false, isSending: false, error: null, messages: [], conversations: [], activeConversationId: 'c1', backgroundNotice: null,
    initialize: vi.fn().mockResolvedValue(), sendMessage: vi.fn(), retryMessage: vi.fn(), loadReportPage: vi.fn() })
})
afterEach(() => { wrapper?.unmount(); document.body.innerHTML = ''; vi.unstubAllGlobals(); vi.restoreAllMocks() })
async function open(props = { open: true }) {
  wrapper = mount(LiaChatDrawer, { props, attachTo: document.body, global: { provide: { [routerKey]: { push } }, stubs: { Teleport: true, LiaAvatar: true } } })
  await flushPromises()
}
async function say(message) {
  mocks.store.sendMessage.mockResolvedValue(message)
  await wrapper.get('textarea').setValue('vá para pacientes'); await wrapper.get('textarea').trigger('keydown', { key: 'Enter' }); await flushPromises()
}

it('ordem abre a tela uma vez e mantém a Lia aberta no computador', async () => {
  await open(); await say(reply({ navigation: [patients], autoNavigate: { id: 'patients', mode: 'open' } }))
  expect(push).toHaveBeenCalledTimes(1); expect(push).toHaveBeenCalledWith('/pacientes')
  expect(wrapper.emitted('close')).toBeUndefined()
})
it('no celular fecha a Lia; no guia deixa o aviso de que os passos estão na conversa', async () => {
  mocks.mobile = true
  await open(); await say(reply({ navigation: [patients], autoNavigate: { id: 'patients', mode: 'guide' } }))
  expect(push).toHaveBeenCalledWith('/pacientes'); expect(wrapper.emitted('close')).toHaveLength(1)
  expect(mocks.store.backgroundNotice).toBe('answer')
})
it('histórico, resposta comum e destino forjado não abrem tela', async () => {
  mocks.store.messages = [reply({ navigation: [patients], autoNavigate: { id: 'patients', mode: 'open' }, exports: [{ reportId: 'old', format: 'pdf', title: 'Antigo' }] })]
  await open()
  expect(push).not.toHaveBeenCalled(); expect(mocks.download).not.toHaveBeenCalled()
  await say(reply({ navigation: [patients] }))
  await say(reply({ navigation: [{ id: 'evil', label: 'Abrir', to: 'https://evil.invalid' }], autoNavigate: { id: 'evil', mode: 'open' } }))
  expect(push).not.toHaveBeenCalled()
})
it('fechar a Lia antes da resposta cancela a navegação', async () => {
  await open()
  let finish
  mocks.store.sendMessage.mockReturnValue(new Promise(resolve => { finish = resolve }))
  await wrapper.get('textarea').setValue('vá para pacientes'); await wrapper.get('textarea').trigger('keydown', { key: 'Enter' })
  await wrapper.setProps({ open: false })
  finish(reply({ navigation: [patients], autoNavigate: { id: 'patients', mode: 'open' } })); await flushPromises()
  expect(push).not.toHaveBeenCalled()
})
it('pedido de arquivo baixa sozinho quando há um; com vários o usuário escolhe', async () => {
  await open(); await say(reply({ exports: [{ reportId: 'one', format: 'xlsx', title: 'Relatório da clínica' }] }))
  expect(mocks.download).toHaveBeenCalledWith('c1', 'one', 'xlsx'); expect(clicked).toEqual(['Relatório da clínica.xlsx'])
  await say(reply({ exports: [{ reportId: 'a', format: 'pdf', title: 'A' }, { reportId: 'b', format: 'pdf', title: 'B' }] }))
  expect(mocks.download).toHaveBeenCalledTimes(1)
})
it('aceita ficha de paciente, funil e visão geral, e recusa caminho parecido', () => {
  const to = path => safeProductNavigation([{ id: 'x', label: 'Abrir', to: path }]).length
  expect(['/', '/marketing/funil', '/marketing/chat', `/pacientes/${'a'.repeat(24)}`].map(to)).toEqual([1, 1, 1, 1])
  expect([`/pacientes/${'a'.repeat(24)}/x`, '/pacientes/abc', `/pacientes/${'a'.repeat(24)}?tab=1`].map(to)).toEqual([0, 0, 0])
})
it('cartão do relatório completo mostra os números, baixa e explica a recusa do servidor', async () => {
  const card = { type: 'clinic_report', title: 'Relatório da clínica', exportId: 'full', period: { label: 'all_time' }, sections: [
    { key: 'financeiro', title: 'Recebimentos', metrics: [{ label: 'Recebido', value: 123456, type: 'currency_cents', previous: 0 }] },
    { key: 'atendimentos', title: 'Atendimentos', metrics: [{ label: 'Taxa de faltas', value: 7.7, type: 'percent' }, { label: 'Total', value: null, type: 'number' }] }] }
  wrapper = mount(LiaAnalyticsCard, { props: { card, conversationId: 'c1' }, attachTo: document.body })
  expect(wrapper.text()).toMatch(/R\$\s1\.234,56/); expect(wrapper.text()).toContain('7,7%'); expect(wrapper.text()).toContain('—')
  // O jsdom não implementa Blob.text().
  const body = Object.assign(new Blob(['{}']), { text: async () => JSON.stringify({ message: 'Seu acesso não permite.' }) })
  mocks.download.mockRejectedValue({ response: { status: 403, data: body } })
  await wrapper.findAll('.report-files button')[1].trigger('click'); await flushPromises()
  await vi.waitFor(() => expect(wrapper.get('.report-files [role="alert"]').text()).toBe('Seu acesso não permite.'))
  expect(clicked).toEqual([])
})

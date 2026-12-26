import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
import PatientConsentTermsTab from '@/components/pages/pacientes/PatientConsentTermsTab.vue'
import ViewConsentTermModal from '@/components/pages/pacientes/modals/ViewConsentTermModal.vue'

const mocks = vi.hoisted(() => ({ store: null }))
const renew = vi.hoisted(() => vi.fn())
vi.mock('@/api/consent-terms', async original => ({ ...(await original()), renewConsentTermLink: renew }))
vi.mock('@/stores/crm', () => ({ useCrmStore: () => ({ status: 'connected', getInitialStatus: vi.fn() }) }))
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('@/stores/consent-terms', () => ({ useConsentTermsStore: () => mocks.store }))
vi.mock('@/lib/toast', () => ({ useToast: () => ({ info: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() }) }))

let resolveFetch
beforeEach(() => {
  mocks.store = reactive({
    isLoading: false,
    patientTerms: [{ _id: 't1', status: 'Pendente', createdAt: '2026-11-11', template: { name: 'Termo A' } }],
    fetchTermsForPatient: vi.fn(() => {
      mocks.store.isLoading = true
      return new Promise((resolve) => {
        resolveFetch = (value) => { mocks.store.isLoading = false; resolve(value) }
      })
    }),
    fetchTermById: vi.fn(() => new Promise((resolve) => { resolveFetch = resolve })),
  })
})

const day = days => new Date(Date.now() + days * 86400000).toISOString()
const answers = { AssignConsentTermModal: true, ViewConsentTermModal: true }
const button = (wrapper, text) => wrapper.findAll('button').find(item => item.text().includes(text))
async function openTab() {
  const wrapper = mount(PatientConsentTermsTab, { props: { patientId: 'p1', patientName: 'Ana Souza' }, global: { stubs: answers } })
  await flushPromises()
  resolveFetch({ success: true })
  await flushPromises()
  return wrapper
}

describe('termos do paciente', () => {
  it('recarrega sem tirar a lista da tela e ignora cliques repetidos', async () => {
    const wrapper = await openTab()
    mocks.store.fetchTermsForPatient.mockClear()
    const reload = wrapper.find('button[aria-label="Ver se já assinou"]')
    await reload.trigger('click')
    expect(mocks.store.fetchTermsForPatient).toHaveBeenCalledWith('p1', { keepList: true })
    expect(wrapper.text()).toContain('Termo A')
    expect(reload.element.disabled).toBe(true)
    await reload.trigger('click')
    expect(mocks.store.fetchTermsForPatient).toHaveBeenCalledTimes(1)
    resolveFetch({ success: true })
    await flushPromises()
    expect(reload.element.disabled).toBe(false)
  })

  it('pergunta antes de enviar de novo e pede o envio pelo WhatsApp', async () => {
    mocks.store.patientTerms = [{ _id: 't1', status: 'Pendente', patientAccessToken: 'velho', patientAccessTokenExpires: day(-2), template: { name: 'Termo A' } }]
    const wrapper = await openTab()
    expect(wrapper.text()).toContain('Expirado')
    await button(wrapper, 'Enviar de novo').trigger('click')
    await flushPromises()
    expect(renew).not.toHaveBeenCalled()
    const [question] = wrapper.emitted('ask')[0]
    expect(question.description).toContain('Ana')
    const sending = question.run()
    await flushPromises()
    resolveFetch({ success: true })
    await sending
    expect(renew).toHaveBeenCalledWith('p1', 't1', { channel: 'whatsapp' })
  })

  it('assinado mostra a assinatura e as provas, sem link nem reenvio', async () => {
    mocks.store.patientTerms = [{ _id: 't1', status: 'Assinado', renderedContent: '<p>Eu aceito.</p><script>alert(1)</script>{assinatura}', template: { name: 'Termo A' },
      signature: { imageData: 'data:image/png;base64,aa', signedAt: '2026-12-20T13:00:00Z', ipAddress: '10.0.0.1', userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari/537', acceptedTerms: true } }]
    const wrapper = await openTab()
    expect(wrapper.find('img').attributes('src')).toContain('data:image/png')
    for (const text of ['Eu aceito.', 'Chrome no Android', '10.0.0.1', 'Leu e aceitou']) expect(wrapper.text()).toContain(text)
    expect(wrapper.html()).not.toMatch(/alert\(1\)|\{assinatura\}/)
    expect(button(wrapper, 'Enviar de novo')).toBeUndefined()
    expect(button(wrapper, 'Copiar link')).toBeUndefined()
  })

  it('falha ao carregar não parece lista vazia', async () => {
    const wrapper = mount(PatientConsentTermsTab, { props: { patientId: 'p1' }, global: { stubs: answers } })
    await flushPromises()
    resolveFetch({ success: false })
    await flushPromises()
    expect(wrapper.text()).toContain('Os termos não carregaram')
    expect(button(wrapper, 'Tentar de novo')).toBeDefined()
  })
})

describe('ver termo', () => {
  it('mostra skeleton (sem texto "Carregando") até o termo chegar', async () => {
    const wrapper = mount(ViewConsentTermModal, {
      props: { patientId: 'p1', termId: 't1' },
      global: { stubs: { SideDrawer: { template: '<div><slot name="header" /><slot /></div>' } } },
    })
    await flushPromises()
    expect(wrapper.find('[aria-label="Carregando termo"]').exists()).toBe(true)
    expect(wrapper.text()).not.toMatch(/Carregando/)

    resolveFetch({ status: 'Pendente', template: { name: 'Termo A' }, renderedContent: '<p>Texto do termo</p>' })
    await flushPromises()
    expect(wrapper.find('[aria-label="Carregando termo"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Texto do termo')
    expect(wrapper.text()).toContain('Termo A')
  })
})

// Lista de termos da clínica (/termos). Documentação: docs/termos-e-anamneses.md#listagens
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import ConsentTermsListView from '@/views/pages/termos/ConsentTermsListView.vue'
import AssignAnamnesisModal from '@/components/pages/pacientes/modals/AssignAnamnesisModal.vue'
import { usePermissionsStore } from '@/stores/permissions'
import { useAnamnesisStore } from '@/stores/anamnesis'
import { useCrmStore } from '@/stores/crm'
import { grantAllPermissions } from './helpers/grantAllPermissions'

const api = vi.hoisted(() => ({ getAllConsentTerms: vi.fn(), getConsentTermById: vi.fn(), renewConsentTermLink: vi.fn(), sendConsentTermPdf: vi.fn(), downloadConsentTermPdf: vi.fn() }))
const patients = vi.hoisted(() => ({ searchPatients: vi.fn() }))
const toast = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() }))
const route = vi.hoisted(() => ({ query: {} }))
vi.mock('@/api/consent-terms', async original => ({ ...await original(), ...api }))
vi.mock('@/api/patients', async original => ({ ...await original(), ...patients }))
vi.mock('@/lib/toast', () => ({ useToast: () => toast }))
vi.mock('@/services/firebase', () => ({ default: {}, auth: {} }))
vi.mock('vue-router', async original => ({ ...await original(), useRoute: () => route }))

const from = days => new Date(Date.now() + days * 86400000).toISOString()
const row = (_id, patientName, status, extra = {}) => ({ _id, patientId: `p-${_id}`, patientName, patientPhone: '81900001000', templateName: 'Uso de imagem', status, assignedDate: from(0), expirationDate: from(20), termLink: `exemplo.test/termo/${_id}`, whatsappNotified: true, ...extra })
let rows
const detail = {
  t1: { status: 'Assinado', renderedContent: '<p>Eu aceito.</p>', signature: { imageData: 'data:image/png;base64,aa', signedAt: '2026-12-20T13:00:00Z', ipAddress: '10.0.0.1', acceptedTerms: true } },
  t2: { status: 'Pendente', renderedContent: '<p>Falta assinar.</p>', patientAccessTokenExpires: from(20) },
  t3: { status: 'Pendente', renderedContent: '<p>Venceu.</p>', patientAccessTokenExpires: from(-4) },
}

const wrappers = []
async function open({ permissions, connected = true } = {}) {
  const pinia = grantAllPermissions(createPinia())
  if (permissions) usePermissionsStore().applyFromServer({ permissionsVersion: 'x', permissions, permissionScopes: {}, isOwner: false })
  const crm = useCrmStore()
  crm.status = connected ? 'connected' : 'disconnected'
  crm.getInitialStatus = vi.fn()
  const wrapper = mount(ConsentTermsListView, { attachTo: document.body, global: { plugins: [pinia], stubs: { AssignConsentTermModal: { name: 'AssignConsentTermModal', props: ['patientId'], emits: ['applied', 'close'], template: '<div class="assign" />' }, RouterLink: { props: ['to'], template: '<a><slot /></a>' } } } })
  wrappers.push(wrapper)
  await flushPromises()
  return wrapper
}
const button = (wrapper, text) => wrapper.findAll('button').find(item => item.text().includes(text))
const onBody = text => [...document.body.querySelectorAll('button')].find(item => item.textContent.includes(text))
const people = wrapper => wrapper.findAll('.split-row strong').map(item => item.text())
async function click(element) { await (element.trigger ? element.trigger('click') : element.click()); await flushPromises() }

beforeEach(() => {
  vi.clearAllMocks()
  route.query = {}
  rows = [row('t1', 'Alice Monteiro', 'Assinado', { signedDate: from(0) }), row('t2', 'Caio Fernandes', 'Pendente'), row('t3', 'Elisa Brandão', 'Expirado', { expirationDate: from(-4) })]
  api.getAllConsentTerms.mockImplementation(async (page, limit, status) => {
    const found = rows.filter(item => status === 'Todos' || (status === 'Ativos' ? item.status !== 'Expirado' : item.status === status))
    return { data: { data: found, total: found.length } }
  })
  api.getConsentTermById.mockImplementation(async (patientId, id) => ({ data: { _id: id, ...detail[id] } }))
  api.renewConsentTermLink.mockResolvedValue({ data: { expiresAt: from(30), signLink: 'https://exemplo.test/termo/novo' } })
  api.sendConsentTermPdf.mockResolvedValue({ data: {} })
})
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()); vi.unstubAllGlobals() })

describe('Termos da clínica', () => {
  it('mostra os números e abre o primeiro com texto, assinatura e PDF', async () => {
    const wrapper = await open()
    expect(wrapper.get('h1').text()).toBe('Termos')
    expect(wrapper.findAll('.overview button strong').map(item => item.text())).toEqual(['1', '1', '1'])
    expect(people(wrapper)).toEqual(['Alice Monteiro', 'Caio Fernandes', 'Elisa Brandão'])
    expect(api.getConsentTermById).toHaveBeenCalledWith('p-t1', 't1')
    for (const part of ['Todos os termos', 'Eu aceito.', '10.0.0.1', 'PDF', 'Enviar ao paciente', 'Esconder expirados']) expect(wrapper.text()).toContain(part)
    expect(wrapper.find('figure img').exists()).toBe(true)
    expect(button(wrapper, 'Copiar link')).toBeUndefined()
  })

  it('abre já filtrada pelo endereço', async () => {
    route.query = { status: 'Pendente' }
    expect(people(await open())).toEqual(['Caio Fernandes'])
  })

  it('manda o assinado só depois de perguntar; sem WhatsApp, avisa', async () => {
    const wrapper = await open()
    await click(button(wrapper, 'Enviar ao paciente'))
    expect(document.body.textContent).toContain('Alice recebe o PDF pelo WhatsApp.')
    expect(api.sendConsentTermPdf).not.toHaveBeenCalled()
    await click(onBody('Sim'))
    expect(api.sendConsentTermPdf).toHaveBeenCalledWith('p-t1', 't1')
    wrappers.splice(0).forEach(item => item.unmount())
    const offline = await open({ connected: false })
    await click(button(offline, 'Enviar ao paciente'))
    expect(toast.warning).toHaveBeenCalled()
    expect(api.sendConsentTermPdf).toHaveBeenCalledTimes(1)
  })

  it('envia de novo depois de perguntar e passa a copiar o link novo', async () => {
    const writeText = vi.fn().mockResolvedValue()
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const wrapper = await open()
    await click(button(wrapper, 'Caio'))
    await click(button(wrapper, 'Copiar link'))
    expect(writeText).toHaveBeenLastCalledWith('https://exemplo.test/termo/t2')
    await click(button(wrapper, 'Enviar de novo'))
    expect(api.renewConsentTermLink).not.toHaveBeenCalled()
    await click(onBody('Sim'))
    expect(api.renewConsentTermLink).toHaveBeenCalledWith('p-t2', 't2', { channel: 'whatsapp' })
    expect(api.getConsentTermById).toHaveBeenCalledTimes(3)
    await click(button(wrapper, 'Copiar link'))
    expect(writeText).toHaveBeenLastCalledWith('https://exemplo.test/termo/novo')
  })

  it('sem WhatsApp conectado, enviar de novo só gera o link', async () => {
    route.query = { status: 'Expirado' }
    const wrapper = await open({ connected: false })
    expect(button(wrapper, 'Copiar link')).toBeUndefined()
    await click(button(wrapper, 'Enviar de novo'))
    expect(document.body.textContent).toContain('A mensagem não sai sozinha agora')
    await click(onBody('Sim'))
    expect(api.renewConsentTermLink).toHaveBeenCalledWith('p-t3', 't3', {})
  })

  it('quem só vê copia o link e baixa o PDF, sem aplicar nem enviar', async () => {
    const wrapper = await open({ permissions: ['termos.view'] })
    expect(button(wrapper, 'PDF')).toBeDefined()
    for (const text of ['Aplicar', 'Enviar ao paciente', 'Ver ficha']) expect(wrapper.text()).not.toContain(text)
    await click(button(wrapper, 'Caio'))
    expect(button(wrapper, 'Copiar link')).toBeDefined()
    expect(button(wrapper, 'Enviar de novo')).toBeUndefined()
  })

  it('Aplicar abre o painel do paciente e, ao fechar, mostra quem já assinou', async () => {
    patients.searchPatients.mockResolvedValue({ data: { data: [{ _id: 'p9', name: 'Tatiane Borges', phone: '81900002000' }] } })
    const wrapper = await open()
    await click(button(wrapper, 'Aplicar'))
    await click(onBody('Tatiane Borges'))
    const modal = wrapper.getComponent({ name: 'AssignConsentTermModal' })
    expect(modal.props('patientId')).toBe('p9')
    rows = [row('t2', 'Tatiane Borges', 'Pendente'), ...rows.slice(0, 1)]
    modal.vm.$emit('applied', { _id: 't2' })
    await flushPromises()
    expect(people(wrapper)[0]).toBe('Tatiane Borges')
    rows = [{ ...rows[0], status: 'Assinado', signedDate: from(0) }, rows[1]]
    modal.vm.$emit('close')
    await flushPromises()
    expect(wrapper.findComponent({ name: 'AssignConsentTermModal' }).exists()).toBe(false)
    expect(wrapper.get('.split-row').text()).toContain('Assinado')
  })

  it('se o termo falha, o erro fica no lugar dele; vazia convida', async () => {
    api.getConsentTermById.mockRejectedValueOnce(new Error('rede'))
    const failed = await open()
    expect(failed.get('.detail [role="alert"]').text()).toContain('O termo não carregou')
    await click(button(failed, 'Tentar de novo'))
    expect(failed.text()).toContain('Eu aceito.')
    rows = []
    expect((await open()).text()).toContain('Nenhum termo enviado')
  })
})

describe('Termos: paciente excluído e avisos', () => {
  const ACTIONS = ['PDF', 'Copiar link', 'Enviar de novo', 'Enviar ao paciente', 'Tentar de novo']
  it.each(['Assinado', 'Pendente', 'Expirado'])('%s de paciente excluído só mostra a frase', async status => {
    rows = [row('t9', 'Paciente excluído', status, { patientId: '', patientPhone: '' })]
    const wrapper = await open()
    expect(people(wrapper)).toEqual(['Paciente excluído'])
    expect(wrapper.text()).toContain('Este paciente foi excluído. O termo dele não abre mais por aqui.')
    expect(wrapper.text()).not.toContain('Ver ficha')
    for (const text of ACTIONS) expect(button(wrapper, text)).toBeUndefined()
    expect(api.getConsentTermById).not.toHaveBeenCalled()
  })

  it('404 ao abrir usa a mesma frase, sem tentar de novo', async () => {
    api.getConsentTermById.mockRejectedValue({ response: { status: 404, data: { error: { message: 'Não achou' } } } })
    const wrapper = await open()
    expect(wrapper.text()).toContain('Este paciente foi excluído.')
    expect(wrapper.text()).not.toContain('Ver ficha')
    for (const text of ACTIONS) expect(button(wrapper, text)).toBeUndefined()
  })

  it('o WhatsApp só aparece enquanto espera; com falha, só na faixa', async () => {
    rows = rows.map(item => ({ ...item, whatsappNotified: false }))
    const wrapper = await open()
    expect(wrapper.get('.detail').text()).not.toContain('pelo WhatsApp')
    await click(button(wrapper, 'Caio'))
    expect(wrapper.get('.detail').text()).toContain('não foi pelo WhatsApp')
    api.getConsentTermById.mockResolvedValue({ data: { ...detail.t2, notificationError: 'A mensagem não chegou.' } })
    const failed = await open()
    await click(button(failed, 'Caio'))
    expect(failed.get('.detail').text()).toContain('A mensagem não chegou.')
    expect(failed.get('.detail').text()).not.toContain('não foi pelo WhatsApp')
  })

  it('a linha diz o dia da assinatura e a lupa diz o que busca', async () => {
    rows = [row('t1', 'Alice Monteiro', 'Assinado', { signedDate: new Date(new Date().getFullYear(), 0, 5, 12).toISOString() })]
    const wrapper = await open()
    expect(wrapper.get('.split-row').text()).toContain('Assinado em 05/01 · Uso de imagem')
    expect(wrapper.get('.opener').attributes('aria-label')).toBe('Buscar paciente ou termo')
  })
})

describe('Aplicar anamnese', () => {
  it('diz para quem é só quando recebe o nome', () => {
    const subtitle = props => {
      const pinia = grantAllPermissions(createPinia())
      useAnamnesisStore().fetchTemplates = vi.fn()
      useCrmStore().getInitialStatus = vi.fn()
      const StepDrawer = { name: 'StepDrawer', props: ['subtitle'], template: '<div />' }
      const wrapper = mount(AssignAnamnesisModal, { props: { patientId: 'p1', ...props }, global: { plugins: [pinia], stubs: { StepDrawer } } })
      wrappers.push(wrapper)
      return wrapper.getComponent({ name: 'StepDrawer' }).props('subtitle')
    }
    expect(subtitle({ patientName: 'Alice Monteiro' })).toBe('Para Alice Monteiro. Escolha o modelo e como avisar.')
    expect(subtitle({})).toBe('Selecione o modelo e escolha como o paciente será avisado.')
  })
})

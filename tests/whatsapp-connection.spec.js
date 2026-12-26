import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
import { permissionsMock } from './helpers/permissions-mock.js'
import Connection from '@/views/pages/marketing/pages/ConnectionTab.vue'
const mocks = vi.hoisted(() => ({ store: null }))
const { listMessageLogs } = vi.hoisted(() => ({ listMessageLogs: vi.fn() }))
vi.mock('@/api/crm', () => ({ listMessageLogs }))
vi.mock('vue-router', async original => ({ ...await original(), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/stores/crm', () => ({ useCrmStore: () => mocks.store }))
let wrapper
beforeEach(() => {
  listMessageLogs.mockResolvedValue({ data: { logs: [], total: 0 } })
  mocks.store = reactive({
    status: 'disconnected',
    connections: [],
    qrCode: null,
    isLoading: false,
    isLoadingQrImage: false,
    connectionError: null,
    pairingCode: null,
    pairingExpiresAt: null,
    getInitialStatus: vi.fn().mockResolvedValue(),
    stopPolling: vi.fn(),
    watchStatus: vi.fn(),
    unwatchStatus: vi.fn(),
    initiateOrResetConnection: vi.fn(),
    logoutConnection: vi.fn(),
    requestPairingCode: vi.fn().mockResolvedValue('ABCD1234'),
    formatPairingCode: () => 'ABCD-1234',
    clearPairing: vi.fn(),
  })
})
afterEach(() => { wrapper?.unmount(); permissionsMock.reset() })
it('sem marketing.conexao nada da conexão existe no DOM nem consulta a API', async () => {
  permissionsMock.deny(['marketing.conexao'])
  wrapper = mount(Connection)
  await flushPromises()
  expect(wrapper.find('.whatsapp-connection').exists()).toBe(false)
  expect(wrapper.text()).not.toContain('Desconectar')
  expect(mocks.store.getInitialStatus).not.toHaveBeenCalled()
})
it('oferece pareamento sem logs, horários e dados de conta simulados', async () => {
  wrapper = mount(Connection)
  await flushPromises()
  expect(mocks.store.getInitialStatus).toHaveBeenCalledWith({ showToast: false })
  expect(wrapper.text()).toContain('Não está conectado')
  expect(wrapper.findAll('.steps li h3').map(heading => heading.text())).toEqual([
    'Abra o WhatsApp no celular da clínica', 'Toque em Aparelhos conectados', 'Leia o QR Code desta tela',
  ])
  expect(wrapper.text()).toContain('Não conseguiu conectar?')
  expect(wrapper.text()).toContain('a integração recebe e armazena mensagens')
  expect(wrapper.text()).not.toMatch(
    /Logs de Conexão|Pessoal|API Version|Session ID|24\/7|há 1 min/,
  )
  await wrapper
    .findAll('button')
    .find((button) => button.text().includes('Gerar QR Code'))
    .trigger('click')
  expect(mocks.store.initiateOrResetConnection).toHaveBeenCalledOnce()
})
it('pareamento por telefone valida o número, gera o código e permite voltar ao QR', async () => {
  wrapper = mount(Connection)
  await flushPromises()

  await wrapper
    .findAll('button')
    .find((button) => button.text().includes('Usar o número do telefone'))
    .trigger('click')
  expect(wrapper.find('.phone-pairing-form').exists()).toBe(true)

  // Mesmo padrão do cadastro de pacientes: DDI no seletor (+55 padrão) e
  // número formatado, sem digitar o código do país no campo.
  const phoneInput = wrapper.find('.phone-pairing-form .phone-input')
  await phoneInput.setValue('1199999')
  await wrapper
    .findAll('button')
    .find((button) => button.text().includes('Gerar código'))
    .trigger('click')
  expect(mocks.store.requestPairingCode).not.toHaveBeenCalled()
  expect(wrapper.find('.error-text').text()).toContain('código do país')

  await wrapper.find('.phone-pairing-form .phone-input').setValue('11999991234')
  expect(wrapper.find('.error-text').exists()).toBe(false)
  await wrapper
    .findAll('button')
    .find((button) => button.text().includes('Gerar código'))
    .trigger('click')
  expect(mocks.store.requestPairingCode).toHaveBeenCalledWith('5511999991234')

  // Código gerado (o spec simula o retorno do store).
  mocks.store.pairingCode = 'ABCD1234'
  mocks.store.pairingExpiresAt = Date.now() + 90_000
  mocks.store.status = 'qrcode_pending'
  await flushPromises()
  expect(wrapper.find('.pairing-code').text()).toBe('ABCD-1234')
  expect(wrapper.text()).toContain('Vincular com o número de telefone')

  await wrapper
    .findAll('button')
    .find((button) => button.text().includes('Usar QR Code'))
    .trigger('click')
  expect(mocks.store.clearPairing).toHaveBeenCalled()
})
it('valida números internacionais no formulário aberto pelo QR', async () => {
  mocks.store.status = 'qrcode_pending'
  mocks.store.qrCode = 'data:image/png;base64,example'
  wrapper = mount(Connection)
  await flushPromises()

  expect(wrapper.text()).not.toContain('Vincular com o número de telefone')
  await wrapper
    .findAll('button')
    .find((button) => button.text().includes('Conectar sem câmera'))
    .trigger('click')
  await flushPromises()
  expect(wrapper.findAll('.steps li h3').map((step) => step.text())).toContain(
    'Toque em “Vincular com o número de telefone”',
  )

  const form = wrapper.get('.phone-pairing-form')
  await form.get('.ddi-input').setValue('+1')
  await form.get('.phone-input').setValue('55501999')
  await form.get('.phone-input').trigger('keyup.enter')
  expect(mocks.store.requestPairingCode).not.toHaveBeenCalled()
  expect(form.get('.error-text').text()).toContain('código do país')

  await form.get('.phone-input').setValue('2025550142')
  expect(form.find('.error-text').exists()).toBe(false)
  await form.get('.phone-input').trigger('keyup.enter')
  expect(mocks.store.requestPairingCode).toHaveBeenCalledExactlyOnceWith('12025550142')
})
it('queda temporária mostra que está voltando, sem QR Code nem "Conectado"', async () => {
  mocks.store.status = 'reconnecting'
  wrapper = mount(Connection)
  await flushPromises()
  expect(wrapper.get('[role="status"]').text()).toBe('Voltando sozinho')
  expect(wrapper.text()).toContain('Não é preciso ler o QR Code de novo')
  expect(wrapper.find('.qr-frame').exists()).toBe(false)
  expect(wrapper.text()).not.toContain('Está funcionando')
})
it('acompanha o status só enquanto a tela está aberta', async () => {
  wrapper = mount(Connection)
  await flushPromises()
  expect(mocks.store.watchStatus).toHaveBeenCalled()
  wrapper.unmount()
  expect(mocks.store.unwatchStatus).toHaveBeenCalledOnce()
})
it('usa skeleton até terminar a verificação inicial', async () => {
  let finish
  mocks.store.getInitialStatus = vi.fn(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  wrapper = mount(Connection)
  expect(wrapper.find('.skeleton-state').exists()).toBe(true)
  expect(wrapper.text()).not.toContain('Não está conectado')
  finish()
  await flushPromises()
  expect(wrapper.get('[role="status"]').text()).toBe('Não está conectado')
})
it('mostra QR real e substitui o código pela conta quando conecta', async () => {
  mocks.store.status = 'qrcode_pending'
  mocks.store.qrCode = 'data:image/png;base64,example'
  wrapper = mount(Connection)
  await flushPromises()
  expect(wrapper.get('.qr-frame img').attributes('src')).toBe(mocks.store.qrCode)
  mocks.store.status = 'connected'
  mocks.store.connections = [
    { username: 'Clínica Exemplo', number: '5511999991234@s.whatsapp.net', instance: {} },
  ]
  await flushPromises()
  expect(wrapper.find('.qr-frame').exists()).toBe(false)
  expect(wrapper.text()).toContain('+55 (11) 99999-1234')
  expect(wrapper.text()).not.toContain('Pessoal')
  await wrapper
    .findAll('button')
    .find((button) => button.text() === 'Desconectar')
    .trigger('click')
  // Desconectar para todos os envios: pergunta antes.
  expect(mocks.store.logoutConnection).not.toHaveBeenCalled()
  wrapper.getComponent({ name: 'AppConfirmDialog' }).vm.$emit('confirm')
  await flushPromises()
  expect(mocks.store.logoutConnection).toHaveBeenCalledOnce()
})
it('ao conectar, descarta o código de pareamento usado', async () => {
  mocks.store.status = 'qrcode_pending'
  wrapper = mount(Connection)
  await flushPromises()
  expect(mocks.store.clearPairing).not.toHaveBeenCalled()
  mocks.store.status = 'connected'
  await flushPromises()
  expect(mocks.store.clearPairing).toHaveBeenCalledOnce()
})
it('erro permite consultar novamente sem iniciar uma nova sessão', async () => {
  mocks.store.status = 'api_error'
  wrapper = mount(Connection)
  await flushPromises()
  expect(wrapper.get('[role="status"]').text()).toContain('Não deu para verificar')
  await wrapper.get('[role="alert"] button').trigger('click')
  await flushPromises()
  expect(mocks.store.getInitialStatus).toHaveBeenCalledTimes(2)
  expect(mocks.store.initiateOrResetConnection).not.toHaveBeenCalled()
})

it('apresenta foto, número, biografia e identificação comercial; foto quebrada usa iniciais', async () => {
  mocks.store.status = 'connected'
  mocks.store.connections = [{
    username: 'Clínica Exemplo', number: '5511999991234:56@s.whatsapp.net',
    profileImage: 'https://example.com/avatar.jpg', bio: 'Atendimento com hora marcada.\nSegunda a sexta.',
    instance: { isBusiness: true },
  }]
  wrapper = mount(Connection)
  await flushPromises()
  expect(wrapper.get('.avatar img').attributes('src')).toBe('https://example.com/avatar.jpg')
  expect(wrapper.get('.phone').text()).toBe('+55 (11) 99999-1234')
  expect(wrapper.get('.account-bio').text()).toContain('Segunda a sexta.')
  expect(wrapper.get('.account-type').text()).toBe('Conta comercial')
  await wrapper.get('.avatar img').trigger('error')
  expect(wrapper.get('.avatar-initials').text()).toBe('CE')
  mocks.store.connections[0].profileImage = 'https://example.com/new-avatar.jpg'
  await flushPromises()
  expect(wrapper.get('.avatar img').attributes('src')).toContain('new-avatar.jpg')
})

it('explica dados ausentes e renderiza biografia como texto', async () => {
  mocks.store.status = 'connected'
  mocks.store.connections = [{ username: 'Clínica Exemplo', instance: { isBusiness: null } }]
  wrapper = mount(Connection)
  await flushPromises()
  expect(wrapper.get('.phone').text()).toBe('Número não informado')
  expect(wrapper.find('.account-bio').exists()).toBe(false)
  expect(wrapper.get('.account-type').text()).toBe('Não informado pelo WhatsApp')
  mocks.store.connections[0].bio = '<img src=x onerror=alert(1)>'
  await flushPromises()
  expect(wrapper.get('.account-bio').text()).toBe('<img src=x onerror=alert(1)>')
  expect(wrapper.find('.account-bio img').exists()).toBe(false)
})

it('preserva a idade do vínculo e substitui os blocos removidos por informações reais de privacidade', async () => {
  mocks.store.status = 'connected'
  mocks.store.connections = [{
    username: 'Clínica Exemplo', linkedAt: new Date(Date.now() - 2 * 86400000).toISOString(),
    instance: { sending: { rateLimitPerMinute: 20, minDelayMs: 1500, maxDelayMs: 6000, pausedUntil: null } },
  }]
  wrapper = mount(Connection)
  await flushPromises()
  expect(wrapper.get('.linked-age').text()).toBe('Há 2 dias')
  expect(wrapper.text()).not.toMatch(/Criação da conta no WhatsApp|Risco de suspensão|Alertas de envio|mensagens\/min/)
  expect(wrapper.findAll('.privacy li')).toHaveLength(3)
  expect(wrapper.text()).toContain('Esta tela não exibe suas conversas.')
  expect(wrapper.text()).toContain('A integração recebe e armazena mensagens')
  expect(wrapper.text()).toContain('Sem espelhamento do celular')
  expect(wrapper.text()).not.toMatch(/não podemos ler|não temos acesso às mensagens/i)
})

it('mantém os cards de privacidade com data do vínculo ausente ou inválida', async () => {
  mocks.store.status = 'connected'
  mocks.store.connections = [{ linkedAt: 'invalid', instance: {} }]
  wrapper = mount(Connection)
  await flushPromises()
  expect(wrapper.get('.linked-date').text()).toBe('Data não informada')
  expect(wrapper.find('.linked-age').exists()).toBe(false)
  expect(wrapper.findAll('.privacy li')).toHaveLength(3)
})

it('mostra o último envio de verdade e continua completa quando ele não carrega', async () => {
  mocks.store.status = 'connected'
  mocks.store.connections = [{ username: 'Clínica Exemplo', instance: {} }]
  listMessageLogs.mockResolvedValue({ data: { logs: [{ _id: 'l1', status: 'READ', createdAt: '2026-12-20T12:00:00Z' }], total: 1 } })
  wrapper = mount(Connection)
  await flushPromises()
  expect(listMessageLogs).toHaveBeenCalledWith({ limit: 1 })
  expect(wrapper.get('.last').text()).toContain('Lida')
  wrapper.unmount()
  listMessageLogs.mockRejectedValue(new Error('x'))
  wrapper = mount(Connection)
  await flushPromises()
  expect(wrapper.find('.last').exists()).toBe(false)
  expect(wrapper.text()).toContain('Está funcionando')
})

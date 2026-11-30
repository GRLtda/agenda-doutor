import { describe, expect, it, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { describeConsentApplyError, describeProcedureAddError } from '@/utils/attendanceErrors'
import ConsentSignOverlay from '@/components/pages/pacientes/modals/ConsentSignOverlay.vue'

// Aplicar termo e adicionar procedimento. Documentação: docs/atendimento.md#aplicar-termo
const apiError = (status, data = {}) => ({ response: { status, data } })

describe('aplicar termo: contrato de erros', () => {
  it('modelo ausente aponta para a lista de modelos', () => {
    const e = describeConsentApplyError(apiError(404, { code: 'CONSENT_TEMPLATE_NOT_FOUND', message: 'Este modelo foi removido.' }))
    expect(e.field).toBe('template')
    expect(e.message).toBe('Este modelo foi removido.')
  })

  it('WhatsApp desligado ou paciente sem telefone aponta para o canal', () => {
    expect(describeConsentApplyError(apiError(409, { code: 'CONSENT_WHATSAPP_OFF', message: 'x' })).field).toBe('channel')
    expect(describeConsentApplyError(apiError(409, { code: 'CONSENT_PATIENT_NO_PHONE', message: 'x' })).field).toBe('channel')
  })

  it('sem conexão ou 503 vai para o rodapé e diz que nada foi enviado', () => {
    const offline = describeConsentApplyError(new Error('Network Error'))
    expect(offline.field).toBeNull()
    expect(offline.message).toMatch(/nada foi enviado/)
    const server = describeConsentApplyError(apiError(503, { code: 'CONSENT_CREATE_FAILED', message: 'x' }))
    expect(server.field).toBeNull()
    expect(server.message).toMatch(/nada foi enviado/)
  })
})

describe('adicionar procedimento: contrato de erros', () => {
  it('conflito de estoque pede para recarregar os lotes', () => {
    const e = describeProcedureAddError(apiError(409, { code: 'PROCEDURE_STOCK_CONFLICT', message: 'O saldo mudou.' }))
    expect(e.refreshStock).toBe(true)
    expect(e.message).toBe('O saldo mudou.')
  })

  it('sem conexão garante que repetir não duplica', () => {
    const e = describeProcedureAddError(new Error('Network Error'))
    expect(e.refreshStock).toBe(false)
    expect(e.message).toMatch(/não duplica/)
  })

  it('503 com código usa a mensagem da API; sem código, diz que nada saiu do estoque', () => {
    expect(describeProcedureAddError(apiError(503, { code: 'PROCEDURE_SAVE_FAILED', message: 'Falhou.' })).message).toBe('Falhou.')
    expect(describeProcedureAddError(apiError(502)).message).toMatch(/Nada saiu do estoque/)
  })

  it('validação usa a mensagem da API', () => {
    const e = describeProcedureAddError(apiError(422, { code: 'PROCEDURE_INVALID_DISCOUNT', message: 'Desconto maior que o valor.' }))
    expect(e.code).toBe('PROCEDURE_INVALID_DISCOUNT')
    expect(e.message).toBe('Desconto maior que o valor.')
  })
})

describe('assinatura neste aparelho', () => {
  afterEach(() => { vi.useRealTimers(); document.body.innerHTML = '' })

  function post(wrapper, data, { origin = window.location.origin, fromFrame = true } = {}) {
    const frame = document.body.querySelector('iframe')
    window.dispatchEvent(new MessageEvent('message', { data, origin, source: fromFrame ? frame.contentWindow : window }))
  }

  it('abre a página pública do termo', () => {
    const wrapper = mount(ConsentSignOverlay, { props: { token: 'abc' }, attachTo: document.body })
    expect(document.body.querySelector('iframe').getAttribute('src')).toBe('/termo/abc')
    wrapper.unmount()
  })

  it('só aceita o aviso do próprio termo, vindo do iframe e da mesma origem', async () => {
    vi.useFakeTimers()
    const wrapper = mount(ConsentSignOverlay, { props: { token: 'abc' }, attachTo: document.body })
    post(wrapper, { type: 'agenda:consent-signed', token: 'outro' })
    post(wrapper, { type: 'agenda:consent-signed', token: 'abc' }, { origin: 'https://evil.test' })
    post(wrapper, { type: 'agenda:consent-signed', token: 'abc' }, { fromFrame: false })
    expect(wrapper.emitted('signed')).toBeUndefined()

    post(wrapper, { type: 'agenda:consent-signed', token: 'abc' })
    await nextTick()
    expect(wrapper.emitted('signed')).toHaveLength(1)
    expect(document.body.textContent).toContain('Voltar ao atendimento')
    vi.advanceTimersByTime(2500)
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })
})

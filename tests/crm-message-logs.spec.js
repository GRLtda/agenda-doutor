// Marketing → Histórico de envios. Docs: docs/historico-de-envios.md
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
import { permissionsMock } from './helpers/permissions-mock.js'
import { listMessageLogs } from '@/api/crm'
import { logOrigin, logPhone, logProblem, logSituation, logSteps } from '@/features/marketing/messageLog'
import LogsTab from '@/views/pages/marketing/pages/LogsTab.vue'

vi.mock('@/api/crm', () => ({ listMessageLogs: vi.fn() }))
vi.mock('@/api/patients', () => ({ searchPatients: vi.fn() }))
vi.mock('vue-router', async original => ({ ...await original(), useRouter: () => ({ push: vi.fn(), resolve: () => ({ href: '#' }) }) }))

const log = (_id, status, minute, extra = {}) => ({ _id, status, createdAt: `2026-12-20T12:${String(minute).padStart(2, '0')}:00Z`, messageContent: 'Olá!', patient: { _id: `p${_id}`, name: `Pessoa ${_id}` }, ...extra })
const base = [log('a', 'READ', 50), log('b', 'EXPIRED', 40), log('c', 'SENT', 30), log('d', 'ERROR_SYSTEM', 20, { patient: null, errorMessage: 'ECONNRESET' }), log('e', 'EXPIRED', 10), log('f', 'NOVO', 5)]
/** Responde como a API: uma situação por vez, da mais nova para a mais antiga. */
const serve = logs => listMessageLogs.mockImplementation(async ({ page = 1, limit, status }) => {
  const found = logs.filter(item => !status || item.status === status)
  return { data: { logs: found.slice((page - 1) * limit, page * limit), total: found.length } }
})
let w
async function show() { w = mount(LogsTab); await flushPromises(); return w }
const names = () => w.findAll('.messages .split-row').map(row => row.text().match(/Pessoa [a-i]|Paciente excluído/)[0])

describe('histórico de envios', () => {
  beforeEach(() => { vi.clearAllMocks(); setActivePinia(createPinia()); serve(base) })
  afterEach(() => { w?.unmount(); permissionsMock.reset() })

  it('conta cada situação e põe a situação desconhecida na fila', async () => {
    await show()
    expect(w.findAll('.overview button').map(item => item.text().match(/\d+/)[0])).toEqual(['1', '0', '1', '1', '3', '0'])
    expect(names()).toEqual(['Pessoa a', 'Pessoa b', 'Pessoa c', 'Paciente excluído', 'Pessoa e', 'Pessoa f'])
  })
  it('"Falharam" junta várias situações da API na ordem do tempo', async () => {
    await show()
    await w.findAll('.overview button')[4].trigger('click')
    await flushPromises()
    expect(names()).toEqual(['Pessoa b', 'Paciente excluído', 'Pessoa e'])
  })
  it('cancelada e incerta ficam fora de "Falharam"', async () => {
    serve([...base, log('g', 'CANCELLED', 55), log('h', 'ERROR_WHATSAPP', 54, { errorMessage: 'Resultado incerto: confirme.' }), log('i', 'ERROR_WHATSAPP', 53, { errorMessage: 'recusada' })])
    await show()
    const groups = w.findAll('.overview button')
    expect(groups.map(item => item.text().match(/\d+/)[0])).toEqual(['1', '0', '1', '1', '4', '2'])
    await groups[5].trigger('click')
    await flushPromises()
    expect(names()).toEqual(['Pessoa g', 'Pessoa h'])
    await groups[4].trigger('click')
    await flushPromises()
    expect(names()).toEqual(['Pessoa i', 'Pessoa b', 'Paciente excluído', 'Pessoa e'])
  })
  it('aviso ao profissional não diz que o paciente deixou de receber', async () => {
    serve([log('a', 'ERROR_INVALID_NUMBER', 50, { settingType: 'APPOINTMENT_RESCHEDULE_CONFLICT', recipientPhone: '5581900001234', metadata: { recipientRole: 'professional', countryCode: '55' } })])
    await show()
    expect(w.text()).toContain('O profissional não recebeu')
    expect(w.text()).toContain('Profissional: +55 (81) 90000-1234')
    expect(w.text()).toContain('no cadastro do profissional')
    expect(w.text()).not.toContain('O paciente não recebeu')
  })
  it('falha ao buscar mostra o erro e tenta de novo', async () => {
    listMessageLogs.mockRejectedValue({ response: { status: 500, data: {} } })
    await show()
    serve(base)
    await w.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(names()).toHaveLength(6)
  })
  it('sem ver pacientes, não busca nem abre ficha', async () => {
    permissionsMock.deny(['pacientes.view'])
    await show()
    expect(w.find('.tools .opener').exists()).toBe(false)
    expect(w.text()).not.toContain('Ficha')
  })
})

describe('motivo da falha', () => {
  const problem = (status, errorMessage) => logProblem({ status, errorMessage })
  it('vira português simples e guarda o texto desconhecido para o suporte', () => {
    expect(problem('ERROR_WHATSAPP', 'Instancia WhatsApp desconectada. Escaneie o QR Code novamente.').fix).toBe('connection')
    expect(problem('ERROR_INVALID_NUMBER').fix).toBe('patient')
    expect(problem('ERROR_SYSTEM', 'O número 5581 não está registrado no WhatsApp').fix).toBe('patient')
    expect(problem('ERROR_SYSTEM', 'Não foi possível enviar: número não registrado no WhatsApp').fix).toBe('patient')
    expect(problem('CANCELLED', 'Cancelada: o atendimento mudou (cancelado/remarcado) antes do envio.').text).toContain('cancelada ou mudou de horário')
    expect(problem('ERROR_SYSTEM', 'ECONNRESET').raw).toBe('ECONNRESET')
    expect(problem('READ')).toBeNull()
  })
  it('resultado incerto não é dado como falha certa', () => {
    const errorMessage = 'Resultado incerto: o envio pode ter sido aceito. Confirme no WhatsApp antes de reenviar.'
    expect(logSituation({ status: 'ERROR_WHATSAPP', errorMessage }).word).toBe('Incerta')
    expect(problem('ERROR_WHATSAPP', errorMessage).unsure).toBe(true)
  })
  it('telefone só leva código do país quando se sabe qual é', () => {
    expect(logPhone({ recipientPhone: '12025550142', metadata: { countryCode: '1' } })).toBe('+1 2025550142')
    expect(logPhone({ recipientPhone: '351912345678' })).toBe('+351912345678')
    expect(logPhone({ recipientPhone: '81900001234' })).toBe('(81) 90000-1234')
    expect(logPhone({ recipientPhone: '5581900001234' })).toBe('+55 (81) 90000-1234')
    expect(logPhone({ recipientPhone: '2025550142' })).toBe('2025550142')
  })
  it('passos e origem', () => {
    expect(logSteps({ status: 'DELIVERED' }).map(({ done }) => done)).toEqual([true, true, false])
    expect(logOrigin({ settingType: 'APPOINTMENT_CONFIRMATION' })).toBe('Consulta marcada')
    expect(logOrigin({ actionType: 'MANUAL_SEND' })).toBe('Mensagem avulsa')
  })
})

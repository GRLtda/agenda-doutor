import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { buildProcedureRow, buildProcedureSummary, pickApprovedBudget, termState, buildTermRow, buildTermSuggestion } from '@/utils/attendanceTabs'
import { describeProcedureRemoveError } from '@/utils/attendanceErrors'

// Abas Procedimentos e Termos do atendimento. Documentação: docs/atendimento.md#aba-procedimentos

const entry = {
  _id: 'e1', name: 'Toxina botulínica', quantity: 50, unitType: 'UNIT', originalValue: 1300, finalValue: 1200,
  totalCostCents: 41200, grossProfitCents: 78800, assignedAt: '2026-11-30T14:08:00', stockMovementIds: ['m1', 'm2'],
}
const detail = {
  addedBy: 'Dra. Ana', category: 'Toxina',
  lots: [{ product: 'Toxina 100U', lot: 'BTX-1', expiresAt: '2027-02-14T12:00:00Z', quantity: 50, unit: 'UNIDADE' }, { product: 'Agulha 30G', lot: 'AG-5', expiresAt: '2026-12-03T12:00:00Z', quantity: 2, unit: 'UNIDADE' }],
}

describe('linhas de procedimento', () => {
  it('monta valores, desconto, lotes e o texto da remoção', () => {
    const row = buildProcedureRow(entry, detail)
    expect(row.qty).toBe('50 U')
    expect(row.unitPrice).toBe('R$ 26,00/U'.replace(' ', ' '))
    expect(row.hasDiscount).toBe(true)
    expect(row.discountValue).toBe(100)
    expect(row.meta).toBe('Toxina · adicionado às 14:08')
    expect(row.stockShort).toBe('2 itens baixados')
    expect(row.lots[0]).toMatchObject({ product: 'Toxina 100U', lot: 'BTX-1', expires: '14/02/2027', qty: '50 un' })
    expect(row.profit).toMatch(/788,00 · 66%$/)
    expect(row.addedBy).toBe('Dra. Ana · 14:08')
    expect(row.removeText).toBe('Os itens baixados (50 un de Toxina 100U, 2 un de Agulha 30G) voltam para o estoque.')
  })

  it('sem detalhes ainda: conta a baixa pelo prontuário; sem baixa: só sai do checkout', () => {
    expect(buildProcedureRow(entry).stockShort).toBe('2 itens baixados')
    expect(buildProcedureRow(entry).removeText).toBe('Os itens baixados voltam para o estoque.')
    const plain = buildProcedureRow({ _id: 'e2', name: 'Consulta', finalValue: 300 })
    expect(plain.hasStock).toBe(false)
    expect(plain.hasDiscount).toBe(false)
    expect(plain.qty).toBe('1×')
    expect(plain.removeText).toBe('Ele sai do atendimento e do checkout.')
  })

  it('resumo soma total, desconto, custo e lucro', () => {
    const rows = [buildProcedureRow(entry, detail), buildProcedureRow({ _id: 'e2', name: 'Labial', originalValue: 1500, finalValue: 1500, totalCostCents: 52000, grossProfitCents: 98000 })]
    const [total, discount, cost, profit] = buildProcedureSummary(rows)
    expect(total.value).toMatch(/2\.700,00/)
    expect(total.hint).toBe('2 procedimentos')
    expect(discount).toMatchObject({ tone: 'red', hint: '3,6% do valor cheio' })
    expect(cost.value).toMatch(/932,00/)
    expect(profit).toMatchObject({ tone: 'green', hint: 'margem de 65%' })
  })

  it('aviso de orçamento só para aprovado', () => {
    expect(pickApprovedBudget([{ _id: 'b0', status: 'DRAFT' }])).toBeNull()
    const b = pickApprovedBudget([{ _id: 'b1', status: 'APPROVED', totalFinal: 2800, procedures: [{}, {}], updatedAt: '2026-11-25T12:00:00Z' }])
    expect(b.title).toBe('Orçamento aprovado em 25/11')
    expect(b.text).toMatch(/^com 2 procedimentos \(R\$\s2\.800,00\)\. Importe para não digitar de novo\.$/)
  })
})

describe('termos do atendimento', () => {
  const now = new Date('2026-11-30T15:00:00').getTime()
  it('estados: assinado, aberto, aguardando e expirado', () => {
    expect(termState({ status: 'Assinado' }, now)).toBe('signed')
    expect(termState({ status: 'Pendente', openedAt: '2026-11-30T14:25:00' }, now)).toBe('opened')
    expect(termState({ status: 'Pendente', patientAccessTokenExpires: '2026-12-30T00:00:00Z' }, now)).toBe('waiting')
    expect(termState({ status: 'Pendente', openedAt: '2026-11-01T00:00:00Z', patientAccessTokenExpires: '2026-11-28T12:00:00Z' }, now)).toBe('expired')
  })

  it('andamento e validade', () => {
    const signed = buildTermRow({ _id: 't1', template: { _id: 'a', name: 'Toxina' }, status: 'Assinado', deliveryChannel: 'device', createdAt: '2026-11-30T14:05:00', openedAt: '2026-11-30T14:06:00', signature: { signedAt: '2026-11-30T14:12:00' } }, now)
    expect(signed).toMatchObject({ state: 'signed', status: 'Assinado', channel: 'Neste aparelho', valid: 'Assinado às 14:12' })
    expect(signed.steps.map((s) => [s.done, s.time])).toEqual([[true, '14:05'], [true, '14:06'], [true, '14:12']])
    const expired = buildTermRow({ _id: 't4', template: { _id: 'd', name: 'Bio' }, status: 'Pendente', createdAt: '2026-10-28T12:00:00', patientAccessTokenExpires: '2026-11-28T12:00:00' }, now)
    expect(expired).toMatchObject({ state: 'expired', status: 'Link expirado', valid: 'Expirou em 28/11', channel: 'Só o link' })
    expect(expired.steps[0].time).toBe('28/10')
  })

  it('aviso de sugeridos: faltando ou já aplicados (expirado não conta)', () => {
    const options = [{ _id: 'a', name: 'Toxina', suggested: true }, { _id: 'b', name: 'Preenchimento', suggested: true }, { _id: 'c', name: 'Imagem' }]
    expect(buildTermSuggestion(options, [])).toMatchObject({ kind: 'missing', templateId: 'a', text: 'Toxina e Preenchimento, pelos procedimentos adicionados.' })
    expect(buildTermSuggestion(options, [{ templateId: 'a', state: 'signed' }, { templateId: 'b', state: 'expired' }])).toMatchObject({ kind: 'missing', templateId: 'b' })
    expect(buildTermSuggestion(options, [{ templateId: 'a', state: 'signed' }, { templateId: 'b', state: 'waiting' }]).kind).toBe('covered')
    expect(buildTermSuggestion([{ _id: 'c', name: 'Imagem' }], [])).toBeNull()
  })
})

describe('erro ao remover procedimento', () => {
  it('já removido some da lista; queda de conexão pede para tentar de novo', () => {
    expect(describeProcedureRemoveError({ response: { status: 404, data: { code: 'PROCEDURE_ENTRY_NOT_FOUND', message: 'Já removido.', action: 'none' } } })).toMatchObject({ gone: true, message: 'Já removido.' })
    expect(describeProcedureRemoveError({ request: {}, message: 'Network Error' }).message).toMatch(/Nada mudou/)
  })
})

// ─── Componente: remoção confirmada na linha, sem window.confirm ─────────────
const removeMock = vi.fn()
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('@/stores/records', () => ({ useRecordsStore: () => ({ removeProcedureFromRecord: removeMock, addProcedureToRecord: vi.fn(), fetchRecordByAppointmentId: vi.fn() }) }))
vi.mock('@/stores/budgets', () => ({ useBudgetsStore: () => ({ budgets: [], fetchBudgetsByPatient: vi.fn() }) }))
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ currentClinic: null }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: null }) }))
vi.mock('@/api/records', () => ({ getProcedureDetails: vi.fn(() => Promise.resolve({ data: { entries: { e1: detail } } })) }))

describe('aba Procedimentos', () => {
  beforeEach(() => removeMock.mockReset())

  async function mountTab() {
    const { default: Tab } = await import('@/components/pages/atendimentos/AttendanceProceduresTab.vue')
    const w = mount(Tab, {
      props: { patientId: 'p1', appointmentId: 'a1', record: { _id: 'r1', procedures: [entry] } },
      global: { stubs: { AddProcedureModal: true, ImportBudgetModal: true } },
    })
    await flushPromises()
    return w
  }

  it('abre a linha com os lotes e confirma a remoção na própria linha', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm')
    removeMock.mockResolvedValue({ success: true, stockReturn: { returned: 2, failed: 0 } })
    const w = await mountTab()
    await w.find('.pt-line').trigger('click')
    expect(w.find('.pt-detail').text()).toContain('Lote BTX-1 · vence 14/02/2027')
    await w.find('.pt-trash').trigger('click')
    expect(w.find('.pt-confirm').text()).toContain('Remover Toxina botulínica?')
    await w.find('.pt-confirm .variant-dangerous').trigger('click')
    await flushPromises()
    expect(removeMock).toHaveBeenCalledWith('r1', 'e1')
    expect(confirmSpy).not.toHaveBeenCalled()
    expect(w.find('.pt-confirm').exists()).toBe(false)
  })

  it('falha mantém a confirmação aberta com o motivo e "Tentar de novo"', async () => {
    removeMock.mockResolvedValue({ success: false, cause: { response: { status: 503, data: { code: 'PROCEDURE_REMOVE_FAILED', message: 'Não foi possível remover agora.', action: 'retry' } } } })
    const w = await mountTab()
    await w.find('.pt-trash').trigger('click')
    await w.find('.pt-confirm .variant-dangerous').trigger('click')
    await flushPromises()
    expect(w.find('.pt-confirm-error').text()).toBe('Não foi possível remover agora.')
    expect(w.find('.pt-confirm .variant-dangerous').text()).toBe('Tentar de novo')
  })
})

describe('sem financeiro.valores', () => {
  it('mascara valores da linha, resumo e orçamento com "*"', () => {
    const row = buildProcedureRow(entry, detail, { showValues: false })
    expect([row.unitPrice, row.original, row.final, row.cost, row.profit]).toEqual(['*', '*', '*', '*', '*'])
    expect(row.hasDiscount).toBe(false)
    const stats = buildProcedureSummary([row], { showValues: false })
    expect(stats.every((s) => !/R\$|NaN/.test(s.value))).toBe(true)
    const budget = pickApprovedBudget([{ _id: 'b', status: 'APPROVED', procedures: [1], totalFinal: 10, createdAt: '2026-11-30T10:00:00' }], { showValues: false })
    expect(budget.text).not.toMatch(/R\$/)
  })
})

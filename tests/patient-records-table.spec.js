// Aba Anamneses dos detalhes do paciente.
// Documentação: docs/detalhes-paciente.md#anamneses-e-termos
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import PatientAnamnesesTab from '@/components/pages/pacientes/PatientAnamnesesTab.vue'
import { answerRows } from '@/utils/anamnesisAnswers'
import { grantAllPermissions } from './helpers/grantAllPermissions'

vi.mock('@/services/firebase', () => ({ default: {}, auth: {} }))

const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')

const questions = [
  { qId: 'q1', title: 'Tem alergia?', questionType: 'yes_no', conditionalQuestions: [{ showWhenAnswerIs: true, questions: [{ qId: 'q1a', title: 'A quê?', questionType: 'text' }] }] },
  { qId: 'q2', title: 'Fuma?', questionType: 'yes_no', conditionalQuestions: [{ showWhenAnswerIs: 'Sim', questions: [{ qId: 'q2a', title: 'Quantos por dia?', questionType: 'text' }] }] },
]
const answers = [{ qId: 'q1', questionTitle: 'Tem alergia?', answer: true }, { qId: 'q1a', questionTitle: 'A quê?', answer: 'Dipirona' }, { qId: 'q2', questionTitle: 'Fuma?', answer: false }]
const items = [
  { _id: 'a2', name: 'Retorno', kind: 'pending', item: { _id: 'a2', patientAccessToken: 'tok', patientAccessTokenExpires: '2026-12-20T12:00:00Z' } },
  { _id: 'a1', name: 'Anamnese geral', kind: 'answered', item: { _id: 'a1', updatedAt: '2026-11-10T12:00:00Z', template: { _id: 't1', questions }, answers } },
  { _id: 'a3', name: 'Antiga', kind: 'expired', item: { _id: 'a3', patientAccessTokenExpires: '2026-08-01T12:00:00Z', template: { _id: 't3' } } },
]
const mountAnamneses = (props = {}) => {
  grantAllPermissions()
  return mount(PatientAnamnesesTab, { props: { items, canAssign: true, ...props } })
}
const button = (wrapper, text) => wrapper.findAll('button').find(item => item.text().includes(text))

describe('PatientAnamnesesTab', () => {
  it('lista com situação e data, e já abre as respostas da respondida', () => {
    const text = mountAnamneses().text()
    for (const part of ['Anamnese geral', 'Respondida em 10/11/2026', 'Pendente', 'Vence em 20/12/2026', 'Tem alergia?', 'Dipirona']) expect(text).toContain(part)
    expect(text).not.toContain('Antiga')
  })

  it('expirada fica recolhida e pode ser enviada de novo', async () => {
    const wrapper = mountAnamneses()
    await button(wrapper, 'Ver 1 expirada').trigger('click')
    await button(wrapper, 'Antiga').trigger('click')
    expect(wrapper.emitted('update:selected')[0]).toEqual(['a3'])
    await wrapper.setProps({ selected: 'a3' })
    await button(wrapper, 'Enviar de novo').trigger('click')
    expect(wrapper.emitted('resend')[0][0]._id).toBe('a3')
  })

  it('pendente copia o link com a confirmação no próprio botão; sem permissão, não', async () => {
    const writeText = vi.fn().mockResolvedValue()
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const wrapper = mountAnamneses({ selected: 'a2' })
    await button(wrapper, 'Copiar link').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/anamnese/tok`)
    expect(wrapper.get('.copy-link').classes()).toContain('is-done')
    vi.unstubAllGlobals()
    const reader = mountAnamneses({ selected: 'a2', canAssign: false })
    expect(button(reader, 'Copiar link')).toBeUndefined()
    expect(button(reader, 'Aplicar')).toBeUndefined()
  })

  it('respondida não tem link nem reenvio; pendente tem os dois e trava enquanto envia', async () => {
    const answered = mountAnamneses()
    expect(button(answered, 'Copiar link')).toBeUndefined()
    expect(button(answered, 'Enviar de novo')).toBeUndefined()
    const pending = mountAnamneses({ selected: 'a2' })
    expect(button(pending, 'Copiar link')).toBeDefined()
    await button(pending, 'Enviar de novo').trigger('click')
    expect(pending.emitted('resend')[0][0]._id).toBe('a2')
    expect(button(mountAnamneses({ selected: 'a2', resendingId: 'a2' }), 'Enviar de novo').attributes('disabled')).toBeDefined()
    expect(button(mountAnamneses({ selected: 'a2', canAssign: false }), 'Enviar de novo')).toBeUndefined()
  })

  it('baixa o PDF e bloqueia enquanto outro está sendo gerado', async () => {
    const wrapper = mountAnamneses()
    await button(wrapper, 'PDF').trigger('click')
    expect(wrapper.emitted('download-pdf')[0][0]._id).toBe('a1')
    expect(button(mountAnamneses({ generatingPdfId: 'a1' }), 'Gerando').attributes('disabled')).toBeDefined()
  })

  it('sem nenhuma anamnese mostra o convite para aplicar', async () => {
    const wrapper = mountAnamneses({ items: [] })
    expect(wrapper.text()).toContain('Nenhuma anamnese aplicada')
    await button(wrapper, 'Aplicar anamnese').trigger('click')
    expect(wrapper.emitted('assign')).toHaveLength(1)
  })
})

describe('answerRows', () => {
  it('numera, encaixa a pergunta condicional e esconde a que não se aplica', () => {
    expect(answerRows(questions, answers).map(({ label, text }) => [label, text])).toEqual([['1', 'Sim'], ['1A', 'Dipirona'], ['2', 'Não']])
  })

  it('mostra pergunta sem resposta e guarda a resposta de pergunta que saiu do modelo', () => {
    const rows = answerRows([questions[1]], [{ qId: 'velha', questionTitle: 'Pergunta antiga', answer: ['A', 'B'] }])
    expect(rows.map(({ title, text }) => [title, text])).toEqual([['Fuma?', ''], ['Pergunta antiga', 'A, B']])
  })
})

describe('Uso nas abas', () => {
  it('Anamneses abre as respostas na própria aba', () => {
    const view = read('src/views/pages/pacientes/PatientDetailView.vue')
    expect(view).toContain('<PatientAnamnesesTab')
    expect(view).not.toContain('AnamnesisAnswersModal')
  })
})

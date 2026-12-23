import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import AnamnesisQuestionsRenderer from '@/views/public/AnamnesisQuestionsRenderer.vue'
import AnamnesisQuestionInputs from '@/views/public/AnamnesisQuestionInputs.vue'

const questions = [
  {
    qId: 'q1',
    title: 'Faz uso de medicamentos?',
    type: 'text',
    conditionalQuestions: [
      {
        showWhenAnswerIs: 'Sim',
        questions: [{ qId: 'q1a', title: 'Quais medicamentos?', type: 'text' }],
      },
    ],
  },
]

function render(answer) {
  return mount(AnamnesisQuestionsRenderer, {
    props: {
      questions,
      answers: { q1: { answer }, q1a: { answer: '' } },
    },
  })
}

describe('perguntas condicionais da anamnese pública', () => {
  it.each([['Sim'], [true], ['true'], ['sim']])('mostra a sub-pergunta quando a resposta é %s', (answer) => {
    expect(render(answer).text()).toContain('Quais medicamentos?')
  })

  it.each([['Não'], [false], ['false'], ['nao']])('esconde a sub-pergunta quando a resposta é %s', (answer) => {
    expect(render(answer).text()).not.toContain('Quais medicamentos?')
  })

  it('rotula a sub-pergunta com o número da principal (1A) e marca respondida só com texto de verdade', () => {
    const wrapper = render('Sim')
    expect(wrapper.text()).toContain('1A')
    expect(wrapper.find('#qb-q1').classes()).toContain('is-done')
    const blank = mount(AnamnesisQuestionsRenderer, {
      props: { questions, answers: { q1: { answer: '   ' } } },
    })
    expect(blank.find('#qb-q1').classes()).not.toContain('is-done')
  })

  it('mostra o erro junto da pergunta, sem termo técnico, e trata false como resposta', () => {
    const wrapper = mount(AnamnesisQuestionsRenderer, {
      props: { questions, answers: { q1: { answer: null } }, validationErrors: { q1: true } },
    })
    expect(wrapper.find('[role="alert"]').text()).toContain('Responda esta pergunta')
    const no = mount(AnamnesisQuestionsRenderer, {
      props: { questions, answers: { q1: { answer: false } } },
    })
    expect(no.find('#qb-q1').classes()).toContain('is-done')
  })

  it('Sim / Não / Não sei mostra três opções e grava "Não sei"', async () => {
    const wrapper = mount(AnamnesisQuestionInputs, { props: { question: { qId: 'q9', questionType: 'yes_no_dontknow' }, qId: 'q9' } })
    const radios = wrapper.findAll('input[type=radio]')
    expect(wrapper.findAll('label').map(label => label.text())).toEqual(['Sim', 'Não', 'Não sei'])
    await radios[2].setValue()
    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual(['Não sei'])
  })

  it('no formulário do paciente a sub-pergunta some ao trocar Sim por Não, mesmo já preenchida', () => {
    const answers = { q1: { answer: 'Não' }, q1a: { answer: 'resposta antiga' } }
    const form = mount(AnamnesisQuestionsRenderer, { props: { questions, answers } })
    expect(form.text()).not.toContain('Quais medicamentos?')
    // Leitura (modal da clínica): continua mostrando o que foi respondido.
    const readonly = mount(AnamnesisQuestionsRenderer, { props: { questions, answers, readonly: true } })
    expect(readonly.text()).toContain('Quais medicamentos?')
  })
})

// Transforma perguntas e respostas de uma anamnese em linhas prontas para leitura.
const asText = value => {
  if (Array.isArray(value)) return value.map(asText).filter(Boolean).join(', ')
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não'
  const text = String(value ?? '').trim()
  // Respostas antigas guardavam "true" e "nao" como texto.
  return { true: 'Sim', sim: 'Sim', false: 'Não', nao: 'Não', não: 'Não' }[text.toLowerCase()] || text
}

export function answerRows(questions = [], answers = []) {
  const given = new Map(answers.map(item => [item.qId, item]))
  const seen = new Set()
  const row = (question, label, level) => {
    seen.add(question.qId)
    const text = asText(given.get(question.qId)?.answer)
    return { id: question.qId, label, level, title: question.title, text, isLong: text.length > 18 }
  }
  const rows = questions.flatMap((question, index) => {
    const parent = row(question, String(index + 1), 0)
    let letter = 0
    const children = (question.conditionalQuestions || []).flatMap(({ showWhenAnswerIs, questions: group = [] }) => {
      const applies = parent.text !== '' && asText(showWhenAnswerIs) === parent.text
      group.forEach(child => seen.add(child.qId))
      // Fora da condição, só aparece o que a pessoa chegou a responder.
      return group.filter(child => applies || asText(given.get(child.qId)?.answer)).map(child => row(child, `${index + 1}${String.fromCharCode(65 + letter++)}`, 1))
    })
    return [parent, ...children]
  })
  // Pergunta que saiu do modelo depois: a resposta continua na ficha.
  const orphans = answers.filter(item => !seen.has(item.qId) && asText(item.answer)).map(item => row({ qId: item.qId, title: item.questionTitle }, '', 0))
  return [...rows, ...orphans]
}

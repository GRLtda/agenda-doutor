// Dados inventados da prévia do sistema.
const names = ['Carla Nunes', 'Paulo Sérgio Alves', 'Renata Lima', 'Tiago Reis', 'Luciana Melo', 'Beatriz Campos', 'Marcos Vinícius Prado', 'Fernanda Rocha', 'Joana Teixeira', 'Rodrigo Barros', 'Helena Duarte', 'Samuel Castilho']
const at = (hour, minutes = 0, day = 0) => { const d = new Date(); d.setDate(d.getDate() + day); d.setHours(hour, minutes, 0, 0); return d.toISOString() }
const days = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
const doctor = { _id: 'u3', id: 'u3', name: 'Dr. Carlos Mendes', role: 'medico' }
const doctors = [doctor, { _id: 'u4', id: 'u4', name: 'Dra. Paula Freire', role: 'medico' }]

export const clinic = { _id: 'cl1', id: 'cl1', name: 'Clínica Aurora', plan: 'premium', themeColor: '#FFFFFF', staff: doctors, owner: { _id: 'me', name: 'Ana Souza' }, workingHours: days.map(day => ({ day, startTime: '08:00', endTime: day === 'Sábado' ? '13:00' : '19:00', isOpen: day !== 'Domingo' })) }

const patients = names.map((name, i) => ({ _id: `p${i}`, id: `p${i}`, name, phone: `8190000${String(1000 + i)}`, countryCode: '55', email: `paciente${i}@exemplo.test`, cpf: '', gender: i % 3 ? 'Feminino' : 'Masculino', birthDate: `19${70 + i}-0${1 + (i % 9)}-12`, createdAt: at(9, 0, -i * 6), lastAppointment: i % 4 ? { startTime: at(10, 0, -i - 2) } : null, nextAppointment: i % 2 ? { startTime: at(14, 0, i) } : null }))
// Tela de Pacientes: gente suficiente para encher a lista e os quatro grupos (com horário, veio há pouco, sumido, nunca veio).
const morePeople = ['Adriana Pires', 'Alice Monteiro', 'Amanda Freitas', 'Antônio Bezerra', 'Bruna Cavalcanti', 'Caio Fernandes', 'Camila Rezende', 'Cecília Matos', 'Daniel Moura', 'Débora Guimarães', 'Eduardo Pacheco', 'Elisa Brandão', 'Fábio Nogueira', 'Gabriela Torres', 'Gustavo Leal', 'Igor Medeiros', 'Isabela Coutinho', 'Júlia Sampaio', 'Karina Vasconcelos', 'Larissa Queiroz', 'Leandro Peixoto', 'Lívia Amaral', 'Mariana Dantas', 'Natália Furtado', 'Otávio Lacerda', 'Patrícia Holanda', 'Rafaela Siqueira', 'Sabrina Teles', 'Simone Arruda', 'Tatiane Borges', 'Valéria Pontes', 'Vitor Meireles']
const people = [...patients, ...morePeople.map((name, i) => {
  const next = i % 3 === 0 && { _id: `a${i % 10}`, startTime: at(9 + (i % 8), i % 2 ? 30 : 0, 1 + i) }
  const last = i % 5 !== 1 && { startTime: at(10, 0, i % 2 ? -(100 + i * 9) : -(3 + i * 2)) }
  return { _id: `p${i + 12}`, id: `p${i + 12}`, name, phone: `8190000${2000 + i}`, countryCode: '55', email: `paciente${i + 12}@exemplo.test`, createdAt: at(9, 0, -i), lastAppointment: last || null, nextAppointment: next || null }
})].map((p, i) => ({ ...p, nextAppointment: p.nextAppointment && { ...p.nextAppointment, _id: `h${p._id}` }, professional: p.lastAppointment || p.nextAppointment ? doctors[i % 3 ? 0 : 1] : null })).sort((a, b) => a.name.localeCompare(b.name, 'pt'))
const plain = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
function patientPage({ search = '', professional, scheduling, attendance, page = 1, limit = 20 } = {}) {
  const since = p => (p.lastAppointment ? (Date.now() - new Date(p.lastAppointment.startTime)) / 86400000 : null)
  const rules = { never: d => d === null, recent: d => d !== null && d <= 30, last90: d => d !== null && d <= 90, overdue: d => d !== null && d > 90 }
  const found = people.filter(p => (!search || plain(`${p.name} ${p.email}`).includes(plain(search)) || (/^[\d\s()+-]+$/.test(search) && `55${p.phone}`.includes(search.replace(/\D/g, '')))) && (!professional || p.professional?._id === professional)
    && (!scheduling || Boolean(p.nextAppointment) === (scheduling === 'with')) && (!attendance || rules[attendance](since(p))))
  return { patients: found.slice((page - 1) * limit, page * limit), pagination: { page, limit, total: found.length, pages: Math.ceil(found.length / limit) || 1 }, professionalCount: 2, professionalOptions: doctors.map(d => ({ value: d._id, label: d.name, image: null })) }
}
// Ficha: a última visita e o próximo horário da lista, mais duas visitas antigas.
function visitsOf(p) {
  const visit = (_id, startTime, status, minutes = 60, extra = {}) => ({ _id, status, startTime, endTime: new Date(+new Date(startTime) + minutes * 60e3).toISOString(), patient: p, doctor: p.professional, type: 'Consulta Normal', procedures: [], ...extra })
  const did = (...list) => ({ procedures: list.map(([name, finalValue, quantity = 1, unitType = 'UNIT'], i) => ({ _id: `d${i}`, name, finalValue, quantity, unitType })) })
  const last = p.lastAppointment?.startTime
  const old = last ? [
    [0, 'Realizado', 75, { ...did(['Toxina botulínica', 1200, 42], ['Preenchimento labial', 1450, 1, 'ML']), photoCount: 4, notes: 'Gostou do resultado natural. Quer olheiras na próxima.' }],
    [21, 'Não Compareceu', 60, {}],
    [45, 'Realizado', 40, { ...did(['Limpeza de pele', 280]), type: 'Retorno' }],
    [90, 'Cancelado', 60, { cancellationReason: 'Viagem a trabalho' }],
    [120, 'Realizado', 60, { type: 'Primeira Consulta', photoCount: 6 }],
  ] : []
  return [p.nextAppointment && visit(p.nextAppointment._id, p.nextAppointment.startTime, 'Confirmado'), ...old.map(([days, status, minutes, extra], i) => visit(`v${p._id}${i}`, new Date(+new Date(last) - days * 86400e3).toISOString(), status, minutes, extra))].filter(Boolean).filter(item => !removed.has(item._id))
}
const removed = new Map() // excluídos enquanto a página está aberta
const status = ['Realizado', 'Realizado', 'Iniciado', 'Confirmado', 'Agendado', 'Agendado', 'Não Compareceu', 'Confirmado', 'Agendado', 'Agendado']
const appointments = Array.from({ length: 70 }, (_, i) => ({ _id: `a${i}`, status: i < 10 ? status[i] : i % 3 ? 'Agendado' : 'Confirmado', startTime: at(8 + (i % 10), i % 2 ? 30 : 0, Math.floor(i / 10)), endTime: at(9 + (i % 10), i % 2 ? 15 : 0, Math.floor(i / 10)), patient: patients[i % 12], doctor: doctors[i % 3 ? 0 : 1], sendReminder: i % 2 === 0, notes: ['Retorno do preenchimento labial', '', 'Avaliação para toxina', 'Quer conhecer o bioestimulador'][i % 4] })).filter((_, i) => i % 10 < [10, 7, 0, 9, 5, 8, 4][Math.floor(i / 10)])
// Dias que já passaram e um cancelado, para o Calendário mostrar a semana e o mês cheios.
const past = ['Realizado', 'Realizado', 'Realizado', 'Não Compareceu', 'Realizado', 'Cancelado', 'Realizado']
for (let day = 1; day <= 24; day += 1) {
  if (new Date(at(8, 0, -day)).getDay() === 0) continue
  for (let i = 0; i < 2 + (day * 5) % 6; i += 1) {
    const hour = 8 + i + (i > 3 ? 1 : 0)
    appointments.push({ _id: `a${100 + day * 10 + i}`, status: past[(i + day) % 7], startTime: at(hour, i % 2 ? 30 : 0, -day), endTime: at(hour + 1, i % 2 ? 15 : 0, -day), patient: patients[(i + day) % 12], doctor: doctors[(i + day) % 3 ? 0 : 1], sendReminder: false })
  }
}
const weekday = (target, hour) => { const today = new Date().getDay() || 7; return at(hour, 0, target - today) }
const blocks = [...doctors.map((who, i) => ({ _id: `b${i}`, title: 'Reunião da equipe', doctor: who, startAt: weekday(2, 17), endAt: weekday(2, 19) })), { _id: 'b2', title: 'Curso', doctor: doctors[1], startAt: at(16), endAt: at(17) }]
const procedures = ['Toxina botulínica', 'Preenchimento labial', 'Bioestimulador', 'Limpeza de pele', 'Peeling químico', 'Skinbooster'].map((name, i) => ({ _id: `pr${i}`, name, price: 350 + i * 240, baseValue: 350 + i * 240, duration: 30 + i * 10, isActive: true, category: 'Harmonização facial', description: '' }))
const contas = names.slice(0, 9).map((name, i) => ({ _id: `c${i}`, id: `c${i}`, type: 'RECEIVABLE', description: procedures[i % 6].name, contactName: name, patient: patients[i], amount: 48000 + i * 21000, amountCents: 48000 + i * 21000, remainingCents: 48000 + i * 21000, settledCents: 0, dueDate: at(12, 0, i - 3), status: ['PAID', 'OVERDUE', 'PENDING'][i % 3], category: { _id: 'k', name: 'Procedimentos' } }))
const sentAnamneses = [] // enviadas durante a prévia; somem ao recarregar
const renewed = new Map() // enviadas de novo enquanto a página está aberta
const TEMPLATE_NAMES = { t0: 'Anamnese facial', t1: 'Pele e hábitos', t2: 'Avaliação inicial' }
// Anamnese inventada, com todos os tipos de pergunta.
const ask = (qId, title, questionType = 'yes_no', extra = {}) => ({ qId, title, questionType, options: [], conditionalQuestions: [], ...extra })
const anamnesisQuestions = [
  ask('q1', 'Qual é a sua queixa principal?', 'long_text'),
  ask('q2', 'Tem alguma alergia?', 'yes_no', { conditionalQuestions: [{ showWhenAnswerIs: true, questions: [ask('q2a', 'A quê?', 'text'), ask('q2b', 'Já teve reação grave?')] }] }),
  ask('q3', 'Usa algum remédio todos os dias?', 'yes_no', { conditionalQuestions: [{ showWhenAnswerIs: true, questions: [ask('q3a', 'Quais?', 'text')] }] }),
  ask('q4', 'Está grávida ou amamentando?'),
  ask('q5', 'Já fez toxina botulínica ou preenchimento?', 'yes_no', { conditionalQuestions: [{ showWhenAnswerIs: true, questions: [ask('q5a', 'Quando foi a última vez?', 'text')] }] }),
  ask('q6', 'Tem ou já teve herpes?', 'yes_no_dontknow'),
  ask('q7', 'Como é a sua pele?', 'single_choice', { options: ['Seca', 'Mista', 'Oleosa'] }),
  ask('q8', 'O que mais incomoda no rosto?', 'multiple_choice', { options: ['Testa', 'Olheiras', 'Bigode chinês', 'Papada'] }),
  ask('q9', 'Fuma?'),
  ask('q10', 'Usa protetor solar todos os dias?'),
  ask('q11', 'Tem algum evento importante nos próximos 30 dias?', 'text'),
]
const anamnesisAnswers = Object.entries({ q1: 'Acho o rosto cansado, principalmente embaixo dos olhos. Queria um resultado natural.', q2: true, q2a: 'Dipirona', q2b: false, q3: false, q4: false, q5: true, q5a: 'Março de 2026', q6: 'Não sei', q7: 'Mista', q8: ['Olheiras', 'Bigode chinês'], q9: false, q10: true }).map(([qId, answer]) => ({ qId, questionTitle: qId, answer }))

const feed = names.slice(0, 7).map((name, i) => ({ id: `f${i}`, type: ['ANAMNESIS_FILLED', 'NEW_PATIENT', 'APPOINTMENT_REASON_UPDATED'][i % 3], title: ['Anamnese Respondida', 'Novo Paciente', 'Motivo do agendamento editado'][i % 3], description: [`${name} respondeu "Anamnese facial"`, `${name} foi cadastrado`, `${name} teve o motivo/queixa atualizado`][i % 3], date: new Date(Date.now() - (i + 1) * 2700000).toISOString() }))

// Procedimentos da ficha: os das visitas e, só no primeiro paciente, alguns mais antigos.
const addedProcedures = []
const catalog = name => procedures.find(item => item.name === name)?._id
function withProcedures(patient) {
  const done = visitsOf(patient).flatMap(visit => visit.procedures.map(item => ({ ...item, _id: `${visit._id}${item._id}`, procedureId: catalog(item.name), appointmentId: visit._id, originalValue: item.finalValue, assignedAt: visit.startTime })))
  const old = patient._id !== 'p1' ? [] : [['Toxina botulínica', 1200, 1080, 40, 'UNIT', -128], ['Toxina botulínica', 1150, 1150, 38, 'UNIT', -260], ['Skinbooster', 900, 900, 1, null, -190], ['Preenchimento labial', 725, 725, .5, 'ML', -210]]
    .map(([name, originalValue, finalValue, quantity, unitType, day], i) => ({ _id: `old${i}`, procedureId: catalog(name), name, originalValue, finalValue, quantity, unitType, assignedAt: at(10, 0, day) }))
  return { ...patient, procedures: [...done, ...old, ...addedProcedures.filter(item => item.patientId === patient._id)] }
}
// Orçamentos do primeiro paciente, um em cada situação.
const line = (name, originalValue, finalValue = originalValue, quantity = 1, unitType = 'FIXED') => ({ _id: `l${name}`, procedureId: catalog(name), name, originalValue, finalValue, quantity, unitType })
const totals = budget => { const sum = key => budget.procedures.reduce((total, item) => total + (Number(item[key]) || 0), 0); return { ...budget, totalOriginal: sum('originalValue'), totalFinal: sum('finalValue'), totalDiscount: sum('originalValue') - sum('finalValue') } }
const budgets = [
  { name: 'Olheiras e skinbooster', status: 'SENT', sentAt: at(11, 0, -1), createdAt: at(10, 0, -1), validUntil: at(0, 0, 12), procedures: [line('Preenchimento labial', 1450, 1300, 1, 'ML'), line('Skinbooster', 900)], paymentMethods: [{ method: 'PIX', amountCents: 70000, isDownPayment: true }, { method: 'CARTAO_CREDITO', installments: 3, amountCents: 150000 }], observations: 'Fazer as olheiras primeiro e o skinbooster 15 dias depois.' },
  { name: 'Bioestimulador', status: 'DRAFT', createdAt: at(9, 0, 0), validUntil: at(0, 0, 30), procedures: [line('Bioestimulador', 2200)], paymentMethods: [] },
  { name: 'Peeling de verão', status: 'SENT', sentAt: at(9, 0, -50), createdAt: at(9, 0, -50), validUntil: at(0, 0, -20), procedures: [line('Peeling químico', 480)], paymentMethods: [] },
  { name: 'Toxina e lábios', status: 'IMPORTED', sentAt: at(9, 0, -12), createdAt: at(9, 0, -12), importedToAppointment: { _id: 'a0' }, procedures: [line('Toxina botulínica', 1200, 1200, 42, 'UNIT'), line('Preenchimento labial', 1450, 1450, 1, 'ML')], paymentMethods: [{ method: 'PIX', amountCents: 265000 }] },
  { name: 'Limpeza de pele, 3 sessões', status: 'REJECTED', createdAt: at(9, 0, -80), decidedAt: at(9, 0, -75), decidedBy: { name: 'Ana Souza' }, rejectionReason: 'Achou melhor deixar para o ano que vem', procedures: [line('Limpeza de pele', 840, 780, 3)], paymentMethods: [] },
].map((budget, i) => totals({ ...budget, _id: `or${i}`, patient: 'p1', createdBy: { name: i % 2 ? 'Ana Souza' : 'Dr. Carlos Mendes' } }))
function budgetRoutes(path, method, body) {
  const patient = path.match(/\/budgets\/patient\/(\w+)$/)?.[1]
  const list = budgets.filter(item => item.patient === patient).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  if (patient) return { budgets: list, pagination: page(list.length) }
  if (method === 'post' && path.endsWith('/budgets')) { const budget = totals({ ...body, _id: `or${Date.now()}`, patient: body.patientId, status: 'DRAFT', createdAt: new Date().toISOString(), createdBy: { name: 'Ana Souza' } }); budgets.push(budget); return { budget } }
  const index = budgets.findIndex(item => path.includes(`/${item._id}`))
  if (index < 0) return {}
  if (path.endsWith('/send-whatsapp')) { Object.assign(budgets[index], { status: 'SENT', sentAt: new Date().toISOString() }); return { message: 'Enviado', format: 'pdf' } }
  if (method === 'delete') { budgets.splice(index, 1); return { deleted: true } }
  const answered = ['APPROVED', 'REJECTED'].includes(body.status)
  budgets[index] = totals({ ...budgets[index], ...body, ...(answered ? { decidedAt: new Date().toISOString(), decidedBy: { name: 'Ana Souza' } } : {}) })
  return { budget: budgets[index] }
}
// Termos do primeiro paciente: assinado, esperando e vencido.
const scribble = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 80"><path d="M12 56C30 8 46 10 40 44s-10 24 4 4 18-22 18-6 10 14 18-2 14-16 14-2 12 12 20-4 14-30 20-26-14 44-4 44 22-26 34-26 4 22 18 14 24-20 44-16" fill="none" stroke="#1e293b" stroke-width="2.4" stroke-linecap="round"/></svg>')}`
const termText = topic => `<p>Eu, <strong>Paulo Sérgio Alves</strong>, autorizo a realização de ${topic} na Clínica Aurora.</p><h2>O que me foi explicado</h2><ul><li><p>Como o procedimento é feito e quanto tempo dura o resultado.</p></li><li><p>Que pode haver <strong>inchaço, vermelhidão e pequenos roxos</strong> nos primeiros dias.</p></li><li><p>Que o resultado varia de pessoa para pessoa.</p></li></ul><h2>Meus cuidados</h2><ol><li><p>Não deitar nem fazer exercício nas primeiras 4 horas.</p></li><li><p>Avisar a clínica se sentir dor forte ou mudança de cor na pele.</p></li></ol><p>Informei minhas alergias, remédios e tratamentos anteriores. Tirei minhas dúvidas e sei que posso desistir antes do início.</p><p>{assinatura}</p>`
const consentTerms = [
  { name: 'Toxina botulínica', topic: 'aplicação de toxina botulínica', status: 'Assinado', createdAt: at(9, 0, -4), signature: { imageData: scribble, signedAt: at(9, 52, -3), ipAddress: '203.0.113.24', userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36', acceptedTerms: true, identityConfirmation: true } },
  { name: 'Uso de imagem', topic: 'registro de fotos do meu tratamento', status: 'Pendente', createdAt: at(9, 0, -1), openedAt: at(18, 20, -1), patientAccessToken: 'previa1', patientAccessTokenExpires: at(9, 0, 29) },
  { name: 'Preenchimento com ácido hialurônico', topic: 'preenchimento com ácido hialurônico', status: 'Pendente', createdAt: at(9, 0, -70), patientAccessToken: 'previa2', patientAccessTokenExpires: at(9, 0, -40) },
].map(({ name, topic, ...term }, i) => ({ ...term, _id: `tc${i}`, patient: 'p1', template: { _id: `mt${i}`, name }, renderedContent: termText(topic) }))
function termRoutes(path) {
  const [, patient, id, action] = path.match(/\/consent-terms\/patient\/(\w+)(?:\/(\w+))?(?:\/([\w-]+))?$/) || []
  const term = consentTerms.find(({ _id }) => _id === id)
  if (action === 'renew-link') { Object.assign(term, { patientAccessToken: `novo${Date.now()}`, patientAccessTokenExpires: new Date(Date.now() + 30 * 864e5).toISOString(), openedAt: null }); return { link: { _id: id } } }
  if (action) return { message: 'Enviado' }
  if (term) return { term }
  const list = consentTerms.filter(item => item.patient === patient).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  return { terms: list, pagination: page(list.length) }
}
// Planejamentos do primeiro paciente: um aberto, um de atendimento e um finalizado.
const product = { t: ['BOTULINUM_TOXIN', 'Toxina Botulínica', 'UI'], f: ['FILLER', 'Preenchimento', 'ml'], b: ['BIOSTIMULATOR', 'Bioestimulador', 'ml'] }
const marks = list => list.map(([key, x, y, quantity, region], i) => ({ _id: `m${key}${i}${x}`, procedureType: product[key][0], procedureLabel: product[key][1], unit: product[key][2], x, y, quantity, region }))
const plannings = [
  { title: 'Terço superior e lábios', status: 'DRAFT', updatedAt: at(10, 0, -1), notes: '', points: marks([['t', 50, 27, 4, 'Frontal'], ['t', 41, 22, 2, 'Frontal'], ['t', 60, 22, 2, 'Frontal'], ['t', 34, 24, 2, 'Frontal'], ['t', 67, 24, 2, 'Frontal'], ['t', 24, 37, 2.5, 'Malar esquerda'], ['t', 77, 37, 2.5, 'Malar direita'], ['f', 46, 54.5, .1, 'Lábios'], ['f', 55, 54.5, .1, 'Lábios'], ['f', 51, 60, .2, 'Lábios'], ['b', 27, 49, .5, 'Malar esquerda'], ['b', 75, 49, .5, 'Malar direita']]) },
  { title: 'Retoque', status: 'DRAFT', updatedAt: at(15, 0, -18), appointment: 'a1', notes: '', points: marks([['t', 50, 27, 2, 'Frontal']]) },
  { title: 'Primeira sessão', status: 'FINALIZED', updatedAt: at(10, 0, -48), finalizedAt: at(10, 0, -48), notes: 'Paciente prefere resultado natural.', points: marks([['t', 50, 27, 4, 'Frontal'], ['t', 38, 23, 2, 'Frontal'], ['t', 62, 23, 2, 'Frontal']]) },
].map((item, i) => ({ ...item, _id: `fp${i}`, patient: 'p1', author: { _id: 'u2', name: 'Dr. Carlos Mendes' } }))
function planningRoutes(path, method, body) {
  if (path.includes('/patient/')) { const list = path.endsWith('/p1') ? plannings : []; return { plannings: list, pagination: page(list.length) } }
  const planning = plannings.find(({ _id }) => path.includes(`/${_id}`))
  const now = new Date().toISOString()
  if (path.endsWith('/reopen')) return { planning: Object.assign(planning, { status: 'DRAFT', finalizedAt: null, updatedAt: now }) }
  if (path.endsWith('/finalize')) return { planning: Object.assign(planning, body, { status: 'FINALIZED', finalizedAt: now, updatedAt: now }) }
  if (planning && method === 'put') return { planning: Object.assign(planning, body, { updatedAt: now }) }
  if (planning) return { planning }
  if (method !== 'post') return { plannings: [], pagination: page(0) }
  plannings.unshift({ ...body, _id: `fp${Date.now()}`, patient: body.patientId, status: 'DRAFT', updatedAt: now, author: { _id: 'u1', name: 'Ana Souza' } })
  return { planning: plannings[0] }
}
const page = total => ({ page: 1, pages: 1, limit: 20, total })
const routes = [
  // Balão de novidade já visto: não cobre a tela na revisão nem na gravação.
  [/\/feature-notices$/, () => ({ notices: { 'cargos-permissoes': { dismissedAt: at(8), openedAt: at(8) } } })],
  [/\/summary$/, () => ({ stats: { pendingAnamnesis: 4, expiringAnamnesis: 1, appointmentsToday: 10, totalPatients: 312, birthdaysMonth: 7 }, alerts: [{ level: 'warning', message: '3 pacientes ainda não confirmaram a consulta de amanhã.' }, { level: 'info', message: '2 orçamentos vencem nesta semana.' }], feed })],
  [/\/patients$/, (url, params) => patientPage(params)],
  [/\/patients\/birthdays$/, () => ({ patients, pagination: page(patients.length) })],
  [/\/patients\/p\d+$/, url => ({ patient: withProcedures(people.find(p => url.endsWith(`/${p._id}`))) })],
  [/\/appointments$/, (url, { startDate, endDate } = {}) => { const list = appointments.filter(a => { const day = new Date(a.startTime).toLocaleDateString('sv'); return !startDate || (day >= startDate && day <= (endDate || startDate)) }); return { appointments: list, pagination: page(list.length) } }],
  [/\/appointments\/patient\/\w+$/, url => { const list = visitsOf(people.find(p => url.endsWith(`/${p._id}`))); return { appointments: list, pagination: page(list.length) } }],
  [/\/appointments\/a\d+$/, url => ({ appointment: appointments.find(a => url.endsWith(`/${a._id}`)) })],
  [/\/appointments\/hp\d+$/, url => { const patient = people.find(p => url.endsWith(`/h${p._id}`)); const { startTime } = patient.nextAppointment; return { appointment: { _id: `h${patient._id}`, status: 'Agendado', startTime, endTime: new Date(+new Date(startTime) + 3600e3).toISOString(), patient, doctor: patient.professional, sendReminder: true, notes: 'Retorno' } } }],
  [/\/anamnesis-templates$/, () => ({ templates: ['Anamnese facial', 'Pele e hábitos', 'Avaliação inicial'].map((name, i) => ({ _id: `t${i}`, name, questions: anamnesisQuestions })) })],
  [/\/anamnes[ei]s\/patient\/\w+$/, () => { const list = [['Anamnese facial', 'Preenchido', -20], ['Pele e hábitos', 'Pendente', -1], ['Avaliação inicial', 'Expirado', -60]].map(([name, state, day], i) => ({ _id: `n${i}`, template: { _id: `t${i}`, name, questions: i ? [] : anamnesisQuestions }, answers: i ? [] : anamnesisAnswers, status: state, createdAt: at(9, 0, day), updatedAt: at(9, 0, day), responseDate: state === 'Preenchido' ? at(9, 0, day) : null, patientAccessToken: `t${i}`, patientAccessTokenExpires: at(9, 0, day + 7) })); return { anamneses: [...sentAnamneses, ...list].map(item => ({ ...item, ...renewed.get(item._id) })), pagination: page(3 + sentAnamneses.length) } }],
  [/\/schedule-blocks$/, () => ({ scheduleBlocks: blocks, pagination: page(blocks.length) })],
  [/\/procedures$/, () => ({ procedures, pagination: page(6) })],
  [/financeiro\/contas$/, () => ({ contas, accounts: contas, items: contas, pagination: page(9) })],
  [/clinics?\/(me|cl1)$/, () => ({ clinic, ...clinic })],
]
// Só o primeiro paciente tem anotações: nos outros aparece o convite para escrever.
const noteAuthors = [{ _id: 'u1', name: 'Ana Souza' }, { _id: 'u2', name: 'Dr. Carlos Mendes' }]
const patientNotes = [
  [1, true, -40, '**Alergia a látex.** Usar sempre luva de nitrilo.'],
  [0, false, 0, 'Prefere horário depois das 18h.\n\nPediu para avisar **um dia antes**, sempre pelo WhatsApp.'],
  [1, false, -3, '### Próxima sessão\n\n- Olheiras com ácido hialurônico\n- Rever a testa em 15 dias\n- Tirar foto de frente e de perfil\n\nFicou satisfeito com o resultado do preenchimento.'],
  [0, false, -48, 'Veio pela indicação da irmã, que também é paciente.'],
].map(([who, isPinned, day, content], i) => ({ _id: `nt${i}`, patient: 'p1', author: noteAuthors[who], isPinned, content, createdAt: at(10, 15, day) }))
function noteRoutes(path, method, body) {
  const one = path.match(/\/patients\/notes\/(\w+)$/)?.[1]
  const patient = path.match(/\/patients\/(\w+)\/notes$/)?.[1]
  const index = patientNotes.findIndex(note => note._id === one)
  if (one && method === 'delete') return { deleted: Boolean(patientNotes.splice(index, 1).length) }
  if (one) { patientNotes[index] = { ...patientNotes[index], ...body }; return { note: patientNotes[index] } }
  if (method === 'post') { const note = { _id: `nt${Date.now()}`, patient, author: noteAuthors[0], isPinned: false, createdAt: new Date().toISOString(), ...body }; patientNotes.push(note); return { note } }
  const list = patientNotes.filter(note => note.patient === patient).sort((a, b) => b.isPinned - a.isPinned || new Date(b.createdAt) - new Date(a.createdAt))
  return { notes: list, pagination: page(list.length) }
}
// Galeria: desenhos do sistema no lugar de fotos, nada de gente de verdade.
let folders = [{ _id: 'fd1', name: 'Olheiras' }, { _id: 'fd2', name: 'Preenchimento labial' }, { _id: 'fd3', name: 'Documentos' }]
let photos = [[0, 'frente', 2, 'depois', 'fd1', 'Retorno de 30 dias'], [0, 'olhos', 2, 'depois', 'fd1', 'Olheira bem mais clara'], [0, 'boca', 2, 'retorno', 'fd2'], [-31, 'frente', 1, '', 'fd1'], [-31, 'olhos', 1, 'retorno', 'fd1'], [-31, 'boca', 1, 'depois', 'fd2', 'Logo depois da aplicação'], [-31, 'testa', 1, ''], [-62, 'frente', 0, 'antes', 'fd1', 'Antes de começar'], [-62, 'olhos', 0, 'antes', 'fd1', 'Olheira marcada dos dois lados'], [-62, 'boca', 0, 'antes', 'fd2'], [-62, 'testa', 0, 'antes']]
  .map(([day, shot, take, moment, galleryFolder = null, description = ''], i) => { const url = `/fotos/${shot}${take}.jpg`; return { _id: `f${i}`, fileType: 'image', galleryFolder, createdAt: at(15, i, day), thumbnailUrl: url, originalUrl: url, uploadedBy: { _id: 'me', name: 'Ana Souza' }, metadata: { originalName: `IMG_20${30 + i}.jpg`, description, tags: [moment, shot === 'frente' ? 'frontal' : ''].filter(Boolean), sizeBytes: 1840000 } } })
photos.push({ _id: 'f90', fileType: 'pdf', galleryFolder: 'fd3', createdAt: at(9, 0, -62), metadata: { originalName: 'Exame de sangue.pdf', tags: [], sizeBytes: 420000 } })
function galleryRoutes(path, method, params = {}, body) {
  const id = path.split('/').pop()
  if (path.includes('/item/')) { const item = photos.find(({ _id }) => _id === id); return { item: { ...item, signedUrl: item.originalUrl, linkedAppointments: [] } } }
  if (path.includes('/custom-folders')) {
    if (method === 'post') { const folder = { _id: `fd${Date.now()}`, name: body.name }; folders.push(folder); return { folder } }
    if (method === 'patch') return { folder: Object.assign(folders.find(({ _id }) => _id === id), body) }
    if (method === 'delete') { folders = folders.filter(({ _id }) => _id !== id); photos.forEach(item => { if (item.galleryFolder === id) item.galleryFolder = null }); return {} }
    return { folders: path.includes('/p1/') ? folders.map(folder => { const own = photos.filter(item => item.galleryFolder === folder._id); return { ...folder, fileCount: own.length, cover: own[0] || null } }) : [] }
  }
  if (path.endsWith('/tags')) return { tags: ['antes', 'depois', 'retorno', 'frontal'].map(name => ({ name })) }
  if (path.endsWith('/files/folder')) { photos.forEach(item => { if (body.uploadIds.includes(item._id)) item.galleryFolder = body.folderId }); return {} }
  if (method === 'patch') { const file = photos.find(({ _id }) => _id === id); Object.assign(file.metadata, body); return { file } }
  const { folderId, fileType = 'image', search = '', tags = '', from, to } = params
  const found = path.includes('/p1/') ? photos.filter(item => (!folderId || item.galleryFolder === folderId) && (fileType === 'all' || item.fileType === fileType) && (!tags || tags.split(',').some(tag => item.metadata.tags.includes(tag))) && (!from || item.createdAt >= from) && (!to || item.createdAt < to) && plain(`${item.metadata.description} ${item.metadata.tags} ${item.metadata.originalName}`).includes(plain(search))).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : []
  return { files: found, pagination: page(found.length) }
}
/** Rota sem dado próprio devolve listas vazias: a tela mostra o estado vazio real. */
export function respond({ url = '', params, method, data }) {
  const path = url.split('?')[0]
  if (/\/patients\/(\w+\/notes|notes\/\w+)$/.test(path)) return noteRoutes(path, method, JSON.parse(data || '{}'))
  if (/\/consent-terms\/patient\/\w+(\/tc\d+(\/[\w-]+)?)?$/.test(path) && method !== 'post' || /\/tc\d+\/[\w-]+$/.test(path)) return termRoutes(path)
  if (/\/gallery\//.test(path)) return galleryRoutes(path, method, params, typeof data === 'string' ? JSON.parse(data) : data)
  const photo = method === 'delete' && path.match(/\/uploads\/(f\d+)$/)
  if (photo) { photos = photos.filter(({ _id }) => _id !== photo[1]); return {} }
  if (path.endsWith('/whatsapp/connection')) return { status: 'connected' }
  if (path.includes('/facial-plannings')) return planningRoutes(path, method, JSON.parse(data || '{}'))
  if (/\/budgets(\/|$)/.test(path)) return budgetRoutes(path, method, JSON.parse(data || '{}'))
  const added = method === 'post' && path.match(/\/patients\/(p\d+)\/procedures$/)
  if (added) {
    const { procedureId, quantity = 1, discountValue = 0 } = JSON.parse(data || '{}')
    const { name, price } = procedures.find(item => item._id === procedureId)
    addedProcedures.push({ _id: `add${addedProcedures.length}`, patientId: added[1], procedureId, name, quantity, unitType: null, originalValue: price * quantity, finalValue: price * quantity - discountValue, assignedAt: new Date().toISOString() })
    return { patient: withProcedures(people.find(p => p._id === added[1])) }
  }
  // Mudar a situação vale enquanto a página estiver aberta.
  const edited = method === 'patch' && appointments.find(a => path.endsWith(`/appointments/${a._id}`))
  if (edited) Object.assign(edited, JSON.parse(data || '{}'))
  const saved = method === 'patch' && people.find(p => path.endsWith(`/patients/${p._id}`))
  if (saved) return { patient: Object.assign(saved, JSON.parse(data || '{}')) }
  const again = method === 'post' && path.match(/\/anamneses\/patient\/\w+\/(\w+)\/resend$/)
  if (again) { renewed.set(again[1], { status: 'Pendente', resentAt: new Date().toISOString(), patientAccessTokenExpires: at(9, 0, 7) }); return { anamnesis: { _id: again[1] } } }
  const gone = method === 'delete' && path.match(/\/appointments\/(vp\d+)$/)
  if (gone) { const item = people.flatMap(visitsOf).find(a => a._id === gone[1]); removed.set(gone[1], { ...item, deletedAt: new Date().toISOString(), deletedBy: 'Ana Souza', deletedById: 'u1' }); return { deleted: true } }
  const back = method === 'post' && path.match(/\/appointments\/(vp\d+)\/restore$/)
  if (back) { const item = removed.get(back[1]); removed.delete(back[1]); return { appointment: item } }
  if (path.endsWith('/appointments/deleted')) return { appointments: [...removed.values()].filter(item => item.patient._id === params?.patientId) }
  if (method === 'post' && /\/anamneses\/patient\/\w+$/.test(path)) {
    const { templateId } = JSON.parse(data || '{}')
    const now = new Date().toISOString()
    const anamnesis = { _id: `novo${sentAnamneses.length}`, template: { _id: templateId, name: TEMPLATE_NAMES[templateId], questions: anamnesisQuestions }, answers: [], status: 'Pendente', createdAt: now, updatedAt: now, patientAccessToken: `novo${sentAnamneses.length}`, patientAccessTokenExpires: at(9, 0, 7) }
    sentAnamneses.unshift(anamnesis)
    return { anamnesis }
  }
  if (method === 'post' && path.endsWith('/v2/patients')) {
    const patient = { ...JSON.parse(data), _id: `p${people.length}`, id: `p${people.length}`, createdAt: new Date().toISOString(), lastAppointment: null, nextAppointment: null, professional: null }
    people.push(patient)
    people.sort((a, b) => a.name.localeCompare(b.name, 'pt'))
    return { patient }
  }
  const match = routes.find(([pattern]) => pattern.test(path))
  return match ? match[1](path, params) : { pagination: page(0), items: [], data: [], units: [], templates: [], settings: [], notifications: [], scheduleBlocks: [] }
}

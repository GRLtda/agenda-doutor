// API de termos para a prévia das abas: só a listagem do paciente é simulada; o resto vem do módulo real
// (que usa o axios simulado de api.js). ?vazio=1 devolve a lista vazia; ?lento=1 atrasa a resposta
// para ver o esqueleto.
export * from '../../src/api/consent-terms.js'

const params = new URLSearchParams(window.location.search)
const empty = params.get('vazio') === '1'
const delay = params.get('lento') === '1' ? 4000 : 250
const terms = empty ? [] : [
  { _id: 't1', status: 'Pendente', createdAt: '2026-11-20T12:00:00Z', patientAccessToken: 'abc', template: { name: 'Termo de uso de imagem' } },
  { _id: 't2', status: 'Assinado', createdAt: '2026-10-05T12:00:00Z', template: { name: 'Consentimento de toxina botulínica' } },
  { _id: 't3', status: 'Assinado', createdAt: '2026-09-12T12:00:00Z', template: { name: 'Consentimento para preenchimento' } },
]
export const getConsentTermsForPatient = () =>
  new Promise((resolve) => setTimeout(() => resolve({ data: terms }), delay))

// Aplicar termo (modal real): modelos, aplicação e acompanhamento simulados.
const wait = (data) => new Promise((resolve) => setTimeout(() => resolve({ data }), 400))
export const getConsentTermOptions = () => wait({
  patient: { name: 'Maria Souza', phone: '+55 11 99999-0000' },
  procedureNames: ['Toxina botulínica'],
  templates: [
    { _id: 'm1', name: 'Consentimento de toxina botulínica', suggested: true, updatedAt: '2026-10-01T12:00:00Z' },
    { _id: 'm2', name: 'Termo de uso de imagem', signed: true, lastSignedAt: '2026-09-10T12:00:00Z' },
  ],
})
export const assignConsentTerm = (patientId, payload) => wait({
  _id: 'novo', status: 'Pendente', createdAt: new Date().toISOString(), deliveryChannel: payload.channel === 'device' ? 'device' : payload.channel,
  patientAccessToken: 'Zk3jP9aQ2mXv7LrT', patientAccessTokenExpires: '2026-12-30T12:00:00Z',
  signLink: 'https://app.agendadoutor.com.br/termo/Zk3jP9aQ2mXv7LrT',
})
export const getConsentTermStatus = () => wait({ status: 'Pendente', createdAt: new Date().toISOString(), expiresAt: '2026-12-30T12:00:00Z' })
export const previewConsentTerm = () => wait({ renderedContent: 'Eu, Maria Souza, declaro que fui informada sobre o procedimento.' })

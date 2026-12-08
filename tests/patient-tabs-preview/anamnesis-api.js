// API de anamnese para a prévia das abas: modelos e aplicação simulados (modal "Aplicar anamnese").
export * from '../../src/api/anamnesis.js'
const wait = (data) => new Promise((resolve) => setTimeout(() => resolve({ data }), 400))
export const getAnamnesisTemplates = () => wait([{ _id: 'q1', name: 'Anamnese geral' }, { _id: 'q2', name: 'Anamnese de harmonização facial' }])
export const assignAnamnesis = () => wait({ _id: 'an1', patientAccessToken: 'Zk3jP9aQ2mXv7LrT', notificationSent: false })

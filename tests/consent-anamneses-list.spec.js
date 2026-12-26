// Lista de anamneses da clínica (/anamneses). Documentação: docs/termos-e-anamneses.md#listagens
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import AnamnesesListView from '@/views/pages/anamneses/AnamnesesListView.vue'
import { dateGroup, deadline } from '@/utils/clinicRecords'
import { usePermissionsStore } from '@/stores/permissions'
import { useCrmStore } from '@/stores/crm'
import { grantAllPermissions } from './helpers/grantAllPermissions'

const api = vi.hoisted(() => ({ getAllAnamneses: vi.fn(), getAnamnesisForPatient: vi.fn(), resendAnamnesis: vi.fn(), downloadAnamnesisPdf: vi.fn() }))
const patients = vi.hoisted(() => ({ searchPatients: vi.fn() }))
const route = vi.hoisted(() => ({ query: {} }))
vi.mock('@/api/anamnesis', async original => ({ ...await original(), ...api }))
vi.mock('@/api/patients', async original => ({ ...await original(), ...patients }))
vi.mock('@/services/firebase', () => ({ default: {}, auth: {} }))
vi.mock('vue-router', async original => ({ ...await original(), useRoute: () => route }))

const DAY = 86400000
const from = days => new Date(Date.now() + days * DAY).toISOString()
const row = (_id, patientName, status, extra = {}) => ({ _id, patientId: `p-${_id}`, patientName, patientPhone: '81900001000', templateName: 'Anamnese facial', status, assignedDate: from(0), expirationDate: from(3), anamnesisLink: `https://exemplo.test/anamnese/${_id}`, whatsappNotified: true, ...extra })
const rows = [
  row('a1', 'Alice Monteiro', 'Preenchido'),
  row('a2', 'Caio Fernandes', 'Pendente', { whatsappNotified: false }),
  row('a3', 'Elisa Brandão', 'Expirado', { assignedDate: from(-1), expirationDate: from(-4) }),
]
const answers = { data: [{ _id: 'a1', updatedAt: '2026-12-10T12:00:00Z', template: { _id: 't1', questions: [{ qId: 'q1', title: 'Tem alergia?' }] }, answers: [{ qId: 'q1', answer: true }] }] }
const serve = (list = rows) => api.getAllAnamneses.mockImplementation(async (page, limit, status, search) => {
  const found = list.filter(item => (status === 'Todos' || (status === 'Ativos' ? item.status !== 'Expirado' : item.status === status)) && item.patientName.toLowerCase().includes(search.toLowerCase()))
  return { data: { data: found.slice((page - 1) * limit, page * limit), total: found.length } }
})

const wrappers = []
async function open({ permissions } = {}) {
  const pinia = grantAllPermissions(createPinia())
  if (permissions) usePermissionsStore().applyFromServer({ permissionsVersion: 'x', permissions, permissionScopes: {}, isOwner: false })
  useCrmStore().status = 'connected'
  const wrapper = mount(AnamnesesListView, { attachTo: document.body, global: { plugins: [pinia], stubs: { AssignAnamnesisModal: { name: 'AssignAnamnesisModal', props: ['patientId', 'patientName'], template: '<div class="assign" />' }, RouterLink: { props: ['to'], template: '<a><slot /></a>' } } } })
  wrappers.push(wrapper)
  await flushPromises()
  return wrapper
}
const button = (wrapper, text) => wrapper.findAll('button').find(item => item.text().includes(text))
const onBody = text => [...document.body.querySelectorAll('button')].find(item => item.textContent.includes(text))
const people = wrapper => wrapper.findAll('.split-row strong').map(item => item.text())

beforeEach(() => { serve(); api.getAnamnesisForPatient.mockResolvedValue(answers); route.query = {} })
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()); vi.useRealTimers() })

describe('Anamneses da clínica', () => {
  it('mostra os números, separa por data e já abre a primeira com as respostas', async () => {
    const wrapper = await open()
    expect(wrapper.findAll('.overview button strong').map(item => item.text())).toEqual(['1', '1', '1'])
    expect(wrapper.get('.total strong').text()).toBe('3')
    expect(wrapper.findAll('h3').map(item => item.text())).toEqual(['Hoje', 'Ontem'])
    expect(people(wrapper)).toEqual(['Alice Monteiro', 'Caio Fernandes', 'Elisa Brandão'])
    expect(api.getAnamnesisForPatient).toHaveBeenCalledWith('p-a1')
    for (const part of ['Respondida em 10/12/2026', 'Tem alergia?', 'Sim', 'PDF', 'Ver ficha']) expect(wrapper.text()).toContain(part)
    expect(button(wrapper, 'Copiar link')).toBeUndefined()
    expect(button(wrapper, 'Enviar de novo')).toBeUndefined()
  })

  it('o número filtra e Limpar volta; dá para esconder as expiradas', async () => {
    const wrapper = await open()
    await button(wrapper, 'Expiradas').trigger('click')
    await flushPromises()
    expect(people(wrapper)).toEqual(['Elisa Brandão'])
    await button(wrapper, 'Limpar').trigger('click')
    await flushPromises()
    await button(wrapper, 'Esconder expiradas').trigger('click')
    await flushPromises()
    expect(api.getAllAnamneses).toHaveBeenLastCalledWith(1, 30, 'Ativos', '')
    expect(people(wrapper)).toEqual(['Alice Monteiro', 'Caio Fernandes'])
    expect(button(wrapper, 'Mostrar expiradas')).toBeDefined()
  })

  it('abre já filtrada pelo endereço, como o Resumo manda', async () => {
    route.query = { status: 'Pendente' }
    expect(people(await open())).toEqual(['Caio Fernandes'])
  })

  it('busca com uma espera e diz quando não acha', async () => {
    const wrapper = await open()
    vi.useFakeTimers()
    await wrapper.get('.opener').trigger('click')
    await wrapper.get('input[type="search"]').setValue('zzz')
    await vi.advanceTimersByTimeAsync(299)
    expect(api.getAllAnamneses).not.toHaveBeenCalledWith(1, 30, 'Todos', 'zzz')
    await vi.advanceTimersByTimeAsync(10)
    await flushPromises()
    expect(api.getAllAnamneses).toHaveBeenCalledWith(1, 30, 'Todos', 'zzz')
    expect(wrapper.text()).toContain('Nada com “zzz”')
  })

  it('a pendente copia o link e envia de novo só depois de perguntar', async () => {
    api.resendAnamnesis.mockResolvedValue({ data: { patientAccessTokenExpires: from(7), resentAt: from(0) } })
    const wrapper = await open()
    await button(wrapper, 'Caio').trigger('click')
    expect(wrapper.text()).toContain('O link não foi pelo WhatsApp')
    expect(button(wrapper, 'Copiar link')).toBeDefined()
    await button(wrapper, 'Enviar de novo').trigger('click')
    await flushPromises()
    expect(api.resendAnamnesis).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('Caio recebe o link pelo WhatsApp')
    onBody('Sim').click()
    await flushPromises()
    expect(api.resendAnamnesis).toHaveBeenCalledWith('p-a2', 'a2', { sendNotification: true })
    expect(wrapper.text()).toContain('Vence em 7 dias')
    expect(wrapper.text()).not.toContain('O link não foi pelo WhatsApp')
  })

  it('sem link para copiar, a tela não manda copiar', async () => {
    serve([row('a2', 'Caio Fernandes', 'Pendente', { whatsappNotified: false, anamnesisLink: '' })])
    const wrapper = await open()
    expect(wrapper.text()).toContain('O link não foi pelo WhatsApp.')
    expect(wrapper.text()).not.toContain('Copie')
    expect(button(wrapper, 'Copiar link')).toBeUndefined()
  })

  it('a expirada só envia de novo e, renovada, continua na tela', async () => {
    route.query = { status: 'Expirado' }
    api.resendAnamnesis.mockResolvedValue({ data: { patientAccessTokenExpires: from(7), resentAt: from(0) } })
    const wrapper = await open()
    expect(button(wrapper, 'Copiar link')).toBeUndefined()
    await button(wrapper, 'Enviar de novo').trigger('click')
    await flushPromises()
    onBody('Sim').click()
    await flushPromises()
    expect(people(wrapper)).toEqual(['Elisa Brandão'])
    expect(button(wrapper, 'Copiar link')).toBeDefined()
  })

  it('Aplicar pergunta para quem e abre o painel do paciente', async () => {
    patients.searchPatients.mockResolvedValue({ data: { data: [{ _id: 'p9', name: 'Tatiane Borges', phone: '81900002000' }] } })
    const wrapper = await open()
    await button(wrapper, 'Aplicar').trigger('click')
    await flushPromises()
    onBody('Tatiane Borges').click()
    await flushPromises()
    expect(wrapper.getComponent({ name: 'AssignAnamnesisModal' }).props()).toEqual({ patientId: 'p9', patientName: 'Tatiane Borges' })
  })

  it('quem só vê não aplica nem envia, mas copia o link', async () => {
    route.query = { status: 'Pendente' }
    const wrapper = await open({ permissions: ['anamneses.view'] })
    expect(button(wrapper, 'Aplicar')).toBeUndefined()
    expect(button(wrapper, 'Enviar de novo')).toBeUndefined()
    expect(wrapper.text()).not.toContain('Ver ficha')
    expect(button(wrapper, 'Copiar link')).toBeDefined()
  })

  it('vazia convida; com falha, mostra o motivo e tenta de novo', async () => {
    serve([])
    const blank = await open()
    expect(blank.text()).toContain('Nenhuma anamnese aplicada')
    expect(blank.find('.overview').exists()).toBe(false)
    expect(blank.findAll('h1, h2').map(item => item.text())).toEqual(['Anamneses'])
    api.getAllAnamneses.mockRejectedValue(new Error('rede'))
    const failed = await open()
    expect(failed.get('[role="alert"]').text()).toContain('não carregaram')
    serve()
    await button(failed, 'Tentar de novo').trigger('click')
    await flushPromises()
    expect(people(failed)).toHaveLength(3)
  })

  it('se as respostas falham, o erro fica no lugar delas', async () => {
    api.getAnamnesisForPatient.mockRejectedValue(new Error('rede'))
    const failed = await open()
    expect(failed.get('.detail [role="alert"]').text()).toContain('As respostas não carregaram')
  })

  it.each(['Preenchido', 'Pendente', 'Expirado', '404'])('paciente excluído (%s) só mostra a frase', async kind => {
    if (kind === '404') api.getAnamnesisForPatient.mockRejectedValue({ response: { status: 404, data: {} } })
    else serve([row('a9', 'Paciente excluído', kind, { patientId: '', patientPhone: '' })])
    const wrapper = await open()
    expect(wrapper.text()).toContain('Este paciente foi excluído. A anamnese dele não abre mais por aqui.')
    expect(wrapper.text()).not.toContain('Ver ficha')
    for (const text of ['PDF', 'Copiar link', 'Enviar de novo', 'Tentar de novo']) expect(button(wrapper, text)).toBeUndefined()
  })
})

describe('Datas das listas da clínica', () => {
  const now = new Date(2026, 11, 26, 9)
  it('agrupa por hoje, ontem, semana, mês e ano', () => {
    const days = [[2026, 11, 26, 8], [2026, 11, 25, 23], [2026, 11, 20, 9], [2026, 11, 3], [2025, 10, 30]].map(parts => dateGroup(new Date(...parts), now))
    expect(days).toEqual(['Hoje', 'Ontem', 'Últimos 7 dias', 'Dezembro', 'Novembro de 2025'])
    expect(dateGroup(null, now)).toBe('Sem data')
  })
  it('diz quanto falta ou há quanto tempo venceu', () => {
    const texts = [[2026, 11, 26, 18], [2026, 11, 27, 8], [2027, 0, 2], [2026, 11, 26, 7], [2026, 11, 14]].map(parts => deadline(new Date(...parts), now))
    expect(texts).toEqual(['Vence hoje', 'Vence amanhã', 'Vence em 7 dias', 'Venceu hoje', 'Venceu há 12 dias'])
    expect(deadline(null, now)).toBe('')
  })
})

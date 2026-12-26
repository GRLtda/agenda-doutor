import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'

const mocks = vi.hoisted(() => ({ route: null, push: vi.fn(), replace: vi.fn(), success: vi.fn(), api: { getRuns: vi.fn(), getRunById: vi.fn(), getWorkflows: vi.fn(), cancelRun: vi.fn() } }))
vi.mock('@/api/workflows', () => ({ default: mocks.api }))
vi.mock('vue-router', () => ({ useRoute: () => mocks.route, useRouter: () => ({ push: mocks.push, replace: mocks.replace }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => ({ success: mocks.success, error: vi.fn() }) }))

import WorkflowRunsView from '@/views/pages/workflows/WorkflowRunsView.vue'
import { usePermissionsStore } from '@/stores/permissions'
import { grantAllPermissions } from './helpers/grantAllPermissions'

const at = days => new Date(Date.now() - days * 864e5).toISOString()
const run = (_id, status, days, more = {}) => ({ _id, definitionId: 'w1', status, workflowName: 'Retorno', patientName: `Pessoa ${_id}`, appointment: null, startedAt: at(days), lastActivityAt: at(days), currentNodeKeys: [], currentNodes: [], ...more })
const all = [run('r1', 'waiting', 0, { currentNodes: [{ key: 'b', label: 'Esperar 7 dias' }] }), run('r2', 'failed', 1), run('r3', 'completed', 1), run('r4', 'canceled', 30)]
const page = (runs, more = {}) => ({ data: { data: { runs, activeCount: 1, pagination: { page: 1, limit: 30, total: runs.length, pages: 1 }, ...more } } })
const answer = ({ status }) => Promise.resolve(page(all.filter(item => !status || item.status === status)))
const failed = { _id: 's1', nodeKey: 'c', nodeType: 'send.whatsapp_template', label: 'Enviar mensagem', status: 'failed', attempt: 3, startedAt: at(1), error: 'Não foi possível concluir esta etapa.' }

let wrapper
beforeEach(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
  globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} }
  mocks.route = reactive({ query: {} })
  mocks.api.getRuns.mockImplementation(answer)
  mocks.api.getWorkflows.mockResolvedValue({ data: { data: { definitions: [{ _id: 'w1', name: 'Retorno' }] } } })
  mocks.api.getRunById.mockImplementation(id => Promise.resolve({ data: { data: { run: all.find(item => item._id === id), steps: id === 'r2' ? [failed] : [], graph: null } } }))
  mocks.api.cancelRun.mockResolvedValue({})
})
afterEach(() => { wrapper?.unmount(); wrapper = null })
async function render(permissions) {
  grantAllPermissions()
  if (permissions) usePermissionsStore().applyFromServer({ permissionsVersion: 'ver', permissions, permissionScopes: Object.fromEntries(permissions.map(key => [key, 'all'])), isOwner: false })
  wrapper = mount(WorkflowRunsView, { attachTo: document.body, global: { stubs: { WorkflowActionDialog: true, WorkflowAppointmentPreview: true, AppDropdownActions: { template: '<div><slot :close="() => {}" /></div>' } } } })
  await flushPromises()
}
const button = text => wrapper.findAll('button').find(item => item.text() === text)
const rows = () => wrapper.findAll('section[aria-label] li .split-row, section[aria-label] li > button')

describe('Execuções', () => {
  it('separa por dia e conta cada situação', async () => {
    await render()
    expect(wrapper.findAll('h3').slice(0, 2).map(item => item.text())).toEqual(['Hoje', 'Ontem'])
    expect(rows()[0].text()).toContain('Retorno · Esperar 7 dias')
    expect(wrapper.findAll('.overview button').map(item => item.text().replace(/\D/g, ''))).toEqual(['1', '1', '1', '1'])
  })

  it('situações que ficam juntas no topo viram um pedido para cada', async () => {
    await render()
    mocks.api.getRuns.mockClear()
    await wrapper.findAll('.overview button').at(-1).trigger('click')
    await flushPromises()
    expect(mocks.api.getRuns.mock.calls.map(([{ status }]) => status)).toEqual(['canceled', 'interrupted', 'restarted'])
    expect(rows()).toHaveLength(1)
  })

  it('leva a automação do endereço para todos os pedidos', async () => {
    mocks.route.query = { definitionId: 'w1' }
    await render()
    expect(mocks.api.getRuns.mock.calls.every(([params]) => params.definitionId === 'w1')).toBe(true)
    expect(wrapper.get('h2').text()).toBe('Retorno')
  })

  it('abre a do endereço e explica a mensagem que não saiu', async () => {
    mocks.route.query = { run: 'r2' }
    await render()
    const detail = wrapper.get('.run-details')
    expect(detail.text()).toContain('A mensagem do WhatsApp não saiu')
    expect(detail.text()).toContain('3ª tentativa')
    await button('Histórico de envios').trigger('click')
    expect(mocks.push).toHaveBeenCalledWith({ name: 'marketing-logs' })
  })

  it('a que abriu sozinha continua aberta quando chega outra', async () => {
    await render()
    expect(wrapper.get('.run-details').text()).toContain('Pessoa r1')
    mocks.api.getRuns.mockImplementation(params => answer(params).then(({ data }) => page([run('r9', 'running', -0.0001), ...data.data.runs])))
    mocks.api.getRunById.mockImplementation(id => Promise.resolve({ data: { data: { run: run(id, 'running', 0), steps: [], graph: null } } }))
    await wrapper.get('[aria-label="Atualizar execuções"]').trigger('click')
    await flushPromises()
    expect(rows()[0].text()).toContain('Pessoa r9')
    expect(wrapper.get('.run-details').text()).toContain('Pessoa r1')
  })

  it.each(['canceled', 'completed'])('continua aberta quando sai do filtro (%s)', async status => {
    await render()
    await wrapper.findAll('.overview button')[0].trigger('click')
    await flushPromises()
    expect(wrapper.get('.run-details').text()).toContain('Pessoa r1')
    mocks.api.getRuns.mockResolvedValue(page([run('r8', 'running', 0)]))
    mocks.api.getRunById.mockImplementation(id => Promise.resolve({ data: { data: { run: run(id, id === 'r1' ? status : 'running', 0), steps: [], graph: null } } }))
    await wrapper.get('[aria-label="Atualizar execuções"]').trigger('click')
    await flushPromises()
    expect(rows()).toHaveLength(1)
    expect(wrapper.get('.run-details').text()).toContain('Pessoa r1')
    mocks.api.getRuns.mockResolvedValue(page([]))
    await wrapper.get('[aria-label="Atualizar execuções"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('.run-details').text()).toContain('Pessoa r1')
  })

  it('busca pelo código a do endereço que não está na lista', async () => {
    mocks.route.query = { run: 'antiga' }
    mocks.api.getRunById.mockResolvedValue({ data: { data: { run: run('antiga', 'completed', 200), steps: [], graph: null } } })
    await render()
    expect(mocks.api.getRunById).toHaveBeenCalledWith('antiga')
    expect(wrapper.get('.run-details').text()).toContain('Pessoa antiga')
  })

  it('avisa quando a do endereço não existe e não abre outra no lugar', async () => {
    mocks.route.query = { run: 'sumiu' }
    mocks.api.getRunById.mockRejectedValue(new Error('404'))
    await render()
    expect(wrapper.get('.run-details [role="alert"]').text()).toContain('Não encontramos esta execução')
    expect(mocks.api.getRunById.mock.calls.every(([id]) => id === 'sumiu')).toBe(true)
  })

  it('só para depois de confirmar', async () => {
    await render()
    await button('Parar esta execução').trigger('click')
    expect(mocks.api.cancelRun).not.toHaveBeenCalled()
    await button('Parar').trigger('click')
    await flushPromises()
    expect(mocks.api.cancelRun).toHaveBeenCalledWith('r1')
  })

  it('quem só pode ver não para nada nem recebe atalho do marketing', async () => {
    mocks.route.query = { run: 'r2' }
    await render(['workflows.view'])
    expect(wrapper.find('.dropdown-item.delete').exists()).toBe(false)
    expect(button('Histórico de envios')).toBeUndefined()
    expect(button('Ver conexão')).toBeUndefined()
    await rows()[0].trigger('click')
    await flushPromises()
    expect(wrapper.get('.run-details').text()).toContain('Aguardando')
    expect(button('Parar esta execução')).toBeUndefined()
  })

  it('mostra o erro e tenta de novo', async () => {
    mocks.api.getRuns.mockRejectedValue(new Error('sem rede'))
    await render()
    expect(wrapper.get('[role="alert"]').text()).toContain('Não carregou')
    mocks.api.getRuns.mockImplementation(answer)
    await button('Tentar de novo').trigger('click')
    await flushPromises()
    expect(rows()).toHaveLength(4)
  })
})

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'

const mocks = vi.hoisted(() => ({ store: null, push: vi.fn(), success: vi.fn(), error: vi.fn(), api: { getWorkflowById: vi.fn(), getRuns: vi.fn() } }))
vi.mock('@/stores/workflows', () => ({ useWorkflowsStore: () => mocks.store }))
vi.mock('@/stores/crmTemplates', () => ({ useCrmTemplatesStore: () => ({ templates: [{ _id: 'm1', name: 'Volte sempre' }], fetchTemplates: vi.fn() }) }))
vi.mock('@/stores/procedures', () => ({ useProceduresStore: () => ({ procedures: [], fetchProcedures: vi.fn() }) }))
vi.mock('@/api/workflows', () => ({ default: mocks.api }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('@/lib/toast', () => ({ useToast: () => ({ success: mocks.success, error: mocks.error, info: vi.fn() }) }))

import WorkflowsListView from '@/views/pages/workflows/WorkflowsListView.vue'
import { usePermissionsStore } from '@/stores/permissions'
import { grantAllPermissions } from './helpers/grantAllPermissions'

const graph = {
  nodes: [{ key: 'a', family: 'trigger', type: 'appointment.canceled', config: {} }, { key: 'b', family: 'action', type: 'send.whatsapp_template', config: { templateId: 'm1' } }],
  edges: [{ key: 'ab', source: 'a', target: 'b' }],
}
const Dialog = { name: 'WorkflowActionDialog', props: ['action', 'ids', 'workflowName'], emits: ['close', 'complete'], template: '<div class="dialog" />' }
let wrapper
let visit = 0 // cada teste com a sua data: os passos ficam guardados entre visitas
beforeEach(() => {
  Element.prototype.animate = undefined
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
  mocks.api.getWorkflowById.mockResolvedValue({ data: { data: { definition: { draftGraph: graph } } } })
  mocks.api.getRuns.mockResolvedValue({ data: { data: { runs: [] } } })
})
afterEach(() => { wrapper?.unmount(); wrapper = null })

async function render({ canEdit = true, workflows, stamp = `${++visit}` } = {}) {
  mocks.store = reactive({
    loading: false,
    error: null,
    workflows: workflows || [
      { _id: 'w1', name: 'Lembrete', description: '', isActive: true, status: 'active', updatedAt: stamp, lastExecution: { status: 'failed', startedAt: new Date().toISOString() } },
      { _id: 'w2', name: 'Retorno', description: '', isActive: false, status: 'draft', updatedAt: stamp },
    ],
    fetchWorkflows: vi.fn().mockResolvedValue([]),
  })
  grantAllPermissions()
  if (!canEdit) usePermissionsStore().applyFromServer({ permissionsVersion: 'ver', permissions: ['workflows.view'], permissionScopes: { 'workflows.view': 'all' }, isOwner: false })
  wrapper = mount(WorkflowsListView, {
    attachTo: document.body,
    global: { stubs: { WorkflowActionDialog: Dialog, WorkflowCatalog: true, StepDrawer: true, AppDropdownActions: { template: '<div><slot :close="() => {}" /></div>' } } },
  })
  await flushPromises()
}
const button = text => wrapper.findAll('button').find(item => item.text() === text)
const rows = () => wrapper.findAll('.automations li button')
const dialog = () => wrapper.findComponent(Dialog)

describe('Lista de automações', () => {
  it('separa por situação e diz cada uma em uma frase', async () => {
    await render()
    expect(wrapper.findAll('.automations section').map(item => item.attributes('aria-label'))).toEqual(['Ligadas', 'Rascunhos'])
    expect(rows()).toHaveLength(2)
    expect(rows()[0].text()).toContain('Quando uma consulta é cancelada, manda “Volte sempre” no WhatsApp.')
    expect(rows()[0].text()).toContain('Falhou')
    expect(wrapper.text()).not.toMatch(/\d+ workflows/)
  })

  it('marca várias e usa a barra flutuante com Ligar, Desligar e Excluir', async () => {
    await render()
    expect(document.body.querySelector('.selection-bar')).toBeNull()
    await button('Selecionar').trigger('click')
    await button('Marcar todas').trigger('click')
    const bar = document.body.querySelector('.selection-bar.is-floating')
    expect(bar).not.toBeNull()
    expect(bar.textContent).toContain('automações selecionadas')
    const items = [...bar.querySelectorAll('.dropdown-item')]
    expect(items.map(item => item.textContent.trim())).toEqual(['Ligar', 'Desligar', 'Excluir'])
    for (const [i, action] of ['activate', 'deactivate', 'archive'].entries()) {
      items[i].click()
      await flushPromises()
      expect(dialog().props()).toMatchObject({ action, ids: ['w1', 'w2'] })
      dialog().vm.$emit('close')
      await flushPromises()
    }
  })

  it('depois da ação, só o que falhou continua marcado', async () => {
    await render()
    await button('Selecionar').trigger('click')
    await button('Marcar todas').trigger('click')
    document.body.querySelector('.selection-bar .dropdown-item').click()
    await flushPromises()
    dialog().vm.$emit('complete', { action: 'activate', results: [{ id: 'w1', success: true }, { id: 'w2', success: false, message: 'Falta um passo.' }] })
    await flushPromises()
    expect(rows().map(row => row.attributes('aria-checked'))).toEqual(['false', 'true'])
    expect(mocks.success).toHaveBeenCalledWith('1 automação ligada.')
    expect(mocks.error).toHaveBeenCalledWith('1 automação não mudou. Falta um passo.')
  })

  it('a chave pergunta antes de desligar e volta se a pessoa desiste', async () => {
    await render()
    const power = () => wrapper.get('.power')
    expect(power().text()).toContain('Ligada')
    await power().get('.switch-input').trigger('click')
    expect(dialog().props()).toMatchObject({ action: 'deactivate', ids: ['w1'], workflowName: 'Lembrete' })
    expect(power().text()).toContain('Desligada')
    dialog().vm.$emit('close')
    await flushPromises()
    expect(power().text()).toContain('Ligada')
  })

  it('o número filtra e dois cliques abrem os passos', async () => {
    await render()
    await wrapper.findAll('.overview button').find(item => item.text().includes('Rascunhos')).trigger('click')
    expect(rows()).toHaveLength(1)
    await rows()[0].trigger('dblclick')
    expect(mocks.push).toHaveBeenCalledWith('/workflows/w2')
  })

  it('quem só pode ver não encontra nenhuma ação', async () => {
    await render({ canEdit: false })
    expect(rows()).toHaveLength(2)
    expect(wrapper.find('.switch-input').exists()).toBe(false)
    expect(wrapper.find('.dropdown-item').exists()).toBe(false)
    for (const text of ['Selecionar', 'Modelos prontos', 'Nova automação', 'Editar passos']) expect(button(text)).toBeUndefined()
    expect(button('Ver passos')).toBeDefined()
  })

  it('lê as últimas vezes de novo depois de ligar, desligar ou parar', async () => {
    await render()
    for (const [i, done] of [{ action: 'deactivate', mode: 'new_only', results: [{ id: 'w1', success: true }] }, { action: 'activate', results: [{ id: 'w1', success: true }] }, { action: 'cancel_runs', canceledCount: 2 }].entries()) {
      await wrapper.get('.power .switch-input').trigger('click')
      expect(mocks.api.getRuns).toHaveBeenCalledTimes(i + 1)
      dialog().vm.$emit('complete', done)
      await flushPromises()
      expect(mocks.api.getRuns).toHaveBeenCalledTimes(i + 2)
    }
  })

  it('não pede os passos outra vez se nada mudou', async () => {
    await render({ stamp: 'igual' })
    wrapper.unmount()
    mocks.api.getWorkflowById.mockClear()
    await render({ stamp: 'igual' })
    expect(mocks.api.getWorkflowById).not.toHaveBeenCalled()
    expect(rows()[0].text()).toContain('manda “Volte sempre”')
    wrapper.unmount()
    await render({ stamp: 'outra' })
    expect(mocks.api.getWorkflowById).toHaveBeenCalledTimes(2)
  })

  it('lê os passos de quatro em quatro e mostra a lista mesmo se eles falharem', async () => {
    mocks.api.getWorkflowById.mockReturnValue(new Promise(() => {}))
    await render({ workflows: Array.from({ length: 9 }, (_, i) => ({ _id: `w${i}`, name: `Automação ${i}`, isActive: true, status: 'active' })) })
    expect(mocks.api.getWorkflowById).toHaveBeenCalledTimes(4)
    wrapper.unmount()
    mocks.api.getWorkflowById.mockRejectedValue(new Error('sem rede'))
    await render()
    expect(rows()).toHaveLength(2)
    expect(wrapper.text()).toContain('Os passos não carregaram.')
  })
})

import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'

const mocks = vi.hoisted(() => ({ store: null, push: vi.fn() }))
vi.mock('@/stores/workflows', () => ({ useWorkflowsStore: () => mocks.store }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('vue-toastification', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }) }))
vi.mock('@/assets/illustrations/workflows-empty.svg?raw', () => ({ default: '<svg></svg>' }))

import WorkflowsListView from '@/views/pages/workflows/WorkflowsListView.vue'
import { grantAllPermissions } from './helpers/grantAllPermissions'

let wrapper
afterEach(() => { wrapper?.unmount(); wrapper = null })

function render() {
  mocks.store = reactive({
    loading: false,
    error: null,
    workflows: [
      { _id: 'w1', name: 'Lembrete', description: '', isActive: true, status: 'published' },
      { _id: 'w2', name: 'Retorno', description: '', isActive: false, status: 'draft' },
    ],
    fetchWorkflows: vi.fn().mockResolvedValue([]),
  })
  grantAllPermissions()
  wrapper = mount(WorkflowsListView, {
    attachTo: document.body,
    global: {
      stubs: { WorkflowListActions: true, WorkflowActionDialog: true, WorkflowCatalog: true, StepDrawer: true, RouterLink: { template: '<a><slot /></a>' }, AppDropdownActions: { template: '<div><slot :close="() => {}" /></div>' } },
    },
  })
}

describe('Lista de workflows', () => {
  it('não mostra a contagem de workflows acima da tabela', async () => {
    render()
    await flushPromises()
    expect(wrapper.text()).not.toMatch(/\d+ workflows/)
    expect(wrapper.find('.workflow-bulk-bar').exists()).toBe(false)
    expect(wrapper.findAll('tr.workflow-row')).toHaveLength(2)
  })

  it('usa a barra de seleção flutuante com Ativar, Inativar e Excluir', async () => {
    render()
    await flushPromises()
    await wrapper.get('thead [role="checkbox"]').trigger('click')
    const bar = document.body.querySelector('.selection-bar.is-floating')
    expect(bar).not.toBeNull()
    expect(bar.textContent).toContain('workflows selecionados')
    const labels = [...bar.querySelectorAll('.dropdown-item')].map((b) => b.textContent.trim())
    expect(labels).toEqual(['Ativar', 'Inativar', 'Excluir'])
  })
})

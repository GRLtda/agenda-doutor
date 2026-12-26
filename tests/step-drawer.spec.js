// StepDrawer: contrato do padrão de sidebar com etapas. Documentação: docs/sidebar-etapas.md
import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { mount } from '@vue/test-utils'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { Calendar } from 'lucide-vue-next'

// O SideDrawer real usa Teleport e ResizeObserver; aqui só importa o contrato dos slots.
vi.mock('@/components/global/SideDrawer.vue', () => ({
  default: {
    name: 'SideDrawer',
    emits: ['close'],
    setup(_, { slots, emit }) {
      const close = () => emit('close')
      return () => h('div', { class: 'drawer-stub' }, [
        slots.header?.({ close }),
        h('div', { class: 'drawer-body' }, slots.default?.({ close })),
        slots.footer?.({ close }),
      ])
    },
  },
}))

const { default: StepDrawer } = await import('@/components/global/StepDrawer.vue')
const { default: StepDrawerAction } = await import('@/components/global/StepDrawerAction.vue')

const steps = [
  { label: 'Resumo', description: '3 procedimentos' },
  { label: 'Recebimento', description: 'R$ 450,00 recebido' },
  { label: 'Saldo pendente', description: 'Quitado' },
]

function build(props = {}, slots = {}) {
  return mount(StepDrawer, {
    props: { title: 'Finalizar atendimento', subtitle: 'Maria · 12/12', steps, step: 1, ...props },
    slots: { default: '<p class="conteudo">Conteúdo</p>', ...slots },
  })
}
const texts = (wrapper, selector) => wrapper.findAll(selector).map((node) => node.text())

describe('StepDrawer', () => {
  it('mostra título, subtítulo, etapas em barras e conteúdo, sem ícone no título', () => {
    const wrapper = build()
    expect(wrapper.find('.sd-title h2').text()).toBe('Finalizar atendimento')
    expect(wrapper.find('.sd-title svg').exists()).toBe(false)
    expect(texts(wrapper, '.sd-step-label')).toEqual(['1. Resumo', '2. Recebimento', '3. Saldo pendente'])
    expect(wrapper.findAll('.sd-step-bar')).toHaveLength(3)
    expect(wrapper.find('.conteudo').exists()).toBe(true)
  })

  it('marca etapa atual e concluídas, e bloqueia as futuras', () => {
    const wrapper = build({ step: 2 })
    const items = wrapper.findAll('.sd-step')
    expect(items[0].classes()).toContain('is-done')
    expect(items[1].classes()).toContain('is-current')
    expect(items[1].attributes('aria-current')).toBe('step')
    expect(items[2].attributes('disabled')).toBeDefined()
  })

  it('só volta para etapas concluídas clicando nas barras', async () => {
    const wrapper = build({ step: 3 })
    await wrapper.findAll('.sd-step')[0].trigger('click')
    expect(wrapper.emitted('update:step')?.[0]).toEqual([1])
  })

  it('tem o X de fechar de dentro (só aparece no celular por CSS) e ele fecha o painel', async () => {
    const wrapper = build()
    const close = wrapper.find('.sd-close')
    expect(close.exists()).toBe(true)
    await close.trigger('click')
    expect(wrapper.emitted('close')).toBeTruthy()
  })

  it('etapa 1: Cancelar fecha; demais: Voltar volta uma etapa', async () => {
    const first = build({ step: 1 })
    expect(first.find('.sd-back-label').text()).toBe('Cancelar')
    await first.find('.sd-back').trigger('click')
    expect(first.emitted('close')).toBeTruthy()

    const second = build({ step: 2 })
    expect(second.find('.sd-back-label').text()).toBe('Voltar')
    await second.find('.sd-back').trigger('click')
    expect(second.emitted('update:step')?.[0]).toEqual([1])
  })

  it('Continuar avança e respeita before-next', async () => {
    const wrapper = build({ step: 1, beforeNext: () => false })
    await wrapper.find('.sd-primary').trigger('click')
    await Promise.resolve()
    expect(wrapper.emitted('update:step')).toBeFalsy()

    const free = build({ step: 1, beforeNext: async () => true })
    await free.find('.sd-primary').trigger('click')
    await new Promise((resolve) => setTimeout(resolve))
    expect(free.emitted('update:step')?.[0]).toEqual([2])
  })

  it('última etapa mostra a ação final e dispara finish', async () => {
    const wrapper = build({ step: 3, finishLabel: 'Salvar alterações' })
    expect(wrapper.find('.sd-primary').text()).toContain('Salvar alterações')
    await wrapper.find('.sd-primary').trigger('click')
    expect(wrapper.emitted('finish')).toBeTruthy()
  })

  it('mostra a faixa de erro e troca o botão final por tentar de novo', () => {
    const wrapper = build({ step: 3, error: 'A conexão caiu antes de salvar.' })
    expect(wrapper.find('.sd-alert').text()).toContain('Não foi possível finalizar.')
    expect(wrapper.find('.sd-alert').text()).toContain('A conexão caiu antes de salvar.')
    expect(wrapper.find('.sd-primary').text()).toContain('Tentar finalizar de novo')
  })

  it('durante o carregamento desabilita Voltar, barras e ação final', async () => {
    const wrapper = build({ step: 3, loading: true })
    expect(wrapper.find('.sd-back').attributes('disabled')).toBeDefined()
    expect(wrapper.find('.sd-primary').attributes('disabled')).toBeDefined()
    await wrapper.find('.sd-primary').trigger('click')
    expect(wrapper.emitted('finish')).toBeFalsy()
    expect(wrapper.findAll('.sd-step')[0].attributes('disabled')).toBeDefined()
  })

  it('first-step mostra Cancelar na primeira etapa disponível e mantém as anteriores sem clique', async () => {
    const wrapper = build({ step: 2, firstStep: 2 })
    expect(wrapper.find('.sd-back-label').text()).toBe('Cancelar')
    expect(wrapper.findAll('.sd-step')[0].attributes('disabled')).toBeDefined()
    await wrapper.find('.sd-back').trigger('click')
    expect(wrapper.emitted('close')).toBeTruthy()
    expect(wrapper.emitted('update:step')).toBeFalsy()
  })

  it('com uma única etapa não mostra as barras e já mostra a ação final', () => {
    const wrapper = build({ steps: [{ label: 'Orçamento' }], finishLabel: 'Importar orçamento' })
    expect(wrapper.find('.sd-steps').exists()).toBe(false)
    expect(wrapper.find('.sd-back-label').text()).toBe('Cancelar')
    expect(wrapper.find('.sd-primary').text()).toContain('Importar orçamento')
  })

  it('hide-finish deixa só o botão da esquerda (painel de leitura)', () => {
    const wrapper = build({ steps: [{ label: '' }], hideFinish: true, cancelLabel: 'Fechar' })
    expect(wrapper.find('.sd-primary').exists()).toBe(false)
    expect(wrapper.find('.sd-row').classes()).toContain('is-solo')
    expect(wrapper.find('.sd-back-label').text()).toBe('Fechar')
  })

  it('actions-footer tira o botão da esquerda e deixa ação final e botões do meio lado a lado', () => {
    const wrapper = mount(StepDrawer, {
      props: { title: 'T', steps: [{ label: '' }], actionsFooter: true, finishLabel: 'Confirmar' },
      slots: {
        'footer-middle': () => [
          h(StepDrawerAction, { label: 'Cancelar', ariaLabel: 'Cancelar agendamento' }),
          h(StepDrawerAction, { label: 'Excluir', ariaLabel: 'Excluir agendamento', iconOnly: true, tone: 'danger' }),
        ],
      },
    })
    expect(wrapper.find('.sd-back').exists()).toBe(false)
    expect(wrapper.find('.sd-row').classes()).toContain('is-actions')
    expect(wrapper.find('.sd-primary').text()).toContain('Confirmar')
    const actions = wrapper.findAll('.sd-middle .sd-action')
    expect(actions.map((a) => a.attributes('aria-label'))).toEqual(['Cancelar agendamento', 'Excluir agendamento'])
    expect(actions[0].text()).toBe('Cancelar')
    expect(actions[1].text()).toBe('')
    expect(actions[1].classes()).toContain('is-danger')
  })

  it('actions-footer com hide-finish mostra só os botões do meio, sem Fechar', () => {
    const wrapper = mount(StepDrawer, {
      props: { title: 'T', actionsFooter: true, hideFinish: true },
      slots: { 'footer-middle': () => h(StepDrawerAction, { label: 'Excluir', iconOnly: true }) },
    })
    expect(wrapper.find('.sd-back').exists()).toBe(false)
    expect(wrapper.find('.sd-primary').exists()).toBe(false)
    expect(wrapper.find('.sd-row').classes()).toEqual(expect.arrayContaining(['is-actions', 'no-primary']))
    expect(wrapper.find('.sd-row').classes()).not.toContain('is-solo')
  })

  it('sem steps o painel tem etapa única, sem barras', () => {
    const wrapper = mount(StepDrawer, { props: { title: 'Painel' }, slots: { default: '<p>x</p>' } })
    expect(wrapper.find('.sd-steps').exists()).toBe(false)
    expect(wrapper.find('.sd-primary').exists()).toBe(true)
  })

  it('botões do meio entram no slot footer-middle, com nome completo e curto', () => {
    const wrapper = mount(StepDrawer, {
      props: { title: 'T', steps, step: 1 },
      slots: {
        'footer-middle': () => h(StepDrawerAction, { icon: Calendar, label: 'Agendar retorno', shortLabel: 'Retorno' }),
      },
    })
    expect(wrapper.find('.sd-row').classes()).toContain('has-middle')
    const action = wrapper.find('.sd-middle .sd-action')
    expect(action.exists()).toBe(true)
    expect(action.attributes('aria-label')).toBe('Agendar retorno')
    expect(action.find('.sd-action-long').text()).toBe('Agendar retorno')
    expect(action.find('.sd-action-short').text()).toBe('Retorno')
  })

  it('a informação à direita só existe quando o slot aside é usado', () => {
    expect(build().find('.sd-aside').exists()).toBe(false)
    const wrapper = build({}, { aside: '<span>Total</span><strong>R$ 450,00</strong>' })
    expect(wrapper.find('.sd-aside').text()).toContain('R$ 450,00')
  })
})

// Varredura: nenhuma tela monta uma sidebar à mão. Só o StepDrawer conhece o SideDrawer.
function listVue(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = `${dir}/${name}`
    if (statSync(path).isDirectory()) return listVue(path)
    return name.endsWith('.vue') ? [path] : []
  })
}

describe('nenhuma sidebar fora do padrão', () => {
  const root = `${process.cwd().replace(/\\/g, '/')}/src`
  const screens = listVue(root).filter((file) => !/\/global\/(StepDrawer|SideDrawer)\.vue$/.test(file))

  it('só o StepDrawer usa <SideDrawer>', () => {
    const offenders = screens.filter((file) => readFileSync(file, 'utf8').includes('<SideDrawer'))
    expect(offenders).toEqual([])
  })

  it('nenhuma tela cria X próprio de sidebar nem rodapé de etapas à mão', () => {
    const offenders = screens.filter((file) => /mobile-close-btn|class="close-btn-header"|step-navigation-footer/.test(readFileSync(file, 'utf8')))
    expect(offenders).toEqual([])
  })
})

describe('sidebars com etapas usam o StepDrawer', () => {
  const root = `${process.cwd().replace(/\\/g, '/')}/`
  const files = [
    'src/components/modals/CheckoutModal.vue',
    'src/components/modals/AddProcedureModal.vue',
    'src/components/modals/BudgetModal.vue',
    'src/components/financeiro/FinanceiroContaDrawer.vue',
    'src/components/pages/dashboard/CreateAppointmentModal.vue',
    'src/components/pages/procedimentos/ProcedureFormDrawer.vue',
    'src/components/modals/ImportBudgetModal.vue',
    'src/components/financeiro/FinanceiroBaixaDrawer.vue',
    'src/components/financeiro/FinanceiroResumoDrawer.vue',
    'src/components/pages/appointments/ImportFacialPlanningDrawer.vue',
    'src/components/pages/pacientes/FacialPlanningNameDrawer.vue',
    'src/components/pages/calendario/ScheduleBlockModal.vue',
    'src/components/pages/calendario/ScheduleBlockConflictResolutionDrawer.vue',
    'src/components/pages/configuracoes/modals/CreateAnamnesisModal.vue',
    'src/components/pages/configuracoes/modals/CreateConsentTermModal.vue',
    'src/components/pages/configuracoes/modals/InviteEmployeeModal.vue',
    'src/components/pages/dashboard/AnamnesisAnswersModal.vue',
    'src/components/pages/dashboard/AppointmentDetailsModal.vue',
    'src/components/pages/pacientes/modals/AssignAnamnesisModal.vue',
    'src/components/pages/pacientes/modals/AssignConsentTermModal.vue',
    'src/components/pages/pacientes/modals/ViewConsentTermModal.vue',
    'src/components/pages/workflows/WorkflowCatalog.vue',
    'src/features/funnel/components/FunnelLostDrawer.vue',
    'src/views/pages/atendimentos/InProgressAppointmentView.vue',
    'src/views/pages/calendario.vue',
    'src/views/pages/estoque/KitsListView.vue',
    'src/views/pages/estoque/ProdutoDetailView.vue',
    'src/views/pages/estoque/ProdutosListView.vue',
    'src/views/pages/workflows/WorkflowRunsView.vue',
    'src/views/pages/workflows/WorkflowsListView.vue',
  ]

  it.each(files)('%s não monta cabeçalho, etapas ou rodapé à mão', (file) => {
    const source = readFileSync(root + file, 'utf8')
    expect(source).toContain('<StepDrawer')
    expect(source).not.toContain('<SideDrawer')
    expect(source).not.toContain('onboarding/Stepper.vue')
    expect(source).not.toContain('step-navigation-footer')
    expect(source).not.toContain('close-btn-header')
    expect(source).not.toContain('mobile-close-btn')
  })
})

// Tabelas das abas Anamneses e Termos dos detalhes do paciente (sem seleção em lote).
// Documentação: docs/detalhes-paciente.md#tabelas-de-anamneses-e-termos
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import PatientRecordsTable from '@/components/pages/pacientes/PatientRecordsTable.vue'
import PatientAnamnesesTable from '@/components/pages/pacientes/PatientAnamnesesTable.vue'
import { grantAllPermissions } from './helpers/grantAllPermissions'

vi.mock('@/services/firebase', () => ({ default: {}, auth: {} }))

const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')
const stubs = { AppDropdownActions: { template: '<div class="menu"><slot :close="() => {}" /></div>' } }

const answered = [{ _id: 'a1', updatedAt: '2026-11-10T12:00:00Z', template: { name: 'Anamnese geral' } }]
const pending = [{ _id: 'a2', patientAccessToken: 'tok', patientAccessTokenExpires: '2026-12-20T12:00:00Z', template: { name: 'Retorno' } }]
const expired = [{ _id: 'a3', patientAccessTokenExpires: '2026-08-01T12:00:00Z', template: { name: 'Antiga' } }]
const mountAnamneses = (props = {}) => {
  grantAllPermissions()
  return mount(PatientAnamnesesTable, {
    props: { answered, pending, expired, getName: (item) => item.template.name, ...props },
    global: { stubs },
  })
}

describe('PatientRecordsTable', () => {
  const columns = [{ key: 'name', label: 'Nome' }, { key: 'status', label: 'Situação', hideOnMobile: true }]
  const base = { columns, caption: 'Lista de teste', emptyTitle: 'Nada aqui', emptyText: 'Ainda não há registros.' }

  it('não tem coluna nem caixa de seleção (a aba não tem ações em lote)', () => {
    const wrapper = mount(PatientRecordsTable, {
      props: { ...base, items: [{ _id: '1', name: 'Um', status: 'Ok' }] },
      global: { stubs },
    })
    expect(wrapper.find('input[type="checkbox"], [role="checkbox"], .selection-cell').exists()).toBe(false)
    expect(wrapper.findAll('thead th')).toHaveLength(columns.length + 1)
    expect(wrapper.get('caption').text()).toBe('Lista de teste')
  })

  it('mostra esqueleto no carregamento e o estado vazio com a ação', () => {
    const loading = mount(PatientRecordsTable, { props: { ...base, items: [], loading: true }, global: { stubs } })
    expect(loading.get('.table-container').attributes('aria-busy')).toBe('true')
    expect(loading.findAll('tbody tr').length).toBeGreaterThan(0)

    const empty = mount(PatientRecordsTable, {
      props: { ...base, items: [] },
      slots: { 'empty-action': '<button class="criar">Criar</button>' },
      global: { stubs },
    })
    expect(empty.text()).toContain('Nada aqui')
    expect(empty.get('.criar').text()).toBe('Criar')
  })

  it('só desenha o menu de ações nas linhas que têm ação e emite row-click nas clicáveis', async () => {
    const wrapper = mount(PatientRecordsTable, {
      props: {
        ...base,
        items: [{ _id: '1', name: 'Com ação' }, { _id: '2', name: 'Sem ação' }],
        rowHasActions: (item) => item._id === '1',
        rowClickable: (item) => item._id === '1',
      },
      slots: { 'row-actions': '<button class="acao">Ver</button>' },
      global: { stubs },
    })
    const rows = wrapper.findAll('tbody tr')
    expect(rows[0].find('.menu').exists()).toBe(true)
    expect(rows[1].find('.menu').exists()).toBe(false)
    await rows[1].trigger('click')
    expect(wrapper.emitted('row-click')).toBeUndefined()
    await rows[0].trigger('click')
    expect(wrapper.emitted('row-click')[0][0]._id).toBe('1')
  })
})

describe('PatientAnamnesesTable', () => {
  it('lista respondidas e pendentes com a situação e a data; expiradas ficam escondidas', () => {
    const wrapper = mountAnamneses()
    const text = wrapper.text()
    expect(text).toContain('Anamnese geral')
    expect(text).toContain('Respondida')
    expect(text).toContain('10/11/2026')
    expect(text).toContain('Pendente')
    expect(text).toContain('Vence em 20/12/2026')
    expect(text).not.toContain('Antiga')
    expect(wrapper.find('input[type="checkbox"], [role="checkbox"]').exists()).toBe(false)
  })

  it('mostra as expiradas sem menu de ações quando pedido', () => {
    const wrapper = mountAnamneses({ showExpired: true })
    const row = wrapper.findAll('tbody tr').find((tr) => tr.text().includes('Antiga'))
    expect(row.text()).toContain('Expirada')
    expect(row.text()).toContain('Expirou em 01/08/2026')
    expect(row.find('.menu').exists()).toBe(false)
  })

  it('ações: respondida vê respostas e baixa PDF; pendente copia o link', async () => {
    const wrapper = mountAnamneses()
    const rows = wrapper.findAll('tbody tr')
    const answeredItems = rows[0].findAll('.dropdown-item')
    expect(answeredItems.map((b) => b.text())).toEqual(['Ver respostas', 'Baixar PDF'])
    await answeredItems[0].trigger('click')
    await answeredItems[1].trigger('click')
    expect(wrapper.emitted('view')[0][0]._id).toBe('a1')
    expect(wrapper.emitted('download-pdf')[0][0]._id).toBe('a1')

    const pendingItems = rows[1].findAll('.dropdown-item')
    expect(pendingItems.map((b) => b.text())).toEqual(['Copiar link de resposta'])
    await pendingItems[0].trigger('click')
    expect(wrapper.emitted('copy-link')[0][0]).toBe('tok')
  })

  it('clicar na linha respondida abre as respostas; na pendente não faz nada', async () => {
    const wrapper = mountAnamneses()
    const rows = wrapper.findAll('tbody tr')
    await rows[1].trigger('click')
    expect(wrapper.emitted('view')).toBeUndefined()
    await rows[0].trigger('click')
    expect(wrapper.emitted('view')[0][0]._id).toBe('a1')
  })

  it('bloqueia o PDF enquanto outro está sendo gerado e avisa na linha', () => {
    const wrapper = mountAnamneses({ generatingPdfId: 'a1' })
    const pdf = wrapper.findAll('tbody tr')[0].findAll('.dropdown-item')[1]
    expect(pdf.text()).toContain('Gerando PDF')
    expect(pdf.attributes('disabled')).toBeDefined()
  })

  it('sem nenhuma anamnese mostra o estado vazio com o botão de aplicar', async () => {
    const wrapper = mountAnamneses({ answered: [], pending: [], expired: [] })
    expect(wrapper.text()).toContain('Nenhuma anamnese aplicada')
    await wrapper.get('tbody button').trigger('click')
    expect(wrapper.emitted('assign')).toHaveLength(1)
  })
})

describe('Uso nas abas', () => {
  it('Termos e Anamneses usam a tabela componentizada, sem selectable e sem os cards antigos', () => {
    const terms = read('src/components/pages/pacientes/PatientConsentTermsTab.vue')
    const view = read('src/views/pages/pacientes/PatientDetailView.vue')
    expect(terms).toContain('<PatientRecordsTable')
    expect(view).toContain('<PatientAnamnesesTable')
    for (const source of [terms, view, read('src/components/pages/pacientes/PatientRecordsTable.vue')]) {
      expect(source).not.toMatch(/<AppTableList[^>]*\bselectable\b/)
    }
    expect(terms).not.toContain('term-card')
    expect(view).not.toContain('anamnesis-item')
    expect(view).toMatch(/<AppButton[^>]*@click="isAssignModalOpen = true"[^>]*>\s*<Plus[^>]*\/>\s*Aplicar Anamnese/)
  })
})

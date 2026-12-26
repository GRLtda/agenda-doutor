// Tela do catálogo de procedimentos (/procedimentos). Documentação: docs/procedimentos.md
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import ProceduresListView from '@/views/pages/procedimentos/ProceduresListView.vue'
import { usePermissionsStore } from '@/stores/permissions'
import { catalogByCategory, matchesProcedure, procedureMoney } from '@/utils/procedureCatalog'
import { grantAllPermissions } from './helpers/grantAllPermissions'

const api = vi.hoisted(() => ({ getProcedures: vi.fn(), createProcedure: vi.fn(), updateProcedure: vi.fn(), deleteProcedure: vi.fn() }))
const stock = vi.hoisted(() => ({ getKits: vi.fn() }))
const push = vi.hoisted(() => vi.fn())
const route = vi.hoisted(() => ({ query: {}, fullPath: '/procedimentos' }))
vi.mock('@/api/procedures', () => api)
vi.mock('@/api/estoque', async original => ({ ...await original(), ...stock }))
vi.mock('@/services/firebase', () => ({ default: {}, auth: {} }))
vi.mock('vue-router', async original => ({ ...await original(), useRoute: () => route, useRouter: () => ({ push, replace: vi.fn() }) }))

const item = (_id, name, category, baseValue, extra = {}) => ({ _id, name, category, baseValue, pricingType: 'FIXED', costType: 'FIXED', defaultCostCents: 0, professionalCommissionType: 'NONE', ...extra })
const rows = () => [
  item('1', 'Toxina', 'Injetáveis', 400, { defaultCostCents: 10000, professionalCommissionType: 'PERCENT', professionalCommissionValue: 10, description: 'Volta em 15 dias' }),
  item('2', 'Lábios', 'injetaveis ', 900),
  item('3', 'Peeling', 'Pele', 100, { defaultCostCents: 12000 }),
  item('4', 'Consulta', '', 150),
]
const kits = [
  { _id: 'k0', procedimentoId: '1', nome: 'Kit antigo', ativo: false, itens: [] },
  { _id: 'k1', procedimentoId: '1', nome: 'Kit toxina', ativo: true, itens: [{ nomeProduto: 'Soro', quantidadePadrao: 2.5, unidadeMedida: 'ML' }] },
]
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
const wrappers = []
async function open({ permissions } = {}) {
  const pinia = grantAllPermissions(createPinia())
  if (permissions) usePermissionsStore().applyFromServer({ permissionsVersion: 'x', permissions, permissionScopes: {}, isOwner: false })
  const wrapper = mount(ProceduresListView, { attachTo: document.body, global: { plugins: [pinia], stubs: { AppDropdownActions: { template: '<div class="menu"><slot :close="() => {}" /></div>' } } } })
  wrappers.push(wrapper)
  await flushPromises()
  return wrapper
}
const squash = text => text.replace(/\u00a0/g, ' ')
const button = (wrapper, text) => wrapper.findAll('button').find(found => found.text().includes(text))
const onBody = text => [...document.body.querySelectorAll('button')].filter(found => found.textContent.trim() === text).at(-1)
const names = wrapper => wrapper.findAll('.split-row strong').map(found => found.text())
const row = (wrapper, name) => wrapper.findAll('.split-row').find(found => found.text().includes(name))

beforeEach(() => {
  api.getProcedures.mockResolvedValue(rows())
  stock.getKits.mockResolvedValue({ data: { data: { kits, pagination: { total: 2 } } } })
  route.query = {}
})
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()); document.body.innerHTML = '' })

describe('contas do catálogo', () => {
  it('desconta custo e comissão, em centavos', () => {
    expect(procedureMoney(rows()[0])).toMatchObject({ price: 40000, cost: 10000, commission: 4000, profit: 26000, margin: 65 })
    expect(procedureMoney(rows()[2])).toMatchObject({ profit: -2000 })
  })
  it('não inventa lucro sem custo nem com medidas diferentes', () => {
    expect(procedureMoney(rows()[1]).profit).toBeNull()
    expect(procedureMoney(item('5', 'mL', '', 900, { pricingType: 'ML', defaultCostCents: 100 }))).toMatchObject({ dependsOnQuantity: true, profit: null })
    expect(procedureMoney(item('6', 'mL', '', 900, { pricingType: 'ML', costType: 'ML', costPerUnitCents: 30000 }))).toMatchObject({ dependsOnQuantity: false, profit: 60000 })
    expect(procedureMoney(item('7', 'un', '', 30, { pricingType: 'UNIT', costType: 'UNIT', costPerUnitCents: 1000, professionalCommissionType: 'FIXED', professionalCommissionValue: 5000 })).profit).toBeNull()
  })
  it('junta o excesso de categorias em Outras sem perder ninguém', () => {
    const { tiles, sections } = catalogByCategory(Array.from({ length: 9 }, (_, i) => item(String(i), `P${i}`, i ? `C${i}` : '', 10)))
    expect(tiles).toHaveLength(6)
    expect(tiles.at(-1)).toMatchObject({ name: 'Outras', count: 4 })
    expect(sections.at(-1).name).toBe('Sem categoria')
    expect(tiles.reduce((sum, { count }) => sum + count, 0)).toBe(9)
  })
  it('a cor segue o nome: não repete nem muda com a ordem', () => {
    const colors = list => Object.fromEntries(catalogByCategory(list).tiles.map(({ name, color }) => [name, color]))
    const list = ['Pele', 'Laser', 'Toxina', 'Corporal', 'Preenchedores', 'Capilar'].map((name, i) => item(String(i), name, name, 10))
    const before = colors(list)
    expect(new Set(Object.values(before)).size).toBe(6)
    expect(colors([...list, item('x', 'x', 'Capilar', 1), item('y', 'y', 'Capilar', 1)])).toEqual(before)
  })
  it('busca sem ligar para acento', () => {
    expect(matchesProcedure(rows()[1], 'LABIOS')).toBe(true)
    expect(matchesProcedure(rows()[1], 'pele')).toBe(false)
  })
})

describe('Procedimentos', () => {
  it('separa por categoria e abre o primeiro', async () => {
    const wrapper = await open()
    expect(wrapper.findAll('h3').map(found => found.text()).slice(0, 3)).toEqual(['Injetáveis', 'Pele', 'Sem categoria'])
    expect(names(wrapper)).toEqual(['Lábios', 'Toxina', 'Peeling', 'Consulta'])
    expect(squash(row(wrapper, 'Toxina').text())).toContain('Sobra R$ 260,00')
    expect(squash(row(wrapper, 'Peeling').text())).toContain('Prejuízo R$ 20,00')
    expect(row(wrapper, 'Lábios').text()).not.toContain('Sobra')
    expect(wrapper.get('.reader').attributes('aria-label')).toBe('Lábios')
  })

  it('mostra custo, comissão, sobra, kit ativo e descrição', async () => {
    const wrapper = await open()
    await row(wrapper, 'Toxina').trigger('click')
    const text = squash(wrapper.get('.reader').text())
    for (const part of ['R$ 400,00', 'R$ 100,00', 'R$ 40,00', '10% do preço', 'R$ 260,00', '65% do preço', 'Kit toxina', 'Soro', '2,5 mL', 'Volta em 15 dias']) expect(text).toContain(part)
    await button(wrapper, 'Ver kits').trigger('click')
    expect(push).toHaveBeenCalledWith({ name: 'estoque-kits' })
  })

  it('filtra pela categoria, busca dentro dela e volta para todos', async () => {
    const wrapper = await open()
    await button(wrapper, 'Pele').trigger('click')
    expect(names(wrapper)).toEqual(['Peeling'])
    await wrapper.get('[aria-label="Buscar procedimento"]').trigger('click')
    await wrapper.get('.search input').setValue('toxina')
    expect(wrapper.text()).toContain('Nada com “toxina” em Pele.')
    await button(wrapper, 'Buscar em todos').trigger('click')
    expect(names(wrapper)).toEqual(['Toxina'])
  })

  it('exclui só depois da confirmação', async () => {
    api.deleteProcedure.mockResolvedValue({})
    const wrapper = await open()
    await wrapper.get('.menu .delete').trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('Excluir Lábios?')
    expect(api.deleteProcedure).not.toHaveBeenCalled()
    onBody('Excluir').click()
    await flushPromises()
    expect(api.deleteProcedure).toHaveBeenCalledWith('2')
    expect(names(wrapper)).not.toContain('Lábios')
  })

  it('Informar custo abre a edição no preço e salvar atualiza a sobra', async () => {
    api.updateProcedure.mockImplementation(async (id, data) => ({ ...data, _id: id, defaultCostCents: 30000 }))
    const wrapper = await open()
    await button(wrapper, 'Informar custo').trigger('click')
    const form = wrapper.getComponent({ name: 'ProcedureFormDrawer' })
    expect(form.getComponent({ name: 'StepDrawer' }).props('step')).toBe(2)
    form.getComponent({ name: 'StepDrawer' }).vm.$emit('finish')
    await flushPromises()
    expect(api.updateProcedure).toHaveBeenCalledWith('2', expect.objectContaining({ baseValue: 900 }))
    expect(squash(row(wrapper, 'Lábios').text())).toContain('Sobra R$ 600,00')
    expect(wrapper.findComponent({ name: 'ProcedureFormDrawer' }).exists()).toBe(false)
  })

  it('editar mantém aberto o que foi salvo e rola até ele, mesmo mudando de categoria', async () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    api.updateProcedure.mockImplementation(async (id, data) => ({ ...data, _id: id, category: 'Zelo' }))
    const wrapper = await open()
    await button(wrapper, 'Injetáveis').trigger('click')
    expect(wrapper.get('.reader').attributes('aria-label')).toBe('Lábios')
    await button(wrapper, 'Editar').trigger('click')
    wrapper.getComponent({ name: 'StepDrawer' }).vm.$emit('finish')
    await flushPromises()
    expect(wrapper.get('.reader').attributes('aria-label')).toBe('Lábios')
    expect(wrapper.get('.split-row.is-current').text()).toContain('Lábios')
    expect(wrapper.find('.tile[aria-pressed="true"]').exists()).toBe(false)
    expect(scroll).toHaveBeenCalled()
    delete Element.prototype.scrollIntoView
  })

  it('a prévia da janela faz a mesma conta e usa as mesmas palavras da tela', async () => {
    const wrapper = await open()
    await row(wrapper, 'Toxina').trigger('click')
    const shown = squash(wrapper.get('.reader .procedure-split').text())
    await button(wrapper, 'Editar').trigger('click')
    wrapper.getComponent({ name: 'StepDrawer' }).vm.$emit('update:step', 2)
    await flushPromises()
    const preview = () => squash(document.querySelector('.procedure-create-split').textContent)
    expect(preview()).toBe(shown)
    expect(preview()).toContain('65% do preço')
    wrapper.getComponent({ name: 'ProcedureFormDrawer' }).getComponent({ name: 'ChipChoice' }).vm.$emit('update:modelValue', 'ML')
    await flushPromises()
    expect(preview()).toContain('depende da quantidade')
    expect(preview()).not.toContain('Sobra')
  })

  it('comissão fixa com preço por unidade também oferece informar o custo', async () => {
    api.getProcedures.mockResolvedValue([item('8', 'Unidade', '', 30, { pricingType: 'UNIT', costType: 'UNIT', professionalCommissionType: 'FIXED', professionalCommissionValue: 5000 })])
    expect(button(await open(), 'Informar custo')).toBeTruthy()
  })

  it('?create=1 abre a janela; o novo aparece aberto', async () => {
    route.query = { create: '1' }
    api.createProcedure.mockResolvedValue(item('9', 'Laser', 'Pele', 300))
    const wrapper = await open()
    const form = wrapper.getComponent({ name: 'ProcedureFormDrawer' })
    const name = document.querySelector('#procedure-name')
    name.value = 'Laser'
    name.dispatchEvent(new Event('input'))
    form.getComponent({ name: 'StepDrawer' }).vm.$emit('finish')
    await flushPromises()
    expect(api.createProcedure).not.toHaveBeenCalled() // sem preço, volta para a etapa e mostra no campo
    expect(form.getComponent({ name: 'StepDrawer' }).props('step')).toBe(2)
    expect(document.body.textContent).toContain('O valor deve ser maior que zero.')
    form.getComponent({ name: 'CurrencyInput' }).vm.$emit('update:modelValue', 300)
    form.getComponent({ name: 'StepDrawer' }).vm.$emit('finish')
    await flushPromises()
    expect(wrapper.get('.reader').attributes('aria-label')).toBe('Laser')
  })

  it('sem permissão: só o preço, sem custo, kit nem ações', async () => {
    const wrapper = await open({ permissions: ['procedimentos.view'] })
    const text = squash(wrapper.text())
    expect(text).toContain('R$ 900,00')
    for (const hidden of ['Sobra', 'Custo', 'Produtos usados', 'Novo', 'Editar']) expect(text).not.toContain(hidden)
    expect(wrapper.find('.menu').exists()).toBe(false)
    expect(stock.getKits).not.toHaveBeenCalled()
  })

  it('falha tem nova tentativa e catálogo vazio não mostra a lista', async () => {
    api.getProcedures.mockRejectedValueOnce(new Error('rede')).mockResolvedValueOnce([])
    const wrapper = await open()
    expect(wrapper.get('[role="alert"]').text()).toContain('Não carregou')
    await button(wrapper, 'Tentar de novo').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Nenhum procedimento ainda')
    expect(wrapper.find('.split').exists()).toBe(false)
  })

  it('kits que não carregam não viram "sem kit"', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stock.getKits.mockRejectedValue(new Error('rede'))
    const wrapper = await open()
    expect(wrapper.text()).toContain('Os produtos não carregaram.')
    expect(button(wrapper, 'Vincular kit')).toBeUndefined()
  })
})

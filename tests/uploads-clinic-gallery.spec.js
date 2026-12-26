import { afterEach, beforeEach, expect, it, vi } from 'vitest'
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ClinicGalleryView from '@/views/pages/galeria/ClinicGalleryView.vue'
import GalleryFilter from '@/components/pages/patients/GalleryFilter.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import { clinicDateRange } from '@/api/gallery'
import { useGalleryStore } from '@/stores/gallery'

const api = vi.hoisted(() => ({ files: vi.fn(), tags: vi.fn(), item: vi.fn() }))
vi.mock('@/api/gallery', async (original) => ({ ...(await original()), listClinicGallery: api.files, listClinicTags: api.tags, getGalleryItem: api.item }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const photo = (id, tags = []) => ({ _id: id, fileType: 'image', createdAt: '2026-12-10T12:00:00.000Z', thumbnailUrl: `/${id}.jpg`, patient: { _id: 'p1', name: 'Ana' }, metadata: { tags } })
const answer = (files, page = 1, totalPages = 1, total = files.length) => ({ files, pagination: { page, limit: 30, total, totalPages }, filters: {} })
const lastParams = () => api.files.mock.lastCall[0]
let wrapper
async function open() {
  wrapper = mount(ClinicGalleryView, { attachTo: document.body, global: { stubs: { MediaViewerModal: true } } })
  await flushPromises()
  return wrapper
}
const filter = () => wrapper.findComponent(GalleryFilter)
const applied = () => wrapper.findAll('.applied button').map((button) => button.text())

beforeEach(() => {
  setActivePinia(createPinia())
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  Element.prototype.scrollIntoView = vi.fn()
  api.files.mockResolvedValue(answer([photo('a', ['frontal']), photo('b')]))
  api.tags.mockResolvedValue([{ name: 'frontal', count: 4 }, { name: 'antes', count: 2 }, { name: 'imagens', count: 9 }])
})
afterEach(() => { wrapper?.unmount(); vi.useRealTimers() })

it('começa pelas fotos e mostra o total ao lado do título', async () => {
  await open()
  expect(lastParams()).toMatchObject({ page: 1, limit: 30, category: 'imagens', fileType: 'image', tags: '', from: '', to: '' })
  expect(wrapper.get('h1').text()).toBe('Galeria 2 itens')
  expect(filter().props('tagOptions').map(({ label }) => label)).toEqual(['Frontal', 'Antes'])
  expect(wrapper.find('.applied').exists()).toBe(false)
})

it('cada filtro vai para a busca, aparece embaixo do topo e sai com um toque', async () => {
  await open()
  await filter().vm.$emit('update:tags', ['frontal', 'antes'])
  await filter().vm.$emit('update:tagMode', 'and')
  await flushPromises()
  expect(lastParams()).toMatchObject({ tags: 'frontal,antes', tagMode: 'and', page: 1 })
  expect(applied()).toEqual(['Frontal', 'Antes', 'Limpar'])
  expect(wrapper.get('.applied').text()).toMatch(/Frontal\s*e\s*Antes/)

  await wrapper.get('[aria-label="Tirar o filtro Frontal"]').trigger('click')
  await flushPromises()
  expect(lastParams().tags).toBe('antes')
  await filter().vm.$emit('clear')
  await flushPromises()
  expect(lastParams()).toMatchObject({ tags: '', tagMode: 'or' })
  expect(applied()).toEqual([])
})

it('mudar a categoria mostra todos os tipos dela, limpa as tags e busca uma vez só', async () => {
  await open()
  await filter().vm.$emit('update:tags', ['frontal'])
  await flushPromises()
  api.files.mockClear()
  await filter().vm.$emit('update:category', 'documentos')
  await flushPromises()
  expect(api.files).toHaveBeenCalledTimes(1)
  expect(lastParams()).toMatchObject({ category: 'documentos', fileType: 'all', tags: '' })
  expect(api.tags.mock.lastCall[0]).toEqual({ category: 'documentos', fileType: 'all' })
  expect(applied()).toEqual(['Categoria: Documentos'])
})

it('a tag tocada na foto filtra', async () => {
  await open()
  await wrapper.get('.mini-tag').trigger('click')
  await flushPromises()
  expect(lastParams().tags).toBe('frontal')
})

it('busca depois da pausa e avisa quando não acha', async () => {
  await open()
  api.files.mockClear().mockResolvedValue(answer([]))
  await wrapper.findComponent(PatientSearch).vm.$emit('update:modelValue', ' zzz ')
  expect(api.files).not.toHaveBeenCalled()
  vi.advanceTimersByTime(300)
  await flushPromises()
  expect(lastParams().search).toBe('zzz')
  expect(wrapper.get('.note').text()).toContain('Nada com “zzz”')
  api.files.mockResolvedValue(answer([photo('a')]))
  await wrapper.get('.note button').trigger('click')
  vi.advanceTimersByTime(300)
  await flushPromises()
  expect(lastParams().search).toBe('')
  expect(wrapper.findAll('.media-card')).toHaveLength(1)
})

it('cresce ao descer sem repetir foto e o visualizador recebe todas', async () => {
  api.files.mockResolvedValueOnce(answer([photo('a'), photo('b')], 1, 2, 3)).mockResolvedValueOnce(answer([photo('b'), photo('c')], 2, 2, 3))
  await open()
  await flushPromises()
  expect(lastParams().page).toBe(2)
  expect(wrapper.findAll('.media-card')).toHaveLength(3)
  expect(wrapper.findComponent({ name: 'MediaViewerModal' }).props('files').map(({ _id }) => _id)).toEqual(['a', 'b', 'c'])
  expect(wrapper.get('h1').text()).toBe('Galeria 3 itens')
  expect(wrapper.find('.more').exists()).toBe(false)
})

it('com busca digitada e ainda não enviada, a próxima parte espera e a busca não se perde', async () => {
  let more
  api.files.mockResolvedValueOnce(answer([photo('a')], 1, 3, 3)).mockReturnValueOnce(new Promise((done) => { more = done }))
  await open()
  expect(lastParams().page).toBe(2)
  await wrapper.findComponent(PatientSearch).vm.$emit('update:modelValue', 'ana')
  more(answer([photo('b')], 2, 3, 3))
  await flushPromises()
  expect(api.files).toHaveBeenCalledTimes(2)
  api.files.mockResolvedValue(answer([photo('c')]))
  vi.advanceTimersByTime(300)
  await flushPromises()
  expect(api.files).toHaveBeenCalledTimes(3)
  expect(lastParams()).toMatchObject({ page: 1, search: 'ana' })
})

it('o visualizador recebe o total só quando a lista é de fotos, e o atalho aparece pelo nome', async () => {
  api.files.mockResolvedValue(answer([photo('a')], 1, 1, 72))
  await open()
  const viewer = wrapper.findComponent({ name: 'MediaViewerModal' })
  expect(viewer.props('total')).toBe(72)
  const now = new Date()
  await filter().vm.$emit('update:period', [new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29), now])
  await filter().vm.$emit('update:type', 'all')
  await flushPromises()
  expect(viewer.props('total')).toBe(0)
  expect(applied()).toEqual(['Tipo: Todos', 'Últimos 30 dias', 'Limpar'])
})

it('se a próxima parte falhar, as fotos ficam e dá para tentar de novo', async () => {
  api.files.mockResolvedValueOnce(answer([photo('a')], 1, 2, 2)).mockRejectedValueOnce(new Error('x'))
  await open()
  await flushPromises()
  expect(api.files).toHaveBeenCalledTimes(2)
  expect(wrapper.findAll('.media-card')).toHaveLength(1)
  api.files.mockResolvedValueOnce(answer([photo('b')], 2, 2, 2))
  await wrapper.get('.more button').trigger('click')
  await flushPromises()
  expect(wrapper.findAll('.media-card')).toHaveLength(2)
})

it('falha ao abrir mostra o motivo, não uma galeria vazia', async () => {
  api.files.mockRejectedValueOnce(new Error('x'))
  await open()
  expect(wrapper.get('[role="alert"]').text()).toContain('Não foi possível carregar a galeria')
  await wrapper.get('[role="alert"] button').trigger('click')
  await flushPromises()
  expect(wrapper.findAll('.media-card')).toHaveLength(2)
})

it('resposta atrasada de um filtro antigo não troca o que está na tela', async () => {
  const store = useGalleryStore()
  let late
  api.files.mockReturnValueOnce(new Promise((done) => { late = done })).mockResolvedValueOnce(answer([photo('novo')]))
  const first = store.fetchClinicGallery({ search: 'a' })
  await store.fetchClinicGallery({ search: 'ab' })
  late(answer([photo('velho')]))
  expect((await first).stale).toBe(true)
  expect(store.clinicGallery.files.map(({ _id }) => _id)).toEqual(['novo'])
  expect(store.loading).toBe(false)
})

it('o período começa no início do primeiro dia e, se chega a hoje, não tem fim', () => {
  const now = new Date(2026, 11, 26, 22)
  const range = clinicDateRange([new Date(2026, 11, 1, 15), new Date(2026, 11, 10)], now)
  expect(range).toEqual({ from: new Date(2026, 11, 1).toISOString(), to: new Date(2026, 11, 10, 12).toISOString() })
  expect(clinicDateRange([new Date(2026, 11, 26), new Date(2026, 11, 26)], now)).toEqual({ from: new Date(2026, 11, 26).toISOString() })
  expect(clinicDateRange(null)).toEqual({})
})

import { afterEach, beforeEach, expect, it, vi } from 'vitest'
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
import { permissionsMock } from './helpers/permissions-mock.js'
import { flushPromises, mount } from '@vue/test-utils'
import PatientGalleryWorkspace from '@/views/pages/pacientes/components/PatientGalleryWorkspace.vue'

const mocks = vi.hoisted(() => ({
  files: vi.fn(),
  folders: vi.fn(),
  appointments: vi.fn(),
  tags: vi.fn(),
  create: vi.fn(),
  rename: vi.fn(),
  removeFolder: vi.fn(),
  move: vi.fn(),
  detail: vi.fn(),
  removeFile: vi.fn(),
  uploadPhoto: vi.fn(),
  start: vi.fn(),
  update: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}))
vi.mock('@/api/gallery', async (original) => ({
  ...(await original()),
  listGalleryFiles: mocks.files,
  listGalleryFolders: mocks.folders,
  listAppointmentFolders: mocks.appointments,
  listGalleryTags: mocks.tags,
  createGalleryFolder: mocks.create,
  renameGalleryFolder: mocks.rename,
  deleteGalleryFolder: mocks.removeFolder,
  moveGalleryFiles: mocks.move,
  getGalleryItem: mocks.detail,
  deleteGalleryFile: mocks.removeFile,
  uploadPatientPhoto: mocks.uploadPhoto,
}))
vi.mock('@/lib/toast', () => ({
  useToast: () => ({ upload: mocks.start, success: mocks.success, error: mocks.error }),
}))
vi.mock('@/components/pages/appointments/PhotoViewerUpload.vue', () => ({
  default: {
    name: 'PhotoViewerUpload',
    props: ['visible', 'files'],
    emits: ['close', 'upload'],
    template: '<div class="prepare-photos" :data-visible="visible" />',
  },
}))
vi.mock('@/views/pages/pacientes/components/MediaViewerModal.vue', () => ({
  default: {
    name: 'MediaViewerModal',
    props: ['show', 'file', 'compareTo'],
    template: '<div class="viewer" :data-visible="show" />',
  },
}))
vi.mock('@/components/pages/patients/GalleryFolderSelect.vue', () => ({
  default: {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template:
      '<select class="folder-destination" :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><option value="">Sem pasta</option><option value="folder">Evolução</option></select>',
  },
}))

let wrappers = []
const sample = (id = 'photo') => ({
  _id: id,
  fileType: 'image',
  metadata: { originalName: `${id}.png`, tags: ['antes'] },
  createdAt: '2026-11-06T12:00:00Z',
  thumbnailUrl: '/thumb.png',
  originalUrl: '/original.png',
})
const result = (files = [sample()], page = 1, total = files.length) => ({
  files,
  pagination: { total, page, limit: 20, totalPages: Math.ceil(total / 20) || 1 },
})
const image = (name) => new File(['image'], name, { type: 'image/png' })
const findButton = (wrapper, text) =>
  wrapper.findAll('button').find((button) => button.text() === text)
// O jsdom não mede nada, e o menu se fecha quando o botão não tem tamanho.
async function openAlbumMenu(wrapper) {
  const size = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 30, top: 0, bottom: 30, width: 30, height: 30 })
  await wrapper.get('.album-menu button').trigger('click')
  await flushPromises()
  size.mockRestore()
}
const render = (props = {}, stubs = { Teleport: true }) => {
  const wrapper = mount(PatientGalleryWorkspace, {
    props: { patientId: 'patient-a', ...props },
    attachTo: document.body,
    global: { stubs },
  })
  wrappers.push(wrapper)
  return wrapper
}
beforeEach(() => {
  vi.resetAllMocks()
  mocks.files.mockResolvedValue(result())
  mocks.folders.mockResolvedValue([{ _id: 'folder', name: 'Evolução', fileCount: 1 }])
  mocks.appointments.mockResolvedValue([])
  mocks.tags.mockResolvedValue([])
  mocks.create.mockResolvedValue({ _id: 'created', name: 'Antes' })
  mocks.move.mockResolvedValue({})
  mocks.removeFolder.mockResolvedValue({})
  mocks.detail.mockResolvedValue(sample())
  mocks.uploadPhoto.mockResolvedValue({})
  mocks.start.mockReturnValue({ update: mocks.update, success: mocks.success, error: mocks.error })
})
afterEach(() => {
  wrappers.forEach((wrapper) => wrapper.unmount())
  wrappers = []
  document.body.innerHTML = ''
})

it('busca e paginação vão para a API, encontrando fotos fora da página atual', async () => {
  mocks.files.mockResolvedValue(result([sample()], 1, 41))
  const wrapper = render()
  await flushPromises()
  await wrapper.get('button[aria-label="Buscar foto"]').trigger('click')
  await flushPromises()
  await wrapper.get('input[aria-label="Buscar arquivos"]').setValue('evolução')
  await new Promise((resolve) => setTimeout(resolve, 300))
  await flushPromises()
  expect(mocks.files).toHaveBeenLastCalledWith(
    'patient-a',
    expect.objectContaining({ search: 'evolução', page: 1 }),
    expect.anything(),
  )
  wrapper.findComponent({ name: 'AppPagination' }).vm.$emit('page-change', 2)
  await flushPromises()
  expect(mocks.files).toHaveBeenLastCalledWith(
    'patient-a',
    expect.objectContaining({ search: 'evolução', page: 2 }),
    expect.anything(),
  )
})

it('troca de paciente ignora a resposta atrasada e limpa a seleção anterior', async () => {
  let resolveOld
  mocks.files
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOld = resolve
        }),
    )
    .mockResolvedValue(result([sample('novo')]))
  const wrapper = render()
  await wrapper.setProps({ patientId: 'patient-b' })
  await flushPromises()
  resolveOld(result([sample('antigo')]))
  await flushPromises()
  expect(wrapper.html()).toContain('novo.png')
  expect(wrapper.html()).not.toContain('antigo.png')
})

it('galeria vazia continua oferecendo upload e criação de pasta', async () => {
  mocks.files.mockResolvedValue(result([]))
  mocks.folders.mockResolvedValue([])
  const wrapper = render()
  await flushPromises()
  expect(wrapper.text()).toContain('Nenhuma foto ainda')
  expect(findButton(wrapper, 'Adicionar fotos').attributes('disabled')).toBeUndefined()
  await findButton(wrapper, 'Nova pasta').trigger('click')
  await wrapper.get('input[maxlength="80"]').setValue('Antes')
  await wrapper.get('form.gallery-form').trigger('submit')
  await flushPromises()
  expect(mocks.create).toHaveBeenCalledWith('patient-a', 'Antes')
})

it('mover fotos altera apenas a pasta sem excluir nem reenviar arquivos', async () => {
  const wrapper = render()
  await flushPromises()
  await findButton(wrapper, 'Selecionar').trigger('click')
  await wrapper.get('.media-open').trigger('click')
  await findButton(wrapper, 'Mover').trigger('click')
  await wrapper.get('.folder-destination').setValue('folder')
  await wrapper.get('form.gallery-form').trigger('submit')
  await flushPromises()
  expect(mocks.move).toHaveBeenCalledWith('patient-a', ['photo'], 'folder')
  expect(mocks.removeFile).not.toHaveBeenCalled()
  expect(mocks.uploadPhoto).not.toHaveBeenCalled()
})

it('excluir uma pasta avisa que as fotos continuam e volta para Todas', async () => {
  const wrapper = render()
  await flushPromises()
  await wrapper.findAll('.album-open')[1].trigger('click')
  await openAlbumMenu(wrapper)
  document.querySelector('button[aria-label="Excluir pasta Evolução"]').click()
  await flushPromises()
  expect(wrapper.text()).toContain('os arquivos dela continuam em Todas')
  await wrapper.get('.form-actions .variant-dangerous').trigger('click')
  await flushPromises()
  expect(mocks.removeFolder).toHaveBeenCalledWith('patient-a', 'folder')
  expect(mocks.removeFile).not.toHaveBeenCalled()
  expect(wrapper.findAll('.album-open')[0].attributes('aria-pressed')).toBe('true')
})

it('pastas aparecem com capa e total, abrem com um toque e podem ser renomeadas', async () => {
  mocks.folders.mockResolvedValue([{ _id: 'folder', name: 'Evolução', fileCount: 1, cover: sample('capa') }, { _id: 'vazia', name: 'Vazia', fileCount: 0 }])
  const wrapper = render()
  await flushPromises()
  expect(wrapper.findAll('.album-open').map((album) => album.text())).toEqual(['Todas1 arquivo', 'Evolução1 arquivo', 'Vazia0 arquivos', 'Nova pasta'])
  expect(wrapper.findAll('.album-open')[1].find('img').exists()).toBe(true)
  expect(wrapper.findAll('.album-open')[2].find('img').exists()).toBe(false)
  await wrapper.findAll('.album-open')[1].trigger('click')
  await flushPromises()
  expect(mocks.files).toHaveBeenLastCalledWith('patient-a', expect.objectContaining({ folderId: 'folder', page: 1 }), expect.anything())
  await openAlbumMenu(wrapper)
  document.querySelector('button[aria-label="Renomear Evolução"]').click()
  await flushPromises()
  expect(wrapper.get('input[maxlength="80"]').element.value).toBe('Evolução')
})

it('fotos ficam separadas por dia, com antes ou depois à vista', async () => {
  mocks.files.mockResolvedValue(result([{ ...sample('a'), createdAt: '2020-11-20T15:00:00Z', metadata: { tags: ['depois', 'frontal'] } }, { ...sample('b'), createdAt: '2020-11-06T15:00:00Z' }, { ...sample('c'), createdAt: '2020-11-06T14:00:00Z' }]))
  const wrapper = render()
  await flushPromises()
  expect(wrapper.findAll('.day h3').map((title) => title.text())).toEqual(['20 de novembro de 20201', '6 de novembro de 20202'])
  expect(wrapper.findAll('.badge').map((badge) => badge.text())).toEqual(['Depois · Frontal', 'Antes', 'Antes'])
})

it('com duas fotos escolhidas compara, com a mais antiga como antes', async () => {
  const older = { ...sample('velha'), createdAt: '2026-10-01T12:00:00Z' }
  mocks.files.mockResolvedValue(result([sample('nova'), older]))
  mocks.detail.mockResolvedValue(sample('nova'))
  const wrapper = render()
  await flushPromises()
  await findButton(wrapper, 'Selecionar').trigger('click')
  await wrapper.findAll('.media-open')[1].trigger('click')
  expect(findButton(wrapper, 'Comparar')).toBeUndefined()
  await wrapper.findAll('.media-open')[0].trigger('click')
  await findButton(wrapper, 'Comparar').trigger('click')
  await flushPromises()
  expect(mocks.detail).toHaveBeenCalledWith('nova')
  expect(wrapper.getComponent({ name: 'MediaViewerModal' }).props('compareTo')).toMatchObject({ _id: 'velha' })
})

it('sem permissão de editar, só dá para ver', async () => {
  permissionsMock.deny(['galeria.edit'])
  try {
    const wrapper = render()
    await flushPromises()
    for (const text of ['Selecionar', 'Adicionar fotos', 'Nova pasta']) expect(findButton(wrapper, text)).toBeUndefined()
    expect(wrapper.find('.album-menu').exists()).toBe(false)
    expect(wrapper.findAll('.media-card')).toHaveLength(1)
  } finally { permissionsMock.reset() }
})

it('seletor respeita fotos já anexadas, limite e envia somente IDs', async () => {
  mocks.files.mockResolvedValue(result([sample('anexada'), sample('nova'), sample('extra')]))
  const wrapper = render({ picker: true, maxSelection: 1, excludedIds: ['anexada'] })
  await flushPromises()
  const cards = wrapper.findAll('.media-open')
  expect(cards[0].attributes('disabled')).toBeDefined()
  await cards[1].trigger('click')
  await cards[2].trigger('click')
  expect(wrapper.get('.picker-status').text()).toBe('Cabem só mais 1 foto neste atendimento.')
  expect(wrapper.get('.media-card.chosen .check-circle').text()).toBe('1')
  expect(wrapper.findAll('.tray-thumb')).toHaveLength(1)
  await findButton(wrapper, 'Anexar 1 foto').trigger('click')
  expect(wrapper.emitted('choose')).toEqual([[['nova']]])
  expect(mocks.uploadPhoto).not.toHaveBeenCalled()
})

it('arraste prepara fotos e falha parcial reenvia somente as fotos com falha', async () => {
  mocks.uploadPhoto.mockRejectedValueOnce(new Error('Sem espaço')).mockResolvedValue({})
  const wrapper = render()
  await flushPromises()
  const first = image('primeira.png'),
    second = image('segunda.png')
  await wrapper
    .get('.patient-gallery')
    .trigger('drop', { dataTransfer: { files: [first, second] } })
  expect(wrapper.get('.prepare-photos').attributes('data-visible')).toBe('true')
  wrapper.getComponent({ name: 'PhotoViewerUpload' }).vm.$emit('upload', [
    { file: first, tags: ['antes'], description: 'Antes' },
    { file: second, tags: [], description: '' },
  ])
  await flushPromises()
  expect(mocks.uploadPhoto).toHaveBeenCalledTimes(2)
  expect(wrapper.text()).toContain('Uma foto não foi enviada.')
  await findButton(wrapper, 'Enviar de novo').trigger('click')
  await flushPromises()
  expect(mocks.uploadPhoto).toHaveBeenCalledTimes(3)
  expect(mocks.uploadPhoto.mock.calls[2][1]).toMatchObject({
    file: first,
    description: 'Antes',
    tags: ['antes'],
  })
})

it('foto com vínculo clínico não desaparece quando a API bloqueia a exclusão', async () => {
  mocks.removeFile.mockRejectedValue(
    new Error('Desvincule o arquivo dos atendimentos antes de excluí-lo.'),
  )
  const wrapper = render()
  await flushPromises()
  await findButton(wrapper, 'Selecionar').trigger('click')
  await wrapper.get('.media-open').trigger('click')
  await findButton(wrapper, 'Excluir').trigger('click')
  await wrapper.get('.form-actions .variant-dangerous').trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('Desvincule o arquivo dos atendimentos')
  expect(wrapper.findAll('.media-card')).toHaveLength(1)
})

it('abre o visualizador com detalhes atualizados e permite renovar miniatura com falha', async () => {
  const wrapper = render()
  await flushPromises()
  await wrapper.get('.media-open').trigger('click')
  await flushPromises()
  expect(mocks.detail).toHaveBeenCalledWith('photo')
  expect(wrapper.get('.viewer').attributes('data-visible')).toBe('true')
  await wrapper.get('.media-image img').trigger('error')
  await flushPromises()
  await wrapper.get('.media-image img').trigger('error')
  await flushPromises()
  expect(wrapper.text()).toContain('A foto não abriu')
  await findButton(wrapper, 'Tentar de novo').trigger('click')
  await flushPromises()
  expect(wrapper.find('.media-image img').exists()).toBe(true)
})

it('múltiplas páginas usam uma navegação sem campo de página duplicado', async () => {
  mocks.files.mockResolvedValue(result([sample()], 1, 41))
  const wrapper = render()
  await flushPromises()
  expect(wrapper.findAll('[aria-label="Paginação"]')).toHaveLength(1)
  expect(wrapper.find('[aria-label="Número da página"]').exists()).toBe(false)
  expect(wrapper.findAll('[aria-current="page"]')).toHaveLength(1)
})

it('o filtro junta tags, período e tipo num botão, sem campos soltos na tela', async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  mocks.tags.mockResolvedValue([{ name: 'antes' }, { name: 'perfil-direito' }])
  const wrapper = render({}, {})
  await flushPromises()
  expect(wrapper.find('select, input[type="date"]').exists()).toBe(false)
  expect(wrapper.findComponent({ name: 'AppDateRangePicker' }).exists()).toBe(false)
  await wrapper.get('button[aria-label="Filtrar"]').trigger('click')
  await flushPromises()
  const chip = (text) => [...document.querySelectorAll('.chips button')].find((button) => button.textContent.trim() === text)
  chip('Perfil dir.').click()
  chip('PDF').click()
  await new Promise((resolve) => setTimeout(resolve, 300))
  await flushPromises()
  expect(mocks.files.mock.calls.at(-1)[1]).toMatchObject({ tags: 'perfil-direito', fileType: 'pdf' })
  expect(wrapper.get('.trigger b').text()).toBe('2')
  ;[...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Limpar filtros').click()
  await flushPromises()
  expect(wrapper.find('.trigger b').exists()).toBe(false)
})

it('as datas escolhidas no filtro enviam o período completo', async () => {
  const wrapper = render()
  await flushPromises()
  wrapper.getComponent({ name: 'GalleryFilter' }).vm.$emit('update:period', [new Date(2026, 10, 1), new Date(2026, 10, 6)])
  await new Promise((resolve) => setTimeout(resolve, 300))
  await flushPromises()
  const params = mocks.files.mock.calls.at(-1)[1]
  expect(new Date(params.from)).toEqual(new Date(2026, 10, 1))
  expect(new Date(params.to)).toEqual(new Date(2026, 10, 7))
})

it('no seletor de fotos do atendimento a galeria não mostra o título da aba nem os dias', async () => {
  const wrapper = render({ picker: true })
  await flushPromises()
  expect(wrapper.find('.panel').exists()).toBe(false)
  expect(wrapper.find('.day h3').exists()).toBe(false)
})

it('abre com fotos e documentos juntos, para nenhuma pasta parecer vazia', async () => {
  render()
  await flushPromises()
  expect(mocks.files).toHaveBeenLastCalledWith('patient-a', expect.objectContaining({ fileType: 'all' }), expect.anything())
})

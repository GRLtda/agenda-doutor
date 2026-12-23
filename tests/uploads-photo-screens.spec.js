import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('@/stores/permissions', async () => (await import('./helpers/permissions-mock.js')).default)
vi.mock('@/stores/clinic', () => ({ useClinicStore: () => ({ currentClinic: null }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: null }) }))
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import {
  angleTagOf,
  compareSuggestions,
  daysBetween,
  formatBytes,
  normalizeCustomTag,
  recallUploadFolder,
  rememberUploadFolder,
  tagLabel,
} from '@/utils/galleryPhoto'

// Telas de enviar e ver foto da galeria. Documentação: docs/galeria-pacientes.md#enviar-fotos

const api = vi.hoisted(() => ({
  listGalleryFolders: vi.fn(),
  createGalleryFolder: vi.fn(),
  getGalleryItem: vi.fn(),
  updateGalleryFileDetails: vi.fn(),
  moveGalleryFiles: vi.fn(),
}))
vi.mock('@/api/gallery', () => ({ ...api, galleryError: (cause) => cause?.message || 'Erro.' }))

describe('regras de foto', () => {
  it('rótulos, tag nova e tamanho', () => {
    expect(tagLabel('tres-quartos-esquerdo')).toBe('3/4 esq.')
    expect(tagLabel('antes')).toBe('Antes')
    expect(tagLabel('pos-operatorio')).toBe('Pos operatorio')
    expect(normalizeCustomTag('  Pós Operatório  ')).toBe('pós-operatório')
    expect(normalizeCustomTag('   ')).toBe('')
    expect(angleTagOf(['antes', 'perfil-direito'])).toBe('perfil-direito')
    expect(formatBytes(2.5 * 1024 * 1024)).toMatch(/2,5 MB/)
  })

  it('pasta lembrada por paciente; sem pasta apaga a lembrança', () => {
    const store = new Map()
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) }
    rememberUploadFolder('p1', 'f1', storage)
    expect(recallUploadFolder('p1', storage)).toBe('f1')
    expect(recallUploadFolder('p2', storage)).toBe('')
    rememberUploadFolder('p1', '', storage)
    expect(recallUploadFolder('p1', storage)).toBe('')
    const broken = { getItem: () => { throw new Error('bloqueado') }, setItem: () => { throw new Error('bloqueado') } }
    expect(recallUploadFolder('p1', broken)).toBe('')
    expect(() => rememberUploadFolder('p1', 'f1', broken)).not.toThrow()
  })

  it('sugestões de comparar: outros dias, mesmo ângulo, mais antigas primeiro', () => {
    const current = { _id: 'c', createdAt: '2026-11-30T12:00:00Z', metadata: { tags: ['frontal', 'depois'] } }
    const files = [
      current,
      { _id: 'mesmo-dia', createdAt: '2026-11-30T09:00:00Z', metadata: { tags: ['frontal'] } },
      { _id: 'perfil', createdAt: '2026-10-01T12:00:00Z', metadata: { tags: ['perfil-direito'] } },
      { _id: 'novembro', createdAt: '2026-11-02T12:00:00Z', metadata: { tags: ['frontal'] } },
      { _id: 'agosto', createdAt: '2026-08-02T12:00:00Z', metadata: { tags: ['frontal'] } },
    ]
    expect(compareSuggestions(current, files).map((f) => f._id)).toEqual(['agosto', 'novembro'])
    expect(daysBetween('2026-11-02T12:00:00Z', '2026-11-30T12:00:00Z')).toBe('28 dias entre as fotos')
  })
})

// ─── Tela de enviar ─────────────────────────────────────────────────────────
describe('enviar fotos', () => {
  const folders = [{ _id: 'f1', name: 'Toxina', fileCount: 3 }, { _id: 'f2', name: 'Preenchimento', fileCount: 0 }]
  const photo = (name) => new File(['x'], name, { type: 'image/jpeg' })
  const wrappers = []

  beforeEach(() => {
    localStorage.clear()
    api.listGalleryFolders.mockResolvedValue(folders)
    URL.createObjectURL = vi.fn(() => 'blob:preview')
    URL.revokeObjectURL = vi.fn()
    window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  })
  afterEach(() => wrappers.splice(0).forEach((w) => w.unmount()))

  async function mountUpload(props = {}) {
    const { default: PhotoViewerUpload } = await import('@/components/pages/appointments/PhotoViewerUpload.vue')
    // v-model:folder como o pai faria (o primeiro aviso chega ainda na montagem).
    let wrapper
    const sync = (folder) => Promise.resolve().then(() => wrapper.setProps({ folder }))
    wrapper = mount(PhotoViewerUpload, {
      props: { visible: true, files: [photo('a.jpg'), photo('b.jpg')], patientId: 'p1', folder: '', 'onUpdate:folder': sync, ...props },
      global: { stubs: { teleport: true, transition: false } },
      attachTo: document.body,
    })
    wrappers.push(wrapper)
    await flushPromises()
    return wrapper
  }

  it('sem pasta por padrão; fechar pede confirmação na própria tela, sem window.confirm', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm')
    const w = await mountUpload()
    expect(w.find('.gfp-trigger').text()).toContain('Sem pasta')
    expect(w.find('.pvu-switch-row').exists()).toBe(false)
    expect(w.find('.pvu-btn-primary').text()).toContain('Enviar 2 fotos')
    await w.find('.pvu-close').trigger('click')
    expect(w.find('.pvu-discard-text').text()).toContain('Descartar as 2 fotos?')
    expect(w.emitted('close')).toBeUndefined()
    await w.find('.pvu-btn-danger').trigger('click')
    expect(w.emitted('close')).toHaveLength(1)
    expect(confirmSpy).not.toHaveBeenCalled()
  })

  it('usa as tags nas fotos e envia na ordem, lembrando a pasta quando "Manter" fica ligado', async () => {
    const w = await mountUpload({ folder: 'f1' })
    expect(w.find('.pvu-btn-primary').text()).toContain('Enviar 2 fotos para Toxina')
    const chip = w.findAll('.pvu-chip').find((c) => c.text() === 'Frontal')
    await chip.trigger('click')
    await w.find('.pvu-copy').trigger('click')
    await w.find('textarea').setValue('  Antes da aplicação ')
    await w.find('.pvu-btn-primary').trigger('click')
    const [sent] = w.emitted('upload')[0]
    expect(sent.map((p) => [p.file.name, p.tags, p.description])).toEqual([['a.jpg', ['frontal'], 'Antes da aplicação'], ['b.jpg', ['frontal'], '']])
    expect(recallUploadFolder('p1')).toBe('f1')
  })

  it('pasta lembrada abre já escolhida; desligar "Manter" esquece para o próximo envio', async () => {
    rememberUploadFolder('p1', 'f1')
    const w = await mountUpload()
    expect(w.emitted('update:folder')[0]).toEqual(['f1'])
    expect(w.find('.pvu-remembered').text()).toContain('Lembrada do último envio.')
    await w.find('.pvu-switch-row').trigger('click')
    await w.find('.pvu-btn-primary').trigger('click')
    expect(recallUploadFolder('p1')).toBe('')
  })

  it('pasta lembrada que foi excluída volta para sem pasta', async () => {
    rememberUploadFolder('p1', 'apagada')
    const w = await mountUpload()
    expect(w.emitted('update:folder').at(-1)).toEqual([''])
    expect(recallUploadFolder('p1')).toBe('')
    expect(w.find('.pvu-remembered').exists()).toBe(false)
  })
})

// ─── Tela de ver foto ───────────────────────────────────────────────────────
describe('ver foto', () => {
  const wrappers = []
  const file = {
    _id: 'u1', fileType: 'image', createdAt: '2026-11-30T12:00:00Z', galleryFolder: null,
    metadata: { originalName: 'frontal.jpg', description: 'Pós aplicação', tags: ['frontal', 'imagens'], sizeBytes: 1000 },
    originalUrl: '/foto.jpg', thumbnailUrl: '/mini.jpg',
  }
  beforeEach(() => {
    api.getGalleryItem.mockResolvedValue({ ...file, linkedAppointments: [], uploadedBy: { name: 'Dra. Ana' } })
    api.listGalleryFolders.mockResolvedValue([{ _id: 'f1', name: 'Toxina' }])
    window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  })
  afterEach(() => wrappers.splice(0).forEach((w) => w.unmount()))

  async function mountViewer(props = {}) {
    const { default: MediaViewerModal } = await import('@/views/pages/pacientes/components/MediaViewerModal.vue')
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }, { path: '/a/:appointmentId/:patientId', name: 'atendimento-em-andamento', component: { template: '<div />' } }] })
    const wrapper = mount(MediaViewerModal, {
      props: { show: true, file, files: [file], patientId: 'p1', ...props },
      global: { plugins: [router], stubs: { teleport: true } },
      attachTo: document.body,
    })
    wrappers.push(wrapper)
    await flushPromises()
    return wrapper
  }

  it('edita a descrição e avisa a lista', async () => {
    api.updateGalleryFileDetails.mockResolvedValue({ _id: 'u1', metadata: { ...file.metadata, description: 'Retorno de 15 dias' } })
    const w = await mountViewer()
    expect(w.text()).toContain('Dra. Ana')
    await w.find('[aria-label="Editar descrição"]').trigger('click')
    await w.find('.mv-desc-form textarea').setValue('Retorno de 15 dias')
    await w.find('.mv-desc-form').trigger('submit')
    await flushPromises()
    expect(api.updateGalleryFileDetails).toHaveBeenCalledWith('p1', 'u1', { description: 'Retorno de 15 dias' })
    expect(w.emitted('updated')[0]).toEqual(['u1', { metadata: expect.objectContaining({ description: 'Retorno de 15 dias' }) }])
    expect(w.find('.mv-desc').text()).toBe('Retorno de 15 dias')
  })

  it('tag nova vai para o servidor só com as visíveis; falha desfaz', async () => {
    api.updateGalleryFileDetails.mockRejectedValue(new Error('Sem conexão.'))
    const w = await mountViewer()
    expect(w.findAll('.mv-tag').map((t) => t.text())).toContain('Frontal')
    expect(w.text()).not.toContain('imagens')
    await w.find('.mv-tag.is-add').trigger('click')
    await w.findAll('.mv-tag-menu-chips button').find((b) => b.text() === 'Depois').trigger('click')
    expect(api.updateGalleryFileDetails).toHaveBeenCalledWith('p1', 'u1', { tags: ['frontal', 'depois'] })
    await flushPromises()
    expect(w.findAll('.mv-tag').map((t) => t.text())).not.toContain('Depois')
  })

  it('somente leitura: sem botões de editar e sem buscar de novo um item completo', async () => {
    const w = await mountViewer({ readonly: true, file: { ...file, linkedAppointments: [] } })
    expect(w.find('[aria-label="Editar descrição"]').exists()).toBe(false)
    expect(w.find('.mv-tag.is-add').exists()).toBe(false)
    expect(api.getGalleryItem).not.toHaveBeenCalled()
  })
})

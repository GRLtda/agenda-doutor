import { beforeEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { galleryError, listAppointmentFolders, listGalleryFiles, updateGalleryFileDetails } from '@/api/gallery'
import { useGalleryStore } from '@/stores/gallery'

const client = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }))
vi.mock('@/api', () => ({ default: client }))
beforeEach(() => { setActivePinia(createPinia()); vi.resetAllMocks() })
const v2 = (data) => ({ data: { success: true, data } })

it('lê o envelope v2 e mantém a paginação que as telas usam', async () => {
  client.get.mockResolvedValue(v2({ files: [{ _id: 'f' }], pagination: { page: 1, limit: 20, total: 0, pages: 0 } }))
  const result = await listGalleryFiles('p1', { page: 1 })
  expect(client.get.mock.calls[0][0]).toBe('/v2/gallery/patient/p1/files')
  expect(result.pagination.totalPages).toBe(1)

  client.get.mockResolvedValue(v2({ folders: [{ folderId: 'all' }, { folderId: 'a1' }] }))
  expect(await listAppointmentFolders('p1')).toEqual([{ folderId: 'a1' }])
  client.patch.mockResolvedValue(v2({ file: { _id: 'f', metadata: { description: 'x' } } }))
  expect((await updateGalleryFileDetails('p1', 'f', { description: 'x' })).metadata.description).toBe('x')
})

it('galeria geral usa a v2 e mostra o motivo do servidor', async () => {
  const store = useGalleryStore()
  client.get.mockResolvedValue(v2({ files: [{ _id: 'f' }], pagination: { page: 2, limit: 30, total: 31, pages: 2 }, filters: {} }))
  await store.fetchClinicGallery({ page: 2 })
  expect(client.get.mock.calls[0][0]).toBe('/v2/gallery/clinic')
  expect(store.clinicGallery.files).toHaveLength(1)
  expect(store.clinicGallery.pagination).toEqual({ page: 2, limit: 30, total: 31, totalPages: 2 })

  const refused = { response: { status: 400, data: { message: 'Confira os campos.', error: { code: 'VALIDATION_ERROR', message: 'Confira os campos.', details: { fields: [{ field: 'name', message: 'O nome da pasta deve ter até 80 caracteres.' }] } } } } }
  expect(galleryError(refused)).toBe('O nome da pasta deve ter até 80 caracteres.')
})

// Clínica na v2: a camada de API tira o envelope e usa PATCH.
import { beforeEach, expect, it, vi } from 'vitest'
import { createClinic, updateClinic, uploadClinicLogo } from '@/api/clinics'
import { apiMessage } from '@/utils/apiError'
import { storageUploadError } from '@/api/storage'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }))
vi.mock('@/api/index', () => ({ default: client }))

const ok = (data) => ({ data: { success: true, data } })
beforeEach(() => vi.clearAllMocks())

it('cria, altera e envia a foto pelas rotas v2', async () => {
  client.post.mockResolvedValueOnce(ok({ clinic: { _id: 'c' } })).mockResolvedValueOnce(ok({ signedUrl: 'u' }))
  client.patch.mockResolvedValue(ok({ clinic: { _id: 'c', name: 'N' } }))
  expect((await createClinic({})).data._id).toBe('c')
  expect((await updateClinic({ name: 'N' })).data.name).toBe('N')
  expect((await uploadClinicLogo({})).data.signedUrl).toBe('u')
  expect(client.patch).toHaveBeenCalledWith('/v2/clinics', { name: 'N' })
})

it('mostra o motivo do campo e o espaço que falta', () => {
  const error = { response: { status: 400, data: { error: { message: 'Confira.', details: { fields: [{ field: 'cnpj', message: 'CNPJ inválido.' }] } } } } }
  expect(apiMessage(error, 'x')).toBe('CNPJ inválido.')
  const quota = { response: { data: { code: 'STORAGE_QUOTA_EXCEEDED', error: { details: { availableBytes: 0, fileBytes: 2 * 1024 ** 2 } } } } }
  expect(storageUploadError(quota)).toContain('precisa de 2 MB')
})

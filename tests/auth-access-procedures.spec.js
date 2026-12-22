// Catálogo de procedimentos na v2: envelope, páginas e erro por campo.
import { hasSameName, procedureLabel } from '../src/utils/procedureCatalog'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useProceduresStore } from '@/stores/procedures'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }))
vi.mock('@/api/index', () => ({ default: client }))

const ok = (data) => ({ data: { success: true, data } })
beforeEach(() => { vi.clearAllMocks(); setActivePinia(createPinia()) })

it('lê todas as páginas do catálogo', async () => {
  client.get
    .mockResolvedValueOnce(ok({ procedures: [{ _id: '1' }], pagination: { pages: 2 } }))
    .mockResolvedValueOnce(ok({ procedures: [{ _id: '2' }], pagination: { pages: 2 } }))
  const store = useProceduresStore()
  expect((await store.fetchProcedures()).success).toBe(true)
  expect(store.procedures.map((p) => p._id)).toEqual(['1', '2'])
  expect(client.get).toHaveBeenLastCalledWith('/v2/procedures', { params: { page: 2 } })
})

it('cria, edita e mostra o motivo do campo recusado', async () => {
  client.post.mockResolvedValue(ok({ procedure: { _id: '1', name: 'A' } }))
  client.patch.mockResolvedValueOnce(ok({ procedure: { _id: '1', name: 'B' } }))
  const store = useProceduresStore()
  await store.createProcedure({ name: 'A' })
  await store.updateProcedure('1', { name: 'B' })
  expect(store.procedures).toEqual([{ _id: '1', name: 'B' }])

  client.patch.mockRejectedValueOnce({ response: { status: 400, data: { error: { code: 'VALIDATION_ERROR', message: 'Confira os campos.', details: { fields: [{ field: 'name', message: 'Informe o nome do procedimento.' }] } } } } })
  expect(await store.updateProcedure('1', { name: '' })).toEqual({ success: false, error: 'Informe o nome do procedimento.' })
})

describe('catálogo: nome repetido e categoria', () => {
  const list = [
    { _id: '1', name: 'Toxina Botulínica', category: 'Toxina' },
    { _id: '2', name: 'Peeling' },
  ]

  it('avisa nome repetido sem contar o próprio item, maiúsculas, acentos ou espaços', () => {
    expect(hasSameName(list, { name: '  toxina   botulinica ' })).toBe(true)
    expect(hasSameName(list, { _id: '1', name: 'Toxina Botulínica' })).toBe(false)
    expect(hasSameName(list, { name: '' })).toBe(false)
  })

  it('mostra a categoria junto do nome', () => {
    expect(list.map(procedureLabel)).toEqual(['Toxina Botulínica · Toxina', 'Peeling'])
  })
})

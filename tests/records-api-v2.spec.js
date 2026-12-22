import { beforeEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useRecordsStore } from '@/stores/records'
import { describeRecordSaveError } from '@/utils/attendanceErrors'

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }))
vi.mock('@/api/index', () => ({ default: client }))
beforeEach(() => { setActivePinia(createPinia()); vi.resetAllMocks() })

const v2 = (data, status = 200) => ({ status, data: { success: true, data } })
const failure = (status, code, message, details = {}) => ({ response: { status, data: { success: false, code, message, error: { code, message, details } } } })

it('busca, salva o texto e remove procedimento pela v2', async () => {
  const store = useRecordsStore()
  client.get.mockResolvedValue(v2({ record: null }))
  expect(await store.fetchRecordByAppointmentId('a1')).toEqual({ success: true, data: null })
  expect(client.get).toHaveBeenCalledWith('/v2/records/appointment/a1')

  client.patch.mockResolvedValue(v2({ record: { _id: 'r1', content: 'novo' } }))
  await store.updateRecord('r1', { patientId: 'p1', appointmentId: 'a1', content: 'novo' })
  expect(client.patch).toHaveBeenCalledWith('/v2/records/r1', { content: 'novo' })

  client.delete.mockResolvedValue(v2({ record: { _id: 'r1', procedures: [] }, stockReturn: { returned: 2, failed: 0 } }))
  const removed = await store.removeProcedureFromRecord('r1', 'e1')
  expect(removed.stockReturn).toEqual({ returned: 2, failed: 0 })
  expect(store.currentRecord).toEqual({ _id: 'r1', procedures: [] })
})

it('mostra o motivo do servidor quando o texto não pode ser salvo', async () => {
  client.post.mockRejectedValue(failure(409, 'RECORD_ALREADY_EXISTS', 'Este atendimento já tem um prontuário.', { retryable: false }))
  const result = await useRecordsStore().createRecord({ patientId: 'p1', appointmentId: 'a1', content: 'x' })
  const info = describeRecordSaveError(result.cause)
  expect(info.retryable).toBe(false)
  expect(info.message).toBe('Este atendimento já tem um prontuário.')
  expect(describeRecordSaveError(failure(409, 'OPERATION_BUSY', 'Esta operação está em andamento.', { retryable: true })).retryable).toBe(true)
  const tooLong = failure(400, 'VALIDATION_ERROR', 'Confira os campos.', { fields: [{ field: 'content', message: 'O prontuário passou do tamanho máximo.' }] })
  expect(describeRecordSaveError(tooLong).message).toBe('O prontuário passou do tamanho máximo.')
})

it('lê o motivo de um download recusado', async () => {
  const store = useRecordsStore()
  store.currentRecord = { _id: 'r1', attachments: [] }
  const body = new Blob(['json'])
  body.text = async () => JSON.stringify({ message: 'Anexo não encontrado.' }) // o jsdom não implementa Blob.text
  client.get.mockRejectedValue({ response: { status: 404, data: body } })
  expect(await store.downloadAttachment('u1')).toEqual({ success: false, error: 'Anexo não encontrado.' })
})

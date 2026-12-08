import { describe, expect, it } from 'vitest'
import {
  describeAttendanceLoadError,
  describeRecordSaveError,
  describeCheckoutError,
  nextRetryDelay,
} from '@/utils/attendanceErrors'

const apiError = (status, data = {}) => ({ response: { status, data } })

describe('abertura do atendimento', () => {
  it('paciente diferente do link volta para a lista', () => {
    const notice = describeAttendanceLoadError({ code: 'ATTENDANCE_PATIENT_MISMATCH' })
    expect(notice.actions).toEqual(['back'])
    expect(notice.retryable).toBe(false)
  })

  it('sem conexão permite tentar de novo e diz que nada mudou', () => {
    const notice = describeAttendanceLoadError(new Error('Network Error'))
    expect(notice.actions).toContain('retry')
    expect(notice.retryable).toBe(true)
    expect(notice.message).toMatch(/Nada foi alterado/)
  })

  it('código da API com action back usa a mensagem da API', () => {
    const notice = describeAttendanceLoadError(apiError(404, { code: 'ATTENDANCE_NOT_FOUND', message: 'Não encontramos este atendimento.', action: 'back' }))
    expect(notice.actions).toEqual(['back'])
    expect(notice.message).toBe('Não encontramos este atendimento.')
  })

  it('falha temporária (503) oferece tentar de novo', () => {
    const notice = describeAttendanceLoadError(apiError(503, { code: 'ATTENDANCE_LOAD_FAILED', message: 'Tente de novo.', action: 'retry' }))
    expect(notice.actions).toEqual(['retry', 'back'])
    expect(notice.retryable).toBe(true)
  })
})

describe('salvamento do prontuário', () => {
  it('offline fica guardado no aparelho e tenta de novo', () => {
    const info = describeRecordSaveError(new Error('Network Error'))
    expect(info).toMatchObject({ state: 'offline', retryable: true })
  })

  it('prontuário bloqueado não tenta de novo e mostra o motivo da API', () => {
    const info = describeRecordSaveError(apiError(400, { code: 'RECORD_LOCKED', message: 'Este atendimento já foi finalizado.', action: 'none' }))
    expect(info).toMatchObject({ state: 'error', retryable: false, message: 'Este atendimento já foi finalizado.' })
  })

  it('erro do servidor tenta de novo e cita o horário', () => {
    const info = describeRecordSaveError(apiError(500), { at: '14:15' })
    expect(info.retryable).toBe(true)
    expect(info.message).toContain('às 14:15')
  })

  it('sessão expirada não insiste', () => {
    expect(describeRecordSaveError(apiError(401)).retryable).toBe(false)
  })

  it('espera cresce até 30 segundos', () => {
    expect([0, 1, 2, 3, 9].map(nextRetryDelay)).toEqual([5000, 10000, 20000, 30000, 30000])
  })
})

describe('finalização', () => {
  it('offline garante que nada foi cobrado', () => {
    expect(describeCheckoutError(new Error('Network Error'))).toMatch(/nada foi cobrado/i)
  })
  it('erro de validação usa a mensagem da API', () => {
    expect(describeCheckoutError(apiError(400, { message: 'Valor acima do total.' }))).toBe('Valor acima do total.')
  })
})

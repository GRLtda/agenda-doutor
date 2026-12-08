// Riscos do onboarding: retomar na etapa certa, corrida de respostas e clínica
// criada com resposta perdida. Documentação: docs/onboarding-visual.md#riscos-do-fluxo
import { describe, expect, it } from 'vitest'
import { createLatestGuard, mayHaveCreatedClinic, resumeStep } from '@/utils/onboardingResume'

describe('resumeStep', () => {
  it('sem clínica começa nos dados da clínica', () => {
    expect(resumeStep(null)).toBe(1)
    expect(resumeStep(undefined)).toBe(1)
  })

  it('clínica sem horários (recarregou na etapa 2) volta para os horários', () => {
    expect(resumeStep({ name: 'Clínica' })).toBe(2)
    expect(resumeStep({ name: 'Clínica', workingHours: [] })).toBe(2)
  })

  it('clínica com horários vai para os planos', () => {
    expect(resumeStep({ name: 'Clínica', workingHours: [{ day: 'Segunda', startTime: '09:00', endTime: '18:00' }] })).toBe(4)
  })
})

describe('createLatestGuard', () => {
  it('só a última consulta vale, mesmo que a antiga responda depois', async () => {
    const guard = createLatestGuard()
    const applied = []
    const lookup = (cep, delay) => {
      const token = guard.next()
      return new Promise((resolve) => setTimeout(resolve, delay)).then(() => {
        if (guard.isCurrent(token)) applied.push(cep)
      })
    }
    await Promise.all([lookup('01310100', 30), lookup('04538133', 5)])
    expect(applied).toEqual(['04538133'])
  })

  it('cancelar descarta a consulta em andamento (ex.: campo apagado ou tela fechada)', () => {
    const guard = createLatestGuard()
    const token = guard.next()
    guard.cancel()
    expect(guard.isCurrent(token)).toBe(false)
  })
})

describe('mayHaveCreatedClinic', () => {
  const err = (status, data = {}) => ({ response: { status, data } })

  it('sem resposta (rede caiu no meio) pode ter salvo', () => {
    expect(mayHaveCreatedClinic({})).toBe(true)
  })

  it('reenvio que encontrou a clínica pronta', () => {
    expect(mayHaveCreatedClinic(err(400, { code: 'CLINIC_ALREADY_EXISTS' }))).toBe(true)
    expect(mayHaveCreatedClinic(err(400, { code: 'CLINIC_REGISTRATION_ERROR', message: 'Este usuário já possui uma clínica configurada.' }))).toBe(true)
    expect(mayHaveCreatedClinic(err(409, { message: 'CNPJ ou proprietário já cadastrado.' }))).toBe(true)
    expect(mayHaveCreatedClinic(err(503))).toBe(true)
  })

  it('erro de campo é da pessoa: mostra no campo, sem consultar a conta', () => {
    expect(mayHaveCreatedClinic(err(400, { fields: { name: 'Obrigatório' } }))).toBe(false)
    expect(mayHaveCreatedClinic(err(409, { fields: { cnpj: 'CNPJ já cadastrado.' } }))).toBe(false)
    expect(mayHaveCreatedClinic(err(400, { error: { code: 'X', details: { fields: { name: 'x' } } } }))).toBe(false)
  })

  it('sessão expirada e outros 4xx não são clínica criada', () => {
    expect(mayHaveCreatedClinic(err(401))).toBe(false)
    expect(mayHaveCreatedClinic(err(403))).toBe(false)
    expect(mayHaveCreatedClinic(err(413))).toBe(false)
  })
})

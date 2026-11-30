// Contrato de erros do onboarding (src/utils/onboardingErrors.js): cada código da API
// em cada etapa vira um aviso com motivo e próximo passo. Lista de códigos espelha
// api-agendadoutor/src/api/clinics/clinic-onboarding.contract.js e checkout-errors.js.
import { expect, it } from 'vitest'
import { describeOnboardingError } from '@/utils/onboardingErrors'

const flat = (status, body) => ({ response: { status, data: body } })
const envelope = (status, code, details = {}) => ({ response: { status, data: { success: false, error: { code, message: `Mensagem de ${code}.`, details } } } })

const API_CODES = {
  clinic: [
    flat(400, { code: 'CLINIC_VALIDATION_ERROR', message: 'Confira.', action: 'fix_fields', fields: { name: 'Obrigatório.' } }),
    flat(400, { code: 'CLINIC_ALREADY_EXISTS', message: 'Já existe.', action: 'none' }),
    flat(409, { code: 'CLINIC_DUPLICATE', message: 'Duplicado.', action: 'fix_fields', fields: { cnpj: 'CNPJ já cadastrado.' } }),
    flat(503, { code: 'CLINIC_SETUP_FAILED', message: 'Tente de novo.', action: 'retry' }),
  ],
  hours: [
    flat(400, { code: 'CLINIC_HOURS_INVALID', message: 'Horário.', action: 'fix_fields', fields: { workingHours: 'Em Segunda...' } }),
    flat(404, { code: 'CLINIC_NOT_FOUND', message: 'Sem clínica.', action: 'support' }),
  ],
  logo: [
    flat(400, { code: 'LOGO_FILE_MISSING', message: 'Selecione uma foto para enviar.', action: 'fix_fields' }),
    flat(400, { code: 'LOGO_TYPE_UNSUPPORTED', message: 'Formato.', action: 'fix_fields' }),
    flat(413, { code: 'LOGO_TOO_LARGE', message: 'A foto passa de 5 MB.', action: 'fix_fields' }),
    flat(400, { code: 'LOGO_INVALID_IMAGE', message: 'Corrompida.', action: 'fix_fields' }),
    flat(502, { code: 'LOGO_UPLOAD_FAILED', message: 'Não conseguimos salvar a foto agora.', action: 'retry' }),
    flat(409, { code: 'STORAGE_QUOTA_EXCEEDED', message: 'O espaço da clínica está cheio.' }),
  ],
  checkout: [
    envelope(503, 'CHECKOUT_UNAVAILABLE', { action: 'retry', retryable: true }),
    envelope(429, 'CHECKOUT_RATE_LIMITED', { action: 'wait', retryable: true, retryAfterSeconds: 60 }),
    envelope(409, 'CHECKOUT_IN_PROGRESS', { action: 'wait', retryable: true, retryAfterSeconds: 5 }),
    envelope(502, 'CHECKOUT_CONFIG_ERROR', { action: 'support', retryable: false }),
    envelope(502, 'CHECKOUT_FAILED', { action: 'retry', retryable: true }),
    flat(409, { code: 'TRIAL_ACTIVE', message: 'Teste ativo.' }),
    flat(400, { code: 'INVALID_PLAN', message: 'Plano inválido.' }),
  ],
}

const GENERIC = /erro ao processar|ocorreu um erro|algo deu errado|erro inesperado|undefined|null/i

it.each(Object.entries(API_CODES).flatMap(([step, errors]) => errors.map((error) => [step, error])))(
  'etapa %s: %o nunca deixa o usuário sem saída',
  (step, error) => {
    const result = describeOnboardingError(step, error)
    expect(result.title).toBeTruthy()
    expect(result.message.length).toBeGreaterThan(5)
    expect(result.message).not.toMatch(GENERIC)
    // Sem campo para corrigir, sempre há ao menos uma ação (ou é só informativo).
    const hasField = result.fields && Object.keys(result.fields).length
    if (!hasField && result.kind !== 'info' && !/LOGO_(FILE|TYPE|TOO|INVALID)|INVALID_PLAN/.test(result.code)) {
      expect(result.actions.length).toBeGreaterThan(0)
    }
  },
)

it('sem conexão e sessão expirada valem para todas as etapas', () => {
  for (const step of ['clinic', 'hours', 'logo', 'checkout', 'portal']) {
    expect(describeOnboardingError(step, {}).actions).toContain('retry')
    expect(describeOnboardingError(step, flat(401, {})).actions).toEqual(['login'])
  }
})

it('foto sempre oferece continuar sem foto quando o envio falha', () => {
  expect(describeOnboardingError('logo', {}).actions).toContain('skip_photo')
  expect(describeOnboardingError('logo', flat(502, { code: 'LOGO_UPLOAD_FAILED', action: 'retry' })).actions).toEqual(['retry', 'support', 'skip_photo'])
  expect(describeOnboardingError('logo', flat(409, { code: 'STORAGE_QUOTA_EXCEEDED' })).actions).toContain('skip_photo')
})

it('erros de campo trazem os campos; espera traz a contagem', () => {
  expect(describeOnboardingError('clinic', API_CODES.clinic[0]).fields).toEqual({ name: 'Obrigatório.' })
  expect(describeOnboardingError('checkout', API_CODES.checkout[1]).wait).toBe(60)
  expect(describeOnboardingError('checkout', API_CODES.checkout[3]).actions).toEqual(['support'])
})

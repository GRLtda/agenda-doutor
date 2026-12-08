// Decisões do onboarding que não dependem da tela, para testar isoladas.
// Documentação: docs/onboarding-visual.md#riscos-do-fluxo

// Etapa em que a pessoa retoma ao recarregar a página ou voltar dias depois.
// Antes, qualquer clínica criada pulava direto para os planos, e quem recarregava
// na etapa de horários nunca os salvava (a agenda ficava sem expediente).
export function resumeStep(clinic) {
  if (!clinic) return 1
  const hasHours = Array.isArray(clinic.workingHours) && clinic.workingHours.length > 0
  return hasHours ? 4 : 2
}

// Garante que só a resposta mais recente vale (ex.: CEP digitado rápido; a
// consulta do CEP antigo pode chegar depois e sobrescrever o endereço novo).
export function createLatestGuard() {
  let current = 0
  return {
    next() {
      current += 1
      return current
    },
    isCurrent(token) {
      return token === current
    },
    cancel() {
      current += 1
    },
  }
}

// Erro ao criar a clínica que pode significar "a clínica já foi criada": a
// resposta da primeira tentativa se perdeu (rede móvel, timeout) e o reenvio
// encontrou a clínica pronta. Nesses casos o app confere a conta antes de
// mostrar erro, em vez de deixar a pessoa presa num formulário que nunca salva.
export function mayHaveCreatedClinic(error) {
  const response = error?.response
  if (!response) return true // sem resposta: pode ter salvo no servidor
  const status = response.status
  const body = response.data || {}
  const code = body.error?.code || body.code || ''
  const hasFieldErrors = Boolean(body.fields || body.error?.details?.fields)
  if (hasFieldErrors) return false
  if (code === 'CLINIC_ALREADY_EXISTS') return true
  return status === 409 || status === 400 || status >= 500
}

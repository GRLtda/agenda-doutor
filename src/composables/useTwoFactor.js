/**
 * Verificação em duas etapas (2FA/TOTP): estado da conta, reforço de identidade
 * (step-up nível forte) e mensagens de erro.
 *
 * - O status vem do /me (`twoFactor`) e das rotas `/v2/auth/2fa/*`.
 * - O reforço pela 2FA usa o app autenticador ou um código de recuperação —
 *   com a 2FA ativa, senha sozinha não autoriza operações críticas.
 * - Erros: catálogo espelhado do backend. Nada de termos técnicos na tela.
 */
import {
  twoFactorReauthTotp,
  twoFactorReauthRecoveryCode,
} from '@/api/twofactor'

// ---------------------------------------------------------------- mensagens
// Espelha TWO_FACTOR_ERRORS (api-agendadoutor/src/v2/acesso/auth/twofactor/twofactor.errors.ts).
export const TWO_FACTOR_ERROR_MESSAGES = {
  two_factor_disabled: 'A verificação em duas etapas não está disponível no momento. Entre com seu e-mail e senha.',
  two_factor_not_enabled: 'A verificação em duas etapas ainda não está ativa nesta conta.',
  two_factor_already_enabled: 'A verificação em duas etapas já está ativa na sua conta.',
  challenge_invalid_or_expired: 'Essa tentativa expirou. Por segurança, entre de novo para continuar.',
  code_invalid: 'Esse código não confere. Confira o app autenticador e tente de novo.',
  recovery_code_invalid: 'Esse código de recuperação não é válido ou já foi usado.',
  recovery_window_active: 'Já existe uma recuperação em andamento nesta conta.',
  recovery_window_not_active: 'Não existe recuperação em andamento nesta conta.',
  email_code_invalid: 'O código recebido por e-mail está incorreto ou expirou.',
  reauth_required: 'Por segurança, confirme sua identidade antes de continuar.',
  reauth_invalid_code: 'Esse código não confere. Confira o app autenticador e tente de novo.',
  device_not_trusted: 'Este dispositivo não está mais na lista de confiáveis. Faremos a verificação normalmente.',
  account_disabled: 'Sua conta está desativada. Fale com o administrador da clínica ou com o suporte.',
  validation_error: 'Confira os dados enviados.',
  rate_limited: 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente de novo.',
  security_blocked: 'Por segurança, não conseguimos concluir agora. Tente novamente mais tarde ou entre com e-mail e senha.',
  unknown: 'Não conseguimos concluir agora. Tente novamente em instantes. Se continuar, fale com o suporte.',
  network: 'Não conseguimos falar com o sistema agora. Confira sua conexão e tente novamente em instantes.',
}

export const TWO_FACTOR_ERROR_ACTIONS = {
  code_invalid: 'use_recovery_code',
  challenge_invalid_or_expired: 'retry',
  reauth_required: 'reauthenticate',
  account_disabled: 'contact_support',
  security_blocked: 'contact_support',
  rate_limited: 'wait',
}

export function getTwoFactorErrorMessage(code) {
  return TWO_FACTOR_ERROR_MESSAGES[code] || TWO_FACTOR_ERROR_MESSAGES.unknown
}

/** Lê o erro de uma resposta da API de 2FA: { code, message, action, fields }. Nunca texto técnico. */
export function parseTwoFactorApiError(error) {
  if (!error?.response) {
    return { code: 'network', message: TWO_FACTOR_ERROR_MESSAGES.network, action: 'retry', fields: {} }
  }
  const data = error.response?.data?.error
  const code = data?.code || 'unknown'
  return {
    code,
    message: data?.message || getTwoFactorErrorMessage(code),
    action: data?.details?.action || TWO_FACTOR_ERROR_ACTIONS[code] || 'retry',
    fields: data?.details?.fields || {},
  }
}

// ---------------------------------------------------------------- reforço (step-up nível forte)

/** Confirma a identidade com o app autenticador (grant forte, 10 min). Devolve { ok } ou { ok, error }. */
export async function confirmWithTotp(code) {
  try {
    await twoFactorReauthTotp(code)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: parseTwoFactorApiError(error) }
  }
}

/** Confirma a identidade consumindo um código de recuperação (grant forte). */
export async function confirmWithRecoveryCode(code) {
  try {
    await twoFactorReauthRecoveryCode(code)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: parseTwoFactorApiError(error) }
  }
}

/** Formata a chave manual do autenticador em grupos de 4 para leitura. */
export function formatTwoFactorSecret(secret) {
  return String(secret ?? '').replace(/\s/g, '').replace(/(.{4})(?=.)/g, '$1 ').trim()
}

/**
 * Chaves de acesso (Passkey): disponibilidade, cerimônias e mensagens de erro.
 *
 * - O backend só precisa estar ativo no ambiente (GET /webauthn/status); o
 *   navegador precisa suportar WebAuthn (biometria, rosto, PIN ou chave física).
 * - As cerimônias conversam com o messenger do dispositivo via
 *   @simplewebauthn/browser: o challenge nunca vem daqui, só da API.
 * - Erros: catálogo espelhado do backend + tradução das exceções do navegador
 *   (cancelou no dispositivo, chave já cadastrada, contexto não seguro...).
 *   Nada de termos técnicos na tela.
 */
import { ref, readonly } from 'vue'
import { browserSupportsWebAuthn, startRegistration, startAuthentication } from '@simplewebauthn/browser'
import {
  getWebAuthnStatus,
  webauthnLoginOptions,
  webauthnLoginVerify,
  webauthnRegisterOptions,
  webauthnRegisterVerify,
  webauthnReauthOptions,
  webauthnReauthVerify,
} from '@/api/webauthn'

// ---------------------------------------------------------------- mensagens
// Espelha WEBAUTHN_ERRORS (api-agendadoutor/src/v2/acesso/auth/webauthn/webauthn.errors.ts).
// `network` e `not_supported` são locais (sem resposta da API ou navegador sem suporte).
export const PASSKEY_ERROR_MESSAGES = {
  webauthn_disabled: 'Entrar com chave de acesso não está disponível no momento. Entre com seu e-mail e senha.',
  challenge_invalid_or_expired: 'Essa tentativa expirou. Por segurança, comece de novo.',
  user_cancelled: 'A chave de acesso foi cancelada no dispositivo. Nada foi alterado.',
  credential_not_found: 'Essa chave de acesso não está mais cadastrada. Entre com e-mail e senha.',
  credential_already_registered: 'Essa chave de acesso já está cadastrada na sua conta.',
  verification_failed: 'Não conseguimos confirmar sua chave de acesso. Tente de novo.',
  credential_limit_reached: 'Sua conta já alcançou o limite de chaves de acesso. Remova uma antes de adicionar outra.',
  reauth_required: 'Por segurança, confirme sua identidade antes de continuar.',
  last_login_method: 'Você não pode remover sua única forma de acesso. Defina uma senha ou conecte uma conta antes.',
  account_disabled: 'Sua conta está desativada. Fale com o administrador da clínica ou com o suporte.',
  validation_error: 'Confira os dados enviados.',
  rate_limited: 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente de novo.',
  security_blocked: 'Por segurança, não conseguimos concluir agora. Tente novamente mais tarde ou entre com e-mail e senha.',
  unknown: 'Não conseguimos concluir agora. Tente novamente em instantes. Se continuar, fale com o suporte.',
  network: 'Não conseguimos falar com o sistema agora. Confira sua conexão e tente novamente em instantes.',
  not_supported: 'Este dispositivo ou navegador não suporta chaves de acesso. Use um navegador atualizado ou entre com e-mail e senha.',
}

/** Ação sugerida por código (para as saídas da tela). */
export const PASSKEY_ERROR_ACTIONS = {
  webauthn_disabled: 'use_password',
  credential_not_found: 'use_password',
  last_login_method: 'set_password',
  reauth_required: 'reauthenticate',
  account_disabled: 'contact_support',
  security_blocked: 'contact_support',
  rate_limited: 'wait',
}

export function getPasskeyErrorMessage(code) {
  return PASSKEY_ERROR_MESSAGES[code] || PASSKEY_ERROR_MESSAGES.unknown
}

/** Lê o erro de uma resposta da API de chaves: { code, message, action, fields }. Nunca devolve texto técnico. */
export function parsePasskeyApiError(error) {
  if (!error?.response) {
    return { code: 'network', message: PASSKEY_ERROR_MESSAGES.network, action: 'retry', fields: {} }
  }
  const data = error.response?.data?.error
  const code = data?.code || 'unknown'
  return {
    code,
    message: data?.message || getPasskeyErrorMessage(code),
    action: data?.details?.action || PASSKEY_ERROR_ACTIONS[code] || 'retry',
    fields: data?.details?.fields || {},
  }
}

/** Traduz as exceções do navegador/messenger para o catálogo amigável. */
export function errorFromBrowserException(error) {
  const name = error?.name || ''
  if (name === 'NotAllowedError' || name === 'AbortError') {
    return { code: 'user_cancelled', message: getPasskeyErrorMessage('user_cancelled'), action: 'retry', fields: {} }
  }
  if (name === 'InvalidStateError') {
    return {
      code: 'credential_already_registered',
      message: getPasskeyErrorMessage('credential_already_registered'),
      action: 'none',
      fields: {},
    }
  }
  if (name === 'SecurityError') {
    return {
      code: 'verification_failed',
      message: 'Não conseguimos confirmar a chave neste site. Acesse o Agenda Doutor pelo endereço oficial.',
      action: 'retry',
      fields: {},
    }
  }
  if (name === 'NotSupportedError') {
    return { code: 'not_supported', message: getPasskeyErrorMessage('not_supported'), action: 'use_password', fields: {} }
  }
  return { code: 'unknown', message: getPasskeyErrorMessage('unknown'), action: 'retry', fields: {} }
}

// ---------------------------------------------------------------- disponibilidade
const status = ref({ enabled: false, loaded: false })
let statusPromise = null

/** Consulta (uma vez) se o recurso está ativo no ambiente. Falha silenciosa: sem recurso o botão não aparece. */
export async function loadPasskeyStatus({ force = false } = {}) {
  if (status.value.loaded && !force) return status.value.enabled
  if (statusPromise && !force) return statusPromise
  statusPromise = getWebAuthnStatus()
    .then((response) => {
      status.value = { enabled: Boolean(response.data?.data?.enabled), loaded: true }
    })
    .catch(() => {
      status.value = { enabled: false, loaded: true }
    })
    .finally(() => {
      statusPromise = null
    })
  await statusPromise
  return status.value.enabled
}

export function usePasskeyStatus() {
  return { status: readonly(status), load: loadPasskeyStatus }
}

/** O navegador/messenger deste dispositivo suporta chaves de acesso? */
export function deviceSupportsPasskeys() {
  try {
    return Boolean(browserSupportsWebAuthn())
  } catch {
    return false
  }
}

// ---------------------------------------------------------------- cerimônias
/** Login: devolve { ok, tokens } ou { ok: false, error }. A sessão é aberta por quem chama (loginWithTokens). */
export async function passkeyLogin() {
  if (!deviceSupportsPasskeys()) {
    return { ok: false, error: { code: 'not_supported', message: getPasskeyErrorMessage('not_supported'), action: 'use_password', fields: {} } }
  }
  try {
    const options = (await webauthnLoginOptions()).data.data.options
    const response = await startAuthentication({ optionsJSON: options })
    const verify = await webauthnLoginVerify(response)
    return { ok: true, tokens: verify.data.data }
  } catch (error) {
    const parsed = error?.response ? parsePasskeyApiError(error) : errorFromBrowserException(error)
    return { ok: false, error: parsed }
  }
}

/** Cadastro de nova chave (usuário logado). Devolve { ok, credential } ou { ok: false, error }. */
export async function passkeyRegister() {
  if (!deviceSupportsPasskeys()) {
    return { ok: false, error: { code: 'not_supported', message: getPasskeyErrorMessage('not_supported'), action: 'use_password', fields: {} } }
  }
  try {
    const options = (await webauthnRegisterOptions()).data.data.options
    const response = await startRegistration({ optionsJSON: options })
    const verify = await webauthnRegisterVerify(response)
    return { ok: true, credential: verify.data.data.credential }
  } catch (error) {
    const parsed = error?.response ? parsePasskeyApiError(error) : errorFromBrowserException(error)
    return { ok: false, error: parsed }
  }
}

/** Confirmação de identidade pela própria chave (reauth). Devolve { ok } ou { ok: false, error }. */
export async function passkeyReauth() {
  if (!deviceSupportsPasskeys()) {
    return { ok: false, error: { code: 'not_supported', message: getPasskeyErrorMessage('not_supported'), action: 'use_password', fields: {} } }
  }
  try {
    const options = (await webauthnReauthOptions()).data.data.options
    const response = await startAuthentication({ optionsJSON: options })
    await webauthnReauthVerify(response)
    return { ok: true }
  } catch (error) {
    const parsed = error?.response ? parsePasskeyApiError(error) : errorFromBrowserException(error)
    return { ok: false, error: parsed }
  }
}

/**
 * API da verificação em duas etapas (2FA/TOTP).
 * Contrato, segurança e erros: api-agendadoutor/docs/auth/TWO_FACTOR.md
 */
import apiClient from './index'

/** Status da conta: { enabled, recovery_pending: { active, ends_at? } } */
export const getTwoFactorStatus = () => apiClient.get('/v2/auth/2fa/status')

/** Ativação: secret + QR (mostrados uma vez; exige reforço recente). */
export const twoFactorSetupStart = () => apiClient.post('/v2/auth/2fa/setup/start')
/** Ativação: confirma o código do app e recebe os códigos de recuperação (uma única vez). */
export const twoFactorSetupConfirm = (code) => apiClient.post('/v2/auth/2fa/setup/confirm', { code })

/** Desativa a 2FA (exige reforço forte; invalida códigos e dispositivos confiáveis). */
export const twoFactorDisable = () => apiClient.post('/v2/auth/2fa/disable', {})

/** Regera os códigos de recuperação (uma única vez; exige reforço forte). */
export const twoFactorRegenerateRecoveryCodes = () => apiClient.post('/v2/auth/2fa/recovery-codes/regenerate', {})

/** Reforço de identidade pelo app autenticador (nível forte). */
export const twoFactorReauthTotp = (code) => apiClient.post('/v2/auth/2fa/reauth/totp', { code })
/** Reforço de identidade consumindo um código de recuperação (nível forte). */
export const twoFactorReauthRecoveryCode = (code) => apiClient.post('/v2/auth/2fa/reauth/recovery-code', { code })

/** Conclui o login desafiado: troca o desafio + código pela sessão (pode confiar no dispositivo). */
export const twoFactorVerify = (challengeToken, code, trustDevice) =>
  apiClient.post('/v2/auth/2fa/verify', { challenge_token: challengeToken, code, trust_device: Boolean(trustDevice) })

/** Recuperação: pede código por e-mail (pelo desafio do login ou pelo e-mail da conta). */
export const twoFactorRecoveryStart = (payload) => apiClient.post('/v2/auth/2fa/recovery/start', payload)
/** Recuperação: confirma o código do e-mail e abre a janela de 72 h (cancelável). */
export const twoFactorRecoveryConfirm = (challengeToken, emailCode) =>
  apiClient.post('/v2/auth/2fa/recovery/confirm', { challenge_token: challengeToken, email_code: emailCode })
/** Recuperação: cancela a janela (a 2FA continua ativa). */
export const twoFactorRecoveryCancel = () => apiClient.post('/v2/auth/2fa/recovery/cancel', {})

/** Dispositivos confiáveis: lista e revogação. */
export const getTrustedDevices = () => apiClient.get('/v2/auth/2fa/trusted-devices')
export const revokeTrustedDevice = (deviceId) => apiClient.delete(`/v2/auth/2fa/trusted-devices/${deviceId}`)

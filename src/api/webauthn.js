/**
 * API das chaves de acesso (Passkey / WebAuthn-FIDO2).
 * Contrato, segurança e erros: api-agendadoutor/docs/auth/WEBAUTHN_PASSKEYS.md
 */
import apiClient from './index'

/** Recurso disponível no ambiente: { enabled }. O botão some quando falso. */
export const getWebAuthnStatus = () => apiClient.get('/v2/auth/webauthn/status')

/** Cadastro de nova chave (usuário logado; a verificação exige confirmação de identidade recente). */
export const webauthnRegisterOptions = () => apiClient.post('/v2/auth/webauthn/register/options')
export const webauthnRegisterVerify = (response) => apiClient.post('/v2/auth/webauthn/register/verify', { response })

/** Login por chave de acesso (público): o navegador lista as chaves da conta para o domínio. */
export const webauthnLoginOptions = () => apiClient.post('/v2/auth/webauthn/login/options')
export const webauthnLoginVerify = (response) => apiClient.post('/v2/auth/webauthn/login/verify', { response })

/** Confirmação de identidade pela chave (mesmo grant usado por senha/provedor). */
export const webauthnReauthOptions = () => apiClient.post('/v2/auth/webauthn/reauth/options')
export const webauthnReauthVerify = (response) => apiClient.post('/v2/auth/webauthn/reauth/verify', { response })

/** Gestão: renomear e remover (remover exige confirmação de identidade recente). */
export const renameWebAuthnCredential = (credentialId, name) => apiClient.patch(`/v2/auth/webauthn/credentials/${credentialId}`, { name })
export const removeWebAuthnCredential = (credentialId) => apiClient.delete(`/v2/auth/webauthn/credentials/${credentialId}`)

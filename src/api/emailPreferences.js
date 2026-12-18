import apiClient from './index'

/**
 * Preferências de e-mail da conta (docs/preferencias-email.md).
 * A hierarquia de envio fica na API: desativado pelo admin nunca envia,
 * obrigatórios sempre enviam e o promocional exige consentimento.
 */
export const getEmailPreferences = () => apiClient.get('/v2/email-preferences')

export const updateEmailPreferences = (payload) => apiClient.put('/v2/email-preferences', payload)

import apiClient from './index'

// Cadastro, recuperação de senha, convite e campanha na v2. Login e perfil ficam em auth-v2.js.
export const verifyInvitationToken = (token) => {
  return apiClient.get(`/v2/auth/invitations/${encodeURIComponent(token)}`)
}

// Campanha de autocadastro (ex.: feira) informada por ?campanha=
export const getSignupCampaign = (code) => {
  return apiClient.get(`/v2/auth/signup-campaigns/${encodeURIComponent(code)}`)
}

// Função para registrar um novo usuário
export const register = (userData) => {
  return apiClient.post('/v2/auth/register', userData)
}

// Código enviado exclusivamente ao e-mail da conta.
export const forgotPassword = (email) => {
  return apiClient.post('/v2/auth/forgot-password', { email })
}

// Função para redefinir a senha com o código
export const resetPassword = (data) => {
  return apiClient.post('/v2/auth/reset-password', data)
}

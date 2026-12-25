import axios from 'axios'
import * as Sentry from '@sentry/vue'
import { useLayoutStore } from '@/stores/layout'
import { getApiAvailabilityRevision, isApiUnavailable, reportApiFailure, reportApiSuccess } from '@/services/apiAvailability'
import { isCanceledApiError, isTemporaryApiError } from '@/utils/apiErrors'
import { handleStalePermission, isStalePermissionError } from '@/permissions/staleAccess'
import { applyAuthHeader, isCookieAuth } from '@/services/sessionMode'
import { exposeErrorMessage } from '@/utils/errorBody'
import { shouldReportApiError } from '@/services/sentryPolicy'
import { APP_VERSION } from '@/utils/appVersion'

export const isGlobalOffline = isApiUnavailable

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

// --- Auth V2: Controle de refresh ---
let isRefreshing = false
let failedQueue = []

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error)
    } else {
      prom.resolve(token)
    }
  })
  failedQueue = []
}

// Lista de URLs que não devem passar pelo interceptor de refresh
const AUTH_URLS = ['/v2/auth/login', '/v2/auth/refresh', '/v2/auth/logout']
const isPasswordRecovery = error => /\/auth\/(?:forgot-password|reset-password)(?:[?#]|$)/.test(error.config?.url || '')
function captureApiError(error) {
  if (!shouldReportApiError(error)) return
  // Axios embeds request bodies: recovery errors must never send codes/passwords to Sentry.
  if (isPasswordRecovery(error)) {
    Sentry.captureException(new Error('Falha na recuperação de senha'), { tags: { operation: 'password-recovery', status: error.response?.status || 'network' } })
  } else Sentry.captureException(error)
}

// --- Interceptador de Requisição ---
apiClient.interceptors.request.use(async (config) => {
  config._availabilityRevision = getApiAvailabilityRevision()
  // 1. Versionamento dinâmico (v1 default, override v2)
  const versionPrefixRegex = /^\/?v\d+(\/|$)/
  if (config.url && !versionPrefixRegex.test(config.url)) {
    const cleanUrl = config.url.startsWith('/') ? config.url : `/${config.url}`
    config.url = `/v1${cleanUrl}`
  }

  // Rotas públicas não devem depender da sessão que estiver salva no navegador.
  // Remove também o header herdado de apiClient.defaults para não enviar um token
  // expirado e fazer o backend interpretar a requisição como autenticada.
  if (config.skipAuth) {
    if (typeof config.headers?.delete === 'function') {
      config.headers.delete('Authorization')
    } else if (config.headers) {
      delete config.headers.Authorization
    }

    return config
  }

  // Qual app a pessoa está usando; o /me guarda quando muda (docs/autenticacao.md).
  config.headers['X-App-Version'] = APP_VERSION

  // Sessão em cookie: o navegador envia os cookies e o header identifica o app.
  if (isCookieAuth()) {
    config.withCredentials = true
    config.headers['X-Auth-Mode'] = 'cookie'
  }

  // 2. Auth V2: Verifica expiração do token antes de cada requisição
  // Não faz refresh para rotas de autenticação (evita loop infinito)
  const isAuthRoute = AUTH_URLS.some((url) => config.url?.includes(url))
  if (!isAuthRoute) {
    // Importação dinâmica para evitar dependência circular
    const { useAuthStore } = await import('@/stores/auth')
    const authStore = useAuthStore()

    // Verifica se token expira em menos de 60 segundos
    if (authStore.accessToken && authStore.isTokenExpiringSoon()) {
      if (!isRefreshing) {
        isRefreshing = true
        try {
          if (!await authStore.refreshTokens()) throw new axios.CanceledError('Sessão alterada durante a renovação.')
          processQueue(null, authStore.accessToken)
        } catch (refreshError) {
          processQueue(refreshError, null)
          return Promise.reject(refreshError)
        } finally {
          isRefreshing = false
        }
      } else {
        // Aguarda o refresh em andamento
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject })
        }).then(() => {
          // authStore já está disponível no closure do interceptor
          applyAuthHeader(config.headers, authStore.accessToken)
          return config
        })
      }
    }

    // Garante que o header de autorização está atualizado
    if (authStore.accessToken) {
      applyAuthHeader(config.headers, authStore.accessToken)
    }
  }

  return config
})

// O iPhone derruba a conexão ao voltar do segundo plano. Consulta (GET) sem resposta tenta mais uma vez;
// envio nunca se repete sozinho, para não gravar em dobro.
const NETWORK_RETRY_MS = 1000
const canRetryNetwork = (error) => error.code === 'ERR_NETWORK' && !error.response && navigator.onLine !== false &&
  error.config?.method === 'get' && !error.config._networkRetry
// Acesso ou assinatura mudou: a próxima troca de tela confere a conta de novo.
const staleUser = () => import('@/stores/auth').then(({ useAuthStore }) => useAuthStore().markUserStale()).catch(() => {})

// --- Interceptador de Resposta ---
apiClient.interceptors.response.use(
  (response) => {
    reportApiSuccess(response.config?._availabilityRevision)
    // A API manda a versão das permissões; se mudou, recarrega menu/botões (docs/permissoes.md).
    const permissionsVersion = response.headers?.['x-permissions-version']
    if (permissionsVersion) {
      import('@/stores/permissions').then(({ usePermissionsStore }) => usePermissionsStore().syncVersion(permissionsVersion)).then((changed) => { if (changed) return staleUser() }).catch(() => {})
    }
    return response
  },
  async (error) => {
    const originalRequest = error.config

    if (isCanceledApiError(error)) return Promise.reject(error)
    if (canRetryNetwork(error)) {
      originalRequest._networkRetry = true
      await new Promise((resolve) => setTimeout(resolve, NETWORK_RETRY_MS))
      return apiClient(originalRequest)
    }
    exposeErrorMessage(error)

    // Rede, timeout, limite temporário e indisponibilidade do servidor não invalidam sessão.
    if (isTemporaryApiError(error)) {
      // O WhatsApp é um serviço externo: se a API respondeu (ex.: 502 porque o provedor está
      // desligado), o sistema está no ar e a própria tela do WhatsApp mostra o aviso.
      const isWhatsappProviderFailure = Boolean(error.response) && /\/whatsapp\//.test(originalRequest?.url || '')
      const isEmailProviderFailure = isPasswordRecovery(error) && error.response?.data?.error?.code === 'EMAIL_UNAVAILABLE'
      if (!isWhatsappProviderFailure && !isEmailProviderFailure) reportApiFailure(error)
      captureApiError(error)
      return Promise.reject(error)
    }

    // Auth V2: Trata 401 - Token expirado ou inválido
    const isAuthRoute = AUTH_URLS.some((url) => originalRequest?.url?.includes(url))
    const errorCode = error.response?.data?.error?.code || error.response?.data?.code
    const confirmedInvalidSession =
      (error.response?.status === 401 && ['AUTH_INVALID_REFRESH_TOKEN', 'AUTH_SESSION_REVOKED'].includes(errorCode)) ||
      (error.response?.status === 403 && errorCode === 'USER_INACTIVE')

    if (confirmedInvalidSession && !isAuthRoute && !originalRequest?.skipAuth) {
      const { useAuthStore } = await import('@/stores/auth')
      await useAuthStore().invalidateSession()
      return Promise.reject(error)
    }
    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthRoute &&
      !originalRequest.skipAuth
    ) {
      originalRequest._retry = true

      // Tenta renovar o token
      if (!isRefreshing) {
        isRefreshing = true
        try {
          const { useAuthStore } = await import('@/stores/auth')
          const authStore = useAuthStore()

          if (!await authStore.refreshTokens()) throw new axios.CanceledError('Sessão alterada durante a renovação.')
          processQueue(null, authStore.accessToken)

          // Atualiza o header e reenvia a requisição original
          applyAuthHeader(originalRequest.headers, authStore.accessToken)
          return apiClient(originalRequest)
        } catch (refreshError) {
          processQueue(refreshError, null)
          return Promise.reject(refreshError)
        } finally {
          isRefreshing = false
        }
      } else {
        // Aguarda o refresh em andamento e reenvia
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject })
        }).then(async () => {
          const { useAuthStore } = await import('@/stores/auth')
          const authStore = useAuthStore()
          applyAuthHeader(originalRequest.headers, authStore.accessToken)
          return apiClient(originalRequest)
        }).catch((err) => {
          return Promise.reject(err)
        })
      }
    }

    // Acesso alterado com a tela aberta: avisa, recarrega permissões e ajusta a tela.
    if (isStalePermissionError(error) && !originalRequest?.skipPermissionRefresh) {
      void handleStalePermission(error)
    }

    // Trata erro de assinatura
    if (error.response?.data?.code === 'SUBSCRIPTION_REQUIRED') {
      void staleUser()
      const layoutStore = useLayoutStore()
      layoutStore.openSubscriptionModal()
    }

    captureApiError(error)
    return Promise.reject(error)
  }
)

export default apiClient

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import * as Sentry from '@sentry/vue'
import {
  register as apiRegister,
  forgotPassword as apiForgotPassword,
  resetPassword as apiResetPassword,
} from '@/api/auth'
import { parseApiError } from '@/utils/apiError'
import {
  loginV2,
  refreshV2,
  logoutV2,
  logoutAllV2,
  getSessionsV2,
  getMeV2,
  revokeSessionV2,
  uploadProfilePhotoV2,
  deleteProfilePhotoV2,
} from '@/api/auth-v2'
import { createCheckoutSession } from '@/api/subscriptions/subscriptions.service'
import apiClient from '@/api/index'
import { registerFcmToken, markNotificationsAsRead } from '@/api/notifications-v2'
import { messaging, messagingReady, getToken, onMessage } from '@/services/firebase'
import { trackClarityEvent } from '@/services/clarity'
import { useClinicStore } from './clinic'
import { usePermissionsStore } from './permissions'
import { useFeatureNoticesStore } from './featureNotices'
import { storageUploadError } from '@/api/storage'
import { isCanceledApiError, isInvalidSessionError } from '@/utils/apiErrors'
import { groupNotifications } from '@/utils/notifications'
import { reportApiFailure } from '@/services/apiAvailability'
import { COOKIE_SESSION, isCookieAuth } from '@/services/sessionMode'
// router import removed to avoid circular dependency

// Storage keys
const STORAGE_KEY_TOKENS = 'auth_tokens'
const STORAGE_KEY_USER = 'user'
const LEGACY_TOKEN_KEY = 'token' // V1 legacy

export const useAuthStore = defineStore('auth', () => {
  // --- Estado V2 ---
  const user = ref(null)
  const accessToken = ref(null)
  const refreshToken = ref(null)
  const expiresAt = ref(0)
  const sessionValidationUnavailable = ref(false)

  // Flag para evitar múltiplos refreshs simultâneos
  let refreshPromise = null
  let userPromise = null
  let sessionGeneration = 0
  // Quando a conta foi conferida no servidor nesta sessão (0 = ainda não, ou precisa conferir de novo).
  const USER_FRESH_MS = 3 * 60 * 1000
  let userCheckedAt = 0
  const isUserFresh = () => Boolean(user.value) && usePermissionsStore().isReady && Date.now() - userCheckedAt < USER_FRESH_MS
  const markUserStale = () => { userCheckedAt = 0 }

  // Inicialização: carrega tokens do localStorage
  _loadStoredTokens()
  _loadStoredUser()

  // --- Computed ---
  const isAuthenticated = computed(() => !!accessToken.value)
  const hasClinic = computed(() => !!user.value?.clinic)
  // Segurança da conta (vem do /me). Default true/[] enquanto o perfil não carregou: sem alerta falso.
  const hasPassword = computed(() => user.value?.hasPassword !== false)
  const securityAlerts = computed(() => user.value?.securityAlerts || [])
  const hasSecurityAlert = computed(() => securityAlerts.value.length > 0)
  const connectedIdentities = computed(() => user.value?.identities || [])
  // Chaves de acesso (Passkey) cadastradas na conta (vêm do /me).
  const passkeys = computed(() => user.value?.passkeys || [])
  // Verificação em duas etapas: { enabled, recovery_pending } (vêm do /me).
  const twoFactor = computed(() => user.value?.twoFactor || { enabled: false, recoveryPending: { active: false } })

  // Mantemos `token` como alias para compatibilidade com código existente
  const token = computed(() => accessToken.value)

  // --- Funções Privadas ---

  function _loadStoredTokens() {
    // Migração: limpa tokens V1 legados
    if (localStorage.getItem(LEGACY_TOKEN_KEY)) {
      console.log('[Auth V2] Detectado token V1 legado, removendo...')
      localStorage.removeItem(LEGACY_TOKEN_KEY)
      localStorage.removeItem(STORAGE_KEY_USER)
      return
    }

    // Carrega tokens V2
    const stored = localStorage.getItem(STORAGE_KEY_TOKENS)
    if (stored) {
      try {
        const parsed = JSON.parse(stored)
        if (parsed.session === COOKIE_SESSION) {
          // Modo cookie desligado depois do login: não há token para usar.
          if (!isCookieAuth()) return localStorage.removeItem(STORAGE_KEY_TOKENS)
          accessToken.value = COOKIE_SESSION
          refreshToken.value = COOKIE_SESSION
          expiresAt.value = parsed.expires_at || 0
          return
        }
        accessToken.value = parsed.access_token || null
        refreshToken.value = parsed.refresh_token || null
        // Ao ligar o modo cookie, renova logo para tirar os tokens do armazenamento.
        expiresAt.value = isCookieAuth() && parsed.refresh_token ? 0 : parsed.expires_at || 0

        // Configura header de autorização se tiver token válido
        if (accessToken.value) {
          apiClient.defaults.headers.common['Authorization'] = `Bearer ${accessToken.value}`
        }
      } catch (e) {
        console.error('[Auth V2] Erro ao parsear tokens armazenados:', e)
        localStorage.removeItem(STORAGE_KEY_TOKENS)
      }
    }
  }

  function _loadStoredUser() {
    const stored = localStorage.getItem(STORAGE_KEY_USER)
    if (stored) {
      try {
        user.value = JSON.parse(stored)
        if (user.value) {
          Sentry.setUser({
            id: user.value.id,
            email: user.value.email,
            username: user.value.name,
          })
          if (user.value.clinic) {
            const clinicStore = useClinicStore()
            clinicStore.setClinic(user.value.clinic)
          }
        }
      } catch (e) {
        console.error('[Auth V2] Erro ao parsear usuário armazenado:', e)
        localStorage.removeItem(STORAGE_KEY_USER)
      }
    }
  }

  function _saveTokens(tokens) {
    if (tokens.token_type === 'Cookie') {
      accessToken.value = COOKIE_SESSION
      refreshToken.value = COOKIE_SESSION
      expiresAt.value = Date.now() + tokens.expires_in * 1000
      localStorage.setItem(STORAGE_KEY_TOKENS, JSON.stringify({ session: COOKIE_SESSION, expires_at: expiresAt.value }))
      delete apiClient.defaults.headers.common['Authorization']
      return
    }
    accessToken.value = tokens.access_token
    refreshToken.value = tokens.refresh_token
    expiresAt.value = Date.now() + tokens.expires_in * 1000

    localStorage.setItem(STORAGE_KEY_TOKENS, JSON.stringify({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_at: expiresAt.value,
    }))

    apiClient.defaults.headers.common['Authorization'] = `Bearer ${tokens.access_token}`
  }

  function _clearTokens() {
    sessionGeneration++
    userPromise = null
    refreshPromise = null
    sessionValidationUnavailable.value = false
    accessToken.value = null
    refreshToken.value = null
    expiresAt.value = 0
    localStorage.removeItem(STORAGE_KEY_TOKENS)
    delete apiClient.defaults.headers.common['Authorization']
  }

  function clearLocalSession() {
    user.value = null
    markUserStale()
    usePermissionsStore().reset()
    useFeatureNoticesStore().reset()
    _clearTokens()
    sessionValidationUnavailable.value = false
    localStorage.removeItem(STORAGE_KEY_USER)
    Sentry.setUser(null)
    useClinicStore().setClinic(null)
  }

  async function invalidateSession() {
    clearLocalSession()
    const { default: router } = await import('@/router')
    await router.replace({ name: 'login' })
  }

  function setUser(newUser) {
    user.value = newUser

    if (newUser) {
      // Token que algumas rotas antigas devolvem junto do perfil não é guardado.
      const { token: _legacyToken, session: _session, ...profile } = newUser
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(profile))
      Sentry.setUser({
        id: newUser.id,
        email: newUser.email,
        username: newUser.name,
      })
    } else {
      localStorage.removeItem(STORAGE_KEY_USER)
      Sentry.setUser(null)
    }

    if (newUser?.clinic) {
      const clinicStore = useClinicStore()
      clinicStore.setClinic(newUser.clinic)
    }
  }

  // --- Funções Firebase Notifications ---

  const notifications = computed(() => user.value?.notifications || [])
  // A caixa de entrada agrupa repetições iguais (utils/notifications);
  // o selo do sino conta GRUPOS não lidos, para casar com o que a lista mostra.
  const notificationGroups = computed(() => groupNotifications(notifications.value))
  const unreadCount = computed(() => notificationGroups.value.filter(g => g.isUnread).length)
  // Cada abertura do sino chamava _registerAndListen de novo, empilhando um
  // listener onMessage por abertura (mesmo push entrava N vezes na sessão).
  let pushListenerRegistered = false

  async function initPushNotifications() {
    try {
      await messagingReady
      if (!messaging) return
      // Inicializa silenciosamente se já tivermos permissão
      if ('Notification' in window && Notification.permission === 'granted') {
        await _registerAndListen()
      }
    } catch (e) {
      console.warn('[FCM] Erro na inicialização silenciosa:', e)
    }
  }

  // Sem alert(): permissão negada/bloqueada vira aviso discreto na própria
  // caixa de entrada (o dropdown lê `Notification.permission` ao abrir).
  // Retorna true só quando as notificações push ficaram ativas.
  async function requestPushPermission() {
    if (!messaging || !('Notification' in window)) {
      console.warn('[FCM] Notificações push indisponíveis neste navegador.');
      return false;
    }
    try {
      if (Notification.permission === 'default') {
        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
          await _registerAndListen();
          return true;
        }
        return false;
      } else if (Notification.permission === 'granted') {
        await _registerAndListen();
        return true;
      }
      return false;
    } catch (e) {
      console.warn('[FCM] Erro ao pedir permissão (user gesture):', e);
      return false;
    }
  }

  async function _registerAndListen() {
    // Token + listener se registram uma vez por sessão; aberturas seguintes
    // do sino não repetem o getToken nem empilham listeners.
    if (pushListenerRegistered) return;
    console.log('[FCM] Solicitando token ao Firebase... Verificando Service Worker...');
    try {
      const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
      if (!vapidKey) throw new Error("VAPID KEY (.env) está ausente!");

      // Tenta registrar/recuperar o service worker explicitamente
      let serviceWorkerRegistration = null;
      if ('serviceWorker' in navigator) {
        try {
          serviceWorkerRegistration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
            scope: '/firebase-cloud-messaging-push-scope'
          });
          console.log('[FCM] Service Worker registrado para push: ', serviceWorkerRegistration.scope);
        } catch (swError) {
          console.warn('[FCM] Falha ao registrar Service Worker manualmente:', swError);
        }
      }

      console.log('[FCM] Chamando getToken...');
      // Colocamos um timeout de 15 segundos para não ficar travado para sempre caso falhe silenciosamente
      const token = await Promise.race([
        getToken(messaging, {
          vapidKey,
          serviceWorkerRegistration
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout Firebase getToken após 15s. (Service Worker não respondeu)')), 15000))
      ]);

      if (token) {
        console.log('[FCM] Token gerado com sucesso:', token.substring(0, 15) + '...');
        const response = await registerFcmToken(token);
        console.log('[FCM] Token salvo no backend:', response.data);
      } else {
        console.warn('[FCM] Nenhum token retornado pelo Firebase.');
      }

      pushListenerRegistered = true
      onMessage(messaging, (payload) => {
        if (!user.value) return
        const current = user.value.notifications || []
        const newId = payload.messageId || Date.now().toString()
        // Entrega duplicada do mesmo push não entra duas vezes.
        if (payload.messageId && current.some(n => n.id === payload.messageId)) return

        const title = payload.notification?.title || payload.data?.title
        const message = payload.notification?.body || payload.data?.body
        const type = payload.data?.type || 'info'
        const dedupeKey = payload.data?.dedupeKey || null
        const nowIso = new Date().toISOString()

        // Mesmo aviso repetido em primeiro plano: renova o existente (espelha
        // a coalescência do backend) em vez de empilhar outro na lista.
        if (dedupeKey) {
          const existing = current.find(n => !n.isRead && (n.dedupeKey === dedupeKey || n.data?.dedupeKey === dedupeKey))
          if (existing) {
            existing.title = title
            existing.message = message
            existing.type = type
            existing.data = payload.data
            existing.time = nowIso
            existing.occurredCount = (existing.occurredCount || 1) + 1
            return
          }
        }

        const newNotif = {
          id: newId,
          title,
          message,
          type,
          isRead: false,
          time: nowIso,
          firstTime: nowIso,
          occurredCount: 1,
          dedupeKey,
          data: payload.data
        }
        user.value.notifications = [newNotif, ...current]
      })
    } catch (error) {
      console.error('[FCM] Erro ao registrar e ouvir mensagens:', error)
    }
  }

  // Marca como lidas as notificações dos ids (todas, se `ids` for omitido).
  // Retorna false em caso de falha — quem chama mostra o erro inline, sem
  // marcar nada localmente (a lista continua como estava).
  async function markNotificationsAsReadByIds(ids) {
    try {
      // Avisos recebidos por push em primeiro plano têm id do FCM (não é id
      // do banco): esses só existem localmente. Se o grupo tem algum id do
      // banco, manda só esses para a API; sem nenhum, marca só no cliente.
      // (Nunca chama a API sem ids quando `ids` foi informado — sem o corpo
      // o endpoint marcaria TODAS como lidas, que é outro contrato.)
      if (!ids?.length) {
        await markNotificationsAsRead()
      } else {
        const serverIds = ids.filter(id => /^[0-9a-f]{24}$/i.test(String(id)))
        if (serverIds.length) await markNotificationsAsRead(serverIds)
      }
      if (user.value?.notifications) {
        const idSet = ids?.length ? new Set(ids) : null
        user.value.notifications.forEach(n => {
          if (!idSet || idSet.has(n.id)) n.isRead = true
        })
      }
      return true
    } catch (error) {
      console.error('[FCM] Erro ao marcar como lidas:', error)
      return false
    }
  }

  async function markAllNotificationsAsRead() {
    return markNotificationsAsReadByIds()
  }

  // --- Funções Públicas ---

  async function fetchUser() {
    if (!accessToken.value) return null
    if (userPromise) return userPromise
    const generation = sessionGeneration
    const pending = Promise.resolve().then(async () => {
      try {
        const response = await getMeV2()
        if (generation !== sessionGeneration) return user.value
        // API V2 retorna { success: true, data: user }
        const userData = response.data.data
        setUser(userData)
        // Permissões efetivas vêm frescas do servidor a cada /me (docs/permissoes.md).
        usePermissionsStore().applyFromServer(userData)
        userCheckedAt = Date.now()
        sessionValidationUnavailable.value = false

        // Initialize Push Notifications once user is fetched
        initPushNotifications()

        return userData
      } catch (error) {
        if (generation !== sessionGeneration || isCanceledApiError(error)) return user.value
        if (isInvalidSessionError(error)) {
          await invalidateSession()
          return null
        }
        if (error.response && error.response.status === 403) {
          return user.value
        } else if (error.response?.data?.error?.code === 'CLINIC_NOT_FOUND') {
          console.warn('[Auth V2] Usuário autenticado, mas sem clínica vinculada (CLINIC_NOT_FOUND). Mantendo sessão para onboarding.')
          // Não faz logout, permite que o fluxo siga (ex: para onboarding)
          return user.value
        } else {
          sessionValidationUnavailable.value = true
          reportApiFailure(error)
          return user.value
        }
      } finally {
        if (userPromise === pending) userPromise = null
      }
    })
    userPromise = pending
    return pending
  }

  // Em cookie, quem encerra a sessão anterior é a API ao emitir a nova: um logout
  // daqui atingiria a sessão que acabou de ser aberta.
  function endPreviousSession(previous) {
    if (previous && previous !== COOKIE_SESSION) logoutV2(previous).catch(() => {})
  }

  /**
   * Abre a sessão com tokens já emitidos pela API (login por provedor externo, ex.: Google).
   * Mesmo caminho do login por senha: salva tokens e carrega o perfil completo.
   */
  async function loginWithTokens(tokens) {
    const previousRefreshToken = refreshToken.value
    clearLocalSession()
    endPreviousSession(previousRefreshToken)
    _saveTokens(tokens)
    const fullUserData = await fetchUser()
    // Conta nova ainda não tem clínica: /me responde CLINIC_NOT_FOUND e `fullUserData` fica nulo, mas a sessão
    // é válida (o router leva ao onboarding), igual ao login por senha. Só é falha se a sessão foi invalidada.
    return { success: Boolean(accessToken.value), user: fullUserData }
  }

  /**
   * Login via API V2
   * Retorna access_token + refresh_token
   */
  async function login(credentials) {
    const previousRefreshToken = refreshToken.value
    clearLocalSession()
    endPreviousSession(previousRefreshToken)
    try {
      const response = await loginV2(credentials.email, credentials.password)
      const { data } = response.data // API V2 retorna { success, data: { access_token, ... } }

      // Verificação em duas etapas (adaptativa): a senha passou, mas o código
      // do app ainda é exigido quando há sinal de risco.
      if (data.two_factor_required) {
        return { success: false, two_factor_required: true, challenge_token: data.challenge_token, challenge_expires_in: data.challenge_expires_in }
      }

      _saveTokens(data)

      // Busca dados completos do usuário
      const fullUserData = await fetchUser()

      return { success: true, user: fullUserData }
    } catch (error) {
      console.error('[Auth V2] Erro no login:', error)

      // Tratamento de erros V2
      const errorData = error.response?.data
      let message = error.response
        ? 'Não foi possível entrar agora porque o sistema não concluiu o acesso. Tente novamente em instantes.'
        : 'Não foi possível entrar porque não conseguimos falar com o sistema. Confira sua conexão e tente novamente em instantes.'

      if (errorData?.error?.message) {
        message = errorData.error.message
      } else if (errorData?.message) {
        message = errorData.message
      }

      return {
        success: false,
        error: message,
        code: errorData?.error?.code,
        details: errorData?.error?.details,
        status: error.response?.status,
      }
    }
  }

  // Os cookies são divididos entre as abas: uma renovação por vez.
  function withTabLock(task) {
    if (isCookieAuth() && navigator.locks) return navigator.locks.request('ad-auth-refresh', task)
    return Promise.resolve().then(task)
  }

  // Outra aba já renovou: aproveita a validade nova em vez de renovar de novo.
  function adoptNewerCookieSession() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY_TOKENS))
      if (stored?.session !== COOKIE_SESSION || !(stored.expires_at > expiresAt.value) || stored.expires_at < Date.now() + 60000) return false
      expiresAt.value = stored.expires_at
      return true
    } catch {
      return false
    }
  }

  /**
   * Renova os tokens usando refresh_token
   * IMPORTANTE: O refresh_token também é renovado (rotação)
   */
  async function refreshTokens() {
    // Se já existe um refresh em andamento, espera ele terminar
    if (refreshPromise) {
      return refreshPromise
    }

    if (!refreshToken.value) {
      await invalidateSession()
      throw new Error('No refresh token available')
    }

    const generation = sessionGeneration
    const tokenToRefresh = refreshToken.value
    const pending = withTabLock(async () => {
      try {
        if (tokenToRefresh === COOKIE_SESSION && adoptNewerCookieSession()) return true
        const response = await refreshV2(tokenToRefresh)
        if (generation !== sessionGeneration) return false
        const { data } = response.data

        _saveTokens(data)
        return true
      } catch (error) {
        if (generation === sessionGeneration && !isCanceledApiError(error)) {
          if (isInvalidSessionError(error)) await invalidateSession()
          else {
            sessionValidationUnavailable.value = true
            reportApiFailure(error)
          }
        }
        throw error
      } finally {
        if (refreshPromise === pending) refreshPromise = null
      }
    })
    refreshPromise = pending

    return refreshPromise
  }

  /**
   * Verifica se o token está próximo de expirar
   * @param {number} thresholdMs - Margem em ms antes da expiração (default: 60s)
   */
  function isTokenExpiringSoon(thresholdMs = 60000) {
    if (!expiresAt.value) return true
    return Date.now() > expiresAt.value - thresholdMs
  }

  /**
   * Registro de novo usuário
   */
  async function register(userData) {
    // Limpa sessão local sem redirecionar para evitar salto para /login durante cadastro.
    user.value = null
    _clearTokens()
    localStorage.removeItem(STORAGE_KEY_USER)
    Sentry.setUser(null)
    const clinicStore = useClinicStore()
    clinicStore.setClinic(null)

    try {
      const response = await apiRegister(userData)
      const registerData = response.data.data || response.data

      // Em cookie a API já abre a sessão; senão o cadastro devolve um token simples.
      _saveTokens(registerData.session || {
        access_token: registerData.token,
        refresh_token: null, // o cadastro não devolve refresh
        expires_in: 86400, // 24h
      })

      const newUser = await fetchUser()
      return { success: true, user: newUser }
    } catch (error) {
      console.error('[Auth V2] Erro no registro:', error)
      const responseData = error.response?.data
      const apiError = responseData?.error

      return {
        success: false,
        error: {
          code: apiError?.code,
          message: apiError?.message ?? responseData?.message ?? 'Não foi possível concluir o cadastro.',
          // A tela de cadastro lê os campos como { campo: mensagem }.
          details: apiError?.details && { ...apiError.details, fields: parseApiError(error).fields || undefined },
          requestId: responseData?.meta?.request_id,
          status: error.response?.status,
        },
      }
    }
  }

  /**
   * Logout da sessão atual
   */
  async function logout() {
    trackClarityEvent('logout_click')
    const previousRefreshToken = refreshToken.value
    clearLocalSession()
    // A saída local não depende da disponibilidade do servidor.
    if (previousRefreshToken) logoutV2(previousRefreshToken).catch(() => {})
    const { default: router } = await import('@/router')
    await router.replace({ name: 'login' })
  }

  /**
   * Logout de TODAS as sessões do usuário
   */
  async function logoutAll() {
    trackClarityEvent('logout_all_click')

    try {
      const response = await logoutAllV2()
      const sessionsRevoked = response.data?.data?.sessions_revoked || 0

      // Limpa estado local
      user.value = null
      _clearTokens()
      localStorage.removeItem(STORAGE_KEY_USER)
      Sentry.setUser(null)

      const clinicStore = useClinicStore()
      clinicStore.setClinic(null)

      // Redireciona
      const { default: router } = await import('@/router')
      router.push({ name: 'login' })

      return { success: true, sessionsRevoked }
    } catch (error) {
      console.error('[Auth V2] Erro ao encerrar todas as sessões:', error)
      return { success: false, error: error.response?.data?.error?.message || 'Erro ao encerrar sessões' }
    }
  }

  /**
   * Lista sessões ativas do usuário
   */
  async function getSessions() {
    try {
      const response = await getSessionsV2()
      return { success: true, sessions: response.data?.data?.sessions || [] }
    } catch (error) {
      console.error('[Auth V2] Erro ao buscar sessões:', error)
      return { success: false, error: error.response?.data?.error?.message || 'Erro ao buscar sessões' }
    }
  }

  /**
   * Revoga uma sessão específica
   */
  async function revokeSession(sessionId) {
    try {
      await revokeSessionV2(sessionId)
      return { success: true }
    } catch (error) {
      console.error('[Auth V2] Erro ao revogar sessão:', error)
      return { success: false, error: error.response?.data?.error?.message || 'Erro ao revogar sessão' }
    }
  }

  /**
   * Verifica autenticação ao carregar a aplicação
   */
  async function checkAuth() {
    // Tokens já foram carregados no _loadStoredTokens()
    if (accessToken.value) {
      // Verifica se precisa renovar
      if (isTokenExpiringSoon()) {
        try {
          if (!await refreshTokens()) return false
        } catch (e) {
          // Uma falha temporária preserva tokens e usuário para nova tentativa.
          return false
        }
      }
      await fetchUser()
      return isAuthenticated.value && !sessionValidationUnavailable.value
    }
    return false
  }

  // --- Funções de Recuperação de Senha ---

  async function requestPasswordReset(email) {
    try {
      const response = await apiForgotPassword(email)
      return { success: true, message: response.data.data.message }
    } catch (error) {
      const message = error.response?.data?.error?.message || error.response?.data?.message || 'Não conseguimos solicitar o código. Confira sua conexão e tente novamente.'
      return { success: false, error: message, status: error.response?.status, details: error.response?.data?.error?.details }
    }
  }

  async function performPasswordReset(data) {
    try {
      await apiResetPassword(data)
      // Não fazemos login automático, apenas retornamos sucesso para redirecionar ao login
      return { success: true }
    } catch (error) {
      const message = error.response?.data?.error?.message || error.response?.data?.message || 'Não conseguimos salvar sua nova senha. Confira sua conexão e tente novamente.'
      return { success: false, error: message, status: error.response?.status }
    }
  }

  // --- Funções de Assinatura ---

  async function subscribe(plan) {
    trackClarityEvent('subscribe_click')

    try {
      const response = await createCheckoutSession(plan ? { plan } : {})
      const { url } = response.data
      if (url) {
        window.location.href = url
        return { success: true }
      } else {
        return { success: false, error: 'URL de checkout não retornada.' }
      }
    } catch (error) {
      console.error('[Auth] Erro ao iniciar assinatura:', error)
      return { success: false, error }
    }
  }

  // --- Funções de Perfil ---

  async function updateProfile(data) {
    try {
      const response = await apiClient.put('/v2/auth/me', data)
      const responseUser = response.data.data || response.data

      const currentUserState = user.value || {}
      const updatedUser = {
        ...currentUserState,
        ...responseUser,
        clinic: responseUser.clinic || currentUserState.clinic
      }

      setUser(updatedUser)
      return { success: true, user: updatedUser }
    } catch (error) {
      console.error('[Auth] Erro ao atualizar perfil:', error)
      return {
        success: false,
        error: error.response?.data?.error?.message || error.response?.data?.message || 'Erro ao atualizar.',
        code: error.response?.data?.error?.code,
        status: error.response?.status,
      }
    }
  }

  return {
    // Estado
    user,
    token, // Computed alias para accessToken
    accessToken,
    refreshToken,
    expiresAt,
    isAuthenticated,
    hasClinic,
    hasPassword,
    securityAlerts,
    hasSecurityAlert,
    connectedIdentities,
    passkeys,
    twoFactor,
    sessionValidationUnavailable,

    notifications,
    notificationGroups,
    unreadCount,
    markAllNotificationsAsRead,
    markNotificationsAsReadByIds,
    initPushNotifications,
    requestPushPermission,

    // Auth V2
    login,
    loginWithTokens,
    logout,
    invalidateSession,
    logoutAll,
    refreshTokens,
    isTokenExpiringSoon,
    getSessions,
    revokeSession,

    // Auth comum
    register,
    checkAuth,
    fetchUser,
    isUserFresh,
    markUserStale,

    // Password reset
    requestPasswordReset,
    performPasswordReset,

    // Outros
    subscribe,
    updateProfile,

    // Profile Photo
    uploadProfilePhoto: async (file) => {
      try {
        const response = await uploadProfilePhotoV2(file)
        if (response.data.success) {
          // Atualiza o user com a nova URL da foto
          if (user.value) {
            user.value.profilePhotoUrl = response.data.data.photoUrl
            localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user.value))
          }
          return { success: true, photoUrl: response.data.data.photoUrl }
        }
        return { success: false, error: 'Erro ao fazer upload' }
      } catch (error) {
        console.error('[Auth] Erro no upload da foto:', error)
        return { success: false, error: storageUploadError(error) || error.response?.data?.error?.message || error.response?.data?.message || 'Erro ao fazer upload' }
      }
    },

    deleteProfilePhoto: async () => {
      try {
        const response = await deleteProfilePhotoV2()
        if (response.data.success) {
          // Remove a URL da foto do user
          if (user.value) {
            user.value.profilePhotoUrl = null
            localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user.value))
          }
          return { success: true }
        }
        return { success: false, error: 'Erro ao remover foto' }
      } catch (error) {
        console.error('[Auth] Erro ao remover foto:', error)
        return { success: false, error: error.response?.data?.error?.message || 'Erro ao remover foto' }
      }
    },
  }
})

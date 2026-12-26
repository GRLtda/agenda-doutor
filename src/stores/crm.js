import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  initiateWhatsAppConnection,
  checkWhatsAppStatus,
  getWhatsAppQrCode,
  logoutWhatsAppConnection,
  requestWhatsAppPairingCode,
  sendMessage,
  sendTestMessage,
} from '@/api/crm'
import { useToast } from '@/lib/toast'

function normalizeProviderStatus(providerStatus) {
  const status = String(providerStatus || 'DISCONNECTED').toUpperCase()

  if (status === 'ACTIVE' || status === 'CONNECTED') return 'connected'
  if (status === 'PENDING' || status === 'QRCODE' || status === 'QRCODE_PENDING') return 'qrcode_pending'
  if (status === 'CREATING_QR' || status === 'INITIALIZING') return status.toLowerCase()

  return 'disconnected'
}

/** Só a situação, sem mexer na tela de conexão nem no QR Code. Para avisos em outras telas. */
export const connectionStatusOf = (payload) => normalizeResponse(payload).status

function normalizePhone(value) {
  const [local, domain] = String(value || '').split('@')
  if (domain && !['s.whatsapp.net', 'c.us'].includes(domain)) return null
  const digits = local.split(':')[0].replace(/[\s()+.-]/g, '')
  return /^\d{8,15}$/.test(digits) ? digits : null
}

function normalizeResponse(payload) {
  const raw = payload?.success && payload?.data ? payload.data : payload || {}
  const qrFromObject = typeof raw.qr === 'object' ? raw.qr?.base64 : null
  const qrCode = qrFromObject || raw.qrcodeImage || (typeof raw.qr === 'string' ? raw.qr : null) || null
  const profile = raw.profile?.profile || raw.profile || null
  const business = profile?.business || null
  // Caiu e está voltando sozinha: não é hora de pedir QR Code.
  const internalStatus = raw.reconnecting === true ? 'reconnecting' : normalizeProviderStatus(raw.status)
  const displayName =
    profile?.verifiedName ||
    profile?.pushName ||
    profile?.name ||
    raw.name ||
    'WhatsApp Principal'

  const number = [profile?.phoneNumber, raw.phoneNumber, profile?.jid, raw.number]
    .map(normalizePhone)
    .find(Boolean) || null
  const businessFlag = [profile?.isBusiness, raw.isBusiness, raw.instance?.isBusiness]
    .find(value => typeof value === 'boolean')

  return {
    status: internalStatus,
    providerStatus: raw.status || 'DISCONNECTED',
    message: raw.message,
    qrCode,
    connection: {
      id: raw.instanceId || raw.sessionId || 1,
      name: displayName,
      username: displayName,
      number,
      profileImage: profile?.profilePictureUrl || raw.profileImage || null,
      bio: typeof profile?.status?.message === 'string' ? profile.status.message.trim() : null,
      linkedAt: raw.createdAt || null,
      status: internalStatus,
      instance: {
        provider: raw.provider || 'whatszu',
        status: raw.status || 'DISCONNECTED',
        isBusiness: business ? true : businessFlag ?? null,
        platform: 'md',
        email: business?.email || null,
        websites: business?.websites || [],
        description: business?.description || null,
        category: business?.category || null,
        address: business?.address || null,
        sending: raw.sending || null,
      },
      apiVersion: raw.provider === 'whatszu' || raw.instanceId ? 'whatszu-v1' : raw.apiVersion || 'v1.0.0',
      sessionId: raw.instanceId || raw.sessionId || null,
    },
  }
}

function getApiErrorMessage(error, fallback) {
  return (
    error.response?.data?.message ||
    error.response?.data?.error?.message ||
    error.response?.data?.error ||
    fallback
  )
}

function isWhatsAppConnectionProcessingError(error) {
  return error.response?.data?.error?.code === 'WHATSAPP_CONNECTION_PROCESSING_FAILED'
}

const QR_CODE_TTL_MS = 60_000
/** Com a tela de conexão aberta, percebe uma queda (ou a volta) sem ninguém atualizar a página. */
const WATCH_INTERVAL_MS = 30_000

export const useCrmStore = defineStore('crm', () => {
  const toast = useToast()

  const status = ref('disconnected')
  const qrCode = ref(null)
  const isLoading = ref(false)
  const isPolling = ref(false)
  const connections = ref([])
  const isLoadingQrImage = ref(false)
  const connectionError = ref(null)

  let statusPollingInterval = null
  let watching = false
  let currentPollingIntervalDuration = 0
  let initializingDisconnectRetryCount = 0
  let isFetchingQrCodeApi = false
  let qrExpiryTimeout = null
  let qrAttemptTimeout = null

  function clearQrExpiryTimer() {
    if (qrExpiryTimeout) {
      clearTimeout(qrExpiryTimeout)
      qrExpiryTimeout = null
    }
  }

  function clearQrAttemptTimer() {
    if (qrAttemptTimeout) {
      clearTimeout(qrAttemptTimeout)
      qrAttemptTimeout = null
    }
  }

  function clearQrCode() {
    qrCode.value = null
    clearQrExpiryTimer()
    clearQrAttemptTimer()
  }

  function clearConnectionError() {
    connectionError.value = null
    if (status.value === 'api_error') {
      status.value = 'disconnected'
    }
  }

  function applyConnectionProcessingError(error) {
    connectionError.value = getApiErrorMessage(
      error,
      'Não foi possível consultar ou preparar a conexão com o WhatsApp. Tente novamente em instantes.'
    )
    status.value = 'api_error'
    clearQrCode()
    isLoadingQrImage.value = false
    connections.value = []
    settlePolling()
  }

  function scheduleQrAttemptTimeout() {
    if (qrAttemptTimeout) return

    qrAttemptTimeout = setTimeout(() => {
      if (qrCode.value || status.value !== 'qrcode_pending') return

      isLoadingQrImage.value = false
      status.value = 'disconnected'
      stopPolling()
      toast.info('Nao foi possivel gerar o QR Code agora. Clique para tentar novamente.')
    }, QR_CODE_TTL_MS)
  }

  function scheduleQrExpiry(qrValue) {
    clearQrExpiryTimer()
    clearQrAttemptTimer()

    qrExpiryTimeout = setTimeout(() => {
      if (qrCode.value !== qrValue || status.value !== 'qrcode_pending') return

      qrCode.value = null
      isLoadingQrImage.value = false
      status.value = 'disconnected'
      stopPolling()
      toast.info('QR Code expirou. Clique em Gerar QR Code para tentar novamente.')
    }, QR_CODE_TTL_MS)
  }

  function applyQrCode(nextQrCode) {
    if (!nextQrCode) {
      clearQrCode()
      return
    }

    if (qrCode.value === nextQrCode && qrExpiryTimeout) {
      return
    }

    qrCode.value = nextQrCode
    scheduleQrExpiry(nextQrCode)
  }

  function stopPolling() {
    if (statusPollingInterval) {
      clearInterval(statusPollingInterval)
      statusPollingInterval = null
    }

    isPolling.value = false
    currentPollingIntervalDuration = 0
  }

  /** Consulta espaçada enquanto a tela de conexão estiver aberta. Parada com a aba em segundo plano. */
  function watchStatus() {
    watching = true
    if (statusPollingInterval) return
    currentPollingIntervalDuration = WATCH_INTERVAL_MS
    statusPollingInterval = setInterval(() => {
      if (!document.hidden && !isLoading.value) checkStatus()
    }, WATCH_INTERVAL_MS)
  }

  function unwatchStatus() {
    watching = false
    stopPolling()
  }

  /** Fim da consulta rápida: volta para a espaçada se a tela segue aberta. */
  function settlePolling() {
    stopPolling()
    if (watching) watchStatus()
  }

  function startPolling(interval = 5000) {
    stopPolling()
    if (interval <= 0) return

    currentPollingIntervalDuration = interval
    isPolling.value = true
    setTimeout(checkStatus, 500)
    statusPollingInterval = setInterval(checkStatus, interval)
  }

  function applyConnectedState(state, previousStatus, showToast = true) {
    status.value = 'connected'
    connectionError.value = null
    clearQrCode()
    isLoadingQrImage.value = false
    connections.value = [state.connection]
    initializingDisconnectRetryCount = 0
    settlePolling()

    if (showToast && previousStatus !== 'connected') {
      toast.success(state.message || 'WhatsApp conectado!')
    }
  }

  function applyDisconnectedState(state, previousStatus, showToast = true) {
    status.value = 'disconnected'
    connectionError.value = null
    clearQrCode()
    isLoadingQrImage.value = false
    connections.value = []
    settlePolling()
    initializingDisconnectRetryCount = 0

    if (showToast && previousStatus !== 'disconnected') {
      toast.info(state.message || 'WhatsApp desconectado.')
    }
  }

  async function fetchQrCode() {
    if (isFetchingQrCodeApi) return null

    isFetchingQrCodeApi = true
    try {
      const response = await getWhatsAppQrCode()
      const state = normalizeResponse(response.data)

      if (state.qrCode) {
        applyQrCode(state.qrCode)
        isLoadingQrImage.value = false
      } else if (status.value === 'qrcode_pending') {
        scheduleQrAttemptTimeout()
      }

      return state
    } finally {
      isFetchingQrCodeApi = false
    }
  }

  async function checkStatus({ showToast = true } = {}) {
    try {
      const response = await checkWhatsAppStatus()
      const state = normalizeResponse(response.data)
      const previousStatus = status.value
      connectionError.value = null

      if (
        previousStatus === 'initializing' &&
        state.status === 'disconnected' &&
        initializingDisconnectRetryCount < 3
      ) {
        initializingDisconnectRetryCount++
        return
      }

      if (previousStatus === 'initializing' && state.status !== 'disconnected') {
        initializingDisconnectRetryCount = 0
      }

      if (state.qrCode) {
        applyQrCode(state.qrCode)
        isLoadingQrImage.value = false
      }

      switch (state.status) {
        case 'connected':
          applyConnectedState(state, previousStatus, showToast)
          break

        case 'disconnected':
          if (
            previousStatus !== 'initializing' ||
            initializingDisconnectRetryCount >= 3 ||
            previousStatus === 'disconnected'
          ) {
            applyDisconnectedState(state, previousStatus, showToast)
          }
          break

        case 'reconnecting':
          status.value = 'reconnecting'
          clearQrCode()
          isLoadingQrImage.value = false
          connections.value = [state.connection]
          initializingDisconnectRetryCount = 0
          if (currentPollingIntervalDuration !== 5000) startPolling(5000)
          break

        case 'creating_qr':
        case 'initializing':
          status.value = state.status
          clearQrCode()
          isLoadingQrImage.value = false
          initializingDisconnectRetryCount = 0
          if (currentPollingIntervalDuration !== 2000) startPolling(2000)
          break

        case 'qrcode_pending':
          status.value = 'qrcode_pending'
          initializingDisconnectRetryCount = 0
          isLoadingQrImage.value = !qrCode.value
          if (!qrCode.value) await fetchQrCode()
          if (!qrCode.value) scheduleQrAttemptTimeout()
          if (currentPollingIntervalDuration !== 4000) startPolling(4000)
          break

        default:
          isLoadingQrImage.value = false
          initializingDisconnectRetryCount = 0
          if (currentPollingIntervalDuration !== 5000) startPolling(5000)
      }
    } catch (error) {
      initializingDisconnectRetryCount = 0
      isLoadingQrImage.value = false

      if (isWhatsAppConnectionProcessingError(error)) {
        applyConnectionProcessingError(error)
        return
      }

      if (error.response?.status === 404) {
        applyDisconnectedState({ message: '' }, status.value, false)
      } else {
        applyConnectionProcessingError(error)
      }
    }
  }

  async function initiateOrResetConnection() {
    if (isLoading.value) return

    isLoading.value = true
    connectionError.value = null
    clearQrCode()
    isLoadingQrImage.value = false
    status.value = 'initializing'
    stopPolling()
    initializingDisconnectRetryCount = 0

    try {
      const statusResponse = await checkWhatsAppStatus()
      const currentState = normalizeResponse(statusResponse.data)

      if (currentState.status === 'connected') {
        applyConnectedState(currentState, status.value, false)
        toast.info('WhatsApp ja esta conectado.')
        return
      }

      if (currentState.status === 'reconnecting') {
        status.value = 'reconnecting'
        connections.value = [currentState.connection]
        startPolling(5000)
        return
      }

      if (currentState.status === 'qrcode_pending') {
        status.value = 'qrcode_pending'
        if (currentState.qrCode) {
          applyQrCode(currentState.qrCode)
          isLoadingQrImage.value = false
        } else {
          isLoadingQrImage.value = true
          await fetchQrCode()
        }
        startPolling(4000)
        return
      }

      if (currentState.status === 'creating_qr' || currentState.status === 'initializing') {
        status.value = currentState.status
        startPolling(2000)
        return
      }

      const initiateResponse = await initiateWhatsAppConnection()
      const initiatedState = normalizeResponse(initiateResponse.data)
      status.value = initiatedState.status

      if (initiatedState.qrCode) {
        applyQrCode(initiatedState.qrCode)
        isLoadingQrImage.value = false
      }

      if (initiatedState.status === 'connected') {
        applyConnectedState(initiatedState, 'initializing', false)
        return
      }

      if (initiatedState.status === 'creating_qr' || initiatedState.status === 'initializing') {
        startPolling(2000)
        return
      }

      isLoadingQrImage.value = !qrCode.value
      if (!qrCode.value) await fetchQrCode()
      startPolling(4000)
    } catch (error) {
      if (isWhatsAppConnectionProcessingError(error)) {
        applyConnectionProcessingError(error)
        toast.warning('Tivemos um problema por aqui. Nenhuma informacao sera perdida.')
      } else {
        toast.error(getApiErrorMessage(error, 'Falha ao iniciar conexao com WhatsApp.'))
        status.value = 'disconnected'
        clearQrCode()
        isLoadingQrImage.value = false
        stopPolling()
      }
    } finally {
      isLoading.value = false
    }
  }

  async function logoutConnection() {
    if (isLoading.value) return

    isLoading.value = true
    connectionError.value = null
    stopPolling()
    initializingDisconnectRetryCount = 0

    try {
      const response = await logoutWhatsAppConnection()
      const state = normalizeResponse(response.data)
      applyDisconnectedState(state, status.value, false)
      toast.success(response.data?.message || 'Sessao WhatsApp encerrada.')
    } catch (error) {
      // Recusou: o WhatsApp pode continuar conectado. Pergunta de novo em vez de supor.
      toast.error(getApiErrorMessage(error, 'Não foi possível desconectar o WhatsApp. Tente de novo.'))
      await checkStatus({ showToast: false })
      if (watching) watchStatus()
    } finally {
      isLoading.value = false
    }
  }

  async function getInitialStatus({ showToast = true } = {}) {
    stopPolling()
    initializingDisconnectRetryCount = 0
    isLoading.value = true
    isLoadingQrImage.value = false

    try {
      await checkStatus({ showToast })
    } catch (e) {
      if (status.value !== 'disconnected') {
        status.value = 'disconnected'
        clearQrCode()
        isLoadingQrImage.value = false
        connections.value = []
      }
    } finally {
      isLoading.value = false
    }
  }

  async function sendWhatsappMessage(payload) {
    try {
      isLoading.value = true
      const response = await sendMessage(payload)
      if (response.data?.pendingConnection) toast.info('O WhatsApp está fora do ar agora. A mensagem será enviada assim que ele voltar.')
      else toast.success('Mensagem enviada com sucesso!')
      return response.data
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Erro ao enviar mensagem.'))
      throw error
    } finally {
      isLoading.value = false
    }
  }

  async function sendWhatsappTestMessage(payload) {
    try {
      isLoading.value = true
      const response = await sendTestMessage(payload)
      toast.success('Mensagem de teste enviada!')
      return response.data
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Erro ao enviar teste.'))
      throw error
    } finally {
      isLoading.value = false
    }
  }

  // --- Etapa 4: código de pareamento (conectar sem segundo dispositivo) ---
  const pairingCode = ref(null)
  const pairingExpiresAt = ref(null)

  function clearPairing() {
    pairingCode.value = null
    pairingExpiresAt.value = null
  }

  async function requestPairingCode(phoneNumber) {
    if (isLoading.value) return null

    isLoading.value = true
    connectionError.value = null

    try {
      const response = await requestWhatsAppPairingCode(phoneNumber)
      const data = response.data?.data || {}
      pairingCode.value = data.pairingCode || null
      pairingExpiresAt.value = data.expiresAtMs ? Date.now() + data.expiresAtMs : null
      // O pareamento aguarda a confirmação do WhatsApp — o polling de status
      // já existente detecta a conexão e chama applyConnectedState.
      status.value = 'qrcode_pending'
      startPolling(2000)
      return pairingCode.value
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Não foi possível gerar o código de pareamento. Tente novamente ou use o QR Code.'))
      return null
    } finally {
      isLoading.value = false
    }
  }

  function formatPairingCode() {
    const raw = String(pairingCode.value || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
    if (!raw) return null
    return raw.length <= 4 ? raw : `${raw.slice(0, 4)}-${raw.slice(4, 8)}`
  }

  return {
    status,
    qrCode,
    isLoading,
    isPolling,
    connections,
    isLoadingQrImage,
    connectionError,
    clearConnectionError,
    initiateOrResetConnection,
    logoutConnection,
    getInitialStatus,
    stopPolling,
    watchStatus,
    unwatchStatus,
    sendWhatsappMessage,
    sendWhatsappTestMessage,
    pairingCode,
    pairingExpiresAt,
    requestPairingCode,
    formatPairingCode,
    clearPairing,
  }
})

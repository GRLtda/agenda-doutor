// src/stores/clinic.js

import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  createClinic as apiCreateClinic,
  updateClinic as apiUpdateClinic,
  uploadClinicLogo as apiCreateClinicLogo,
} from '@/api/clinics'
import { useAuthStore } from './auth'
import api from '@/api'
import { getStorageSummary, getStorageDetails } from '@/api/storage'

export const useClinicStore = defineStore('clinic', () => {
  const currentClinic = ref(null)
  const subscriptionStatus = ref(null)
  const storageSummary = ref(null)
  const storageDetails = ref(null)
  const storageSummaryLoading = ref(false)
  const storageDetailsLoading = ref(false)
  const storageSummaryError = ref(false)
  const storageDetailsError = ref(false)
  let storageGeneration = 0
  let summaryRequest = null
  let detailsRequest = null

  const clinicId = (clinic) => clinic?._id || clinic?.id || (typeof clinic === 'string' ? clinic : null)

  function clearStorage() {
    storageGeneration++
    storageSummary.value = null
    storageDetails.value = null
    storageSummaryLoading.value = false
    storageDetailsLoading.value = false
    storageSummaryError.value = false
    storageDetailsError.value = false
    summaryRequest = null
    detailsRequest = null
  }

  function fetchStorageResource(detailed) {
    const pending = detailed ? detailsRequest : summaryRequest
    if (pending) return pending
    if (!clinicId(currentClinic.value)) return Promise.resolve()
    const generation = storageGeneration
    const data = detailed ? storageDetails : storageSummary
    const loading = detailed ? storageDetailsLoading : storageSummaryLoading
    const error = detailed ? storageDetailsError : storageSummaryError
    loading.value = true
    error.value = false
    const request = (detailed ? getStorageDetails() : getStorageSummary())
      .then((response) => {
        if (generation === storageGeneration) data.value = response.data
      })
      .catch(() => {
        if (generation === storageGeneration) error.value = true
      })
      .finally(() => {
        if (generation !== storageGeneration) return
        loading.value = false
        if (detailed) detailsRequest = null
        else summaryRequest = null
      })
    if (detailed) detailsRequest = request
    else summaryRequest = request
    return request
  }

  function refreshStorage(detailed = false) {
    return Promise.all([
      fetchStorageResource(false),
      ...(detailed ? [fetchStorageResource(true)] : []),
    ])
  }

  function setClinic(clinicData) {
    if (!clinicData || clinicId(clinicData) !== clinicId(currentClinic.value)) clearStorage()
    currentClinic.value = clinicData
  }

  // `refresh: false` evita recarregar o /me quando outra chamada logo em seguida
  // já vai recarregar (ex.: criar a clínica e depois enviar a foto no onboarding).
  async function createClinic(clinicData, { refresh = true } = {}) {
    try {
      const response = await apiCreateClinic(clinicData)
      setClinic(response.data)

      if (refresh) {
        const authStore = useAuthStore()
        await authStore.fetchUser()
      }

      return { success: true, data: response.data }
    } catch (error) {
      console.error('Erro ao criar clínica:', error)
      return { success: false, error }
    }
  }

  async function updateClinicDetails(clinicData, { refresh = true } = {}) {
    try {
      const response = await apiUpdateClinic(clinicData)
      setClinic(response.data)

      const authStore = useAuthStore()
      if (refresh && authStore.user) {
        await authStore.fetchUser()
      }

      return { success: true, data: response.data }
    } catch (error) {
      console.error('Erro ao atualizar a clínica:', error)
      return { success: false, error }
    }
  }

  async function uploadLogo(formData, { refresh = true } = {}) {
    try {
      const response = await apiCreateClinicLogo(formData) // Fix import name below
      // A API /clinics/logo retorna signedUrl
      const logoUrl = response.data.signedUrl

      if (currentClinic.value) {
        currentClinic.value.logoUrl = logoUrl
      }

      if (refresh) {
        const authStore = useAuthStore()
        await authStore.fetchUser()
      }

      return { success: true, data: { logoUrl } }
    } catch (error) {
      console.error('Erro ao fazer upload do logo:', error)
      return { success: false, error }
    }
  }

  // Pedidos ao mesmo tempo (layout, perfil e assinatura) dividem a mesma consulta.
  let subscriptionStatusRequest = null
  function getSubscriptionStatus() {
    if (subscriptionStatusRequest) return subscriptionStatusRequest
    const request = fetchSubscriptionStatus().finally(() => {
      if (subscriptionStatusRequest === request) subscriptionStatusRequest = null
    })
    subscriptionStatusRequest = request
    return request
  }

  async function fetchSubscriptionStatus() {
    try {
      const response = await api.get('/v2/subscriptions/status')
      subscriptionStatus.value = response.data
      return { success: true, data: response.data }
    } catch (error) {
      console.error('Erro ao buscar status da assinatura:', error)
      return { success: false, error }
    }
  }

  async function cancelSubscription() {
    try {
      const response = await api.post('/v2/subscriptions/cancel')
      subscriptionStatusRequest = null // a consulta em andamento é de antes do cancelamento
      return { success: true, data: response.data }
    } catch (error) {
      console.error('Erro ao cancelar assinatura:', error)
      return { success: false, error: error.response?.data?.message || 'A assinatura não foi cancelada porque a conexão caiu. Tente de novo.' }
    }
  }

  async function createPortalSession() {
    try {
      const response = await api.post('/v2/subscriptions/portal')
      return { success: true, data: response.data }
    } catch (error) {
      console.error('Erro ao criar sessão do portal:', error)
      // `rawError` permite à tela usar o contrato de erros (src/utils/onboardingErrors.js).
      return { success: false, error: error.response?.data?.message || 'O portal de pagamento não abriu porque a conexão caiu. Tente de novo.', rawError: error }
    }
  }

  function clearSubscriptionStatus() {
    subscriptionStatus.value = null
    subscriptionStatusRequest = null
  }

  async function getSubscriptionPayments() {
    try {
      const response = await api.get('/v2/subscriptions/payments')
      return { success: true, data: response.data.payments || [] }
    } catch (error) {
      console.error('Erro ao buscar pagamentos:', error)
      return { success: false, error: error.response?.data?.message || 'Os pagamentos não foram carregados porque a conexão caiu. Tente de novo.' }
    }
  }

  async function getLatestInvoice() {
    try {
      const response = await api.get('/v2/subscriptions/latest-invoice')
      return { success: true, data: response.data }
    } catch (error) {
      console.error('Erro ao buscar comprovante:', error)
      return { success: false, error: error.response?.data?.message || 'O comprovante não foi carregado porque a conexão caiu. Tente de novo.' }
    }
  }

  return {
    currentClinic,
    storageSummary,
    storageDetails,
    storageSummaryLoading,
    storageDetailsLoading,
    storageSummaryError,
    storageDetailsError,
    refreshStorage,
    subscriptionStatus,
    createClinic,
    updateClinicDetails,
    setClinic,
    uploadLogo,
    getSubscriptionStatus,
    cancelSubscription,
    createPortalSession,
    getLatestInvoice,
    getSubscriptionPayments,
    clearSubscriptionStatus,
  }
})

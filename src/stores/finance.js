import { defineStore } from 'pinia'
import { ref } from 'vue'
import apiClient from '@/api'
import { apiMessage } from '@/utils/apiError'

export const useFinanceStore = defineStore('finance', () => {
  const isLoading = ref(false)
  const error = ref(null)

  // State
  const revenueSummary = ref({ totalRevenue: 0 })
  const revenueByProcedure = ref([])
  const dailyRevenue = ref([])
  const previousDailyRevenue = ref([])
  const hoursRevenue = ref([])
  const previousHoursRevenue = ref([])
  const monthlyRevenue = ref([])
  const topClients = ref([])
  const topProcedures = ref([])
  const kpi = ref({
    averageTicket: 0,
    proceduresCount: 0,
    appointmentsCount: 0
  })
  const comparison = ref({
  current: 0,
    previous: 0
})
const lastSynced = ref(null)

// Actions
async function fetchDashboardData(period = 'month', startDate = null, endDate = null, professionalId = null) {
  isLoading.value = true
  error.value = null
  try {
    const p = period === 'custom' ? 'custom' : period
    const response = await apiClient.get('/v2/financeiro/analise', {
      params: { period: p, startDate, endDate, professionalId }
    })
    const data = response.data.data

    revenueSummary.value = data.revenueSummary || { totalRevenue: 0 }
    revenueByProcedure.value = data.revenueByProcedure || []
    dailyRevenue.value = data.dailyRevenue || []
    previousDailyRevenue.value = data.previousDailyRevenue || []
    hoursRevenue.value = data.hoursRevenue || []
    previousHoursRevenue.value = data.previousHoursRevenue || []
    monthlyRevenue.value = data.monthlyRevenue || []
    topClients.value = data.topClients || []
    kpi.value = data.kpi || { averageTicket: 0, proceduresCount: 0, appointmentsCount: 0 }
    comparison.value = data.comparison || { current: 0, previous: 0 }
    topProcedures.value = data.topProcedures || []
    lastSynced.value = data.lastSynced || null

  } catch (err) {
    console.error('Error fetching finance data:', err)
    error.value = apiMessage(err, 'Não foi possível carregar os indicadores agora. Tente de novo em instantes.')
    // Não deixa os números do filtro anterior passarem por atuais.
    revenueSummary.value = { totalRevenue: 0 }
    revenueByProcedure.value = []
    dailyRevenue.value = []
    previousDailyRevenue.value = []
    kpi.value = { averageTicket: 0, proceduresCount: 0, appointmentsCount: 0 }
    comparison.value = { current: 0, previous: 0 }
  } finally {
    isLoading.value = false
  }
}

// Pagination State
const topClientsPaginated = ref({
  data: [],
  pagination: {
    total: 0,
    page: 1,
    pages: 1,
    limit: 5
  },
  isLoading: false,
  error: ''
})

async function fetchTopClients({ period = 'month', startDate = null, endDate = null, page = 1, search = '', professionalId = null } = {}) {
  topClientsPaginated.value.isLoading = true
  topClientsPaginated.value.error = ''
  try {
    const response = await apiClient.get('/v2/financeiro/analise/pacientes', {
      params: { period, startDate, endDate, page, search, professionalId }
    })
    topClientsPaginated.value.data = response.data.data.patients
    topClientsPaginated.value.pagination = response.data.data.pagination
  } catch (err) {
    console.error('Error fetching top clients:', err)
    topClientsPaginated.value.data = []
    topClientsPaginated.value.error = apiMessage(err, 'Não foi possível carregar os pacientes agora. Tente de novo em instantes.')
  } finally {
    topClientsPaginated.value.isLoading = false
  }
}

const topProceduresPaginated = ref({
  data: [],
  pagination: {
    total: 0,
    page: 1,
    pages: 1,
    limit: 5
  },
  isLoading: false,
  error: ''
})

async function fetchTopProcedures({ period = 'month', startDate = null, endDate = null, page = 1, search = '', professionalId = null } = {}) {
  topProceduresPaginated.value.isLoading = true
  topProceduresPaginated.value.error = ''
  try {
    const response = await apiClient.get('/v2/financeiro/analise/procedimentos', {
      params: { period, startDate, endDate, page, search, professionalId }
    })
    topProceduresPaginated.value.data = response.data.data.procedures
    topProceduresPaginated.value.pagination = response.data.data.pagination
  } catch (err) {
    console.error('Error fetching top procedures:', err)
    topProceduresPaginated.value.data = []
    topProceduresPaginated.value.error = apiMessage(err, 'Não foi possível carregar os procedimentos agora. Tente de novo em instantes.')
  } finally {
    topProceduresPaginated.value.isLoading = false
  }
}

return {
  isLoading,
  error,
  revenueSummary,
  revenueByProcedure,
  dailyRevenue,
  previousDailyRevenue,
  hoursRevenue,
  previousHoursRevenue,
  monthlyRevenue,
  topClients,
  topProcedures,
  kpi,
  comparison,
  lastSynced,
  fetchDashboardData,

  // Pagination
  topClientsPaginated,
  fetchTopClients,
  topProceduresPaginated,
  fetchTopProcedures
}
})

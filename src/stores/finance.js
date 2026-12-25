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
    // Mais realizados primeiro. Vem de `revenueByProcedure`, que já traz receita e quantidade de todos.
    topProcedures.value = [...revenueByProcedure.value].sort((a, b) => b.count - a.count).slice(0, 5)
    lastSynced.value = data.lastSynced || null

  } catch (err) {
    console.error('Error fetching finance data:', err)
    error.value = apiMessage(err, 'Não foi possível carregar os indicadores agora. Tente de novo em instantes.')
    // Não deixa os números do filtro anterior passarem por atuais.
    revenueSummary.value = { totalRevenue: 0 }
    revenueByProcedure.value = []
    dailyRevenue.value = []
    previousDailyRevenue.value = []
    topClients.value = []
    topProcedures.value = []
    kpi.value = { averageTicket: 0, proceduresCount: 0, appointmentsCount: 0 }
    comparison.value = { current: 0, previous: 0 }
  } finally {
    isLoading.value = false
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
  fetchDashboardData
}
})

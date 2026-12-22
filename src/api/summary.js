import apiClient from './index'

export const getDashboardSummary = () => {
  return apiClient.get('/v2/summary').then((response) => ({ data: response.data.data }))
}

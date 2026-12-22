import apiClient from './index'

export const getStorageSummary = () => apiClient.get('/storage/summary')
export const getStorageDetails = () => apiClient.get('/storage/details')

export function storageUploadError(error) {
  const data = error?.response?.data
  if (data?.code !== 'STORAGE_QUOTA_EXCEEDED') return null
  // Nas rotas /v2 os números vêm em error.details.
  const sizes = data.error?.details ?? data
  const mb = (bytes) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(bytes / 1024 ** 2)
  return `Espaço insuficiente: ${mb(sizes.availableBytes || 0)} MB disponíveis; o arquivo precisa de ${mb(sizes.fileBytes || 0)} MB.`
}

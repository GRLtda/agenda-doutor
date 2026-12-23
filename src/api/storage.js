import apiClient from './index'

// Uso de armazenamento na v2; devolve { data } já sem o envelope.
export const getStorageSummary = async () => ({ data: (await apiClient.get('/v2/storage/summary')).data.data.summary })
export const getStorageDetails = async () => ({ data: (await apiClient.get('/v2/storage/details')).data.data.categories })

export function storageUploadError(error) {
  const data = error?.response?.data
  if (data?.code !== 'STORAGE_QUOTA_EXCEEDED') return null
  // Nas rotas /v2 os números vêm em error.details.
  const sizes = data.error?.details ?? data
  const mb = (bytes) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(bytes / 1024 ** 2)
  return `Espaço insuficiente: ${mb(sizes.availableBytes || 0)} MB disponíveis; o arquivo precisa de ${mb(sizes.fileBytes || 0)} MB.`
}

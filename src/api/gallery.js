// Galeria na v2. As funções devolvem o conteúdo já sem o envelope.
import api from '@/api'
import { parseApiError } from '@/utils/apiError'

const BASE = '/v2/gallery'
const patientPath = (patientId) => `${BASE}/patient/${patientId}`
const payload = (request) => request.then((response) => response.data.data)
// As telas paginam por `totalPages`.
const paged = ({ page, limit, total, pages }) => ({ page, limit, total, totalPages: pages || 1 })

export const galleryError = (error) =>
  Object.values(parseApiError(error).fields || {})[0] ||
  error?.response?.data?.message ||
  error?.response?.data?.error?.message ||
  error?.message ||
  'Não foi possível concluir a operação.'
export const listGalleryFiles = (patientId, params = {}, signal) =>
  payload(api.get(`${patientPath(patientId)}/files`, { params, signal }))
    .then(({ files, pagination }) => ({ files, pagination: paged(pagination) }))
export const listGalleryFolders = (patientId) =>
  payload(api.get(`${patientPath(patientId)}/custom-folders`)).then((data) => data.folders)
export const listAppointmentFolders = (patientId) =>
  payload(api.get(`${patientPath(patientId)}/folders`))
    .then((data) => data.folders.filter((folder) => folder.folderId !== 'all'))
export const listGalleryTags = (patientId) =>
  payload(api.get(`${patientPath(patientId)}/tags`)).then((data) => data.tags)
export const createGalleryFolder = (patientId, name) =>
  payload(api.post(`${patientPath(patientId)}/custom-folders`, { name })).then((data) => data.folder)
export const renameGalleryFolder = (patientId, folderId, name) =>
  api.patch(`${patientPath(patientId)}/custom-folders/${folderId}`, { name })
export const deleteGalleryFolder = (patientId, folderId) =>
  api.delete(`${patientPath(patientId)}/custom-folders/${folderId}`)
export const moveGalleryFiles = (patientId, uploadIds, folderId) =>
  api.patch(`${patientPath(patientId)}/files/folder`, { uploadIds, folderId: folderId || null })
export const getGalleryItem = (uploadId) =>
  payload(api.get(`${BASE}/item/${uploadId}`)).then((data) => data.item)
export const listClinicGallery = (params) =>
  payload(api.get(`${BASE}/clinic`, { params }))
    .then(({ files, pagination, filters }) => ({ files, pagination: paged(pagination), filters }))
export const listClinicTags = (params) => payload(api.get(`${BASE}/clinic/tags`, { params })).then((data) => data.tags)
export const deleteGalleryFile = (uploadId) => api.delete(`/v2/uploads/${uploadId}`)

export function galleryDateRange(from, to) {
  const params = {}
  if (from) params.from = new Date(`${from}T00:00:00`).toISOString()
  if (to) {
    const end = new Date(`${to}T00:00:00`)
    end.setDate(end.getDate() + 1)
    params.to = end.toISOString()
  }
  return params
}

export function uploadPatientPhoto(patientId, photo, folderId, onUploadProgress) {
  const body = new FormData()
  body.append('image', photo.file)
  body.append('patientId', patientId)
  body.append('category', 'imagens')
  body.append('description', photo.description || '')
  body.append('tags', JSON.stringify(photo.tags || []))
  if (folderId) body.append('galleryFolder', folderId)
  return api.post('/v2/uploads', body, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress,
  })
}

// Descrição e tags visíveis de uma foto (a API mantém as tags automáticas).
export const updateGalleryFileDetails = (patientId, uploadId, details) =>
  payload(api.patch(`${patientPath(patientId)}/files/${uploadId}`, details)).then((data) => data.file)

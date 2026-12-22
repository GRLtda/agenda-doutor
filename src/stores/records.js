import { defineStore } from 'pinia'
import { storageUploadError } from '@/api/storage'
import { ref } from 'vue'
import {
  createRecord as apiCreateRecord,
  getByAppointmentId as apiGetByAppointmentId,
  updateRecord as apiUpdateRecord,
  uploadImageAttachment as apiUploadImageAttachment,
  removeAttachment as apiRemoveAttachment,
  removeAttachmentsBulk as apiRemoveAttachmentsBulk,
  addProcedureToRecord as apiAddProcedureToRecord,
  removeProcedureFromRecord as apiRemoveProcedureFromRecord,
  refineRecord as apiRefineRecord,
  acceptRecordRefinement as apiAcceptRecordRefinement,
  rejectRecordRefinement as apiRejectRecordRefinement,
  attachGalleryFiles as apiAttachGalleryFiles,
  downloadAttachment as apiDownloadAttachment,
} from '@/api/records'
import { galleryError } from '@/api/gallery'

// No download a resposta é pedida como arquivo, então o erro também chega assim.
async function blobErrorMessage(err) {
  const data = err.response?.data
  if (!(data instanceof Blob)) return data?.message
  try { return JSON.parse(await data.text()).message } catch { return null }
}

export const useRecordsStore = defineStore('records', () => {
  const currentRecord = ref(null)
  const isLoading = ref(false)
  const error = ref(null)

  async function createRecord(recordData) {
    isLoading.value = true
    error.value = null
    try {
      const response = await apiCreateRecord(recordData)
      currentRecord.value = response.data
      return { success: true, data: response.data }
    } catch (err) {
      error.value = err.response?.data?.message || 'Erro ao criar o prontuário.'
      // cause: o erro original, para a tela classificar (offline, sessão, bloqueado...).
      return { success: false, error: error.value, cause: err }
    } finally {
      isLoading.value = false
    }
  }

  async function fetchRecordByAppointmentId(appointmentId) {
    isLoading.value = true
    error.value = null
    try {
      const response = await apiGetByAppointmentId(appointmentId)
      currentRecord.value = response.data
      return { success: true, data: response.data }
    } catch (err) {
      if (err.response?.status === 404) {
        currentRecord.value = null
        return { success: true, data: null }
      }
      error.value = err.response?.data?.message || 'Erro ao buscar o prontuário.'
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  async function updateRecord(recordId, recordData) {
    isLoading.value = true
    error.value = null
    try {
      const response = await apiUpdateRecord(recordId, recordData)
      currentRecord.value = response.data
      return { success: true, data: response.data }
    } catch (err) {
      error.value = err.response?.data?.message || 'Erro ao atualizar o prontuário.'
      // cause: o erro original, para a tela classificar (offline, sessão, bloqueado...).
      return { success: false, error: error.value, cause: err }
    } finally {
      isLoading.value = false
    }
  }

  // Refinamento por IA: a sugestão só vira prontuário depois de aceita.
  async function refineRecord(recordId) {
    try {
      const response = await apiRefineRecord(recordId)
      return { success: true, data: response.data }
    } catch (err) {
      return { success: false, error: err.response?.data?.message || 'Não foi possível refinar agora. Seu prontuário não foi alterado.' }
    }
  }

  async function acceptRefinement(recordId, refinementId) {
    try {
      const response = await apiAcceptRecordRefinement(recordId, refinementId)
      currentRecord.value = response.data
      return { success: true, data: response.data }
    } catch (err) {
      return { success: false, error: err.response?.data?.message || 'Não foi possível aplicar a melhoria. Seu prontuário continua como estava.' }
    }
  }

  async function rejectRefinement(recordId, refinementId) {
    try { await apiRejectRecordRefinement(recordId, refinementId) } catch { /* A sugestão expira sozinha. */ }
  }

  async function uploadAttachmentImage(recordId, file, draftData, options = {}) {
    let currentRecordId = recordId
    if (!currentRecordId) {
      const { success, data: newRecord, error: createError } = await createRecord({
        ...draftData,
        content: '<p>Rascunho inicial.</p>',
      })
      if (!success) {
        return { success: false, error: createError }
      }
      currentRecordId = newRecord._id
    }
    const formData = new FormData()
    formData.append('image', file)

    if (options.isMontage) {
      formData.append('isMontage', 'true')
    }

    if (options.wasCompressed) {
      formData.append('wasCompressed', 'true')
    }

    if (options.description) {
      formData.append('description', options.description)
    }

    if (options.tags && options.tags.length > 0) {
      formData.append('tags', JSON.stringify(options.tags))
    }
    if (options.galleryFolder) formData.append('galleryFolder', options.galleryFolder)

    try {
      const response = await apiUploadImageAttachment(currentRecordId, formData, { onUploadProgress: options.onUploadProgress })
      if (!currentRecord.value || currentRecord.value._id === currentRecordId) currentRecord.value = response.data.record
      return { success: true, data: response.data }
    } catch (err) {
      const errorMessage = storageUploadError(err) || galleryError(err)
      return { success: false, error: errorMessage }
    }
  }

  async function attachGalleryPhotos(recordId, uploadIds, draftData) {
    let id = recordId
    if (!id) {
      const result = await createRecord({ ...draftData, content: '<p>Rascunho inicial.</p>' })
      if (!result.success) return result
      id = result.data._id
    }
    try {
      const { data } = await apiAttachGalleryFiles(id, uploadIds)
      if (!currentRecord.value || currentRecord.value._id === id) currentRecord.value = data
      return { success: true, data }
    } catch (cause) { return { success: false, error: galleryError(cause) } }
  }

  // ✨ 2. Action corrigida para usar a função e os argumentos corretos
  async function deleteAttachment(uploadId) {
    if (!currentRecord.value?._id) {
      return { success: false, error: 'Prontuário atual não encontrado.' }
    }
    try {
      // Usa a função correta da API, passando o ID do prontuário e o ID do anexo
      await apiRemoveAttachment(currentRecord.value._id, uploadId)

      currentRecord.value.attachments = currentRecord.value.attachments.filter(
        (attachment) => attachment._id !== uploadId,
      )
      return { success: true }
    } catch (err) {
      const errorMessage = galleryError(err)
      return { success: false, error: errorMessage }
    }
  }

  // Add procedure to record
  async function addProcedureToRecord(procedureData) {
    isLoading.value = true
    error.value = null
    try {
      const response = await apiAddProcedureToRecord(procedureData)
      currentRecord.value = response.data
      return { success: true, data: response.data, replayed: response.status === 200 }
    } catch (err) {
      error.value = err.response?.data?.message || 'Erro ao adicionar procedimento.'
      return { success: false, error: error.value, cause: err }
    } finally {
      isLoading.value = false
    }
  }

  // Remove procedure from record
  async function removeProcedureFromRecord(recordId, procedureId) {
    isLoading.value = true
    error.value = null
    try {
      const response = await apiRemoveProcedureFromRecord(recordId, procedureId)
      // A resposta é o prontuário atualizado, com `stockReturn` (o que voltou ao estoque).
      const { stockReturn, ...record } = response.data || {}
      currentRecord.value = record
      return { success: true, stockReturn: stockReturn || { returned: 0, failed: 0 } }
    } catch (err) {
      // Já tinha sido removido (repetição): tira da lista local também.
      if (err.response?.data?.code === 'PROCEDURE_ENTRY_NOT_FOUND' && currentRecord.value?.procedures) {
        currentRecord.value = { ...currentRecord.value, procedures: currentRecord.value.procedures.filter((p) => p._id !== procedureId) }
      }
      error.value = err.response?.data?.message || 'Erro ao remover procedimento.'
      return { success: false, error: error.value, cause: err }
    } finally {
      isLoading.value = false
    }
  }

  // ✨ Bulk delete action (Optimistic UI)
  async function deleteAttachmentsBulk(uploadIds) {
    if (!currentRecord.value?._id) return { success: false, error: 'Prontuário não encontrado.' }
    if (!uploadIds || uploadIds.length === 0) return { success: true }

    // Backup para rollback
    const originalAttachments = [...currentRecord.value.attachments]

    // 1. Otimista: Remove da UI imediatamente
    currentRecord.value.attachments = currentRecord.value.attachments.filter(
      (attachment) => !uploadIds.includes(attachment._id)
    )

    try {
      await apiRemoveAttachmentsBulk(currentRecord.value._id, uploadIds)
      return { success: true }
    } catch (err) {
      // 2. Fallback: Restaura estado original em caso de erro
      currentRecord.value.attachments = originalAttachments
      const errorMessage = galleryError(err)
      return { success: false, error: errorMessage }
    }
  }

  // ✨ Download attachment via Proxy
  async function downloadAttachment(uploadId) {
    if (!currentRecord.value?._id) {
      return { success: false, error: 'Prontuário não encontrado.' }
    }

    try {
      const response = await apiDownloadAttachment(currentRecord.value._id, uploadId)

      let filename = `imagem-${uploadId}.jpg`
      const contentDisposition = response.headers['content-disposition']
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^"]+)"?/)
        if (match && match[1]) filename = match[1]
      } else {
        const attachment = currentRecord.value.attachments.find(a => a._id === uploadId)
        if (attachment?.metadata?.originalName) {
          filename = attachment.metadata.originalName
        }
      }

      return { success: true, blob: response.data, filename }
    } catch (err) {
      const errorMessage = (await blobErrorMessage(err)) || 'Não foi possível baixar o anexo. Tente de novo.'
      return { success: false, error: errorMessage }
    }
  }

  return {
    currentRecord,
    isLoading,
    error,
    createRecord,
    fetchRecordByAppointmentId,
    updateRecord,
    refineRecord,
    acceptRefinement,
    rejectRefinement,
    uploadAttachmentImage,
    attachGalleryPhotos,
    deleteAttachment,
    deleteAttachmentsBulk,
    addProcedureToRecord,
    removeProcedureFromRecord,
    downloadAttachment,
  }
})

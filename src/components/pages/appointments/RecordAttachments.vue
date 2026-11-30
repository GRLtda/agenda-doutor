<script setup>
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import AttachmentsEmptyIllustration from './AttachmentsEmptyIllustration.vue'
import StyledMultiSelect from '@/components/global/StyledMultiSelect.vue'
import { ref, reactive, computed, watch, onBeforeUnmount } from 'vue'
import { useRecordsStore } from '@/stores/records'
import { Images, ImageOff, UploadCloud, X, Calendar, Trash2, LayoutGrid, Loader2, Copy, AlertTriangle, FileText, Search, CheckSquare, Download, Check, Plus, ChevronDown, Columns2 } from 'lucide-vue-next'
import { useToast } from 'vue-toastification'
import MontageEditor from './MontageEditor.vue'
import PhotoViewerUpload from './PhotoViewerUpload.vue'
import GalleryFolderSelect from '@/components/pages/patients/GalleryFolderSelect.vue'
import GalleryDialog from '@/components/global/GalleryDialog.vue'
import PatientGalleryWorkspace from '@/views/pages/pacientes/components/PatientGalleryWorkspace.vue'
import { compressImage, MAX_IMAGE_BYTES as MAX_FILE_SIZE_BYTES, IMAGE_ACCEPT, isSupportedPhoto } from '@/utils/imageUpload'
import { getGalleryItem } from '@/api/gallery'
import { applyGalleryDelivery, galleryImageCandidates, recoverGalleryImage, revokeGalleryObjectUrl } from '@/utils/galleryImage'

const props = defineProps({
  record: {
    type: Object,
    default: null,
  },
  patientId: {
    type: String,
    required: true,
  },
  appointmentId: {
    type: String,
    required: true,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
})

const recordsStore = useRecordsStore()
const toast = useToast()
const fileInput = ref(null)
const isUploading = ref(false)
const selectedImage = ref(null)
const isImageLoading = ref(false)
const showMontageEditor = ref(false)
const isCompressing = ref(false)
const imageLoadErrors = reactive(new Set())
const thumbSrc = reactive({})
const thumbFailed = new Map()
const thumbBusy = new Set()
const fullSrc = ref('')
const fullFailed = new Set()
let fullAdvancing = false
const showPhotoViewer = ref(false)
const pendingFiles = ref([])
const dragDepth = ref(0)
const uploadValidationError = ref('')
const showGalleryPicker = ref(false)
const galleryFolder = ref('')
const isLinking = ref(false)
const failedUploads = ref([])
const canUpload = computed(() => !props.disabled && !isUploading.value && !isLinking.value && !showGalleryPicker.value && !showPhotoViewer.value && !showMontageEditor.value)
watch(() => props.patientId, () => { galleryFolder.value = ''; failedUploads.value = []; showGalleryPicker.value = false; showPhotoViewer.value = false; pendingFiles.value = [] })

async function attachExisting(uploadIds) {
  if (props.disabled || isLinking.value || !uploadIds.length) return
  isLinking.value = true
  try {
    const result = await recordsStore.attachGalleryPhotos(props.record?._id, uploadIds, { patientId: props.patientId, appointmentId: props.appointmentId })
    if (result.success) { showGalleryPicker.value = false; toast.success('Fotos anexadas ao atendimento.') }
    else toast.error(result.error)
  } catch (error) { toast.error(error.message || 'Não foi possível anexar as fotos.') }
  finally { isLinking.value = false }
}

// Filtering & Selection State
const searchQuery = ref('')
const isSelectionMode = ref(false)
const selectedAttachmentIds = ref(new Set())
const showFilterMenu = ref(false) // Toggle para filtros avançados se necessário

// Computed: Tags disponíveis em todas as fotos atuais
const availableTags = computed(() => {
  const tags = new Set()
  const attachments = props.record?.attachments || []
  attachments.forEach(att => {
    if (att.metadata?.tags) {
      att.metadata.tags.forEach(t => tags.add(t))
    }
  })
  return Array.from(tags).sort()
})

// Computed: Fotos filtradas
const filterTags = ref([]) // ✨ Filtro de tags (Array para v-model)
// toggleTagFilter removida (usando v-model)

// Origem: foto enviada neste atendimento ou vinda da galeria do paciente.
const originFilter = ref('all') // 'all' | 'current' | 'gallery'
function isFromThisAppointment(attachment) {
  return String(attachment?.appointment?._id || attachment?.appointment || '') === String(props.appointmentId)
}
const originCounts = computed(() => {
  const attachments = props.record?.attachments || []
  const current = attachments.filter(isFromThisAppointment).length
  return { all: attachments.length, current, gallery: attachments.length - current }
})
const originOptions = computed(() => [
  { value: 'all', label: 'Todas', count: originCounts.value.all },
  { value: 'current', label: 'Deste atendimento', count: originCounts.value.current },
  { value: 'gallery', label: 'Da galeria', count: originCounts.value.gallery },
])

const filteredAttachments = computed(() => {
  let attachments = props.record?.attachments || []
  if (originFilter.value === 'current') attachments = attachments.filter(isFromThisAppointment)
  else if (originFilter.value === 'gallery') attachments = attachments.filter(att => !isFromThisAppointment(att))
  const query = searchQuery.value.trim().toLowerCase()
  const activeTags = filterTags.value

  // 1. Filtro por Texto (Tag ou Descrição)
  if (query) {
    attachments = attachments.filter(att => {
      const description = att.metadata?.description?.toLowerCase() || ''
      const tags = att.metadata?.tags?.map(t => t.toLowerCase()) || []
      return description.includes(query) || tags.some(t => t.includes(query))
    })
  }

  // 2. Filtro por Tags Selecionadas
  if (activeTags.length > 0) {
    attachments = attachments.filter(att => {
       const attTags = att.metadata?.tags || []
       return attTags.some(t => activeTags.includes(t))
    })
  }

  return attachments
})

// Grade agrupada por dia (mais recente primeiro).
const groupedAttachments = computed(() => {
  const groups = new Map()
  const todayKey = new Date().toDateString()
  const sorted = [...filteredAttachments.value].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
  for (const attachment of sorted) {
    const date = attachment.createdAt ? new Date(attachment.createdAt) : null
    const key = date ? date.toDateString() : 'sem-data'
    if (!groups.has(key)) {
      const label = date ? formatDate(attachment.createdAt) : 'Sem data'
      groups.set(key, { key, title: key === todayKey ? `Hoje · ${label}` : label, items: [] })
    }
    groups.get(key).items.push(attachment)
  }
  return Array.from(groups.values()).map(group => {
    const current = group.items.filter(isFromThisAppointment).length
    const origin = current === group.items.length ? 'Deste atendimento' : current === 0 ? 'Da galeria do paciente' : 'Deste atendimento e da galeria'
    return { ...group, meta: `${origin} · ${group.items.length} foto${group.items.length > 1 ? 's' : ''}` }
  })
})

// Menu "Adicionar foto": enviar do computador, escolher da galeria ou criar montagem.
const isAddMenuOpen = ref(false)
const addMenuRef = ref(null)
const addButtonLabel = computed(() => {
  if (isCompressing.value) return 'Comprimindo…'
  if (isUploading.value || isLinking.value) return 'Enviando…'
  if (hasReachedLimit.value) return 'Limite atingido'
  return 'Adicionar foto'
})
function handleAddMenuOutside(event) {
  if (addMenuRef.value && !addMenuRef.value.contains(event.target)) closeAddMenu()
}
function handleAddMenuKey(event) {
  if (event.key === 'Escape') closeAddMenu()
}
function openAddMenu() {
  if (!canUpload.value || hasReachedLimit.value) return
  isAddMenuOpen.value = true
  document.addEventListener('pointerdown', handleAddMenuOutside)
  document.addEventListener('keydown', handleAddMenuKey)
}
function closeAddMenu() {
  isAddMenuOpen.value = false
  document.removeEventListener('pointerdown', handleAddMenuOutside)
  document.removeEventListener('keydown', handleAddMenuKey)
}
function toggleAddMenu() {
  if (isAddMenuOpen.value) closeAddMenu()
  else openAddMenu()
}
function runAddAction(action) {
  closeAddMenu()
  if (action === 'upload') triggerFileUpload()
  else if (action === 'gallery') showGalleryPicker.value = true
  else if (action === 'montage') showMontageEditor.value = true
}
onBeforeUnmount(closeAddMenu)

// Comparar: duas fotos selecionadas lado a lado (antes à esquerda).
const showCompare = ref(false)
const compareItems = computed(() => {
  const attachments = (props.record?.attachments || []).filter(a => selectedAttachmentIds.value.has(a._id))
  return attachments.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0)).slice(0, 2)
})
function openCompare() {
  if (selectedAttachmentIds.value.size === 2) showCompare.value = true
}

function toggleSelectionMode() {
  isSelectionMode.value = !isSelectionMode.value
  selectedAttachmentIds.value = new Set() // Limpa seleção ao sair/entrar
}

function toggleSelection(id) {
  if (selectedAttachmentIds.value.has(id)) {
    selectedAttachmentIds.value.delete(id)
  } else {
    selectedAttachmentIds.value.add(id)
  }
}

function selectAll() {
  const ids = filteredAttachments.value.map(a => a._id)
  selectedAttachmentIds.value = new Set(ids)
}

function deselectAll() {
  selectedAttachmentIds.value = new Set()
}

// Bulk Actions
async function handleBulkDelete() {
  if (props.disabled) return
  const count = selectedAttachmentIds.value.size
  if (count === 0) return

  if (!window.confirm(`Desvincular ${count} foto(s) deste atendimento? Elas continuarão disponíveis na galeria do paciente.`)) {
    return
  }

  isUploading.value = true // Reusa loading state
  let successCount = 0
  let errorCount = 0
  

  
  // Bulk Delete Otimizado
  const ids = Array.from(selectedAttachmentIds.value)
  const { success, error } = await recordsStore.deleteAttachmentsBulk(ids)

  if (success) {
    toast.success(`${count} foto(s) desvinculada(s).`)
  } else {
    toast.error(error || `Falha ao desvincular foto(s).`)
  }

  isUploading.value = false
  selectedAttachmentIds.value = new Set()
  isSelectionMode.value = false
}

async function handleBulkDownload() {
  const ids = Array.from(selectedAttachmentIds.value)
  const attachments = (props.record?.attachments || []).filter(a => ids.includes(a._id))
  
  if (attachments.length === 0) return

  const toastId = toast.info('Iniciando download...', { timeout: false })

  try {
    // Processa sequencialmente
    for (const att of attachments) {
      try {
        const { success, blob, filename, error } = await recordsStore.downloadAttachment(att._id)
        
        if (!success) throw new Error(error)
        
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.style.display = 'none'
        a.href = url
        a.download = filename
        
        document.body.appendChild(a)
        a.click()
        
        window.URL.revokeObjectURL(url)
        document.body.removeChild(a)
        
        // Delay para evitar bloqueio
        await new Promise(r => setTimeout(r, 500))
      } catch (err) {
        console.error(`Erro ao baixar ${att._id}:`, err)
        toast.error(`Erro ao baixar imagem: ${err.message}`)
      }
    }
    toast.success('Downloads concluídos!')
  } finally {
    toast.dismiss(toastId)
  }
}

function handleBulkMontage() {
  if (props.disabled || isUploading.value) return
  if (selectedAttachmentIds.value.size > 4) {
    toast.warning('Selecione no máximo 4 fotos para a montagem.')
    return
  }
  showMontageEditor.value = true
}

const selectedImagesForMontage = computed(() => {
  if (!isSelectionMode.value || selectedAttachmentIds.value.size === 0) return []
  
  // Mapeia IDs para objetos { src: url }
  const attachments = props.record?.attachments || []
  return attachments
    .filter(a => selectedAttachmentIds.value.has(a._id))
    .map(a => ({ src: getOriginalImageUrl(a) }))
})

const MAX_ATTACHMENTS = 40
const hasReachedLimit = computed(() => (props.record?.attachments?.length || 0) >= MAX_ATTACHMENTS)

function getOriginalImageUrl(attachment) {
  return galleryImageCandidates(attachment, 'full')[0] || ''
}

function getThumbnailImageUrl(attachment) {
  return thumbSrc[attachment?._id] || galleryImageCandidates(attachment, 'thumb')[0] || ''
}

async function handleThumbnailError(event, attachment) {
  const current = getThumbnailImageUrl(attachment)
  const attribute = event?.target?.getAttribute?.('src')
  if (!attachment?._id || thumbBusy.has(attachment._id) || (attribute && attribute !== current)) return
  const failed = thumbFailed.get(attachment._id) || new Set()
  thumbFailed.set(attachment._id, failed)
  if (current) failed.add(current)
  thumbBusy.add(attachment._id)
  try {
    const result = await recoverGalleryImage({
      file: attachment,
      failed,
      prefer: 'thumb',
      refresh: () => getGalleryItem(attachment._id),
    })
    if (result?.file) applyGalleryDelivery(attachment, result.file, attachment.createdAt)
    if (result?.url) {
      revokeGalleryObjectUrl(thumbSrc[attachment._id])
      thumbSrc[attachment._id] = result.url
      imageLoadErrors.delete(attachment._id)
      return
    }
    handleImageError(attachment._id)
  } finally {
    thumbBusy.delete(attachment._id)
  }
}

function handleImageError(attachmentId) {
  imageLoadErrors.add(attachmentId)
}

function copyDebugInfo(attachment) {
  const metadata = attachment.metadata || {}
  const tags = metadata.tags?.join(', ') || '—'
  
  const debugInfo = `=== Debug Info - Anexo ===
ID: ${attachment._id}
S3 Key: ${attachment.s3Key || '—'}
Tipo: ${attachment.fileType || '—'}

Metadata:
  - Nome Original: ${metadata.originalName || '—'}
  - Mime Type: ${metadata.mimeType || '—'}
  - Tamanho: ${metadata.sizeBytes ? (metadata.sizeBytes / 1024 / 1024).toFixed(2) + ' MB' : '—'}
  - Categoria: ${metadata.category || '—'}
  - Tags: ${tags}
  - Descrição: ${metadata.description || '—'}

Criado em: ${attachment.createdAt ? new Date(attachment.createdAt).toLocaleString('pt-BR') : '—'}
URL Expira em: ${attachment.expiresIn ? attachment.expiresIn + 's' : '—'}
==============================`

  if (navigator.clipboard) {
    navigator.clipboard.writeText(debugInfo).then(() => {
      toast.info('Informações copiadas para a área de transferência!')
    })
  } else {
    const textArea = document.createElement('textarea')
    textArea.value = debugInfo
    textArea.style.position = 'fixed'
    textArea.style.left = '-9999px'
    document.body.appendChild(textArea)
    textArea.focus()
    textArea.select()
    try {
      document.execCommand('copy')
      toast.info('Informações copiadas para a área de transferência!')
    } catch (err) {
      console.error('[RecordAttachments] Erro ao copiar debug info:', err)
      toast.error('Não foi possível copiar as informações.')
    }
    document.body.removeChild(textArea)
  }
}

const MAX_FILE_SIZE_MB = 10
function openImageViewer(attachment) {
  revokeGalleryObjectUrl(fullSrc.value)
  fullFailed.clear()
  fullSrc.value = galleryImageCandidates(attachment, 'full')[0] || ''
  isImageLoading.value = Boolean(fullSrc.value)
  selectedImage.value = attachment
}

function closeImageViewer() {
  revokeGalleryObjectUrl(fullSrc.value)
  fullSrc.value = ''
  fullFailed.clear()
  selectedImage.value = null
  isImageLoading.value = false
}

async function onFullImageError(event) {
  const current = fullSrc.value
  const attribute = event?.target?.getAttribute?.('src')
  if (!selectedImage.value || fullAdvancing || !current || (attribute && attribute !== current)) return
  fullFailed.add(current)
  const image = selectedImage.value
  fullAdvancing = true
  try {
    const result = await recoverGalleryImage({
      file: image,
      failed: fullFailed,
      prefer: 'full',
      relabel: true,
      refresh: () => getGalleryItem(image._id),
    })
    if (selectedImage.value !== image) {
      revokeGalleryObjectUrl(result?.url)
      return
    }
    if (result?.file) applyGalleryDelivery(image, result.file, image.createdAt)
    if (result?.url) {
      revokeGalleryObjectUrl(fullSrc.value)
      fullSrc.value = result.url
      isImageLoading.value = true
      return
    }
    isImageLoading.value = false
  } finally {
    fullAdvancing = false
  }
}
function formatDate(dateString) {
  return new Date(dateString).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}
function triggerFileUpload() {
  if (!canUpload.value || hasReachedLimit.value) return
  uploadValidationError.value = ''
  fileInput.value.click()
}
function validateFiles(files) {
  uploadValidationError.value = ''
  if (files.some(file => !isSupportedPhoto(file))) {
    uploadValidationError.value = 'Selecione apenas arquivos de imagem PNG, JPG ou WEBP.'
    return false
  }
  if ((props.record?.attachments?.length || 0) + files.length > MAX_ATTACHMENTS) {
    uploadValidationError.value = `Este atendimento permite no máximo ${MAX_ATTACHMENTS} imagens. Reduza a quantidade de arquivos.`
    return false
  }
  return files.length > 0
}
function handleDragEnter(event) {
  if (canUpload.value && !hasReachedLimit.value && Array.from(event.dataTransfer?.types || []).includes('Files')) {
    dragDepth.value++
  }
}
function handleDragLeave() {
  dragDepth.value = Math.max(0, dragDepth.value - 1)
}
function handleDragOver(event) {
  if (event.dataTransfer) event.dataTransfer.dropEffect = canUpload.value && !hasReachedLimit.value ? 'copy' : 'none'
}
async function handleDrop(event) {
  dragDepth.value = 0
  if (!canUpload.value) return
  const files = Array.from(event.dataTransfer?.files || [])
  if (!validateFiles(files)) return
  await handlePhotoViewerUpload(files.map(file => ({ file, description: '', tags: [] })))
}
async function handleFileUpload(event) {
  if (!canUpload.value) return
  const files = Array.from(event.target.files)
  event.target.value = ''
  if (!validateFiles(files)) return

  // Abre o PhotoViewer para preparar as fotos antes do upload
  pendingFiles.value = files
  showPhotoViewer.value = true
  
}

// Processa o upload das fotos vindas do PhotoViewer
async function handlePhotoViewerUpload(photosWithMetadata) {
  if (props.disabled || isUploading.value) return
  showPhotoViewer.value = false
  pendingFiles.value = []
  
  if (!photosWithMetadata?.length || !validateFiles(photosWithMetadata.map(photo => photo.file))) return

  isUploading.value = true

  let successCount = 0
  let errorCount = 0
  let compressedCount = 0
  let lastError = ''
  let recordId = props.record?._id
  const notification = toast.upload({ title: 'Subindo arquivo', progress: 0 })
  const destinationFolder = galleryFolder.value
  const patientId = props.patientId
  const appointmentId = props.appointmentId
  const failures = []

  try {
    // Upload sequential to avoid overwhelming the server/browser
    for (const [index, photoData] of photosWithMetadata.entries()) {
      let { file, description, tags, isMontage = false } = photoData
      let wasCompressed = false
      const label = photosWithMetadata.length > 1 ? `${index + 1} de ${photosWithMetadata.length}` : 'Aguarde enquanto enviamos seu arquivo.'
      notification.update({ title: 'Subindo arquivo', fileName: file.name, description: label, progress: index / photosWithMetadata.length * 100 })
    
      // Comprimir imagens maiores que 10MB
      if (file.size > MAX_FILE_SIZE_BYTES) {
        try {
          isCompressing.value = true
          notification.update({ description: 'Comprimindo imagem…', progress: null })
          const originalSize = (file.size / (1024 * 1024)).toFixed(2)
          file = await compressImage(file)
          const newSize = (file.size / (1024 * 1024)).toFixed(2)
          console.log(`[RecordAttachments] Imagem comprimida de ${originalSize}MB para ${newSize}MB`)
          compressedCount++
          wasCompressed = true
        } catch (err) {
          console.error('[RecordAttachments] Erro ao comprimir imagem:', err)
          lastError = `Falha ao comprimir imagem: ${file.name}`
          errorCount++
          failures.push(photoData)
          continue
        } finally {
          isCompressing.value = false
        }
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        lastError = `A imagem ${file.name} continua maior que ${MAX_FILE_SIZE_MB} MB após a compressão.`
        errorCount++
        failures.push(photoData)
        continue
      }
      notification.update({ description: label, progress: index / photosWithMetadata.length * 100 })
      const { success, error: uploadError, data } = await recordsStore.uploadAttachmentImage(
        recordId,
        file,
        { patientId, appointmentId },
        {
          wasCompressed, description, tags, isMontage,
          galleryFolder: destinationFolder,
          onUploadProgress: (event) => {
            const fraction = event.total > 0 ? event.loaded / event.total : event.progress
            notification.update({
              progress: Number.isFinite(fraction) ? Math.min(99, (index + fraction) / photosWithMetadata.length * 100) : null,
              description: fraction >= 1 ? 'Salvando arquivo…' : label,
            })
          },
        },
      )

      if (success) {
        successCount++
        recordId = data?.record?._id || recordId
      } else {
        errorCount++
        failures.push(photoData)
        lastError = uploadError || 'Erro no upload do anexo.'
      }
    }

    if (errorCount > 0) {
      notification.error('Falha no envio', `${successCount} enviada(s), ${errorCount} com falha. ${lastError}`)
    } else if (successCount > 0) {
      const compressedMsg = compressedCount > 0 ? ` (${compressedCount} comprimida(s))` : ''
      notification.success(successCount === 1 ? 'Imagem anexada' : 'Imagens anexadas', `${successCount === 1 ? 'Arquivo enviado' : `${successCount} arquivos enviados`} com sucesso.${compressedMsg}`)
    }
  } catch (error) {
    notification.error('Falha ao enviar imagem', error?.message || 'Tente novamente.')
  } finally {
    if (patientId === props.patientId && appointmentId === props.appointmentId) failedUploads.value = failures
    isUploading.value = false
    isCompressing.value = false
  }
}

function handlePhotoViewerClose() {
  showPhotoViewer.value = false
  pendingFiles.value = []
}

async function handleDeleteAttachment(uploadId) {
  if (props.disabled) return
  if (!window.confirm('Desvincular esta imagem do atendimento? Ela continuará disponível na galeria do paciente.')) {
    return
  }

  const { success, error } = await recordsStore.deleteAttachment(uploadId)

  if (success) {
    toast.success('Imagem desvinculada. Ela continua na galeria do paciente.')
  } else {
    toast.error(error || 'Não foi possível desvincular a imagem.')
  }
}

async function handleMontageComplete(file) {
  showMontageEditor.value = false
  await handlePhotoViewerUpload([{ file, isMontage: true, description: '', tags: [] }])
}
</script>

<template>
  <div
    class="attachments-container"
    :class="{ 'is-dragging': dragDepth > 0 && canUpload && !hasReachedLimit }"
    @dragenter.prevent="handleDragEnter"
    @dragover.prevent="handleDragOver"
    @dragleave.prevent="handleDragLeave"
    @drop.prevent.stop="handleDrop"
  >
    <div v-if="dragDepth > 0 && canUpload && !hasReachedLimit" class="attachments-drop-overlay" role="status">
      <UploadCloud :size="32" aria-hidden="true" />
      <span>Solte as imagens para enviar</span>
    </div>
    <div class="photos-header">
      <div class="photos-heading">
        <h2>Fotos e anexos</h2>
        <p>
          {{ originCounts.current }} deste atendimento · {{ originCounts.gallery }} da galeria do paciente · até {{ MAX_ATTACHMENTS }} por atendimento.
          <span v-if="!disabled"> Arraste imagens para qualquer parte desta área.</span>
        </p>
      </div>
      <div v-if="!disabled" ref="addMenuRef" class="add-menu">
        <button
          type="button"
          class="add-menu-trigger"
          aria-haspopup="menu"
          :aria-expanded="isAddMenuOpen"
          :disabled="!canUpload || hasReachedLimit"
          :title="hasReachedLimit ? `Este atendimento já tem ${MAX_ATTACHMENTS} fotos. Desvincule alguma para adicionar outra.` : undefined"
          @click="toggleAddMenu"
        >
          <Loader2 v-if="isUploading || isCompressing || isLinking" :size="16" class="spin" aria-hidden="true" />
          <AlertTriangle v-else-if="hasReachedLimit" :size="16" aria-hidden="true" />
          <Plus v-else :size="16" aria-hidden="true" />
          {{ addButtonLabel }}
          <ChevronDown :size="15" class="add-menu-chevron" :class="{ 'is-open': isAddMenuOpen }" aria-hidden="true" />
        </button>
        <Transition name="add-menu">
          <div v-if="isAddMenuOpen" class="add-menu-panel" role="menu">
            <button type="button" role="menuitem" class="add-menu-item" @click="runAddAction('upload')">
              <span class="add-menu-icon is-primary"><UploadCloud :size="16" /></span>
              <span class="add-menu-text"><strong>Enviar do computador</strong><small>Escolha arquivos e adicione descrição e tags</small></span>
            </button>
            <button type="button" role="menuitem" class="add-menu-item" @click="runAddAction('gallery')">
              <span class="add-menu-icon"><Images :size="16" /></span>
              <span class="add-menu-text"><strong>Escolher da galeria</strong><small>Usar fotos que o paciente já tem</small></span>
            </button>
            <button type="button" role="menuitem" class="add-menu-item" @click="runAddAction('montage')">
              <span class="add-menu-icon"><LayoutGrid :size="16" /></span>
              <span class="add-menu-text"><strong>Criar montagem</strong><small>Junte de 2 a 4 fotos em uma imagem</small></span>
            </button>
          </div>
        </Transition>
      </div>
    </div>
    <p v-if="uploadValidationError" class="upload-validation-error" role="alert">{{ uploadValidationError }}</p>
    <div v-if="!disabled" class="attachment-folder-field"><GalleryFolderSelect v-model="galleryFolder" :patient-id="patientId" :disabled="!canUpload" label="Pasta para novas fotos" /></div>
    <div v-if="failedUploads.length" class="upload-failed-banner" role="alert">
      <AlertTriangle :size="18" aria-hidden="true" />
      <div><strong>{{ failedUploads.length }} foto(s) não foram enviadas</strong><span>A conexão falhou durante o envio. As outras fotos ficaram salvas; as que falharam continuam prontas para reenviar.</span></div>
      <button type="button" :disabled="!canUpload" @click="handlePhotoViewerUpload(failedUploads)">Reenviar</button>
    </div>
    <!-- Toolbar de Filtro e Seleção -->
    <div class="gallery-toolbar" v-if="record?.attachments?.length > 0 || searchQuery">
      <div class="toolbar-main-row">
        <div class="origin-tabs" role="tablist" aria-label="Origem das fotos">
          <button
            v-for="option in originOptions"
            :key="option.value"
            type="button"
            role="tab"
            :aria-selected="originFilter === option.value"
            :class="{ 'is-active': originFilter === option.value }"
            @click="originFilter = option.value"
          >{{ option.label }} · {{ option.count }}</button>
        </div>
        <div class="search-box">
          <Search :size="16" class="search-icon" />
          <input 
            v-model="searchQuery" 
            type="text" 
            placeholder="Buscar por tag ou descrição..." 
            class="search-input"
          />
          <button v-if="searchQuery" @click="searchQuery = ''" class="clear-search">
              <X :size="14" />
          </button>
        </div>

        <!-- Dropdown de Tags (Ao lado da busca) -->
        <StyledMultiSelect
          v-if="availableTags.length > 0"
          v-model="filterTags"
          class="tag-filter"
          :options="availableTags.map((tag) => ({ value: tag, label: tag }))"
          placeholder="Filtrar tags"
        />
        
        <div class="toolbar-actions">
          <button 
            class="toolbar-btn" 
            :class="{ active: isSelectionMode }"
            @click="toggleSelectionMode"
            title="Selecionar fotos"
          >
            <CheckSquare :size="18" />
            <span class="btn-label-desktop">{{ isSelectionMode ? 'Cancelar Seleção' : 'Selecionar' }}</span>
          </button>
        </div>
      </div>
      <!-- Removed header-tags-row -->
    </div>

    <!-- Bulk Actions Bar (Flutuante) -->
    <Transition name="slide-up">
      <div v-if="isSelectionMode && selectedAttachmentIds.size > 0" class="bulk-actions-bar">
        <div class="bulk-info">
          <span class="count-badge">{{ selectedAttachmentIds.size }}</span>
          <span class="bulk-text">selecionada(s)</span>
        </div>
        
        <div class="bulk-buttons">
          <button @click="handleBulkDownload" class="bulk-btn" title="Baixar selecionadas">
            <Download :size="18" />
          </button>
          <button
            @click="openCompare"
            class="bulk-btn"
            title="Comparar lado a lado (selecione 2)"
            :disabled="selectedAttachmentIds.size !== 2"
          >
            <Columns2 :size="18" />
          </button>
          <button 
            v-if="!disabled"
            @click="handleBulkMontage" 
            class="bulk-btn" 
            title="Criar Montagem (Máx 4)" 
            :disabled="selectedAttachmentIds.size < 2 || selectedAttachmentIds.size > 4"
          >
            <LayoutGrid :size="18" />
          </button>
          <div v-if="!disabled" class="bulk-divider"></div>
          <button v-if="!disabled" @click="handleBulkDelete" class="bulk-btn delete" title="Desvincular selecionadas">
            <Trash2 :size="18" />
          </button>
        </div>
      </div>
    </Transition>

    <div v-if="record?.attachments?.length" class="attachment-groups">
      <section v-for="group in groupedAttachments" :key="group.key" class="attachment-group">
        <div class="attachment-group-head"><strong>{{ group.title }}</strong><span>{{ group.meta }}</span></div>
        <div class="attachments-grid">
      <div
        v-for="attachment in group.items"
        :key="attachment._id"
        class="image-card"
        :class="{ 'selection-mode': isSelectionMode, 'selected': selectedAttachmentIds.has(attachment._id) }"
        @click="isSelectionMode ? toggleSelection(attachment._id) : (!imageLoadErrors.has(attachment._id) && openImageViewer(attachment))"
      >
        <!-- Selection Overlay -->
        <div v-if="isSelectionMode" class="selection-overlay">
             <div class="checkbox-circle" :class="{ checked: selectedAttachmentIds.has(attachment._id) }">
                <Check v-if="selectedAttachmentIds.has(attachment._id)" :size="14" stroke-width="3" />
             </div>
        </div>

        <!-- Placeholder de erro quando a imagem falha -->
        <div v-if="imageLoadErrors.has(attachment._id)" class="error-placeholder">
          <ImageOff :size="28" class="error-icon" />
          <span class="error-text">Erro ao carregar</span>
          <button 
            class="debug-copy-btn" 
            @click.stop="copyDebugInfo(attachment)"
            title="Copiar informações de debug"
          >
            <Copy :size="12" />
          </button>
        </div>
        <!-- Thumbnail com resolução reduzida via CSS -->
        <img
          v-else
          :src="getThumbnailImageUrl(attachment)"
          alt="Anexo"
          class="thumbnail-image"
          loading="lazy"
          decoding="async"
          @error="handleThumbnailError($event, attachment)"
        />
        <div class="image-overlay">
          <div 
            class="image-date-chip" 
            :title="formatDate(attachment.createdAt)"
          >
            <!-- Sempre mostra a data -->
            <div class="chip-date">
                <Calendar :size="10" />
                <span>{{ formatDate(attachment.createdAt) }}</span>
            </div>
            <span class="attachment-origin">{{ String(attachment.appointment?._id || attachment.appointment || '') === appointmentId ? 'Deste atendimento' : 'Da galeria do paciente' }}</span>
          </div>
          <button
            v-if="!disabled"
            class="delete-button"
            @click.stop="handleDeleteAttachment(attachment._id)"
            title="Desvincular imagem do atendimento"
          >
            <Trash2 :size="16" />
          </button>
        </div>
      </div>
        </div>
      </section>
      <p v-if="!groupedAttachments.length" class="attachment-filter-empty">Nenhuma foto encontrada com esses filtros.</p>
    </div>

    <AppEmptyState
      v-if="!record?.attachments?.length && !isUploading && !isCompressing"
      class="attachments-empty-state"
      title="Nenhuma imagem neste atendimento"
      :text="disabled
        ? 'Este atendimento ainda não possui fotos ou montagens anexadas.'
        : 'Adicione fotos para registrar a evolução do paciente ou crie uma montagem.'"
    >
      <template #illustration>
        <AttachmentsEmptyIllustration />
      </template>
    </AppEmptyState>

    <input
      type="file"
      ref="fileInput"
      @change="handleFileUpload"
      :accept="IMAGE_ACCEPT"
      multiple
      hidden
      :disabled="!canUpload || hasReachedLimit"
    />

    <!-- Editor de Montagem -->
    <MontageEditor
      :visible="showMontageEditor"
      :initial-images="selectedImagesForMontage"
      @close="showMontageEditor = false"
      @save="handleMontageComplete"
    />

    <!-- Photo Viewer para Upload -->
    <PhotoViewerUpload
      :visible="showPhotoViewer"
      :files="pendingFiles"
      :existing-count="record?.attachments?.length || 0"
      :max-attachments="MAX_ATTACHMENTS"
      @close="handlePhotoViewerClose"
      @upload="handlePhotoViewerUpload"
    ><template #destination><div class="attachment-upload-destination"><GalleryFolderSelect v-model="galleryFolder" :patient-id="patientId" dark /></div></template></PhotoViewerUpload>

    <GalleryDialog :open="showGalleryPicker" title="Escolher fotos da galeria" wide :busy="isLinking" @close="showGalleryPicker = false"><PatientGalleryWorkspace v-if="showGalleryPicker" :patient-id="patientId" picker :max-selection="MAX_ATTACHMENTS - (record?.attachments?.length || 0)" :excluded-ids="(record?.attachments || []).map(file => file._id)" :submitting="isLinking" @choose="attachExisting" @cancel="showGalleryPicker = false" /></GalleryDialog>

    <Transition name="fade">
      <div v-if="showCompare && compareItems.length === 2" class="compare-overlay" role="dialog" aria-modal="true" aria-label="Comparar fotos" @click.self="showCompare = false">
        <div class="compare-panel">
          <header class="compare-header">
            <h3>Comparar fotos</h3>
            <button type="button" class="compare-close" aria-label="Fechar comparação" @click="showCompare = false"><X :size="20" /></button>
          </header>
          <div class="compare-grid">
            <figure v-for="(item, index) in compareItems" :key="item._id" class="compare-item" :class="{ 'is-after': index === 1 }">
              <img :src="getOriginalImageUrl(item)" :alt="index === 0 ? 'Antes' : 'Depois'" decoding="async" />
              <figcaption>{{ index === 0 ? 'Antes' : 'Depois' }} · {{ item.createdAt ? formatDate(item.createdAt) : 'sem data' }}<span v-if="item.metadata?.tags?.length"> · {{ item.metadata.tags.join(', ') }}</span></figcaption>
            </figure>
          </div>
        </div>
      </div>
    </Transition>

    <Transition name="fade">
      <div v-if="selectedImage" class="image-viewer-overlay" @click.self="closeImageViewer">
        <div class="viewer-layout">
          <!-- Sidebar Metadata -->
          <div class="viewer-sidebar" v-if="!isImageLoading && selectedImage" @click.stop>
            <div class="sidebar-header">
              <h3 class="sidebar-title">Detalhes da Imagem</h3>
            </div>
            
            <div class="sidebar-content">
              <!-- Info Básica -->
              <div class="metadata-group">
                <label class="meta-label">Data de Criação</label>
                <div class="meta-value date-value">
                  <Calendar :size="14" />
                  <span>{{ formatDate(selectedImage.createdAt) }}</span>
                </div>
              </div>

              <!-- Descrição -->
              <div class="metadata-group">
                <label class="meta-label">Descrição</label>
                <div class="meta-value description-value">
                  <template v-if="selectedImage.metadata?.description">
                    <FileText :size="14" class="meta-icon" />
                    <p>{{ selectedImage.metadata.description }}</p>
                  </template>
                  <span v-else class="empty-value">Sem descrição</span>
                </div>
              </div>
              
              <!-- Tags -->
              <div class="metadata-group">
                <label class="meta-label">Tags</label>
                <div v-if="selectedImage.metadata?.tags?.length" class="tags-list">
                  <span 
                    v-for="tag in selectedImage.metadata.tags" 
                    :key="tag"
                    class="meta-tag"
                  >
                    {{ tag }}
                  </span>
                </div>
                <span v-else class="empty-value">Sem tags</span>
              </div>
            </div>
          </div>

          <!-- Main Image Area -->
          <div class="viewer-main" @click.self="closeImageViewer">
            <button @click="closeImageViewer" class="close-button">
              <X :size="32" />
            </button>

            <!-- Loading spinner -->
            <div v-if="isImageLoading" class="image-loading">
              <Loader2 :size="48" class="spinner" />
              <span>Carregando imagem...</span>
            </div>
            
            <img 
              :src="fullSrc || getOriginalImageUrl(selectedImage)" 
              alt="Visualização em tela cheia" 
              class="fullscreen-image"
              @load="isImageLoading = false"
              @error="onFullImageError"
            />
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.attachment-folder-field { width: min(380px, 100%); margin-bottom: 16px; }

/* Cabeçalho com "Adicionar foto" (menu) na mesma linha do título */
.photos-header { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
.photos-heading h2 { margin: 0; font-size: 20px; font-weight: 600; color: #0f172a; }
.photos-heading p { margin: 4px 0 0; color: #64748b; font-size: 13px; line-height: 1.5; }
.add-menu { position: relative; flex-shrink: 0; }
.add-menu-trigger {
  height: 40px; padding: 0 14px 0 16px; border: none; border-radius: 8px;
  background: linear-gradient(180deg, #5b8bf7 0%, #0057ff 100%); color: #fff; font-weight: 600; font-size: 14px; font-family: inherit;
  display: flex; align-items: center; gap: 8px; cursor: pointer; box-shadow: 0 1px 2px rgb(16 24 40 / 0.05);
  transition: filter 150ms ease, transform 150ms ease;
}
.add-menu-trigger:hover:not(:disabled) { filter: brightness(1.05); }
.add-menu-trigger:active:not(:disabled) { transform: scale(0.98); }
.add-menu-trigger:disabled { opacity: 0.6; cursor: not-allowed; }
.add-menu-trigger:focus-visible, .add-menu-item:focus-visible, .origin-tabs button:focus-visible { outline: 2px solid #0057ff; outline-offset: 2px; }
.add-menu-chevron { transition: transform 200ms cubic-bezier(0.16, 1, 0.3, 1); }
.add-menu-chevron.is-open { transform: rotate(180deg); }
.add-menu-panel {
  position: absolute; right: 0; top: calc(100% + 6px); z-index: 30; width: 300px; padding: 6px;
  background: #fff; border: 1px solid #e6eaf0; border-radius: 12px; transform-origin: top right;
  box-shadow: 0 20px 24px -4px rgb(16 24 40 / 0.1), 0 8px 8px -4px rgb(16 24 40 / 0.04);
}
.add-menu-item {
  display: flex; align-items: flex-start; gap: 12px; width: 100%; padding: 10px 12px; border: none; border-radius: 8px;
  background: transparent; text-align: left; cursor: pointer; font-family: inherit; transition: background-color 150ms ease;
}
.add-menu-item:hover { background: #f5f7fa; }
.add-menu-icon { width: 32px; height: 32px; border-radius: 8px; background: #f1f4f8; color: #334155; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.add-menu-icon.is-primary { background: #eef2ff; color: #0057ff; }
.add-menu-text { display: flex; flex-direction: column; gap: 1px; }
.add-menu-text strong { font-weight: 600; color: #0f172a; font-size: 14px; }
.add-menu-text small { font-size: 12px; color: #64748b; }
.add-menu-enter-active { transition: opacity 160ms ease, transform 200ms cubic-bezier(0.16, 1, 0.3, 1); }
.add-menu-leave-active { transition: opacity 120ms ease, transform 120ms ease; }
.add-menu-enter-from, .add-menu-leave-to { opacity: 0; transform: translate3d(0, -4px, 0) scale(0.98); }
.spin { animation: attachments-spin 1s linear infinite; }
@keyframes attachments-spin { to { transform: rotate(360deg); } }

.origin-tabs { display: flex; background: #f1f4f8; border-radius: 10px; padding: 3px; flex-shrink: 0; }
.origin-tabs button {
  height: 32px; padding: 0 12px; border: none; border-radius: 8px; background: transparent; color: #64748b;
  font-size: 13px; font-weight: 500; font-family: inherit; cursor: pointer; white-space: nowrap; transition: background-color 150ms ease, color 150ms ease;
}
.origin-tabs button.is-active { background: #fff; color: #0f172a; box-shadow: 0 1px 2px rgb(16 24 40 / 0.08); }

.attachment-groups { display: flex; flex-direction: column; gap: 20px; }
.attachment-group { display: flex; flex-direction: column; gap: 10px; }
.attachment-group-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.attachment-group-head strong { font-weight: 600; color: #0f172a; }
.attachment-group-head span { font-size: 13px; color: #64748b; }
.attachment-filter-empty { margin: 0; padding: 24px 0; color: #64748b; font-size: 14px; text-align: center; }

.upload-failed-banner {
  display: flex; align-items: flex-start; gap: 12px; padding: 12px 14px; margin-bottom: 16px; border-radius: 10px;
  background: #fef2f2; border: 1px solid #fecaca; color: #7f1d1d; font-size: 14px;
}
.upload-failed-banner > div { flex: 1; display: flex; flex-direction: column; gap: 2px; line-height: 1.5; }
.upload-failed-banner button {
  flex-shrink: 0; height: 32px; padding: 0 12px; border-radius: 8px; border: 1px solid currentColor; background: #fff; color: inherit;
  font-weight: 600; font-size: 13px; font-family: inherit; cursor: pointer;
}

.compare-overlay {
  position: fixed; inset: 0; z-index: 5000; background: rgba(15, 23, 42, 0.72); display: flex; align-items: center; justify-content: center; padding: 24px;
}
.compare-panel { width: min(1200px, 100%); max-height: 100%; background: #fff; border-radius: 16px; display: flex; flex-direction: column; overflow: hidden; }
.compare-header { display: flex; align-items: center; justify-content: space-between; padding: 14px 18px; border-bottom: 1px solid #eef1f5; }
.compare-header h3 { margin: 0; font-size: 16px; font-weight: 600; }
.compare-close { width: 36px; height: 36px; border: none; border-radius: 8px; background: transparent; color: #64748b; display: flex; align-items: center; justify-content: center; cursor: pointer; }
.compare-close:hover { background: #f0f2f5; }
.compare-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 16px; min-height: 0; }
.compare-item { margin: 0; display: flex; flex-direction: column; gap: 8px; min-height: 0; }
.compare-item img { width: 100%; max-height: 70vh; object-fit: contain; border-radius: 10px; background: #f1f4f8; }
.compare-item.is-after img { box-shadow: inset 0 0 0 2px #0057ff; outline: 2px solid #0057ff; outline-offset: -2px; }
.compare-item figcaption { font-size: 13px; font-weight: 600; color: #334155; }

@media (max-width: 640px) {
  .photos-header { flex-direction: column; align-items: stretch; }
  .add-menu-trigger { width: 100%; justify-content: center; }
  .add-menu-panel { left: 0; right: 0; width: auto; }
  .origin-tabs { width: 100%; overflow-x: auto; }
  .compare-grid { grid-template-columns: 1fr; }
}
@media (prefers-reduced-motion: reduce) {
  .add-menu-enter-active, .add-menu-leave-active, .add-menu-chevron, .add-menu-trigger { transition: none; }
  .spin { animation: none; }
}
.attachment-upload-destination { padding-bottom: 16px; margin-bottom: 16px; border-bottom: 1px solid #ffffff1a; }
.gallery-picker-card { background: transparent; font: inherit; width: 100%; }
.attachment-origin { font-size: 9px; opacity: .85; }

.attachments-container {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}

.attachments-drop-overlay {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 150px;
  border: 2px dashed var(--azul-principal, #6366f1);
  border-radius: 12px;
  background: rgb(239 246 255 / 95%);
  color: var(--azul-principal, #6366f1);
  font-weight: 600;
  pointer-events: none;
}
.upload-validation-error { margin: 0 0 12px; color: #b91c1c; font-size: 13px; }

.attachments-empty-state {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 320px;
  padding: clamp(24px, 5vw, 56px) 16px;
}

.tag-filter { width: 240px; max-width: 100%; flex-shrink: 0; margin-bottom: 0; }
@media (max-width: 640px) { .tag-filter { width: 100%; flex-shrink: 1; } }
.attachments-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 1rem;
}

@media (max-width: 640px) {
  .attachments-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: 0.75rem;
  }
}

/* Action Cards - Clean Design */
.action-card {
  aspect-ratio: 1 / 1;
  border-radius: 0.5rem;
  background-color: #fafafa;
  border: 1px solid #e5e7eb;
  cursor: pointer;
  transition: all 0.15s ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.action-card:hover {
  background-color: #f5f5f5;
  border-color: #d1d5db;
}

.action-card.disabled {
  cursor: not-allowed;
  opacity: 0.7;
}

.action-card.disabled:hover {
  background-color: #fafafa;
  border-color: #e5e7eb;
}

.action-content.limit-reached {
  color: #d97706;
}

.action-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  color: #6b7280;
}

.action-content span {
  font-size: 0.75rem;
  font-weight: 500;
}

.action-card:hover .action-content {
  color: #374151;
}

.action-card.disabled:hover .action-content {
  color: #6b7280;
}

.action-content .icon-loading {
  animation: pulse 1.5s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

/* Image Cards */
.image-card {
  position: relative;
  aspect-ratio: 1 / 1;
  border-radius: 0.5rem;
  overflow: hidden;
  background-color: #f3f4f6;
  border: 1px solid #e5e7eb;
  transition: transform 0.2s ease;
}

.image-card {
  border: 1px solid #e5e7eb;
  cursor: default;
}
.image-card:hover {
  transform: translateY(-4px);
  box-shadow:
    0 10px 15px -3px rgb(0 0 0 / 0.1),
    0 4px 6px -4px rgb(0 0 0 / 0.1);
}

/* Error Placeholder */
.error-placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  background-color: #fef2f2;
  border: 1px dashed #fca5a5;
  border-radius: 0.5rem;
}

.error-icon {
  color: #ef4444;
}

.error-text {
  font-size: 0.75rem;
  font-weight: 500;
  color: #b91c1c;
}

.debug-copy-btn {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: rgba(0, 0, 0, 0.1);
  border: none;
  border-radius: 4px;
  color: #6b7280;
  cursor: pointer;
  opacity: 0;
  transition: all 0.2s ease;
}

.error-placeholder:hover .debug-copy-btn {
  opacity: 1;
}

.debug-copy-btn:hover {
  background-color: rgba(0, 0, 0, 0.2);
  color: #374151;
}

/* Thumbnail com resolução visualmente reduzida */
.thumbnail-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  cursor: pointer;
  /* Força renderização em baixa qualidade */
}

/* Loading spinner no viewer */
.image-loading {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  color: white;
  z-index: 10;
}

.image-loading .spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.image-overlay {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 0.5rem;
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
}

.image-date-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.25rem 0.5rem;
  background-color: rgba(0, 0, 0, 0.4);
  backdrop-filter: blur(4px);
  border-radius: 0.375rem;
  color: white;
  font-size: 0.75rem;
  font-weight: 500;
  border: 1px solid rgba(255, 255, 255, 0.2);
  display: flex;
  flex-direction: column;
  gap: 2px;
  align-items: flex-start;
}

.image-date-chip.has-description {
  background-color: rgba(0, 0, 0, 0.7);
  border-bottom: 2px solid rgba(255, 255, 255, 0.6); /* Indicador visual solicitado */
  padding-bottom: 0.3rem;
}

.chip-date {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    font-size: 0.7rem;
    opacity: 0.9;
}

.chip-description {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    font-size: 0.75rem;
    font-weight: 600;
    width: 100%;
    margin-top: 1px;
    padding-top: 2px;
    border-top: 1px solid rgba(255,255,255,0.2);
}

.delete-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background-color: rgba(239, 68, 68, 0.7);
  backdrop-filter: blur(4px);
  border: 1px solid rgba(255, 255, 255, 0.2);
  color: white;
  border-radius: 50%;
  cursor: pointer;
  padding: 0;
  opacity: 0;
  transition:
    all 0.2s ease-in-out;
  transform: translateY(10px);
}
.image-card:hover .delete-button {
  opacity: 1;
  transform: translateY(0);
}
.delete-button:hover {
  background-color: rgb(239, 68, 68);
}

.image-viewer-overlay {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.70);
  backdrop-filter: blur(8px);
  z-index: 5000;
  display: flex;
}

.viewer-layout {
  display: flex;
  width: 100%;
  height: 100%;
}

/* Sidebar */
.viewer-sidebar {
  width: 320px;
  background: rgba(20, 20, 20, 0.95);
  border-right: 1px solid rgba(255, 255, 255, 0.1);
  padding: 1.5rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  color: white;
  animation: slideRight 0.3s ease-out;
  flex-shrink: 0;
}

@keyframes slideRight {
  from { opacity: 0; transform: translateX(-20px); }
  to { opacity: 1; transform: translateX(0); }
}

.sidebar-header {
  padding-bottom: 1rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.sidebar-title {
  font-size: 1.1rem;
  font-weight: 600;
  color: white;
  margin: 0;
}

.sidebar-content {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.metadata-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.meta-label {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: rgba(255, 255, 255, 0.5);
}

.meta-value {
  color: rgba(255, 255, 255, 0.9);
  font-size: 0.95rem;
}

.date-value {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.description-value {
  line-height: 1.5;
  display: flex;
  gap: 0.5rem;
}

.meta-icon {
  margin-top: 3px;
  flex-shrink: 0;
  color: rgba(255, 255, 255, 0.5);
}

.empty-value {
  color: rgba(255, 255, 255, 0.3);
  font-style: italic;
  font-size: 0.875rem;
}

.tags-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding-bottom: 0.5rem;
}

.tags-list::-webkit-scrollbar {
  height: 4px;
}
.tags-list::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 2px;
}
.tags-list::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 2px;
}
.tags-list::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.3);
}

.meta-tag {
  flex-shrink: 0;
  white-space: nowrap;
  text-transform: capitalize;
  background: rgba(255, 255, 255, 0.12);
  padding: 0.25rem 0.75rem;
  border-radius: 9999px;
  font-size: 0.8rem;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.9);
  border: 1px solid rgba(255, 255, 255, 0.1);
  transition: all 0.2s ease;
}

.meta-tag:hover {
  background: rgba(255, 255, 255, 0.2);
  border-color: rgba(255, 255, 255, 0.3);
}

/* Main Area */
.viewer-main {
  flex: 1;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2rem;
  overflow: hidden;
}

.close-button {
  position: absolute;
  top: 1.5rem;
  right: 1.5rem;
  background-color: rgba(0, 0, 0, 0.3);
  border: none;
  border-radius: 50%;
  color: white;
  cursor: pointer;
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.2s ease;
  z-index: 50;
}

.close-button:hover {
  background-color: rgba(0, 0, 0, 0.5);
}

.fullscreen-image {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
}

.fullscreen-image.placeholder {
  filter: blur(1);
  transform: scale(7.5);
  opacity: 1;
  transition: opacity 0.5s ease-out;
  z-index: 10;
}

.fullscreen-image.main-image {
  opacity: 0;
  transition: opacity 0.5s ease-in;
  z-index: 20;
}

.fullscreen-image.main-image.loaded {
  opacity: 1;
}

/* Loading spinner */
.image-loading {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  color: white;
  z-index: 10;
}

.image-loading .spinner {
  animation: spin 1s linear infinite;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* Scrollbar Sidebar */
.viewer-sidebar::-webkit-scrollbar {
  width: 6px;
}
.viewer-sidebar::-webkit-scrollbar-track {
  background: transparent;
}
.viewer-sidebar::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 3px;
}
.viewer-sidebar::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.3);
}

@keyframes slideRight {
  from { transform: translateX(-100%); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
}

/* Toolbar */
.gallery-toolbar {
  display: flex;
  flex-direction: column; /* Coluna para alinhar Row Busca + Row Tags */
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.toolbar-main-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-start; /* ✨ Mudado de space-between para flex-start */
  align-items: center;
  gap: 0.5rem; /* Menor gap entre search e tags */
  width: 100%;
}

.toolbar-actions {
  margin-left: auto; /* ✨ Empurra as ações para a direita */
}

.gallery-toolbar .search-box {
  width: 320px; /* Largura fixa ou flex-basis */
  max-width: 100%;
  flex-shrink: 0;
}

/* Toolbar Button com Filtros Ativos (Sutil) */

.upload-limits {
  font-size: 0.6rem;
  color: #9ca3af;
  margin-top: 4px;
  text-align: center;
  width: 100%;
  line-height: 1.1;
  font-weight: 400;
}

.toolbar-divider {
  width: 1px;
  height: 24px;
  background: #e5e7eb;
}

/* Utils */
@keyframes fadeIn {
  from { opacity: 0; transform: translateY(-5px); }
  to { opacity: 1; transform: translateY(0); }
}

.search-box {
  position: relative;
  flex: 1;
  max-width: 400px;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: 0.75rem;
  color: #9ca3af;
}

.search-input {
  width: 100%;
  padding: 0.5rem 2.5rem 0.5rem 2.25rem;
  border: 1px solid #d1d5db;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  transition: all 0.2s;
}

.search-input:focus {
  border-color: #3b82f6;
  outline: none;
  box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.1);
}

.clear-search {
  position: absolute;
  right: 0.5rem;
  color: #9ca3af;
  background: none;
  border: none;
  cursor: pointer;
}

.toolbar-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border: 1px solid #e5e7eb;
  border-radius: 0.375rem;
  background: white;
  color: #374151;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.toolbar-btn:hover {
  background: #f9fafb;
}

.toolbar-btn.active {
  background: #eff6ff;
  border-color: #3b82f6;
  color: #2563eb;
}

/* Bulk Actions Bar */
.bulk-actions-bar {
  position: fixed;
  bottom: 2rem;
  left: 50%;
  transform: translateX(-50%);
  background: #1f2937;
  color: white;
  padding: 0.75rem 1.5rem;
  border-radius: 1rem;
  display: flex;
  align-items: center;
  gap: 1.5rem;
  box-shadow: 0 10px 25px rgba(0,0,0,0.2);
  z-index: 50;
  min-width: 300px;
  justify-content: space-between;
}

.bulk-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.count-badge {
  background: #3b82f6;
  color: white;
  font-weight: 700;
  font-size: 0.875rem;
  padding: 0.125rem 0.5rem;
  border-radius: 999px;
}

.bulk-text {
  font-size: 0.875rem;
  font-weight: 500;
}

.bulk-buttons {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.bulk-btn {
  background: rgba(255,255,255,0.1);
  border: none;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  cursor: pointer;
  transition: all 0.2s;
}

.bulk-btn:hover:not(:disabled) {
  background: rgba(255,255,255,0.2);
  transform: translateY(-2px);
}

.bulk-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.bulk-btn.delete:hover {
  background: #ef4444;
}

.bulk-divider {
  width: 1px;
  height: 24px;
  background: rgba(255,255,255,0.2);
  margin: 0 0.25rem;
}

/* Selection Items */
.selection-overlay {
  position: absolute;
  inset: 0;
  background: rgba(255,255,255,0.1);
  z-index: 20;
  display: flex;
  padding: 0.5rem;
  pointer-events: none; /* Deixa clique passar para o card */
}

.checkbox-circle {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid white;
  background: rgba(0,0,0,0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  box-shadow: 0 2px 4px rgba(0,0,0,0.2);
  transition: all 0.2s;
}

.checkbox-circle.checked {
  background: #3b82f6;
  border-color: #3b82f6;
}

.image-card.selection-mode {
  cursor: pointer;
}

.image-card.selected {
  outline: 2px solid #3b82f6;
  outline-offset: 2px;
}

/* Mobile responsive for new elements */
@media (max-width: 640px) {
  .btn-label-desktop {
    display: none;
  }
  .bulk-actions-bar {
    width: 90%;
    bottom: 1rem;
    padding: 0.75rem 1rem;
    gap: 1rem;
  }
  .image-card.selected .image-overlay {
    display: none; /* Hide overlay actions during selection */
  }
}

/* Slide Up Transition */
.slide-up-enter-active,
.slide-up-leave-active {
  transition: all 0.3s ease;
}

.slide-up-enter-from,
.slide-up-leave-to {
  transform: translate(-50%, 100%);
  opacity: 0;
}

/* Mobile Responsive */
@media (max-width: 768px) {
  .viewer-layout {
    flex-direction: column;
  }

  .viewer-sidebar {
    width: 100%;
    /* Altura ajustável ou fixa dependendo do conteúdo, mas max-height para não ocupar tudo */
    height: auto;
    max-height: 40%;
    border-right: none;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
    animation: slideUp 0.3s ease-out;
    order: 2; /* Coloca sidebar abaixo da imagem */
  }
  
  .viewer-main {
    width: 100%;
    flex: 1; /* Ocupa o restante do espaço */
    padding: 1rem;
    padding-bottom: 0;
    order: 1; /* Imagem acima */
    min-height: 0; /* Importante para flex nested scrolling/sizing */
  }
  
  @keyframes slideUp {
    from { opacity: 0; transform: translateY(20px); }
    to { opacity: 1; transform: translateY(0); }
  }
}

</style>

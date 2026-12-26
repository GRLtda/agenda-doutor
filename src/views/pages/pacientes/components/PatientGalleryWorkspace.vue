<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { X, ZoomIn } from 'lucide-vue-next'
import { useToast } from '@/lib/toast'
import { usePermissions } from '@/composables/usePermissions'
import AppButton from '@/components/global/AppButton.vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import GalleryFilter from '@/components/pages/patients/GalleryFilter.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import AppPagination from '@/components/global/AppPagination.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import GalleryDialog from '@/components/global/GalleryDialog.vue'
import GalleryFolderSelect from '@/components/pages/patients/GalleryFolderSelect.vue'
import PhotoViewerUpload from '@/components/pages/appointments/PhotoViewerUpload.vue'
import MediaViewerModal from './MediaViewerModal.vue'
import {
  listGalleryFiles,
  listGalleryFolders,
  listGalleryTags,
  createGalleryFolder,
  renameGalleryFolder,
  deleteGalleryFolder,
  moveGalleryFiles,
  getGalleryItem,
  deleteGalleryFile,
  uploadPatientPhoto,
  galleryDateRange,
  galleryError,
} from '@/api/gallery'
import { visibleGalleryTags } from '@/utils/galleryTags'
import { ANGLE_TAGS, MOMENT_TAGS, daysOf, tagLabel } from '@/utils/galleryPhoto'
import {
  applyGalleryDelivery,
  galleryImageCandidates,
  recoverGalleryImage,
  revokeGalleryObjectUrl,
} from '@/utils/galleryImage'
import { compressImage, MAX_IMAGE_BYTES, IMAGE_ACCEPT, isSupportedPhoto, tooLargeHeif, HEIF_LIMIT_ERROR } from '@/utils/imageUpload'

const props = defineProps({
  patientId: { type: String, default: '' }, // vazio: a ficha ainda está carregando
  picker: Boolean,
  maxSelection: { type: Number, default: 40 },
  excludedIds: { type: Array, default: () => [] },
  submitting: Boolean,
})
const emit = defineEmits(['choose', 'cancel'])
const toast = useToast()
const { can } = usePermissions()
const canEdit = computed(() => !props.picker && can('galeria.edit'))
const files = ref([])
const folders = ref([])
const tags = ref([])
const activeFolder = ref('')
const search = ref('')
const filterTags = ref([])
const fileType = ref('all')
const dateRange = ref(null)
const fileTypeOptions = [
  { value: 'all', label: 'Tudo' },
  { value: 'image', label: 'Fotos' },
  { value: 'pdf', label: 'PDF' },
  { value: 'document', label: 'Documentos' },
  { value: 'other', label: 'Outros' },
]
function localDate(date) {
  if (!date) return ''
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}
const loading = ref(true)
const error = ref('')
const metadataError = ref('')
const busy = ref(false)
const selected = ref(new Map())
const selectionMode = ref(props.picker)
const pagination = ref({ total: 0, page: 1, limit: 20, totalPages: 1 })
const selectedFile = ref(null)
const previewBusy = ref(false)
const dragDepth = ref(0)
const fileInput = ref(null)
const pendingFiles = ref([])
const preparing = ref(false)
const uploadFolder = ref('')
const failedPhotos = ref([])
const failedFolder = ref('')
const folderDialog = ref(false)
const editingFolder = ref(null)
const folderName = ref('')
const dialogError = ref('')
const moveDialog = ref(false)
const moveTarget = ref('')
const confirmDialog = ref(null)
const imageErrors = ref(new Set())
const thumbSrc = ref({})
const thumbFailed = new Map()
const thumbBusy = new Set()
let controller
let requestId = 0
let metadataId = 0
let previewId = 0
let timer
let disposed = false
const locked = computed(() => busy.value || props.submitting)
const foldersReady = ref(false)
const panelTitle = computed(() => (!selectionMode.value ? 'Galeria' : selected.value.size ? `${selected.value.size} ${selected.value.size === 1 ? 'escolhida' : 'escolhidas'}` : 'Escolha as fotos'))
const panelHint = computed(() => (!selectionMode.value || selected.value.size > 1 ? '' : selected.value.size ? 'Mais uma e dá para comparar' : 'Com duas, dá para comparar'))
const currentFolder = computed(() =>
  folders.value.find((folder) => folder._id === activeFolder.value),
)
const tagOptions = computed(() =>
  visibleGalleryTags(tags.value.map((tag) => tag.name)).map((tag) => ({ value: tag, label: tagLabel(tag) })),
)
const isFiltered = computed(() => Boolean(search.value || filterTags.value.length || dateRange.value || fileType.value !== 'all'))
const activeFilters = computed(() => Number(fileType.value !== 'all') + Number(filterTags.value.length > 0) + Number(Boolean(dateRange.value)))
function clearFilters() {
  search.value = ''
  filterTags.value = []
  dateRange.value = null
  fileType.value = 'all'
}
const stripLabel = computed(() => (isFiltered.value ? 'Nos resultados' : currentFolder.value?.name || 'Todas as fotos'))
// Capa e total de "Todas": vêm da primeira consulta sem pasta nem filtro.
const everything = ref({ cover: null, total: 0 })
const isEmptyGallery = computed(() => !loading.value && !error.value && !files.value.length && !isFiltered.value && !folders.value.length)
const albums = computed(() => [{ _id: '', name: 'Todas', fileCount: everything.value.total, cover: everything.value.cover }, ...folders.value])
const showAllAlbums = ref(false)
const coverErrors = ref(new Set())
const coverOf = (album) => (coverErrors.value.has(album._id) || album.cover?.fileType !== 'image' ? '' : galleryImageCandidates(album.cover, 'thumb')[0] || '')
const countLabel = (total) => `${total} ${total === 1 ? 'arquivo' : 'arquivos'}`
// Na ficha as fotos ficam separadas por dia; na escolha para o atendimento, seguem juntas.
const groups = computed(() => (props.picker ? [{ label: '', files: files.value }] : daysOf(files.value)))
// O que diz o que a foto é: "Antes · Frontal".
const known = (list, tags) => list.find(({ id }) => tags.some((tag) => String(tag).toLowerCase() === id))?.label
function badgeOf(file) {
  const names = file.metadata?.tags || []
  return [known(MOMENT_TAGS, names), known(ANGLE_TAGS, names)].filter(Boolean).join(' · ')
}
const nameOf = (file) => file.metadata?.description || file.metadata?.originalName || 'Arquivo'
const imageFiles = computed(() => files.value.filter((file) => file.fileType === 'image'))

async function load(page = 1) {
  if (!props.patientId) return
  controller?.abort()
  controller = new AbortController()
  const current = ++requestId
  const patientId = props.patientId
  loading.value = true
  error.value = ''
  files.value = []
  imageErrors.value = new Set()
  for (const url of Object.values(thumbSrc.value)) revokeGalleryObjectUrl(url)
  thumbSrc.value = {}
  thumbFailed.clear()
  thumbBusy.clear()
  try {
    const result = await listGalleryFiles(
      patientId,
      {
        page,
        limit: 20,
        folderId: activeFolder.value || undefined,
        fileType: props.picker ? 'image' : fileType.value,
        search: search.value,
        tags: filterTags.value.join(','),
        ...galleryDateRange(localDate(dateRange.value?.[0]), localDate(dateRange.value?.[1])),
      },
      controller.signal,
    )
    if (current !== requestId || disposed || patientId !== props.patientId) return
    files.value = result.files
    pagination.value = result.pagination
    if (page === 1 && !activeFolder.value && !isFiltered.value) everything.value = { cover: result.files[0] || null, total: result.pagination.total }
    if (page > 1 && page > result.pagination.totalPages) return load(result.pagination.totalPages)
  } catch (cause) {
    if (current === requestId && !controller.signal.aborted && !disposed)
      error.value = galleryError(cause)
  } finally {
    if (current === requestId && !disposed) loading.value = false
  }
}
async function refreshMetadata() {
  if (!props.patientId) return
  const current = ++metadataId
  const patientId = props.patientId
  const results = await Promise.allSettled([
    listGalleryFolders(patientId),
    listGalleryTags(patientId),
  ])
  if (current !== metadataId || disposed || patientId !== props.patientId) return
  const targets = [folders, tags]
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') targets[index].value = result.value
  })
  foldersReady.value = true
  metadataError.value = results.some((result) => result.status === 'rejected')
    ? 'As pastas e as tags não carregaram. Confira sua conexão e tente de novo.'
    : ''
}
async function refresh() {
  await Promise.all([load(1), refreshMetadata()])
}
watch(
  () => props.patientId,
  () => {
    clearTimeout(timer)
    files.value = []
    folders.value = []
    foldersReady.value = false
    tags.value = []
    selected.value = new Map()
    selectedFile.value = null
    previewId++
    activeFolder.value = ''
    everything.value = { cover: null, total: 0 }
    clearFilters()
    closeSelection()
    pendingFiles.value = []
    preparing.value = false
    failedPhotos.value = []
    folderDialog.value = false
    moveDialog.value = false
    confirmDialog.value = null
    refresh()
  },
  { immediate: true },
)
watch([search, filterTags, fileType, dateRange], () => {
  clearTimeout(timer)
  timer = setTimeout(() => load(1), 250)
})
onBeforeUnmount(() => {
  disposed = true
  clearTimeout(timer)
  controller?.abort()
  requestId++
  metadataId++
  previewId++
  for (const url of Object.values(thumbSrc.value)) revokeGalleryObjectUrl(url)
})

function openAlbum(id) {
  if (locked.value || activeFolder.value === id) return
  activeFolder.value = id
  if (!props.picker) selected.value = new Map()
  clearTimeout(timer)
  load(1)
}
function closeSelection() {
  if (props.picker) return
  selectionMode.value = false
  selected.value = new Map()
}
// Escolha da galeria: a ordem dos números é a ordem em que as fotos entram.
const limitNotice = ref('')
// Duas fotos escolhidas abrem lado a lado: a mais antiga é o "antes".
const pair = computed(() => {
  const list = selectedList.value.filter((file) => file.fileType === 'image')
  return list.length === 2 && selectedList.value.length === 2 ? [...list].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)) : null
})
const compareTo = ref(null)
async function comparePair() {
  if (!pair.value) return
  const [before, after] = pair.value
  compareTo.value = before
  await openViewer(after)
}
const selectedList = computed(() => [...selected.value.values()])
const selectionOrder = computed(() => new Map(selectedList.value.map((file, i) => [file._id, i + 1])))
function clearSelection() {
  selected.value = new Map()
  limitNotice.value = ''
}
function toggle(file) {
  if (locked.value || props.excludedIds.includes(file._id)) return
  limitNotice.value = ''
  if (selected.value.has(file._id)) selected.value.delete(file._id)
  else {
    if (props.picker && selected.value.size >= props.maxSelection) {
      limitNotice.value = `Cabem só mais ${props.maxSelection} ${props.maxSelection === 1 ? 'foto' : 'fotos'} neste atendimento.`
      return
    }
    if (selected.value.size >= 100) {
      error.value = 'Selecione até 100 arquivos por vez.'
      return
    }
    selected.value.set(file._id, file)
  }
}
async function preview(file) {
  if (selectionMode.value || props.picker) {
    toggle(file)
    return
  }
  await openViewer(file)
}
async function openViewer(file) {
  const current = ++previewId
  const patientId = props.patientId
  previewBusy.value = true
  error.value = ''
  try {
    const detail = await getGalleryItem(file._id)
    if (current !== previewId || patientId !== props.patientId || disposed) return
    if (detail.fileType === 'image') selectedFile.value = detail
    else window.open(detail.signedUrl, '_blank', 'noopener,noreferrer')
  } catch (cause) {
    if (current === previewId) error.value = galleryError(cause)
  } finally {
    if (current === previewId) previewBusy.value = false
  }
}
// Edições feitas no visualizador valem na hora na lista; ao fechar, a lista
// e as pastas são recarregadas para refletir contagens e filtros.
let viewerChanged = false
function patchFile(id, patch) {
  viewerChanged = true
  files.value = files.value.map((file) => (file._id === id ? { ...file, ...patch } : file))
  if (selectedFile.value?._id === id) selectedFile.value = { ...selectedFile.value, ...patch }
}
function closePreview() {
  selectedFile.value = null
  compareTo.value = null
  previewId++
  if (viewerChanged) {
    viewerChanged = false
    refresh()
  }
}
function askDeleteFromViewer(file) {
  closePreview()
  askRemoval({ ids: [file._id] })
}
function askRemoval(target) {
  dialogError.value = ''
  confirmDialog.value = target
}
function askMove() {
  moveTarget.value = ''
  dialogError.value = ''
  moveDialog.value = true
}
async function changePreview(direction) {
  const index = imageFiles.value.findIndex((file) => file._id === selectedFile.value?._id)
  const target = imageFiles.value[index + direction]
  if (target) await openViewer(target)
}
function openFolderDialog(folder = null) {
  editingFolder.value = folder
  folderName.value = folder?.name || ''
  dialogError.value = ''
  folderDialog.value = true
}
async function saveFolder() {
  if (locked.value) return
  busy.value = true
  dialogError.value = ''
  const patientId = props.patientId
  try {
    if (editingFolder.value)
      await renameGalleryFolder(patientId, editingFolder.value._id, folderName.value)
    else await createGalleryFolder(patientId, folderName.value)
    if (patientId === props.patientId) {
      folderDialog.value = false
      await refreshMetadata()
    }
    toast.success('Pasta salva.')
  } catch (cause) {
    dialogError.value = galleryError(cause)
  } finally {
    busy.value = false
  }
}
async function move() {
  if (locked.value) return
  busy.value = true
  dialogError.value = ''
  const patientId = props.patientId
  try {
    await moveGalleryFiles(patientId, [...selected.value.keys()], moveTarget.value)
    if (patientId === props.patientId) {
      moveDialog.value = false
      closeSelection()
      await refresh()
    }
    toast.success('Arquivos movidos.')
  } catch (cause) {
    dialogError.value = galleryError(cause)
  } finally {
    busy.value = false
  }
}
async function confirmRemoval() {
  if (locked.value) return
  busy.value = true
  dialogError.value = ''
  const patientId = props.patientId
  const action = confirmDialog.value
  try {
    if (action.folder) {
      await deleteGalleryFolder(patientId, action.folder._id)
      if (activeFolder.value === action.folder._id) {
        activeFolder.value = ''
      }
      toast.success('Pasta excluída. As fotos continuam em Todas.')
    } else {
      const failures = []
      for (const id of action.ids) {
        try {
          await deleteGalleryFile(id)
          selected.value.delete(id)
        } catch (cause) {
          failures.push(galleryError(cause))
        }
      }
      if (failures.length)
        throw new Error(
          action.ids.length === 1 ? failures[0] : `${failures.length} de ${action.ids.length} não foram excluídos. ${failures[0]}`,
        )
      toast.success(action.ids.length === 1 ? 'Arquivo excluído.' : 'Arquivos excluídos.')
      closeSelection()
    }
    confirmDialog.value = null
  } catch (cause) {
    dialogError.value = galleryError(cause)
  } finally {
    if (patientId === props.patientId) await refresh()
    busy.value = false
  }
}

function prepare(list) {
  if (locked.value || preparing.value || !canEdit.value) return
  const images = Array.from(list || [])
  error.value = ''
  if (!images.length) return
  if (images.some(tooLargeHeif)) {
    error.value = HEIF_LIMIT_ERROR
    return
  }
  if (images.length > 100 || images.some((file) => !isSupportedPhoto(file))) {
    error.value = 'Selecione até 100 fotos PNG, JPG, WebP, HEIC ou HEIF por envio.'
    return
  }
  uploadFolder.value = currentFolder.value?._id || ''
  pendingFiles.value = images
  preparing.value = true
}
function selectFiles(event) {
  prepare(event.target.files)
  event.target.value = ''
}
function drop(event) {
  dragDepth.value = 0
  prepare(event.dataTransfer?.files)
}
async function upload(photos, destination = uploadFolder.value) {
  if (locked.value || !photos?.length) return
  busy.value = true
  preparing.value = false
  pendingFiles.value = []
  const patientId = props.patientId
  const failed = []
  const notification = toast.upload({ title: 'Enviando fotos', progress: 0 })
  try {
    for (const [index, photo] of photos.entries()) {
      try {
        if (!isSupportedPhoto(photo.file)) throw new Error('Use fotos PNG, JPG, WebP, HEIC ou HEIF.')
        if (tooLargeHeif(photo.file)) throw new Error(HEIF_LIMIT_ERROR)
        let file = photo.file
        notification.update({
          fileName: file.name,
          description: `${index + 1} de ${photos.length}`,
          progress: (index / photos.length) * 100,
        })
        if (file.size > MAX_IMAGE_BYTES) {
          notification.update({ description: 'Comprimindo imagem…', progress: null })
          file = await compressImage(file)
        }
        await uploadPatientPhoto(patientId, { ...photo, file }, destination, (event) => {
          const fraction = event.total > 0 ? event.loaded / event.total : event.progress
          notification.update({
            progress: Number.isFinite(fraction)
              ? Math.min(99, ((index + fraction) / photos.length) * 100)
              : null,
            description: fraction >= 1 ? 'Salvando arquivo…' : `${index + 1} de ${photos.length}`,
          })
        })
      } catch (cause) {
        failed.push({ ...photo, error: galleryError(cause) })
      }
    }
    if (failed.length)
      notification.error(
        'Envio incompleto',
        `${photos.length - failed.length} enviada(s), ${failed.length} com falha. ${failed[0].error}`,
      )
    else notification.success('Fotos adicionadas', `${photos.length} foto(s) salva(s) na galeria.`)
    if (patientId === props.patientId && !disposed) {
      failedPhotos.value = failed
      failedFolder.value = destination
      await refresh()
    }
  } finally {
    busy.value = false
  }
}
function thumbnailSrc(file) {
  return thumbSrc.value[file._id] || galleryImageCandidates(file, 'thumb')[0] || ''
}
function replaceImageErrors(mutator) {
  const next = new Set(imageErrors.value)
  mutator(next)
  imageErrors.value = next
}
async function thumbnailError(file, event) {
  if (!file?._id || thumbBusy.has(file._id)) return
  const current = thumbnailSrc(file)
  const attribute = event?.target?.getAttribute?.('src')
  if (attribute && attribute !== current) return
  const failed = thumbFailed.get(file._id) || new Set()
  thumbFailed.set(file._id, failed)
  if (current) failed.add(current)
  const patientId = props.patientId
  thumbBusy.add(file._id)
  try {
    const result = await recoverGalleryImage({
      file,
      failed,
      prefer: 'thumb',
      refresh: () => getGalleryItem(file._id),
    })
    if (disposed || patientId !== props.patientId) {
      revokeGalleryObjectUrl(result?.url)
      return
    }
    if (result?.file) applyGalleryDelivery(file, result.file, file.createdAt)
    if (result?.url) {
      revokeGalleryObjectUrl(thumbSrc.value[file._id])
      thumbSrc.value = { ...thumbSrc.value, [file._id]: result.url }
      replaceImageErrors((next) => next.delete(file._id))
      return
    }
    if (result?.error) error.value = galleryError(result.error)
    replaceImageErrors((next) => next.add(file._id))
  } finally {
    thumbBusy.delete(file._id)
  }
}
async function renewThumbnail(file) {
  const patientId = props.patientId
  thumbFailed.set(file._id, new Set())
  try {
    const fresh = await getGalleryItem(file._id)
    if (patientId !== props.patientId || disposed) return
    const createdAt = file.createdAt
    Object.assign(file, fresh, { createdAt: createdAt || fresh?.createdAt })
    revokeGalleryObjectUrl(thumbSrc.value[file._id])
    const next = { ...thumbSrc.value }
    delete next[file._id]
    thumbSrc.value = next
    replaceImageErrors((errors) => errors.delete(file._id))
  } catch (cause) {
    if (patientId === props.patientId) error.value = galleryError(cause)
  }
}
</script>

<template>
  <section
    class="patient-gallery"
    :class="{ picker }"
    :aria-busy="loading || busy"
    @dragenter.prevent="!locked && canEdit && $event.dataTransfer?.types?.includes('Files') && dragDepth++"
    @dragleave.prevent="dragDepth = Math.max(0, dragDepth - 1)"
    @dragover.prevent
    @drop.prevent.stop="drop"
  >
    <div v-if="dragDepth > 0 && canEdit" class="drop-zone"><AnimatedIcon name="addPhoto" :size="36" /><strong>Solte as fotos aqui</strong></div>

    <component :is="picker ? 'div' : PatientPanel" :title="picker ? undefined : panelTitle" :hint="picker ? undefined : panelHint" :flush="picker ? undefined : true" class="frame" :class="{ selecting: selectionMode && !picker }">
      <template v-if="!picker" #actions>
        <span v-if="selectionMode" class="tools">
          <AppButton v-if="pair" size="sm" variant="primary" :disabled="locked || previewBusy" @click="comparePair"><AnimatedIcon name="compare" :size="16" />Comparar</AppButton>
          <AppButton v-if="selected.size" size="sm" variant="outline" class="is-short" aria-label="Mover" :disabled="locked" @click="askMove"><AnimatedIcon name="folder" :size="16" /><span>Mover</span></AppButton>
          <AppButton v-if="selected.size" size="sm" variant="outline" class="is-short is-delete" aria-label="Excluir" :disabled="locked" @click="askRemoval({ ids: [...selected.keys()] })"><AnimatedIcon name="trash" :size="16" /><span>Excluir</span></AppButton>
          <AppButton size="sm" variant="outline" class="is-short" aria-label="Cancelar" :disabled="locked" @click="closeSelection"><AnimatedIcon name="cancel" :size="18" class="only-phone" /><span>Cancelar</span></AppButton>
        </span>
        <span v-else-if="!isEmptyGallery" class="tools">
          <PatientSearch v-model="search" title="Buscar foto" label="Buscar arquivos" placeholder="Descrição ou tag" />
          <GalleryFilter v-model:tags="filterTags" v-model:type="fileType" v-model:period="dateRange" :tag-options="tagOptions" :type-options="fileTypeOptions" :count="activeFilters" :disabled="locked" @clear="clearFilters" />
          <template v-if="canEdit">
            <AppButton size="sm" variant="outline" class="select" :disabled="locked || !files.length" @click="selectionMode = true">Selecionar</AppButton>
            <AppButton size="sm" variant="primary" class="is-short" aria-label="Adicionar fotos" :disabled="locked || preparing || !patientId" @click="fileInput.click()"><AnimatedIcon name="addPhoto" :size="16" /><span>{{ busy ? 'Aguarde…' : 'Adicionar fotos' }}</span></AppButton>
          </template>
        </span>
      </template>

      <div v-if="isEmptyGallery" class="note">
        <strong>Nenhuma foto ainda</strong>
        <p>{{ picker ? 'Adicione fotos ao paciente para escolher aqui.' : canEdit ? 'Coloque a primeira foto para acompanhar a evolução do paciente.' : 'As fotos deste paciente aparecem aqui.' }}</p>
        <span v-if="canEdit" class="tools">
          <AppButton size="sm" variant="outline" :disabled="locked" @click="openFolderDialog()"><AnimatedIcon name="addFolder" :size="16" />Nova pasta</AppButton>
          <AppButton size="sm" variant="primary" :disabled="locked" @click="fileInput.click()"><AnimatedIcon name="addPhoto" :size="16" />Adicionar fotos</AppButton>
        </span>
      </div>

      <div v-else class="scroll">
        <!-- Pastas com a foto mais nova de capa. -->
        <div class="albums" :class="{ 'is-open': showAllAlbums }" role="group" aria-label="Pastas">
          <template v-if="!foldersReady"><div v-for="n in 4" :key="n" class="album" aria-hidden="true"><AppSkeleton width="100%" height="78px" border-radius="12px" /><AppSkeleton width="70%" height="12px" class="album-line" /></div></template>
          <div v-for="album in foldersReady ? albums : []" :key="album._id" class="album" :class="{ active: activeFolder === album._id }">
            <button type="button" class="album-open" :aria-pressed="activeFolder === album._id" :disabled="locked" @click="openAlbum(album._id)">
              <span class="cover"><img v-if="coverOf(album)" :src="coverOf(album)" alt="" @error="coverErrors = new Set(coverErrors).add(album._id)" /><AnimatedIcon v-else :name="album._id ? 'folder' : 'gallery'" :size="26" /></span>
              <strong>{{ album.name }}</strong><small>{{ countLabel(album.fileCount || 0) }}</small>
            </button>
            <AppDropdownActions v-if="canEdit && album._id" class="album-menu" menu-width="180px" :disabled="locked">
              <template #icon><AnimatedIcon name="more" :size="18" /></template>
              <template #default="{ close }">
                <button type="button" class="dropdown-item" :aria-label="`Renomear ${album.name}`" @click="close(); openFolderDialog(album)"><AnimatedIcon name="edit" :size="16" />Renomear</button>
                <button type="button" class="dropdown-item danger" :aria-label="`Excluir pasta ${album.name}`" @click="close(); askRemoval({ folder: album })"><AnimatedIcon name="trash" :size="16" />Excluir pasta</button>
              </template>
            </AppDropdownActions>
          </div>
          <div v-if="canEdit && foldersReady" class="album"><button type="button" class="album-open is-new" :disabled="locked" @click="openFolderDialog()"><span class="cover"><AnimatedIcon name="addFolder" :size="24" /></span><strong>Nova pasta</strong></button></div>
        </div>
        <button v-if="albums.length > 6" type="button" class="link all-albums" @click="showAllAlbums = !showAllAlbums">{{ showAllAlbums ? 'Mostrar menos pastas' : `Ver as ${folders.length} pastas` }}</button>

        <!-- No atendimento não há título de bloco: a busca e o filtro ficam acima das fotos. -->
        <div v-if="picker" class="picker-tools">
          <strong>{{ currentFolder?.name || 'Todas as fotos' }}</strong>
          <PatientSearch v-model="search" title="Buscar foto" label="Buscar arquivos" placeholder="Descrição ou tag" />
          <GalleryFilter v-model:tags="filterTags" v-model:period="dateRange" :tag-options="tagOptions" :count="activeFilters" :disabled="locked" @clear="clearFilters" />
        </div>

        <div v-if="metadataError" class="feedback" role="alert"><p>{{ metadataError }}</p><AppButton variant="outline" size="sm" @click="refreshMetadata">Tentar de novo</AppButton></div>
        <div v-if="failedPhotos.length && canEdit" class="feedback" role="alert">
          <p><strong>{{ failedPhotos.length === 1 ? 'Uma foto não foi enviada.' : `${failedPhotos.length} fotos não foram enviadas.` }}</strong> {{ failedPhotos[0].error }}</p>
          <span class="tools"><AppButton variant="outline" size="sm" :disabled="locked" @click="failedPhotos = []">Dispensar</AppButton><AppButton variant="primary" size="sm" :disabled="locked" @click="upload(failedPhotos, failedFolder)">Enviar de novo</AppButton></span>
        </div>
        <div v-if="error" class="feedback" role="alert"><p>{{ error }}</p><AppButton variant="outline" size="sm" :disabled="locked" @click="load(pagination.page)">Tentar de novo</AppButton></div>

        <div v-if="loading" class="day" role="status" aria-label="Carregando fotos"><h3 v-if="!picker"><AppSkeleton width="120px" height="14px" /></h3><div class="media-grid"><AppSkeleton v-for="n in 12" :key="n" width="100%" height="auto" border-radius="12px" class="waiting" /></div></div>
        <div v-else-if="!files.length && !error" class="note">
          <strong>{{ isFiltered ? 'Nada com esses filtros' : currentFolder ? 'Esta pasta está vazia' : 'Nenhuma foto ainda' }}</strong>
          <p>{{ isFiltered ? 'Mude a busca ou os filtros para achar outras fotos.' : !canEdit ? 'As fotos guardadas aqui aparecem nesta tela.' : currentFolder ? 'Adicione fotos novas ou traga de Todas: escolha as fotos e toque em Mover.' : 'Coloque a primeira foto para acompanhar a evolução do paciente.' }}</p>
          <AppButton v-if="isFiltered" size="sm" variant="outline" @click="clearFilters">Limpar filtros</AppButton>
          <AppButton v-else-if="canEdit" size="sm" variant="outline" :disabled="locked" @click="fileInput.click()"><AnimatedIcon name="addPhoto" :size="16" />Adicionar fotos</AppButton>
        </div>

        <section v-for="group in loading ? [] : groups" :key="group.label" class="day ds-enter">
          <h3 v-if="group.label">{{ group.label }}<small>{{ group.files.length }}</small></h3>
          <div class="media-grid">
            <article v-for="file in group.files" :key="file._id" class="media-card" :class="{ chosen: selected.has(file._id), excluded: excludedIds.includes(file._id), picking: selectionMode }">
              <button
                type="button"
                class="media-open"
                :disabled="locked || previewBusy || excludedIds.includes(file._id)"
                :aria-label="`${selectionMode || picker ? 'Selecionar' : 'Abrir'} ${nameOf(file)}`"
                :aria-pressed="selectionMode || picker ? selected.has(file._id) : undefined"
                @click="preview(file)"
              >
                <span class="media-image">
                  <img v-if="file.fileType === 'image' && !imageErrors.has(file._id)" :src="thumbnailSrc(file)" :alt="nameOf(file)" loading="lazy" decoding="async" @error="thumbnailError(file, $event)" />
                  <span v-else-if="file.fileType === 'image'" class="document">A foto não abriu</span>
                  <span v-else class="document"><AnimatedIcon name="file" :size="28" /><span>{{ nameOf(file) }}</span></span>
                  <span v-if="excludedIds.includes(file._id)" class="badge">Já anexada</span>
                  <span v-else-if="badgeOf(file)" class="badge">{{ badgeOf(file) }}</span>
                  <span v-if="file.fileType === 'image' && file.metadata?.description" class="caption">{{ file.metadata.description }}</span>
                  <span v-if="selectionMode || picker" class="check-circle"><template v-if="picker && selected.has(file._id)">{{ selectionOrder.get(file._id) }}</template><AnimatedIcon v-else-if="selected.has(file._id) || excludedIds.includes(file._id)" name="tick" :size="16" /></span>
                </span>
              </button>
              <button v-if="picker && file.fileType === 'image' && !imageErrors.has(file._id)" type="button" class="media-zoom" :aria-label="`Ver ${nameOf(file)} maior`" :disabled="previewBusy" @click="openViewer(file)"><ZoomIn :size="15" /></button>
              <button v-if="imageErrors.has(file._id)" type="button" class="renew-image" @click="renewThumbnail(file)">Tentar de novo</button>
            </article>
          </div>
        </section>
        <AppPagination
          v-if="!loading && pagination.totalPages > 1"
          class="pages"
          :current-page="pagination.page"
          :total-pages="pagination.totalPages"
          :total-items="pagination.total"
          :limit="pagination.limit"
          :show-page-jump="false"
          @page-change="load"
        />
      </div>
    </component>

    <footer v-if="picker" class="picker-footer">
      <div v-if="selectedList.length" class="picker-tray" aria-label="Fotos escolhidas">
        <button
          v-for="(file, i) in selectedList.slice(0, 8)"
          :key="file._id"
          type="button"
          class="tray-thumb"
          :aria-label="`Tirar a foto ${i + 1} da escolha`"
          :disabled="locked"
          @click="toggle(file)"
        >
          <img :src="thumbnailSrc(file)" alt="" /><span>{{ i + 1 }}</span><X :size="12" />
        </button>
        <span v-if="selectedList.length > 8" class="tray-more">+{{ selectedList.length - 8 }}</span>
      </div>
      <p class="picker-status" :class="{ warn: limitNotice }">
        {{
          limitNotice ||
          (selectedList.length
            ? `${selectedList.length} ${selectedList.length === 1 ? 'foto escolhida' : 'fotos escolhidas'} · cabem mais ${maxSelection - selectedList.length}`
            : `Toque nas fotos para escolher. Cabem mais ${maxSelection} neste atendimento.`)
        }}
      </p>
      <span class="picker-spacer"></span>
      <AppButton
        v-if="selectedList.length"
        class="picker-btn picker-ghost"
        variant="ghost"
        :disabled="locked"
        @click="clearSelection"
      >
        Limpar
      </AppButton>
      <AppButton class="picker-btn" variant="default" :disabled="locked" @click="emit('cancel')">
        Cancelar
      </AppButton>
      <AppButton
        class="picker-btn"
        variant="primary"
        :loading="submitting"
        :disabled="locked || !selected.size"
        @click="emit('choose', [...selected.keys()])"
      >
        {{
          submitting
            ? 'Anexando…'
            : selected.size
              ? `Anexar ${selected.size} ${selected.size === 1 ? 'foto' : 'fotos'}`
              : 'Anexar fotos'
        }}
      </AppButton>
    </footer>
    <input
      ref="fileInput"
      type="file"
      :accept="IMAGE_ACCEPT"
      multiple
      hidden
      @change="selectFiles"
    />
    <PhotoViewerUpload
      v-model:folder="uploadFolder"
      :visible="preparing"
      :files="pendingFiles"
      :max-attachments="100"
      :patient-id="patientId"
      @close="
        () => {
          preparing = false
          pendingFiles = []
        }
      "
      @upload="upload"
    />
    <MediaViewerModal
      :show="!!selectedFile"
      :file="selectedFile"
      :files="imageFiles"
      :strip-label="stripLabel"
      :compare-to="compareTo"
      :patient-id="patientId"
      :readonly="locked || !canEdit"
      :deletable="canEdit"
      :has-previous="imageFiles.findIndex((file) => file._id === selectedFile?._id) > 0"
      :has-next="
        imageFiles.findIndex((file) => file._id === selectedFile?._id) < imageFiles.length - 1
      "
      @previous="changePreview(-1)"
      @next="changePreview(1)"
      @select="openViewer"
      @updated="patchFile"
      @delete="askDeleteFromViewer"
      @close="closePreview"
    />
    <GalleryDialog
      :open="folderDialog"
      :title="editingFolder ? 'Renomear pasta' : 'Nova pasta'"
      :busy="busy"
      @close="folderDialog = false"
      ><form class="gallery-form" @submit.prevent="saveFolder">
        <label
          >Nome da pasta<input
            v-model="folderName"
            autofocus
            required
            maxlength="80"
            placeholder="Ex.: Tratamento facial"
        /></label>
        <p v-if="dialogError" class="form-error" role="alert">{{ dialogError }}</p>
        <div class="form-actions">
          <AppButton variant="default" :disabled="busy" @click="folderDialog = false">
            Cancelar
          </AppButton>
          <AppButton type="submit" variant="primary" :loading="busy" :disabled="!folderName.trim()">
            {{ busy ? 'Salvando…' : 'Salvar pasta' }}
          </AppButton>
        </div>
      </form></GalleryDialog
    >
    <GalleryDialog
      :open="moveDialog"
      title="Mover para uma pasta"
      :busy="busy"
      @close="moveDialog = false"
      ><form class="gallery-form" @submit.prevent="move">
        <p>{{ selected.size === 1 ? 'O arquivo escolhido vai' : `Os ${selected.size} arquivos escolhidos vão` }} para:</p>
        <GalleryFolderSelect
          v-model="moveTarget"
          :patient-id="patientId"
          :disabled="busy"
          @created="refreshMetadata"
        />
        <p v-if="dialogError" class="form-error" role="alert">{{ dialogError }}</p>
        <div class="form-actions">
          <AppButton variant="default" :disabled="busy" @click="moveDialog = false">
            Cancelar
          </AppButton>
          <AppButton type="submit" variant="primary" :loading="busy">
            {{ busy ? 'Movendo…' : 'Mover' }}
          </AppButton>
        </div>
      </form></GalleryDialog
    >
    <GalleryDialog
      :open="!!confirmDialog"
      :title="confirmDialog?.folder ? 'Excluir a pasta?' : confirmDialog?.ids?.length === 1 ? 'Excluir o arquivo?' : `Excluir ${confirmDialog?.ids?.length} arquivos?`"
      :busy="busy"
      @close="confirmDialog = null"
      ><div class="gallery-form">
        <p>
          {{
            confirmDialog?.folder
              ? `A pasta “${confirmDialog.folder.name}” some, mas os arquivos dela continuam em Todas.`
              : 'Não dá para desfazer. O que estiver em um atendimento não é excluído.'
          }}
        </p>
        <p v-if="dialogError" class="form-error" role="alert">{{ dialogError }}</p>
        <div class="form-actions">
          <AppButton variant="default" :disabled="busy" @click="confirmDialog = null">
            Cancelar
          </AppButton>
          <AppButton variant="dangerous" :loading="busy" @click="confirmRemoval">
            {{ busy ? 'Excluindo…' : 'Excluir' }}
          </AppButton>
        </div>
      </div></GalleryDialog
    >
  </section>
</template>

<style scoped>
.patient-gallery { position: relative; flex: 1; display: flex; flex-direction: column; min-width: 0; min-height: 420px; font-family: var(--fonte-principal); color: var(--ds-text); }
.frame { flex: 1; min-width: 0; container-type: inline-size; }
.tools { display: flex; flex: none; align-items: center; gap: var(--ds-space-2); }
/* Pastas, filtros e fotos rolam dentro do bloco: a tela termina na mesma linha do menu. */
.scroll { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }

.albums { display: flex; gap: var(--ds-space-3); overflow-x: auto; padding: var(--ds-space-4) var(--ds-space-4) var(--ds-space-1); scrollbar-width: none; }
.albums::-webkit-scrollbar { display: none; }
.albums.is-open { flex-wrap: wrap; }
.album { position: relative; flex: none; width: 104px; }
.album-open { display: block; width: 100%; padding: 0; border: 0; background: none; font: inherit; text-align: left; color: inherit; cursor: pointer; }
.cover { display: grid; place-items: center; overflow: hidden; height: 78px; margin-bottom: 6px; border-radius: 12px; background: var(--ds-surface-brand); color: var(--azul-principal); transition: box-shadow var(--ds-duration-base) ease; }
.cover img { width: 100%; height: 100%; object-fit: cover; }
.album.active .cover { box-shadow: 0 0 0 2px var(--ds-surface), 0 0 0 4px var(--azul-principal); }
.album-open strong { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: var(--ds-font-sm); font-weight: 500; }
.album.active strong { color: var(--azul-principal); }
.album-open small { font-size: 12px; color: var(--ds-text-muted); }
.is-new .cover { border: 1.5px dashed var(--ds-slate-300); background: none; color: var(--ds-text-muted); }
.is-new:hover .cover { border-color: var(--azul-principal); color: var(--azul-principal); }
.album-menu { position: absolute; top: 4px; right: 4px; opacity: 0; transition: opacity var(--ds-duration-base) ease; }
.album:hover .album-menu, .album.active .album-menu, .album-menu:focus-within { opacity: 1; }
.album-menu :deep(.btn-icon) { width: 28px; height: 28px; padding: 0; border: 0; border-radius: 8px; background: color-mix(in srgb, var(--branco) 90%, transparent); color: var(--ds-slate-700); }
.link { padding: 0; border: 0; background: none; font: inherit; font-size: var(--ds-font-sm); font-weight: 500; color: var(--azul-principal); cursor: pointer; }
.all-albums { margin: 6px var(--ds-space-4) 0; }

.picker-tools { display: flex; align-items: center; gap: var(--ds-space-2); padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-2); }
.picker-tools strong { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: var(--ds-font-base); font-weight: 600; }
.album-line { margin-top: 8px; }
.only-phone { display: none; }
.selecting :deep(h2) { white-space: nowrap; }
/* Com a busca aberta, "Selecionar" dá lugar ao campo quando o bloco é estreito. */
@container (max-width: 760px) { .tools:has(.search) .select { display: none; } }
.is-delete { color: var(--ds-red-600); }

.day { padding: 0 var(--ds-space-4) var(--ds-space-4); }
.albums ~ .day:first-of-type { padding-top: var(--ds-space-2); }
h3 { display: flex; align-items: baseline; gap: 8px; margin: 0; padding: 6px 0 10px; font-size: var(--ds-font-base); font-weight: 600; }
h3 small { font-size: var(--ds-font-sm); font-weight: 400; color: var(--ds-text-muted); }
.media-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(142px, 1fr)); gap: 10px; }
.waiting { aspect-ratio: 1; }
.media-card { position: relative; min-width: 0; }
.media-open { display: block; width: 100%; padding: 0; border: 0; border-radius: 12px; background: none; font: inherit; color: inherit; cursor: pointer; }
.media-open:disabled { cursor: default; }
.media-image { position: relative; display: grid; place-items: center; overflow: hidden; aspect-ratio: 1; border-radius: 12px; background: var(--ds-slate-100); transition: transform var(--ds-duration-base) var(--ds-ease-out), box-shadow var(--ds-duration-base) ease; }
.media-image img { width: 100%; height: 100%; object-fit: cover; }
.document { display: grid; justify-items: center; gap: 8px; max-width: 100%; padding: var(--ds-space-3); font-size: var(--ds-font-sm); text-align: center; color: var(--ds-text-muted); }
.document span { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow-wrap: anywhere; color: var(--ds-text); }
.badge { position: absolute; bottom: 8px; left: 8px; overflow: hidden; max-width: calc(100% - 16px); padding: 3px 8px; border-radius: 999px; background: color-mix(in srgb, var(--branco) 92%, transparent); white-space: nowrap; text-overflow: ellipsis; font-size: 12px; font-weight: 500; color: var(--ds-slate-700); transition: opacity var(--ds-duration-base) ease; }
.caption { position: absolute; inset: auto 0 0; padding: 28px 10px 10px; background: linear-gradient(transparent, color-mix(in srgb, var(--ds-slate-900) 72%, transparent)); font-size: 12px; line-height: 1.35; text-align: left; color: var(--branco); opacity: 0; transition: opacity var(--ds-duration-base) ease; }
.check-circle { position: absolute; top: 8px; right: 8px; display: grid; place-items: center; width: 24px; height: 24px; border: 2px solid var(--branco); border-radius: 50%; background: color-mix(in srgb, var(--ds-slate-900) 28%, transparent); font-size: 12px; font-weight: 700; color: var(--branco); }
.chosen .check-circle { background: var(--azul-principal); }
.chosen .media-image { box-shadow: 0 0 0 2px var(--ds-surface), 0 0 0 4px var(--azul-principal); transform: scale(.95); }
.excluded .media-image img { opacity: .45; }
.renew-image { width: 100%; min-height: 36px; padding: 0; border: 0; background: none; font: inherit; font-size: var(--ds-font-sm); font-weight: 500; color: var(--azul-principal); cursor: pointer; }
@media (hover: hover) {
  .media-card:not(.picking) .media-open:hover .caption, .media-open:focus-visible .caption { opacity: 1; }
  .media-card:not(.picking) .media-open:hover:has(.caption) .badge { opacity: 0; }
  .album-open:hover:not(.is-new) .cover { box-shadow: 0 0 0 2px var(--ds-surface), 0 0 0 4px var(--ds-brand-200); }
  .album.active .album-open:hover .cover { box-shadow: 0 0 0 2px var(--ds-surface), 0 0 0 4px var(--azul-principal); }
}
button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
.pages { padding: 0 var(--ds-space-4) var(--ds-space-4); }

.note { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); min-height: 240px; padding: var(--ds-space-4); text-align: center; }
.note strong { font-size: var(--ds-font-base); font-weight: 600; }
.note p { max-width: 340px; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
p { margin: 0; }
.feedback { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--ds-space-2) var(--ds-space-3); margin: 0 var(--ds-space-4) var(--ds-space-3); padding: 10px var(--ds-space-3); border-radius: 12px; background: var(--ds-amber-50); font-size: var(--ds-font-sm); line-height: 1.45; color: var(--ds-amber-700); }
.feedback p { flex: 1 1 200px; min-width: 0; }
.drop-zone { position: absolute; inset: 0; z-index: 20; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; border: 2px dashed var(--ds-blue-400); border-radius: 16px; background: color-mix(in srgb, var(--ds-brand-75) 96%, transparent); color: var(--azul-principal); pointer-events: none; }
.gallery-form { display: grid; gap: 18px; font-size: 14px; color: var(--ds-slate-600); }
.gallery-form p { line-height: 1.6; }
.gallery-form label { display: grid; gap: 7px; font-size: 13px; }
.gallery-form input { padding: 10px 12px; border: 1px solid var(--ds-slate-300); border-radius: 8px; font: inherit; }
.form-actions { display: flex; justify-content: flex-end; gap: 8px; }
.form-error { font-size: 13px; color: var(--ds-red-700); }

/* Escolher da galeria (dentro de GalleryPickerModal): rodapé fixo com a escolha. */
.picker { min-height: 100%; }
.picker .scroll { overflow: visible; }
.picker-footer {
  position: sticky;
  bottom: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: auto;
  padding: 14px 24px;
  background: var(--branco);
  border-top: 1px solid var(--ds-border-subtle);
  z-index: 3;
}
.picker-footer .picker-btn {
  flex-shrink: 0;
}
.picker-tray {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.tray-thumb {
  position: relative;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 2px solid var(--azul-principal);
  border-radius: 9px;
  overflow: hidden;
  background: var(--ds-slate-100);
  cursor: pointer;
}
.tray-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.tray-thumb span {
  position: absolute;
  top: 2px;
  left: 2px;
  min-width: 15px;
  height: 15px;
  border-radius: 999px;
  background: var(--azul-principal);
  color: var(--branco);
  font-size: 9px;
  font-weight: 700;
  display: grid;
  place-items: center;
}
.tray-thumb svg {
  position: absolute;
  inset: 0;
  margin: auto;
  padding: 4px;
  border-radius: 999px;
  background: var(--ds-red-600);
  color: var(--branco);
  opacity: 0;
  transition: opacity 0.15s;
}
.tray-thumb:hover svg,
.tray-thumb:focus-visible svg {
  opacity: 1;
}
.tray-more {
  font-size: 12px;
  font-weight: 600;
  color: var(--ds-slate-600);
}
.picker-status {
  margin: 0;
  min-width: 0;
  font-size: 13px;
  color: var(--ds-slate-500);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.picker-status.warn {
  color: var(--ds-amber-800);
}
.picker-spacer {
  flex: 1;
}
.media-zoom {
  position: absolute;
  top: 8px;
  left: 8px;
  width: 30px;
  height: 30px;
  border: none;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.94);
  color: var(--ds-slate-700);
  display: grid;
  place-items: center;
  cursor: pointer;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.18);
  opacity: 0;
  transition: opacity 0.15s;
  z-index: 2;
}
.media-card:hover .media-zoom,
.media-zoom:focus-visible {
  opacity: 1;
}

/* Celular: a página rola inteira, três fotos por linha e os filtros atrás de um botão. */
@container (max-width: 620px) {
  .scroll { flex: none; overflow: visible; }
  .albums { padding: var(--ds-space-3) var(--ds-space-3) var(--ds-space-1); }
  .album { width: 92px; }
  .cover { height: 70px; }
  .is-short { width: var(--ds-control-height-md); padding: 0; }
  .is-short span { display: none; }
  .is-short .only-phone { display: block; }
  .frame:has(.search) :deep(header > div) { display: none; }
  .frame:has(.search) .tools { flex: 1; min-width: 0; }
  .picker-tools { padding: var(--ds-space-3); }
  .picker-tools:has(.search) strong { display: none; }
  /* Escolhendo fotos, os botões ficam presos logo abaixo das abas. */
  .selecting :deep(header) { position: sticky; z-index: 5; top: calc(58px - 1.5rem); background: var(--ds-surface); }
  .selecting :deep(header small) { display: none; }
  .day { padding: 0 var(--ds-space-3) var(--ds-space-3); }
  .media-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .badge { bottom: 5px; left: 5px; max-width: calc(100% - 10px); padding: 2px 6px; font-size: 11px; }
  .check-circle { top: 6px; right: 6px; }
}
@media (max-width: 640px) {
  .patient-gallery { min-height: 0; }
  .picker { min-height: 100%; }
  .media-zoom { opacity: 1; }
  .picker-footer { flex-wrap: wrap; gap: 8px; padding: 10px 12px calc(10px + env(safe-area-inset-bottom)); }
  .picker-tray { width: 100%; overflow-x: auto; }
  .picker-status { flex-basis: 100%; white-space: normal; }
  .picker-spacer, .picker-footer .picker-ghost { display: none; }
  .picker-footer .picker-btn { flex: 1; }
}
@media (prefers-reduced-motion: reduce) { .media-image, .badge, .caption { transition: none; } }
</style>

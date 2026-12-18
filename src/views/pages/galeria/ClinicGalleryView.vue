<template>
  <div class="clinic-gallery-page">
    <MediaViewerModal
      :show="!!selectedFile"
      :file="selectedFile"
      @close="selectedFile = null"
    />

    <header class="gallery-header">
      <div>
        <h1 class="page-title">Galeria</h1>
        <p class="page-subtitle">Fotos e arquivos dos atendimentos da clínica</p>
      </div>

      <div class="result-summary">
        <Images :size="18" />
        <span>{{ pagination.total }} itens</span>
      </div>
    </header>

    <section class="filter-bar">
      <AppSearchInput
        v-model="searchFilter"
        class="search-box"
        placeholder="Buscar paciente, tag ou descrição..."
        @update:model-value="handleSearchInput"
      />

      <StyledSelect v-model="selectedCategory" :options="categoryOptions" class="compact-select" prefix="Categoria:" :prefix-icon="FolderOpen" />

      <StyledSelect v-model="selectedFileType" :options="fileTypeOptions" class="compact-select" prefix="Tipo:" :prefix-icon="FileImage" />

      <AppDateRangePicker
        class="period-picker"
        :model-value="dateRange"
        clearable
        @update:model-value="onDateRangeChange"
      />

      <div class="tag-filter" v-click-outside="() => (isTagMenuOpen = false)">
        <button
          type="button"
          class="tag-filter-button ds-control"
          :class="{ active: selectedTags.length > 0, 'is-open': isTagMenuOpen }"
          @click="isTagMenuOpen = !isTagMenuOpen"
        >
          <Filter :size="16" />
          <span>Tags</span>
          <span v-if="selectedTags.length" class="tag-count">{{ selectedTags.length }}</span>
          <ChevronDown :size="14" :class="{ rotated: isTagMenuOpen }" />
        </button>

        <div v-if="isTagMenuOpen" class="tag-menu">
          <div class="tag-menu-header">
            <span>Tags</span>
            <button v-if="selectedTags.length" type="button" @click="clearTags">Limpar</button>
          </div>

          <div class="tag-mode" v-if="selectedTags.length > 1">
            <button :class="{ active: tagMode === 'or' }" @click="setTagMode('or')">Qualquer</button>
            <button :class="{ active: tagMode === 'and' }" @click="setTagMode('and')">Todas</button>
          </div>

          <div class="tag-list">
            <label
              v-for="tag in visibleFilterTags"
              :key="tag.name"
              class="tag-option"
              :class="{ selected: selectedTags.includes(tag.name) }"
            >
              <input v-model="selectedTags" type="checkbox" :value="tag.name" @change="reloadFirstPage" />
              <span>{{ tag.name }}</span>
              <small>{{ tag.count }}</small>
            </label>

            <div v-if="visibleFilterTags.length === 0" class="empty-tags">
              Nenhuma tag encontrada
            </div>
          </div>
        </div>
      </div>
    </section>

    <main class="gallery-content">
      <div v-if="store.loading && files.length === 0" class="state-block">
        <LoaderCircle :size="40" class="spin" />
        <span>Carregando galeria...</span>
      </div>

      <div v-else-if="!store.loading && files.length === 0" class="state-block">
        <ImageOff :size="44" />
        <h3>Nenhum item encontrado</h3>
        <p>Altere os filtros para ampliar a busca.</p>
      </div>

      <div v-else class="media-grid" :class="{ muted: store.loading }">
        <article
          v-for="file in files"
          :key="file._id"
          class="media-card"
          @click="openFile(file)"
        >
          <div class="thumb-frame">
            <img
              v-if="file.fileType === 'image' && getThumbnailUrl(file)"
              :src="getThumbnailUrl(file)"
              :alt="file.metadata?.description || file.metadata?.originalName || 'Imagem da galeria'"
              class="thumb-image"
              loading="lazy"
              decoding="async"
              fetchpriority="low"
              @error="onThumbError(file, $event)"
            />
            <div v-else class="file-placeholder">
              <FileText :size="34" />
              <span>{{ fileTypeLabel(file.fileType) }}</span>
            </div>

            <div class="thumb-overlay">
              <span class="date-chip">
                <Calendar :size="12" />
                {{ formatShortDate(file.createdAt) }}
              </span>
              <span class="open-chip">
                <Maximize2 :size="14" />
              </span>
            </div>
          </div>

          <div class="media-info">
            <div class="patient-row">
              <div class="avatar">{{ file.patient?.name?.charAt(0)?.toUpperCase() || 'P' }}</div>
              <div class="patient-details">
                <button v-if="can('pacientes.view')" type="button" class="patient-name" :title="file.patient?.name || 'Paciente'" @click.stop="goToPatient(file.patient?._id)">
                  {{ file.patient?.name || 'Paciente' }}
                </button>
                <span v-else class="patient-name patient-name-static">{{ file.patient?.name || 'Paciente' }}</span>
                <span class="appointment-date">
                  {{ formatAppointment(file.appointment) }}
                </span>
              </div>
            </div>

            <p v-if="file.metadata?.description" class="description">
              {{ file.metadata.description }}
            </p>

            <div v-if="visibleGalleryTags(file.metadata?.tags).length" class="tag-row">
              <button
                v-for="tag in visibleGalleryTags(file.metadata?.tags).slice(0, 3)"
                :key="tag"
                type="button"
                class="mini-tag"
                @click.stop="toggleTag(tag)"
              >
                {{ tag }}
              </button>
              <span v-if="visibleGalleryTags(file.metadata?.tags).length > 3" class="more-tags">
                +{{ visibleGalleryTags(file.metadata?.tags).length - 3 }}
              </span>
            </div>
          </div>
        </article>
      </div>
    </main>

    <AppPagination
      v-if="pagination.totalPages > 1"
      :current-page="pagination.page"
      :total-pages="pagination.totalPages"
      :total-items="pagination.total"
      :limit="pagination.limit"
      @page-change="changePage"
    />
  </div>
</template>

<script setup>
import AppDateRangePicker from '@/components/global/AppDateRangePicker.vue'
import AppPagination from '@/components/global/AppPagination.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useDebounceFn } from '@vueuse/core'
import { Calendar, ChevronDown, FileImage, FileText, Filter, FolderOpen, ImageOff, Images, LoaderCircle, Maximize2 } from 'lucide-vue-next'
import { useGalleryStore } from '@/stores/gallery'
import { usePermissions } from '@/composables/usePermissions'
import StyledSelect from '@/components/global/StyledSelect.vue'
import MediaViewerModal from '@/views/pages/pacientes/components/MediaViewerModal.vue'
import { isAutomaticGalleryTag, visibleGalleryTags } from '@/utils/galleryTags'
import { applyGalleryDelivery, galleryImageCandidates, recoverGalleryImage, revokeGalleryObjectUrl } from '@/utils/galleryImage'

const router = useRouter()
const { can } = usePermissions()
const store = useGalleryStore()

const searchFilter = ref('')
const selectedCategory = ref('imagens')
const selectedFileType = ref('image')
const selectedTags = ref([])
const tagMode = ref('or')
const dateRange = ref(null)
const isTagMenuOpen = ref(false)
const selectedFile = ref(null)
const thumbSrc = ref({})
const thumbFailed = new Map()
const thumbBusy = new Set()

const categoryOptions = [
  { value: 'imagens', label: 'Imagens' },
  { value: 'documentos', label: 'Documentos' },
  { value: 'all', label: 'Tudo' },
]

const fileTypeOptions = [
  { value: 'image', label: 'Fotos' },
  { value: 'pdf', label: 'PDFs' },
  { value: 'document', label: 'Documentos' },
  { value: 'all', label: 'Todos' },
]

const files = computed(() => store.clinicGallery.files || [])
const availableTags = computed(() => store.clinicGallery.tags || [])
const visibleFilterTags = computed(() => availableTags.value.filter((tag) => !isAutomaticGalleryTag(tag.name)))
const pagination = computed(() => store.clinicGallery.pagination || {
  total: 0,
  page: 1,
  limit: 30,
  totalPages: 1,
})

function formatFilterDate(date) {
  if (!date) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function onDateRangeChange(value) {
  dateRange.value = value
  if (!value || (value[0] && value[1])) loadGallery(1)
}

function currentParams(page = pagination.value.page || 1) {
  return {
    page,
    limit: pagination.value.limit || 30,
    search: searchFilter.value.trim(),
    tags: selectedTags.value,
    tagMode: tagMode.value,
    category: selectedCategory.value,
    fileType: selectedFileType.value,
    from: dateRange.value?.[1] ? formatFilterDate(dateRange.value[0]) : '',
    to: dateRange.value?.[0] ? formatFilterDate(dateRange.value?.[1]) : '',
  }
}

function loadGallery(page = 1) {
  store.fetchClinicGallery(currentParams(page))
}

function loadTags() {
  store.fetchClinicTags({
    category: selectedCategory.value,
    fileType: selectedFileType.value,
  })
}

const handleSearchInput = useDebounceFn(() => {
  loadGallery(1)
}, 450)

function reloadFirstPage() {
  loadGallery(1)
}

watch([selectedCategory, selectedFileType], () => {
  selectedTags.value = []
  tagMode.value = 'or'
  loadTags()
  loadGallery(1)
})

onMounted(() => {
  loadTags()
  loadGallery(1)
})

function clearTags() {
  selectedTags.value = []
  tagMode.value = 'or'
  loadGallery(1)
}

function setTagMode(mode) {
  tagMode.value = mode
  loadGallery(1)
}

function toggleTag(tag) {
  const normalized = String(tag || '').toLowerCase()
  if (!normalized) return
  if (selectedTags.value.includes(normalized)) {
    selectedTags.value = selectedTags.value.filter((item) => item !== normalized)
  } else {
    selectedTags.value = [...selectedTags.value, normalized]
  }
  loadGallery(1)
}

async function openFile(file) {
  const result = await store.fetchGalleryItem(file._id)
  const fullFile = result.success ? result.data : file

  if (fullFile.fileType === 'image') {
    selectedFile.value = fullFile
    return
  }

  if (fullFile.signedUrl) {
    window.open(fullFile.signedUrl, '_blank', 'noopener')
  }
}

function goToPatient(patientId) {
  if (patientId) {
    router.push({ name: 'detalhes-paciente', params: { id: patientId } })
  }
}

function changePage(page) {
  if (page < 1 || page > pagination.value.totalPages) return
  loadGallery(page)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function formatShortDate(dateString) {
  if (!dateString) return '--'
  return new Date(dateString).toLocaleDateString('pt-BR')
}

function formatAppointment(appointment) {
  if (!appointment) return 'Sem atendimento vinculado'
  const date = appointment.startTime
    ? new Date(appointment.startTime).toLocaleDateString('pt-BR')
    : null
  return [appointment.type || 'Atendimento', date].filter(Boolean).join(' - ')
}

function fileTypeLabel(type) {
  const labels = {
    pdf: 'PDF',
    document: 'Documento',
    other: 'Arquivo',
    image: 'Imagem',
  }
  return labels[type] || 'Arquivo'
}

function getThumbnailUrl(file) {
  return thumbSrc.value[file?._id] || galleryImageCandidates(file, 'thumb')[0] || ''
}
async function onThumbError(file, event) {
  if (!file?._id || thumbBusy.has(file._id)) return
  const current = getThumbnailUrl(file)
  const attribute = event?.target?.getAttribute?.('src')
  if (attribute && attribute !== current) return
  const failed = thumbFailed.get(file._id) || new Set()
  thumbFailed.set(file._id, failed)
  if (current) failed.add(current)
  thumbBusy.add(file._id)
  try {
    const result = await recoverGalleryImage({
      file,
      failed,
      prefer: 'thumb',
      refresh: async () => {
        const response = await store.fetchGalleryItem(file._id)
        if (!response.success) throw new Error(response.error || 'Não foi possível carregar a imagem.')
        return response.data
      },
    })
    if (result?.file) applyGalleryDelivery(file, result.file, file.createdAt)
    if (result?.url) {
      revokeGalleryObjectUrl(thumbSrc.value[file._id])
      thumbSrc.value = { ...thumbSrc.value, [file._id]: result.url }
      return
    }
  } finally {
    thumbBusy.delete(file._id)
  }
}
</script>

<style scoped>
.clinic-gallery-page {
  min-width: 0;
}

.gallery-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.page-title {
  font-size: 2rem;
  line-height: 1.2;
  font-weight: 700;
  color: var(--ds-slate-800);
  margin: 0;
}

.page-subtitle {
  margin: 0.25rem 0 0;
  color: var(--ds-slate-500);
  font-size: 0.95rem;
}

.result-summary {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 38px;
  padding: 0 0.75rem;
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.5rem;
  background: var(--branco);
  color: var(--ds-slate-600);
  font-weight: 600;
  font-size: 0.875rem;
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 1rem;
  background: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 1rem;
  flex-wrap: nowrap;
  margin-bottom: 1.5rem;
}

.search-box {
  flex: 1 1 300px;
  min-width: 180px;
  max-width: 460px;
}

.compact-select {
  width: 150px;
  flex: 0 0 150px;
}

.period-picker {
  width: max-content;
  flex: 0 0 auto;
}

.select-prefix {
  color: var(--ds-slate-500);
  margin-right: 0.25rem;
}

.tag-filter {
  position: relative;
  flex: 0 0 auto;
}

.tag-filter-button {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0 var(--ds-control-padding-x);
  /* Borda, raio, altura, hover e foco: .ds-control (mesmo visual dos selects ao lado). */
  color: var(--ds-slate-600);
  font-weight: 500;
  font-size: 0.875rem;
  cursor: pointer;
}

.tag-filter-button.active {
  border-color: var(--ds-brand-200);
  background: var(--ds-brand-75);
  color: var(--azul-principal);
}

.tag-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 0.35rem;
  border-radius: 999px;
  background: var(--azul-principal);
  color: var(--branco);
  font-size: 0.7rem;
}

.rotated {
  transform: rotate(180deg);
}

.tag-menu {
  position: absolute;
  top: calc(100% + 0.5rem);
  right: 0;
  width: 280px;
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.5rem;
  background: var(--branco);
  box-shadow: 0 18px 42px rgba(15, 23, 42, 0.14);
  z-index: 50;
  overflow: hidden;
}

.tag-menu-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 42px;
  padding: 0 0.9rem;
  border-bottom: 1px solid var(--ds-slate-100);
  color: var(--ds-slate-600);
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
}

.tag-menu-header button {
  border: 0;
  background: transparent;
  color: var(--ds-red-500);
  font-weight: 700;
  cursor: pointer;
}

.tag-mode {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.4rem;
  padding: 0.75rem;
  border-bottom: 1px solid var(--ds-slate-100);
}

.tag-mode button {
  min-height: 32px;
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.4rem;
  background: var(--branco);
  color: var(--ds-slate-500);
  cursor: pointer;
}

.tag-mode button.active {
  background: var(--azul-principal);
  color: var(--branco);
  border-color: var(--azul-principal);
}

.tag-list {
  max-height: 300px;
  overflow-y: auto;
  padding: 0.4rem 0;
}

.tag-option {
  display: grid;
  grid-template-columns: 20px 1fr auto;
  align-items: center;
  gap: 0.6rem;
  min-height: 38px;
  padding: 0 0.9rem;
  cursor: pointer;
  color: var(--ds-slate-700);
  font-size: 0.875rem;
}

.tag-option:hover,
.tag-option.selected {
  background: var(--ds-slate-50);
}

.tag-option input[type='checkbox'] {
  appearance: none;
  -webkit-appearance: none;
  width: 16px;
  height: 16px;
  margin: 0;
  border: 1px solid var(--ds-slate-300);
  border-radius: 4px;
  background: var(--branco);
  display: grid;
  place-content: center;
  cursor: pointer;
  flex-shrink: 0;
}

.tag-option input[type='checkbox']::before {
  content: '';
  width: 10px;
  height: 10px;
  background: var(--branco);
  clip-path: polygon(14% 44%, 0 65%, 50% 100%, 100% 16%, 80% 0%, 43% 62%);
  transform: scale(0);
}

.tag-option input[type='checkbox']:checked {
  background: var(--azul-principal);
  border-color: var(--azul-principal);
}

.tag-option input[type='checkbox']:checked::before {
  transform: scale(1);
}

.tag-option input[type='checkbox']:focus-visible {
  outline: 2px solid var(--azul-principal);
  outline-offset: 2px;
}

.tag-option small {
  color: var(--ds-slate-400);
}

.empty-tags {
  padding: 1rem;
  color: var(--ds-slate-400);
  font-size: 0.875rem;
  text-align: center;
}

.gallery-content {
  min-height: 320px;
}

.state-block {
  min-height: 320px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  color: var(--ds-slate-500);
  text-align: center;
}

.state-block h3 {
  color: var(--ds-slate-700);
  margin: 0;
  font-size: 1.125rem;
}

.state-block p {
  margin: 0;
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.media-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 1rem;
}

.media-grid.muted {
  opacity: 0.65;
  pointer-events: none;
}

.media-card {
  border: 1px solid var(--ds-slate-200);
  border-radius: 1rem;
  background: var(--branco);
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
  content-visibility: auto;
  contain-intrinsic-size: 300px;
}

.media-card:hover {
  transform: translateY(-2px);
  border-color: var(--ds-slate-300);
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.09);
}

.thumb-frame {
  position: relative;
  aspect-ratio: 4 / 3;
  background: var(--ds-slate-200);
  overflow: hidden;
}

.thumb-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.file-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  color: var(--ds-slate-500);
  background: var(--ds-slate-100);
  font-size: 0.875rem;
}

.thumb-overlay {
  position: absolute;
  inset: auto 0 0;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.55rem;
  background: linear-gradient(to top, rgba(15, 23, 42, 0.55), transparent);
}

.date-chip,
.open-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  min-height: 26px;
  padding: 0 0.45rem;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 0.375rem;
  color: var(--branco);
  background: rgba(15, 23, 42, 0.42);
  backdrop-filter: blur(4px);
  font-size: 0.75rem;
}

.open-chip {
  width: 28px;
  justify-content: center;
  padding: 0;
}

.media-info {
  padding: 0.85rem;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}

.patient-row {
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr);
  align-items: center;
  gap: 0.65rem;
}

.patient-details {
  min-width: 0;
}

.avatar {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--ds-indigo-50);
  color: var(--azul-principal);
  font-weight: 700;
}

.patient-name {
  display: block;
  max-width: 100%;
  border: 0;
  background: transparent;
  color: var(--ds-slate-800);
  font-size: 0.9rem;
  font-weight: 700;
  text-align: left;
  padding: 0;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.patient-name:hover {
  color: var(--azul-principal);
}

.appointment-date {
  display: block;
  color: var(--ds-slate-500);
  font-size: 0.75rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.description {
  margin: 0;
  color: var(--ds-slate-600);
  font-size: 0.8125rem;
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.tag-row {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: wrap;
}

.mini-tag,
.more-tags {
  min-height: 24px;
  padding: 0 0.5rem;
  border-radius: 999px;
  background: var(--ds-slate-100);
  color: var(--ds-slate-600);
  border: 1px solid var(--ds-slate-200);
  font-size: 0.72rem;
}

.mini-tag {
  cursor: pointer;
}

.mini-tag:hover {
  color: var(--azul-principal);
  border-color: var(--ds-brand-200);
  background: var(--ds-brand-75);
}

@media (max-width: 900px) {
  .filter-bar {
    flex-wrap: wrap;
  }

  .gallery-header {
    align-items: stretch;
    flex-direction: column;
  }

  .search-box,
  .compact-select,
  .period-picker,
  .tag-filter,
  .tag-filter-button {
    width: 100%;
    max-width: none;
  }

  .compact-select {
    flex-basis: 100%;
  }

  .media-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }
}

@media (max-width: 520px) {
  .media-grid {
    grid-template-columns: 1fr;
  }
}
.patient-name-static { cursor: default; }
.patient-name-static:hover { text-decoration: none; color: inherit; }
</style>

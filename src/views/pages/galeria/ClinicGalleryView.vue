<template>
  <div class="clinic-gallery-page">
    <MediaViewerModal
      :show="!!selectedFile"
      :file="selectedFile"
      :files="viewerFiles"
      strip-label="Galeria da clínica"
      :has-previous="viewerIndex > 0"
      :has-next="viewerIndex >= 0 && viewerIndex < viewerFiles.length - 1"
      @close="selectedFile = null"
      @previous="changeViewer(-1)"
      @next="changeViewer(1)"
      @select="openFile"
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
      <!-- Carregamento: esqueleto na mesma distribuição dos cartões finais -->
      <div v-if="store.loading && files.length === 0" class="skeleton-grid" aria-busy="true" aria-label="Carregando galeria">
        <div v-for="n in 12" :key="n" class="skeleton-card">
          <div class="skeleton-thumb"><AppSkeleton width="100%" height="100%" border-radius="0" /></div>
        </div>
      </div>

      <AppEmptyState
        v-else-if="!store.loading && files.length === 0"
        class="gallery-empty"
        title="Nenhuma foto encontrada"
        text="Altere os filtros acima para ampliar a busca."
      >
        <template #illustration><AttachmentsEmptyIllustration /></template>
      </AppEmptyState>

      <!-- Arquivos agrupados por mês (ordem da API preservada): a grade vira
           uma linha do tempo visual, como uma galeria de verdade. -->
      <template v-else>
        <section v-for="group in groupedFiles" :key="group.key" class="month-group">
          <h2 class="month-title">
            {{ group.label }}
            <span class="month-count">{{ group.files.length }} {{ group.files.length === 1 ? 'item' : 'itens' }}</span>
          </h2>

          <div class="media-grid" :class="{ muted: store.loading }">
            <article
              v-for="file in group.files"
              :key="file._id"
              class="media-card"
              @click="openFile(file)"
            >
              <div class="thumb-frame">
                <img
                  v-if="file.fileType === 'image' && getThumbnailUrl(file) && !thumbUnavailable[file._id]"
                  :src="getThumbnailUrl(file)"
                  :alt="file.metadata?.description || 'Foto da galeria'"
                  class="thumb-image"
                  loading="lazy"
                  decoding="async"
                  fetchpriority="low"
                  @error="onThumbError(file, $event)"
                />
                <div v-else-if="file.fileType === 'image'" class="file-placeholder">
                  <ImageOff :size="34" aria-hidden="true" />
                  <span>{{ thumbUnavailable[file._id] ? 'Imagem indisponível' : 'Sem pré-visualização' }}</span>
                </div>
                <div v-else class="file-placeholder">
                  <FileText :size="34" aria-hidden="true" />
                  <span>{{ fileTypeLabel(file.fileType) }}</span>
                </div>

                <!-- Sem rodapé de texto: no mosaico, a informação só aparece no
                     hover/foco (desktop). No toque, ela está no visualizador. -->
                <div class="thumb-overlay">
                  <div class="thumb-meta">
                    <button v-if="can('pacientes.view')" type="button" class="patient-name" :title="file.patient?.name || 'Paciente'" @click.stop="goToPatient(file.patient?._id)">
                      {{ file.patient?.name || 'Paciente' }}
                    </button>
                    <span v-else class="patient-name patient-name-static">{{ file.patient?.name || 'Paciente' }}</span>
                    <span class="thumb-sub">
                      {{ formatAppointment(file.appointment) }} · {{ formatShortDate(file.createdAt) }}
                    </span>
                    <span v-if="file.metadata?.description" class="thumb-desc">{{ file.metadata.description }}</span>
                    <span v-if="visibleGalleryTags(file.metadata?.tags).length" class="tag-row">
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
                    </span>
                  </div>
                  <span class="open-chip" aria-hidden="true">
                    <Maximize2 :size="14" />
                  </span>
                </div>
              </div>
            </article>
          </div>
        </section>
      </template>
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
import { ChevronDown, FileImage, FileText, Filter, FolderOpen, ImageOff, Images, Maximize2 } from 'lucide-vue-next'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AttachmentsEmptyIllustration from '@/components/pages/appointments/AttachmentsEmptyIllustration.vue'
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
// Miniaturas que falharam mesmo após a recuperação: viram placeholder com
// ícone, nunca o nome do arquivo como texto alternativo visível.
const thumbUnavailable = ref({})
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

// Fotos da página atual para a tira de miniaturas do visualizador: mesma
// lista do mosaico, na mesma ordem — dá para deslizar/setas/teclado entre
// vizinhas e tocar numa miniatura para saltar. A navegação fica dentro da
// página carregada (30 itens), como na galeria do paciente.
const viewerFiles = computed(() => files.value.filter((file) => file.fileType === 'image'))
const viewerIndex = computed(() => viewerFiles.value.findIndex((file) => file._id === selectedFile.value?._id))
let viewerRequestSeq = 0

// Agrupa a página por mês do envio (a API já devolve do mais recente para o
// mais antigo; o grupo preserva essa ordem).
const monthFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })
const groupedFiles = computed(() => {
  const groups = []
  const byKey = new Map()
  for (const file of files.value) {
    const date = file.createdAt ? new Date(file.createdAt) : null
    const valid = date && !Number.isNaN(date.getTime())
    const key = valid ? `${date.getFullYear()}-${date.getMonth()}` : 'sem-data'
    let group = byKey.get(key)
    if (!group) {
      const rawLabel = valid ? monthFormatter.format(date) : 'Sem data'
      group = { key, label: rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1), files: [] }
      byKey.set(key, group)
      groups.push(group)
    }
    group.files.push(file)
  }
  return groups
})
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
  const requestId = ++viewerRequestSeq
  const result = await store.fetchGalleryItem(file._id)
  if (requestId !== viewerRequestSeq) return // deslizou de novo antes da resposta
  const fullFile = result.success ? result.data : file

  if (fullFile.fileType === 'image') {
    selectedFile.value = fullFile
    return
  }

  if (fullFile.signedUrl) {
    window.open(fullFile.signedUrl, '_blank', 'noopener')
  }
}

async function changeViewer(direction) {
  const target = viewerFiles.value[viewerIndex.value + direction]
  if (target) await openFile(target)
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
    thumbUnavailable.value = { ...thumbUnavailable.value, [file._id]: true }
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
  background: var(--ds-surface);
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-lg);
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
  max-width: calc(100vw - 24px);
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface);
  box-shadow: var(--ds-shadow-md);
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

.gallery-empty :deep(.state-cell) {
  padding: 2.5rem 1rem;
}

/* Mosaico estilo galeria de fotos: quadrados encostados, sem moldura de
   cartão nem texto embaixo. A informação mora no hover (desktop) e no
   visualizador (toque). Esqueleto segue a mesma distribuição. */
.skeleton-grid {
  display: grid;
  gap: 3px;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
}

.skeleton-thumb {
  aspect-ratio: 1 / 1;
}

.month-group {
  margin-bottom: 1.75rem;
}

.month-group:last-child {
  margin-bottom: 0;
}

.month-title {
  align-items: baseline;
  color: var(--ds-text);
  display: flex;
  font-size: var(--ds-font-lg);
  font-weight: 600;
  gap: 0.5rem;
  line-height: var(--ds-leading-tight);
  margin: 0 0 0.75rem;
}

.month-count {
  color: var(--ds-text-muted);
  font-size: var(--ds-font-xs);
  font-weight: 500;
}

.media-grid {
  display: grid;
  gap: 3px;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
}

.media-grid.muted {
  opacity: 0.65;
  pointer-events: none;
}

.media-card {
  content-visibility: auto;
  contain-intrinsic-size: 220px;
  cursor: pointer;
  overflow: hidden;
  position: relative;
}

.media-card:focus-visible {
  box-shadow: inset var(--ds-ring);
  outline: none;
}

.thumb-frame {
  aspect-ratio: 1 / 1;
  background: var(--ds-surface-muted);
  overflow: hidden;
  position: relative;
}

.thumb-image {
  display: block;
  height: 100%;
  object-fit: cover;
  transition: transform var(--ds-duration-slow) var(--ds-ease-out);
  width: 100%;
}

.media-card:hover .thumb-image {
  transform: scale(1.06);
}

.file-placeholder {
  align-items: center;
  background: var(--ds-surface-subtle);
  color: var(--ds-text-muted);
  display: flex;
  flex-direction: column;
  font-size: var(--ds-font-xs);
  gap: 0.375rem;
  height: 100%;
  justify-content: center;
  padding: 0.5rem;
  text-align: center;
  width: 100%;
}

/* Overlay de informação: invisível até hover/foco; em telas de toque nem
   aparece (a informação completa abre no visualizador ao tocar na foto). */
.thumb-overlay {
  align-items: flex-end;
  background: linear-gradient(to top, rgba(15, 23, 42, 0.72) 0%, rgba(15, 23, 42, 0.28) 55%, transparent 100%);
  display: flex;
  gap: 0.5rem;
  inset: auto 0 0;
  justify-content: space-between;
  opacity: 0;
  padding: 1.75rem 0.6rem 0.6rem;
  pointer-events: none;
  position: absolute;
  transition: opacity var(--ds-duration-base) var(--ds-ease);
}

.thumb-overlay > * {
  pointer-events: auto;
}

.media-card:hover .thumb-overlay,
.media-card:focus-within .thumb-overlay {
  opacity: 1;
}

.thumb-meta {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.patient-name {
  background: transparent;
  border: 0;
  color: var(--ds-surface);
  cursor: pointer;
  display: block;
  font-size: var(--ds-font-sm);
  font-weight: 600;
  max-width: 100%;
  overflow: hidden;
  padding: 0;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.patient-name:hover {
  text-decoration: underline;
}

.thumb-sub {
  color: rgba(255, 255, 255, 0.78);
  font-size: var(--ds-font-xs);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.thumb-desc {
  color: rgba(255, 255, 255, 0.9);
  display: -webkit-box;
  font-size: var(--ds-font-xs);
  line-height: var(--ds-leading-normal);
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
}

.tag-row {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  margin-top: 0.3rem;
}

.mini-tag,
.more-tags {
  background: rgba(255, 255, 255, 0.18);
  border: 1px solid rgba(255, 255, 255, 0.28);
  border-radius: var(--ds-radius-full);
  color: var(--ds-surface);
  font-size: 0.68rem;
  min-height: 22px;
  padding: 0 0.45rem;
}

.mini-tag {
  cursor: pointer;
}

.mini-tag:hover {
  background: rgba(255, 255, 255, 0.34);
}

.open-chip {
  align-items: center;
  background: rgba(15, 23, 42, 0.45);
  backdrop-filter: blur(4px);
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: var(--ds-radius-xs);
  color: var(--ds-surface);
  display: inline-flex;
  flex-shrink: 0;
  height: 28px;
  justify-content: center;
  width: 28px;
}

@media (hover: none) {
  .thumb-overlay {
    display: none;
  }
}

/* Filtros: uma linha no desktop largo; quebra organizada até virar grade
   2×2 no celular (nada em largura cheia empilhado). */
@media (max-width: 1100px) {
  .filter-bar {
    flex-wrap: wrap;
  }

  .search-box {
    flex: 1 1 260px;
    max-width: none;
  }
}

@media (max-width: 900px) {
  .media-grid,
  .skeleton-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .gallery-header {
    align-items: stretch;
    flex-direction: column;
  }

  .result-summary {
    align-self: flex-start;
  }

  .filter-bar {
    display: grid;
    gap: 0.6rem;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    padding: 0.85rem;
  }

  .search-box {
    flex: none;
    grid-column: 1 / -1;
    max-width: none;
    min-width: 0;
    width: 100%;
  }

  .compact-select {
    flex: none;
    width: 100%;
  }

  .period-picker {
    width: 100%;
  }

  .tag-filter,
  .tag-filter-button {
    width: 100%;
  }

  .month-group {
    margin-bottom: 1.25rem;
  }

  .month-title {
    font-size: var(--ds-font-md);
    margin-bottom: 0.6rem;
  }
}

@media (max-width: 640px) {
  .media-grid,
  .skeleton-grid {
    gap: 2px;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (prefers-reduced-motion: reduce) {
  .thumb-image,
  .thumb-overlay {
    transition: none;
  }

  .media-card:hover .thumb-image {
    transform: none;
  }
}
.patient-name-static { cursor: default; }
.patient-name-static:hover { text-decoration: none; color: inherit; }
</style>

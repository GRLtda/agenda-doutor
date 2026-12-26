<template>
  <div ref="root" class="clinic-gallery-page">
    <MediaViewerModal
      :show="!!selectedFile"
      :file="selectedFile"
      :files="viewerFiles"
      strip-label="Galeria da clínica"
      :total="fileType === 'image' ? pagination.total : 0"
      :has-previous="viewerIndex > 0"
      :has-next="viewerIndex >= 0 && viewerIndex < viewerFiles.length - 1"
      @close="selectedFile = null"
      @previous="changeViewer(-1)"
      @next="changeViewer(1)"
      @select="openFile"
    />

    <header class="page-header">
      <h1>Galeria <small v-if="showTotal">{{ pagination.total }} {{ pagination.total === 1 ? 'item' : 'itens' }}</small></h1>
      <p>Fotos e arquivos dos atendimentos da clínica.</p>
      <div class="tools">
        <PatientSearch v-model="search" title="Buscar na galeria" label="Buscar por paciente, tag ou descrição" placeholder="Paciente ou tag" />
        <GalleryFilter
          v-model:tags="tags" v-model:tag-mode="tagMode" v-model:period="period" v-model:category="category" v-model:type="fileType"
          :tag-options="tagOptions" :tag-limit="8" :category-options="CATEGORIES" :type-options="FILE_TYPES" :count="applied.length" @clear="clearFilters"
        />
      </div>
    </header>

    <AppliedFilters v-if="applied.length" class="applied" :items="applied" @remove="removeFilter" @clear="clearFilters" />

    <main class="gallery-content">
      <!-- Carregamento: esqueleto na mesma distribuição dos cartões finais -->
      <div v-if="isWaiting" aria-busy="true" aria-label="Carregando galeria">
        <div class="month-title"><AppSkeleton width="168px" height="1.25em" /></div>
        <div class="skeleton-grid">
          <div v-for="n in 12" :key="n" class="skeleton-thumb"><AppSkeleton width="100%" height="100%" border-radius="0" /></div>
        </div>
      </div>

      <div v-else-if="error && !files.length" class="note" role="alert">
        <strong>Não carregou</strong>
        <p>{{ error }}</p>
        <AppButton size="sm" variant="outline" @click="load()">Tentar de novo</AppButton>
      </div>

      <div v-else-if="!files.length" class="note">
        <AppEmptyState class="empty" :title="emptyText.title" :text="emptyText.text">
          <template #illustration><AttachmentsEmptyIllustration /></template>
        </AppEmptyState>
        <AppButton v-if="isFiltered" size="sm" variant="outline" @click="clearAll">Limpar {{ applied.length ? 'filtros' : 'busca' }}</AppButton>
      </div>

      <!-- Arquivos agrupados por mês (ordem da API preservada): a grade vira
           uma linha do tempo visual, como uma galeria de verdade. -->
      <template v-else>
        <section v-for="(group, index) in groupedFiles" :key="group.key" class="month-group">
          <h2 class="month-title">
            {{ group.label }}
            <!-- O último mês ainda pode ter mais fotos por vir: só mostra o total quando ele está completo. -->
            <span v-if="!hasMore || index < groupedFiles.length - 1" class="month-count">{{ group.files.length }} {{ group.files.length === 1 ? 'item' : 'itens' }}</span>
          </h2>

          <div class="media-grid" :class="{ muted: isReplacing }">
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
                        @click.stop="toggleTag(tag.toLowerCase())"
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

        <!-- A galeria cresce ao descer; o marcador fica acima do fim para a próxima parte chegar antes. -->
        <div v-if="hasMore" class="more">
          <span ref="end" class="marker" aria-hidden="true" />
          <AppButton v-if="error" size="sm" variant="outline" @click="load('more')">Não carregou. Tentar de novo</AppButton>
          <AppSkeleton v-else width="140px" height="14px" />
        </div>
      </template>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useElementVisibility } from '@vueuse/core'
import { FileText, ImageOff, Maximize2 } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import AppliedFilters from '@/components/global/AppliedFilters.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import GalleryFilter from '@/components/pages/patients/GalleryFilter.vue'
import { clinicDateRange } from '@/api/gallery'
import AttachmentsEmptyIllustration from '@/components/pages/appointments/AttachmentsEmptyIllustration.vue'
import { useGalleryStore } from '@/stores/gallery'
import { usePermissions } from '@/composables/usePermissions'
import MediaViewerModal from '@/views/pages/pacientes/components/MediaViewerModal.vue'
import { isAutomaticGalleryTag, visibleGalleryTags } from '@/utils/galleryTags'
import { tagLabel } from '@/utils/galleryPhoto'
import { periodLabel, periodShortcut } from '@/utils/periodLabel'
import { applyGalleryDelivery, galleryImageCandidates, recoverGalleryImage, revokeGalleryObjectUrl } from '@/utils/galleryImage'

const router = useRouter()
const { can } = usePermissions()
const store = useGalleryStore()

const CATEGORIES = [{ value: 'imagens', label: 'Imagens' }, { value: 'documentos', label: 'Documentos' }, { value: 'all', label: 'Tudo' }]
const FILE_TYPES = [{ value: 'image', label: 'Fotos' }, { value: 'pdf', label: 'PDFs' }, { value: 'document', label: 'Documentos' }, { value: 'all', label: 'Todos' }]

const root = ref(null)
const search = ref('')
const category = ref('imagens')
const fileType = ref('image')
const tags = ref([])
const tagMode = ref('or')
const period = ref(null)
const selectedFile = ref(null)
const thumbSrc = ref({})
// Miniaturas que falharam mesmo após a recuperação: viram placeholder com
// ícone, nunca o nome do arquivo como texto alternativo visível.
const thumbUnavailable = ref({})
const thumbFailed = new Map()
const thumbBusy = new Set()

const files = computed(() => store.clinicGallery.files || [])

// Fotos já carregadas para a tira de miniaturas do visualizador: mesma
// lista do mosaico, na mesma ordem — dá para deslizar/setas/teclado entre
// vizinhas e tocar numa miniatura para saltar. Perto do fim, a próxima parte
// é buscada sozinha.
const viewerFiles = computed(() => files.value.filter((file) => file.fileType === 'image'))
const viewerIndex = computed(() => viewerFiles.value.findIndex((file) => file._id === selectedFile.value?._id))
let viewerRequestSeq = 0

// Agrupa por mês do envio (a API já devolve do mais recente para o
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
const pagination = computed(() => store.clinicGallery.pagination)
const hasMore = computed(() => pagination.value.page < pagination.value.totalPages)

// ---- Filtros ----
const tagOptions = computed(() => store.clinicGallery.tags.filter(({ name }) => !isAutomaticGalleryTag(name)).map(({ name, count }) => ({ value: name, label: tagLabel(name), count })))
// Só em Imagens a tela começa pelas fotos; nas outras categorias, mostra todos os tipos.
const usualType = computed(() => (category.value === 'imagens' ? 'image' : 'all'))
const labelIn = (options, value) => options.find((option) => option.value === value)?.label
const applied = computed(() => [
  ...(category.value !== 'imagens' ? [{ key: 'category', label: `Categoria: ${labelIn(CATEGORIES, category.value)}` }] : []),
  ...(fileType.value !== usualType.value ? [{ key: 'type', label: `Tipo: ${labelIn(FILE_TYPES, fileType.value)}` }] : []),
  ...(period.value ? [{ key: 'period', label: periodShortcut(period.value) || periodLabel(period.value) }] : []),
  ...tags.value.map((tag, i) => ({ key: `tag:${tag}`, label: tagLabel(tag), before: i ? (tagMode.value === 'and' ? 'e' : 'ou') : '' })),
])
const isFiltered = computed(() => Boolean(search.value.trim() || applied.value.length))
function removeFilter(key) {
  if (key === 'category') category.value = 'imagens'
  else if (key === 'type') fileType.value = usualType.value
  else if (key === 'period') period.value = null
  else toggleTag(key.slice('tag:'.length))
}
function clearFilters() {
  category.value = 'imagens'
  fileType.value = 'image'
  tags.value = []
  tagMode.value = 'or'
  period.value = null
}
function clearAll() { search.value = ''; clearFilters() }
function toggleTag(tag) { tags.value = tags.value.includes(tag) ? tags.value.filter((item) => item !== tag) : [...tags.value, tag] }

// ---- Carregar ---- 'new' troca o mosaico; 'more' junta a próxima parte embaixo.
const mode = ref('new')
const error = ref('')
const busy = ref(false)
const isReplacing = computed(() => busy.value && mode.value === 'new')
const isWaiting = computed(() => isReplacing.value && !files.value.length)
const showTotal = computed(() => !isWaiting.value && files.value.length > 0)
const emptyText = computed(() => {
  const term = search.value.trim()
  if (term) return { title: 'Nada encontrado', text: `Nada com “${term}”. Confira o nome do paciente, a tag ou a descrição.` }
  if (applied.value.length) return { title: 'Nada com esses filtros', text: 'Tire um filtro para ver mais.' }
  return { title: 'Nenhuma foto ainda', text: 'As fotos dos atendimentos aparecem aqui, separadas por mês.' }
})
let searchTimer = 0
function stopSearch() { clearTimeout(searchTimer); searchTimer = 0 }
async function load(next = 'new') {
  if (next === 'new') stopSearch()
  mode.value = next
  error.value = ''
  busy.value = true
  if (next === 'new' && root.value?.getBoundingClientRect().top < 0) root.value.scrollIntoView({ block: 'start' })
  const result = await store.fetchClinicGallery({
    page: next === 'more' ? pagination.value.page + 1 : 1,
    limit: pagination.value.limit || 30,
    search: search.value.trim().slice(0, 80),
    tags: tags.value,
    tagMode: tagMode.value,
    category: category.value,
    fileType: fileType.value,
    ...clinicDateRange(period.value),
  }, { append: next === 'more' })
  if (result.stale) return
  if (!result.success) error.value = result.error
  busy.value = false
}
const loadTags = () => store.fetchClinicTags({ category: category.value, fileType: fileType.value })
const canLoadMore = () => hasMore.value && !busy.value && !searchTimer && !error.value

watch(search, () => { stopSearch(); searchTimer = setTimeout(load, 300) })
watch(category, () => { fileType.value = usualType.value })
// Cada categoria e tipo tem as próprias tags.
watch([category, fileType], () => { tags.value = []; tagMode.value = 'or'; loadTags() })
watch([category, fileType, tags, tagMode, period], () => load())
const end = ref(null)
const endVisible = useElementVisibility(end)
// O aviso de "visível" chega depois da parte nova entrar; medir na hora evita puxar tudo de uma vez.
const isNearEnd = () => end.value?.getBoundingClientRect().top < window.innerHeight
watch([endVisible, busy], () => { if (isNearEnd() && canLoadMore()) load('more') }, { flush: 'post' })
watch(viewerIndex, (index) => { if (index >= viewerFiles.value.length - 5 && index >= 0 && canLoadMore()) load('more') })
onMounted(() => { loadTags(); load() })
onUnmounted(stopSearch)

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
:global(.app-layout .main-content:has(.clinic-gallery-page)) { background-color: var(--ds-surface); }
.clinic-gallery-page { min-width: 0; font-family: var(--fonte-principal); color: var(--ds-text); }
.page-header { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; column-gap: var(--ds-space-4); margin-bottom: var(--ds-space-5); }
h1 { margin-bottom: 2px; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
h1 small { margin-left: var(--ds-space-1); font-size: var(--ds-font-sm); font-weight: 500; letter-spacing: 0; font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.page-header p { margin: 0; font-size: var(--ds-font-base); color: var(--ds-text-muted); }
.tools { display: flex; grid-area: 1 / 2 / span 2; align-items: center; gap: var(--ds-space-2); }
.applied { margin: calc(var(--ds-space-2) * -1) 0 var(--ds-space-4); }
.gallery-content { min-height: 320px; }
.note { display: flex; flex-direction: column; align-items: center; gap: var(--ds-space-3); padding: var(--ds-space-8, 2rem) var(--ds-space-4); text-align: center; }
.note strong { font-size: var(--ds-font-base); font-weight: 600; }
.note > p { max-width: 340px; margin: 0; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
.note .empty { padding: 0; }
.more { position: relative; display: grid; place-items: center; min-height: 48px; }
.marker { position: absolute; bottom: 0; width: 1px; height: 900px; pointer-events: none; }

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

@media (max-width: 900px) {
  .media-grid,
  .skeleton-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  /* A frase desce para a linha de baixo; a busca aberta fica com a linha do título. */
  .page-header { column-gap: var(--ds-space-2); margin-bottom: var(--ds-space-4); }
  .page-header p { grid-column: 1 / -1; margin-top: var(--ds-space-1); }
  .tools { grid-area: 1 / 2; }
  .page-header:has(.search) h1 { display: none; }
  .page-header:has(.search) .tools { grid-column: 1 / -1; }

  .month-group {
    margin-bottom: 1.25rem;
  }

  .month-title {
    font-size: var(--ds-font-md);
    margin-bottom: 0.6rem;
  }
}

@media (max-width: 640px) {
  .media-card { contain-intrinsic-size: auto 118px; }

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

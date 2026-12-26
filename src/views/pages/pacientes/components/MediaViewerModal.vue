<template>
  <Teleport to="body">
    <Transition name="mv-fade">
      <div v-if="show && file" class="image-viewer-overlay mv" role="dialog" aria-modal="true" :aria-label="title">
        <header class="mv-head">
          <button type="button" class="mv-back" :aria-label="`Voltar: ${backLabel}`" @click="$emit('close')"><ArrowLeft :size="18" /><span>{{ backLabel }}</span></button>
          <span class="mv-head-sep"></span>
          <div class="mv-head-text">
            <strong>{{ title }}</strong>
            <span>{{ subtitle }}</span>
          </div>
          <span class="mv-spacer"></span>
          <div v-if="compare" class="mv-seg" role="group" aria-label="Modo de comparação">
            <button type="button" :class="{ 'is-on': compareMode === 'side' }" :aria-pressed="compareMode === 'side' ? 'true' : 'false'" @click="compareMode = 'side'">Lado a lado</button>
            <button type="button" :class="{ 'is-on': compareMode === 'slide' }" :aria-pressed="compareMode === 'slide' ? 'true' : 'false'" @click="compareMode = 'slide'">Deslizar</button>
          </div>
          <button v-if="canCompare" type="button" class="mv-btn mv-hide-m" :class="{ 'is-soft': compare }" @click="toggleCompare"><Columns2 :size="16" />{{ compare ? 'Sair da comparação' : 'Comparar' }}</button>
          <button type="button" class="mv-btn mv-hide-m" :disabled="downloading" @click="download"><Download :size="16" />{{ downloading ? 'Baixando…' : 'Baixar' }}</button>
          <div ref="moreRoot" class="mv-more-wrap">
            <button type="button" class="mv-btn is-icon" aria-label="Mais ações" aria-haspopup="menu" :aria-expanded="moreOpen ? 'true' : 'false'" @click="moreOpen = !moreOpen"><MoreHorizontal :size="18" /></button>
            <div v-if="moreOpen" class="mv-menu" role="menu">
              <button type="button" role="menuitem" @click="openOriginal"><ExternalLink :size="15" />Abrir original em nova aba</button>
              <button v-if="canCompare" type="button" role="menuitem" class="mv-show-m" @click="moreOpen = false; toggleCompare()"><Columns2 :size="15" />{{ compare ? 'Sair da comparação' : 'Comparar' }}</button>
              <button v-if="deletable" type="button" role="menuitem" class="is-danger" @click="moreOpen = false; $emit('delete', file)"><Trash2 :size="15" />Excluir foto</button>
            </div>
          </div>
          <button type="button" class="mv-btn is-icon is-ghost mv-hide-m" aria-label="Fechar" @click="$emit('close')"><X :size="20" /></button>
        </header>

        <div class="mv-body">
          <div class="mv-left">
            <!-- uma foto -->
            <div
              v-show="!compare"
              ref="stage"
              class="viewer-main mv-stage"
              @wheel.prevent="onWheel"
              @pointerdown="onStageDown"
              @pointerup="onStageUp"
            >
              <div v-if="isLoading" class="image-loading"><Loader2 :size="36" class="spinner" /></div>
              <div v-if="imageError" class="viewer-error" role="alert"><span>{{ imageError }}</span><button type="button" @click="retryImage">Tentar novamente</button></div>
              <img
                :src="imageUrl"
                :alt="file.metadata?.description || file.metadata?.originalName || 'Foto do paciente'"
                class="fullscreen-image mv-photo"
                :class="{ loaded: !isLoading }"
                :style="photoStyle"
                draggable="false"
                @dragstart.prevent
                @dblclick="setZoom(zoom > 1 ? 1 : 2)"
                @pointerdown="startPan"
                @pointermove="pan"
                @pointerup="dragging = false"
                @pointercancel="dragging = false"
                @load="onImageLoad"
                @error="onImageError"
              />
              <template v-if="hasPrevious || hasNext">
                <button v-if="hasPrevious" type="button" class="mv-arrow is-left" aria-label="Imagem anterior" @click="$emit('previous')"><ChevronLeft :size="20" /></button>
                <button v-if="hasNext" type="button" class="mv-arrow is-right" aria-label="Próxima imagem" @click="$emit('next')"><ChevronRight :size="20" /></button>
              </template>
            </div>

            <!-- comparar -->
            <div v-if="compare" class="mv-compare" :class="`is-${compareMode}`" @wheel.prevent="onWheel">
              <template v-if="compareMode === 'side'">
                <figure v-for="side in compareSides" :key="side.key" class="mv-cmp-col">
                  <figcaption>
                    <span class="mv-cmp-pill" :class="`is-${side.key}`">{{ side.label }}</span>
                    <strong>{{ side.date }}</strong>
                    <span class="mv-cmp-meta">{{ side.meta }}</span>
                    <span class="mv-spacer"></span>
                    <button v-if="side.key === 'before'" type="button" class="mv-mini" :class="{ 'is-soft': choosingBefore }" @click="choosingBefore = !choosingBefore"><Repeat :size="13" />{{ choosingBefore ? 'Escolha abaixo' : 'Trocar foto' }}</button>
                  </figcaption>
                  <div class="mv-cmp-frame" @pointerdown="gestureDown($event, false)" @pointermove="gestureMove($event, false)" @pointerup="gestureUp" @pointercancel="gestureUp">
                    <img :src="side.url" :alt="`${side.label} · ${side.date}`" :style="photoStyle" draggable="false" @dragstart.prevent />
                  </div>
                </figure>
              </template>
              <template v-else>
                <div class="mv-slide-head">
                  <span class="mv-slide-side"><span class="mv-cmp-pill is-before">ANTES</span><strong>{{ mobile ? compareSides[0].short : compareSides[0].date }}</strong></span>
                  <button type="button" class="mv-mini" :class="{ 'is-soft': choosingBefore, 'is-icon-m': mobile }" :aria-label="choosingBefore ? 'Cancelar a troca da foto de antes' : 'Trocar a foto de antes'" @click="choosingBefore = !choosingBefore"><Repeat :size="13" /><span v-if="!mobile">{{ choosingBefore ? 'Escolha abaixo' : 'Trocar' }}</span></button>
                  <span class="mv-spacer"></span>
                  <span class="mv-slide-side"><strong>{{ mobile ? compareSides[1].short : compareSides[1].date }}</strong><span class="mv-cmp-pill is-after">DEPOIS</span></span>
                </div>
                <!-- Celular: sem tira de fotos, a foto de antes é escolhida aqui. -->
                <div v-if="choosingBefore && mobile" class="mv-choose">
                  <div class="mv-choose-head"><strong>Escolha a foto de antes</strong><button type="button" class="mv-mini" @click="choosingBefore = false">Cancelar</button></div>
                  <div class="mv-choose-list">
                    <button v-for="item in strip.filter((f) => f._id !== file._id)" :key="item._id" type="button" :class="{ 'is-on': item._id === beforeFile?._id }" :aria-label="`Usar a foto de ${fullDate(item.createdAt)}`" @click="onStripClick(item)">
                      <img :src="thumbOf(item)" alt="" loading="lazy" /><small>{{ dayMonth(item.createdAt) }}</small>
                    </button>
                  </div>
                </div>
                <div class="mv-slide-frame" @pointerdown="gestureDown($event, true)" @pointermove="gestureMove($event, true)" @pointerup="gestureUp" @pointercancel="gestureUp">
                  <img :src="compareSides[0].url" alt="Antes" :style="photoStyle" draggable="false" @dragstart.prevent />
                  <img class="mv-slide-after" :src="compareSides[1].url" alt="Depois" :style="[photoStyle, { clipPath: `inset(0 0 0 ${slide}%)` }]" draggable="false" @dragstart.prevent />
                  <span class="mv-slide-line" :style="{ left: `${slide}%` }"><span></span></span>
                </div>
                <input v-model.number="slide" class="mv-slide-range" type="range" min="0" max="100" aria-label="Posição da divisão entre antes e depois" />
              </template>
              <p class="mv-cmp-note"><Info :size="14" />{{ compareNote }}</p>
            </div>

            <div class="viewer-controls mv-tools" :class="{ 'is-compare': compare }">
              <button type="button" aria-label="Diminuir zoom" :disabled="zoom <= 1" @click="setZoom(zoom - 0.5)"><ZoomOut :size="17" /></button>
              <button type="button" class="mv-zoom-value" aria-label="Restaurar zoom" @click="setZoom(1)">{{ Math.round(zoom * 100) }}%</button>
              <button type="button" aria-label="Aumentar zoom" :disabled="zoom >= 4" @click="setZoom(zoom + 0.5)"><ZoomIn :size="17" /></button>
              <span class="mv-tools-sep"></span>
              <button type="button" aria-label="Girar" @click="rotation = (rotation + 90) % 360"><RotateCw :size="16" /></button>
              <button v-if="!compare" type="button" aria-label="Tela cheia" @click="fullscreen"><Maximize2 :size="16" /></button>
            </div>

            <div v-if="strip.length > 1" ref="stripEl" class="mv-strip">
              <span class="mv-strip-label">{{ choosingBefore ? 'Escolha a foto de antes' : stripLabel }}</span>
              <button
                v-for="item in strip"
                :key="item._id"
                type="button"
                class="mv-thumb"
                :class="{ 'is-active': item._id === file._id, 'is-before': compare && item._id === beforeFile?._id }"
                :aria-label="item.metadata?.description || item.metadata?.originalName || 'Foto'"
                :aria-current="item._id === file._id ? 'true' : undefined"
                @click="onStripClick(item)"
              ><img :src="thumbOf(item)" alt="" loading="lazy" decoding="async" /></button>
            </div>
            <div v-if="strip.length > 1" class="mv-dots" aria-hidden="true"><span v-for="item in dots" :key="item._id" :class="{ 'is-on': item._id === file._id }"></span></div>
          </div>

          <div v-if="sheetOpen" class="mv-sheet-scrim" @click="sheetOpen = false"></div>
          <aside class="viewer-sidebar mv-panel" :class="{ 'is-sheet-open': sheetOpen }" aria-label="Detalhes da foto">
            <span class="mv-grip"></span>
            <section class="mv-sec">
              <div class="mv-sec-head"><span class="mv-label">Descrição</span><button v-if="editable && !editingDesc" type="button" class="mv-icon-btn" aria-label="Editar descrição" @click="startDesc"><Pencil :size="14" /></button></div>
              <form v-if="editingDesc" class="mv-desc-form" @submit.prevent="saveDesc">
                <textarea ref="descInput" v-model="descDraft" rows="3" maxlength="500" placeholder="Descreva a foto" @keydown.esc.stop.prevent="editingDesc = false" @keydown.enter.exact.prevent="saveDesc"></textarea>
                <div class="mv-desc-actions"><button type="button" class="mv-mini" @click="editingDesc = false">Cancelar</button><button type="submit" class="mv-mini is-primary" :disabled="savingDesc">{{ savingDesc ? 'Salvando…' : 'Salvar' }}</button></div>
              </form>
              <p v-else-if="description" class="mv-desc">{{ description }}</p>
              <button v-else-if="editable" type="button" class="mv-empty-btn" @click="startDesc">Adicionar uma descrição</button>
              <span v-else class="empty-value">Sem descrição</span>
            </section>

            <section class="mv-sec">
              <span class="mv-label">Tags</span>
              <div class="mv-tags">
                <span v-for="tag in tags" :key="tag" class="mv-tag">{{ tagLabel(tag) }}<button v-if="editable" type="button" :aria-label="`Tirar a tag ${tagLabel(tag)}`" @click="removeTag(tag)"><X :size="12" /></button></span>
                <span v-if="!tags.length && !editable" class="empty-value">Sem tags</span>
                <div v-if="editable" class="mv-tag-add-wrap">
                  <button type="button" class="mv-tag is-add" :aria-expanded="tagMenu ? 'true' : 'false'" @click="openTagMenu"><Plus :size="12" />Tag</button>
                  <div v-if="tagMenu" class="mv-tag-menu">
                    <div class="mv-tag-menu-chips"><button v-for="t in tagOptions" :key="t.id" type="button" @click="addTag(t.id)">{{ t.label }}</button></div>
                    <form @submit.prevent="addTag(normalizeCustomTag(tagDraft))"><input ref="tagInput" v-model="tagDraft" maxlength="20" placeholder="Outra tag" aria-label="Outra tag" @keydown.esc.stop.prevent="tagMenu = false" /></form>
                  </div>
                </div>
              </div>
            </section>

            <section v-if="canMove" class="mv-sec">
              <span class="mv-label">Pasta</span>
              <GalleryFolderPicker ref="folderPicker" :model-value="folderId" :patient-id="patientId" :hint="moving ? 'Movendo…' : 'Toque para mover'" :label="moving ? 'Movendo…' : 'Mover para'" :disabled="moving" @update:model-value="move" />
            </section>

            <template v-if="patientId && suggestions.length">
              <div class="mv-divider"></div>
              <section class="mv-sec">
                <span class="mv-label">Comparar com outra data</span>
                <div class="mv-sugg">
                  <button v-for="item in suggestions" :key="item._id" type="button" @click="compareWith(item)">
                    <img :src="thumbOf(item)" alt="" loading="lazy" />
                    <strong>{{ dayMonth(item.createdAt) }}</strong>
                    <span>{{ relativeTo(item.createdAt) }}</span>
                  </button>
                </div>
                <span class="mv-hint">{{ angle ? `Mesmo ângulo (${tagLabel(angle)}), da mais antiga para a mais nova.` : 'Fotos de outros dias, da mais antiga para a mais nova.' }}</span>
              </section>
            </template>

            <div class="mv-divider"></div>
            <section v-if="file.patient?.name && !patientId" class="mv-sec">
              <span class="mv-label">Paciente</span>
              <span class="mv-row-text"><User :size="14" />{{ file.patient.name }}</span>
            </section>
            <section v-if="can('atendimentos.iniciar') && (origin || detail?.linkedAppointments?.length || file.linkedAppointments?.length)" class="mv-sec">
              <span class="mv-label">Atendimento</span>
              <button v-if="origin" type="button" class="mv-appt appointment-link" :disabled="!originId" @click="goToAppointment(originId)">
                <span class="mv-appt-icon"><Stethoscope :size="16" /></span>
                <span class="mv-appt-text"><strong>{{ formatAppointment(origin) }}</strong><span>{{ originId ? 'Abrir atendimento' : 'Atendimento removido; a foto ficou' }}</span></span>
                <ExternalLink v-if="originId" :size="14" class="mv-appt-go" />
              </button>
              <button v-for="appt in otherLinks" :key="appt._id" type="button" class="mv-appt appointment-link is-small" @click="goToAppointment(appt._id)">
                <span class="mv-appt-text"><strong>Usada em {{ formatAppointment(appt) }}</strong></span><ExternalLink :size="13" class="mv-appt-go" />
              </button>
            </section>
            <section class="mv-sec mv-file">
              <span class="mv-label">Arquivo</span>
              <div v-if="uploadedBy"><span>Enviada por</span><span class="mv-person"><TeamAvatar :person="uploadedBy" :size="20" />{{ uploadedBy.name }}</span></div>
              <div><span>Data</span><span>{{ formatDate(file.createdAt) }}</span></div>
              <div v-if="sizeText"><span>Tamanho</span><span>{{ sizeText }}</span></div>
              <div v-if="file.metadata?.originalName"><span>Nome</span><span class="mv-ellipsis" :title="file.metadata.originalName">{{ file.metadata.originalName }}</span></div>
            </section>
          </aside>
        </div>

        <nav class="mv-nav" aria-label="Ações da foto">
          <button type="button" :class="{ 'is-on': sheetOpen }" @click="sheetOpen = !sheetOpen"><Info :size="20" /><span>Detalhes</span></button>
          <button type="button" :disabled="!canCompare" :class="{ 'is-on': compare }" @click="toggleCompare"><Columns2 :size="20" /><span>Comparar</span></button>
          <button v-if="canMove" type="button" :disabled="moving" @click="openMove"><Folder :size="20" /><span>Mover</span></button>
          <button type="button" :disabled="downloading" @click="download"><Download :size="20" /><span>Baixar</span></button>
        </nav>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import TeamAvatar from '@/components/global/TeamAvatar.vue';
import { getGalleryItem, galleryError, moveGalleryFiles, updateGalleryFileDetails } from '@/api/gallery';
import { useRouter } from 'vue-router';
import { usePermissions } from '@/composables/usePermissions';
import { useToast } from '@/lib/toast';
import { visibleGalleryTags } from '@/utils/galleryTags';
import { ANGLE_TAGS, MOMENT_TAGS, angleTagOf, compareSuggestions, daysBetween, formatBytes, normalizeCustomTag, tagLabel } from '@/utils/galleryPhoto';
import { galleryImageCandidates, recoverGalleryImage, revokeGalleryObjectUrl } from '@/utils/galleryImage';
import {
  ArrowLeft, ChevronLeft, ChevronRight, Columns2, Download, ExternalLink, Folder, Info, Loader2, Maximize2,
  MoreHorizontal, Pencil, Plus, Repeat, RotateCw, Stethoscope, Trash2, User, X, ZoomIn, ZoomOut,
} from 'lucide-vue-next';
import GalleryFolderPicker from '@/components/pages/patients/GalleryFolderPicker.vue';

// Tela de ver foto: palco claro com zoom, girar e tela cheia; tira da pasta;
// detalhes editáveis (com paciente); comparar antes e depois. No celular, barra
// de ações embaixo e detalhes numa folha. Documentação: docs/galeria-pacientes.md#ver-foto
const props = defineProps({
  hasPrevious: Boolean,
  hasNext: Boolean,
  show: { type: Boolean, default: false },
  file: { type: Object, default: null },
  // Fotos da tira (pasta ou lista atual) e base das sugestões de comparar.
  files: { type: Array, default: () => [] },
  stripLabel: { type: String, default: 'Nesta lista' },
  total: { type: Number, default: 0 }, // total da busca, quando a lista ainda está chegando aos poucos
  // Com paciente: busca detalhes, edita descrição/tags e move de pasta.
  patientId: { type: String, default: '' },
  readonly: Boolean,
  deletable: Boolean,
  // Abre já comparando: esta é a foto de antes.
  compareTo: { type: Object, default: null },
  // Texto do botão de voltar (padrão: Galeria com paciente, senão Fechar).
  backLabel: { type: String, default: '' },
});
const emit = defineEmits(['close', 'previous', 'next', 'select', 'updated', 'delete']);

const UNAVAILABLE = 'A imagem não está disponível. Tente novamente mais tarde.';
const FAILED = 'Não foi possível carregar a imagem.';
const router = useRouter();
const toast = useToast();

// ─── Imagem principal (com recuperação de endereço) ──────────────────────────
const isLoading = ref(true);
const displayUrl = ref('');
const delivery = ref(null);
const imageError = ref('');
const imageUrl = displayUrl;
let failed = new Set();
let generation = 0;
let advancing = false;

// ─── Zoom, giro, arrastar ────────────────────────────────────────────────────
const zoom = ref(1);
const rotation = ref(0);
const offset = ref({ x: 0, y: 0 });
const dragging = ref(false);
let start = { x: 0, y: 0 };
let swipeStart = null;
const stage = ref(null);
const stripEl = ref(null);
const photoStyle = computed(() => ({
  transform: `translate(${offset.value.x}px, ${offset.value.y}px) scale(${zoom.value}) rotate(${rotation.value}deg)`,
  cursor: zoom.value > 1 ? (dragging.value ? 'grabbing' : 'grab') : 'default',
}));
function setZoom(value) {
  zoom.value = Math.min(4, Math.max(1, value));
  if (zoom.value === 1) offset.value = { x: 0, y: 0 };
}
function startPan(event) {
  if (zoom.value <= 1) return;
  dragging.value = true;
  start = { x: event.clientX - offset.value.x, y: event.clientY - offset.value.y };
  event.target.setPointerCapture?.(event.pointerId);
}
// Comparar: um dedo arrasta a divisória (ou move a foto com zoom), dois dedos aproximam.
const touches = new Map();
let pinch = null;
function slideTo(event) {
  const rect = event.currentTarget.getBoundingClientRect();
  if (rect.width) slide.value = Math.round(Math.min(100, Math.max(0, ((event.clientX - rect.left) / rect.width) * 100)));
}
function gestureDown(event, slideMode) {
  event.currentTarget.setPointerCapture?.(event.pointerId);
  touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (touches.size === 2) {
    const [a, b] = [...touches.values()];
    pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: zoom.value };
    dragging.value = false;
    return;
  }
  if (zoom.value > 1) {
    dragging.value = true;
    start = { x: event.clientX - offset.value.x, y: event.clientY - offset.value.y };
  } else if (slideMode) slideTo(event);
}
function gestureMove(event, slideMode) {
  if (!touches.has(event.pointerId)) return;
  touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pinch && touches.size === 2) {
    const [a, b] = [...touches.values()];
    setZoom(pinch.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.distance));
    return;
  }
  if (dragging.value) pan(event);
  else if (slideMode && zoom.value <= 1 && !pinch) slideTo(event);
}
function gestureUp(event) {
  touches.delete(event.pointerId);
  if (touches.size < 2) pinch = null;
  if (!touches.size) dragging.value = false;
}
function pan(event) { if (dragging.value) offset.value = { x: event.clientX - start.x, y: event.clientY - start.y }; }
function onWheel(event) { setZoom(zoom.value + (event.deltaY < 0 ? 0.25 : -0.25)); }
// Deslizar para o lado troca de foto (sem zoom).
function onStageDown(event) { swipeStart = zoom.value === 1 ? { x: event.clientX, y: event.clientY } : null; }
function onStageUp(event) {
  if (!swipeStart) return;
  const dx = event.clientX - swipeStart.x;
  const dy = event.clientY - swipeStart.y;
  swipeStart = null;
  if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx)) return;
  if (dx > 0 && props.hasPrevious) emit('previous');
  if (dx < 0 && props.hasNext) emit('next');
}
function fullscreen() { stage.value?.requestFullscreen?.().catch(() => {}); }

// ─── Detalhes ────────────────────────────────────────────────────────────────
const detail = ref(null);
const localMeta = ref(null);
const localFolder = ref(undefined);
const { can } = usePermissions();
const canMove = computed(() => !!props.patientId && can('galeria.edit'));
const editable = computed(() => !!props.patientId && !props.readonly && can('galeria.edit'));
const meta = computed(() => localMeta.value || detail.value?.metadata || props.file?.metadata || {});
const description = computed(() => meta.value.description || '');
const tags = computed(() => visibleGalleryTags(meta.value.tags));
const angle = computed(() => angleTagOf(tags.value));
const folderId = computed(() => (localFolder.value !== undefined ? localFolder.value : String(detail.value?.galleryFolder ?? props.file?.galleryFolder ?? '') || ''));
const uploadedBy = computed(() => [detail.value?.uploadedBy, props.file?.uploadedBy].find((person) => person?.name) || null);
const sizeText = computed(() => (meta.value.sizeBytes ? formatBytes(meta.value.sizeBytes) : ''));
const origin = computed(() => props.file?.appointment || detail.value?.appointment || props.file?.metadata?.appointmentOrigin || null);
const originId = computed(() => (props.file?.appointment || detail.value?.appointment)?._id || null);
const otherLinks = computed(() => (detail.value?.linkedAppointments || props.file?.linkedAppointments || []).filter((a) => a._id !== originId.value));

const strip = computed(() => props.files.filter((f) => f.fileType !== 'pdf'));
const dots = computed(() => (strip.value.length <= 12 ? strip.value : []));
const backLabel = computed(() => props.backLabel || (props.patientId ? 'Galeria' : 'Fechar'));
const stripIndex = computed(() => strip.value.findIndex((f) => f._id === props.file?._id));
const title = computed(() => (compare.value ? `${tagLabel(angle.value) || 'Foto'} · antes e depois` : (description.value || props.file?.metadata?.originalName || 'Foto')));
const subtitle = computed(() => {
  if (compare.value && beforeFile.value) return `${fullDate(beforeFile.value.createdAt)} e ${fullDate(props.file.createdAt)} · ${daysBetween(beforeFile.value.createdAt, props.file.createdAt)}`;
  return [stripIndex.value >= 0 && strip.value.length > 1 ? `${stripIndex.value + 1} de ${Math.max(props.total, strip.value.length)}` : null, fullDate(props.file?.createdAt), props.stripLabel !== 'Nesta lista' ? props.stripLabel : null].filter(Boolean).join(' · ');
});

async function loadDetail() {
  if (!props.patientId || !props.file?._id) return;
  const id = props.file._id;
  // O item completo (de getGalleryItem) já traz os vínculos: não busca de novo.
  if (Array.isArray(props.file.linkedAppointments)) {
    detail.value = props.file;
    return;
  }
  try {
    const data = await getGalleryItem(id);
    if (props.file?._id === id) detail.value = data;
  } catch {
    // Os dados da lista continuam na tela.
  }
}

// Descrição
const editingDesc = ref(false);
const descDraft = ref('');
const savingDesc = ref(false);
const descInput = ref(null);
async function startDesc() {
  descDraft.value = description.value;
  editingDesc.value = true;
  await nextTick();
  descInput.value?.focus();
}
async function saveDetails(change) {
  const id = props.file._id;
  const before = { ...meta.value };
  localMeta.value = { ...meta.value, ...change };
  try {
    const result = await updateGalleryFileDetails(props.patientId, id, change);
    if (props.file?._id !== id) return true;
    localMeta.value = { ...meta.value, ...result.metadata };
    emit('updated', id, { metadata: result.metadata });
    return true;
  } catch (cause) {
    if (props.file?._id === id) localMeta.value = before;
    toast.error(`Não foi possível salvar. ${galleryError(cause)}`);
    return false;
  }
}
async function saveDesc() {
  if (savingDesc.value) return;
  const value = descDraft.value.trim();
  if (value === description.value) { editingDesc.value = false; return; }
  savingDesc.value = true;
  const ok = await saveDetails({ description: value });
  savingDesc.value = false;
  if (ok) editingDesc.value = false;
}

// Tags
const tagMenu = ref(false);
const tagDraft = ref('');
const tagInput = ref(null);
const tagOptions = computed(() => [...ANGLE_TAGS, ...MOMENT_TAGS].filter((t) => !tags.value.includes(t.id)));
async function openTagMenu() {
  tagMenu.value = !tagMenu.value;
  tagDraft.value = '';
  if (tagMenu.value) { await nextTick(); tagInput.value?.focus(); }
}
function addTag(id) {
  tagMenu.value = false;
  tagDraft.value = '';
  if (!id || tags.value.includes(id)) return;
  saveDetails({ tags: [...tags.value, id] });
}
function removeTag(id) { saveDetails({ tags: tags.value.filter((t) => t !== id) }); }

// Pasta
const moving = ref(false);
const folderPicker = ref(null);
async function move(target) {
  if (target === folderId.value || moving.value) return;
  const id = props.file._id;
  const before = folderId.value;
  moving.value = true;
  localFolder.value = target;
  try {
    await moveGalleryFiles(props.patientId, [id], target);
    emit('updated', id, { galleryFolder: target || null });
    toast.success(target ? 'Foto movida.' : 'Foto tirada da pasta. Ela continua em Todas as fotos.');
  } catch (cause) {
    if (props.file?._id === id) localFolder.value = before;
    toast.error(galleryError(cause));
  } finally {
    moving.value = false;
  }
}
function openMove() { sheetOpen.value = false; folderPicker.value?.show(); }

// ─── Comparar ────────────────────────────────────────────────────────────────
const compare = ref(false);
const compareMode = ref('side');
const beforeFile = ref(null);
const choosingBefore = ref(false);
const slide = ref(50);
const suggestions = computed(() => compareSuggestions(props.file, strip.value));
const canCompare = computed(() => strip.value.some((f) => f._id !== props.file?._id));
const compareNote = computed(() => (angle.value && angleTagOf(beforeFile.value?.metadata?.tags) === angle.value
  ? `As duas fotos são de ${tagLabel(angle.value)}. O zoom e a posição andam juntos.`
  : 'O zoom e a posição andam juntos nas duas fotos.'));
const compareSides = computed(() => {
  const b = beforeFile.value;
  const a = props.file;
  return [
    { key: 'before', label: 'ANTES', date: fullDate(b?.createdAt), short: shortDate(b?.createdAt), meta: b?.metadata?.description || '', url: urlOf(b) },
    { key: 'after', label: 'DEPOIS', date: fullDate(a?.createdAt), short: shortDate(a?.createdAt), meta: description.value, url: displayUrl.value || urlOf(a) },
  ];
});
function toggleCompare() {
  if (compare.value) { compare.value = false; choosingBefore.value = false; setZoom(1); return; }
  const pick = suggestions.value[0] || strip.value.find((f) => f._id !== props.file._id);
  if (!pick) return;
  beforeFile.value = pick;
  compareMode.value = mobile.value ? 'slide' : 'side';
  sheetOpen.value = false;
  setZoom(1);
  compare.value = true;
}
function compareWith(item) {
  beforeFile.value = item;
  compareMode.value = mobile.value ? 'slide' : 'side';
  sheetOpen.value = false;
  setZoom(1);
  compare.value = true;
}
function onStripClick(item) {
  if (compare.value && (choosingBefore.value || item._id !== props.file._id)) {
    if (item._id === props.file._id) return;
    beforeFile.value = item;
    choosingBefore.value = false;
    return;
  }
  emit('select', item);
}

// ─── Baixar e abrir original ─────────────────────────────────────────────────
const downloading = ref(false);
async function download() {
  const url = displayUrl.value || urlOf(props.file);
  if (!url || downloading.value) return;
  downloading.value = true;
  try {
    const blob = url.startsWith('blob:') ? await (await fetch(url)).blob() : await fetch(url, { mode: 'cors' }).then((r) => { if (!r.ok) throw new Error(); return r.blob(); });
    const a = document.createElement('a');
    const objectUrl = URL.createObjectURL(blob);
    a.href = objectUrl;
    a.download = props.file.metadata?.originalName || `foto-${props.file._id}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  } catch {
    // Endereço sem CORS: abre o original para salvar pelo navegador.
    window.open(url, '_blank', 'noopener');
  } finally {
    downloading.value = false;
  }
}
const moreOpen = ref(false);
const moreRoot = ref(null);
function openOriginal() {
  moreOpen.value = false;
  const url = galleryImageCandidates(props.file, 'full')[0] || displayUrl.value;
  if (url) window.open(url, '_blank', 'noopener');
}

// ─── Celular ─────────────────────────────────────────────────────────────────
const sheetOpen = ref(false);
const mobile = ref(false);
let media = null;
const syncMedia = () => { mobile.value = !!media?.matches; };

// ─── Ciclo de vida ───────────────────────────────────────────────────────────
function keyboard(event) {
  if (!props.show || ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return;
  if (event.key === 'Escape') {
    if (moreOpen.value) moreOpen.value = false;
    else if (tagMenu.value) tagMenu.value = false;
    else if (sheetOpen.value) sheetOpen.value = false;
    else if (compare.value) toggleCompare();
    else emit('close');
  }
  if (event.key === 'ArrowLeft' && props.hasPrevious && !compare.value) emit('previous');
  if (event.key === 'ArrowRight' && props.hasNext && !compare.value) emit('next');
}
function onDocPointer(event) {
  if (moreOpen.value && moreRoot.value && !moreRoot.value.contains(event.target)) moreOpen.value = false;
}
onMounted(() => {
  window.addEventListener('keydown', keyboard);
  document.addEventListener('pointerdown', onDocPointer, true);
  media = window.matchMedia?.('(max-width: 768px)') || null;
  syncMedia();
  media?.addEventListener?.('change', syncMedia);
});
onBeforeUnmount(() => {
  generation += 1;
  revokeGalleryObjectUrl(displayUrl.value);
  window.removeEventListener('keydown', keyboard);
  document.removeEventListener('pointerdown', onDocPointer, true);
  media?.removeEventListener?.('change', syncMedia);
});

watch(() => [props.show, props.file?._id], ([visible], [wasVisible] = []) => {
  generation += 1;
  revokeGalleryObjectUrl(displayUrl.value);
  failed = new Set();
  advancing = false;
  delivery.value = null;
  detail.value = null;
  localMeta.value = null;
  localFolder.value = undefined;
  editingDesc.value = false;
  tagMenu.value = false;
  moreOpen.value = false;
  setZoom(1);
  rotation.value = 0;
  offset.value = { x: 0, y: 0 }; // foto atual sempre centralizada no palco
  if (!visible || !wasVisible) { compare.value = false; sheetOpen.value = false; }
  if (compare.value && beforeFile.value?._id === props.file?._id) compare.value = false;
  const first = props.file ? galleryImageCandidates(props.file, 'full')[0] || '' : '';
  displayUrl.value = first;
  imageError.value = props.file && !first ? UNAVAILABLE : '';
  isLoading.value = Boolean(props.show && props.file && first);
  if (visible) loadDetail();
  if (visible && !wasVisible && props.compareTo) compareWith(props.compareTo);
  // A miniatura da foto atual fica centralizada na tira (ao abrir ou deslizar
  // para a vizinha, a tira rola junto em vez de deixar a atual fora da vista;
  // nas pontas, vale o limite da rolagem). Rolagem manual calculada sobre a
  // própria tira — `scrollIntoView` também rola os ancestrais e nem sempre
  // centra de fato.
  if (visible) nextTick(() => {
    const strip = stripEl.value;
    const active = strip?.querySelector('.mv-thumb.is-active');
    if (!strip || !active) return;
    const stripRect = strip.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    const left = strip.scrollLeft + (activeRect.left - stripRect.left) - (strip.clientWidth - activeRect.width) / 2;
    strip.scrollTo({ left: Math.max(left, 0), behavior: 'auto' });
  });
}, { immediate: true });

function onImageLoad() { isLoading.value = false; }
function currentFile() { return delivery.value ? { ...props.file, ...delivery.value } : props.file; }

async function advance() {
  const token = generation;
  const id = props.file?._id;
  if (!id) return;
  const result = await recoverGalleryImage({ file: currentFile(), failed, prefer: 'full', refresh: () => getGalleryItem(id), relabel: true });
  if (token !== generation || props.file?._id !== id || !props.show) {
    revokeGalleryObjectUrl(result?.url);
    return;
  }
  if (result?.file) {
    delivery.value = { thumbnailUrl: result.file.thumbnailUrl, previewUrl: result.file.previewUrl, originalUrl: result.file.originalUrl, url: result.file.url, signedUrl: result.file.signedUrl };
  }
  if (result?.url) {
    revokeGalleryObjectUrl(displayUrl.value);
    displayUrl.value = result.url;
    imageError.value = '';
    isLoading.value = true;
    return;
  }
  isLoading.value = false;
  imageError.value = result?.error ? galleryError(result.error) : result?.stable ? UNAVAILABLE : FAILED;
}
async function retryImage() {
  if (!props.file?._id || advancing) return;
  failed.delete('__refreshed');
  failed.delete('__sniffed');
  imageError.value = '';
  isLoading.value = true;
  advancing = true;
  try { await advance(); } finally { advancing = false; }
}
async function onImageError(event) {
  const current = displayUrl.value;
  const attribute = event?.target?.getAttribute?.('src');
  if (!current || advancing || imageError.value) return;
  if (attribute && attribute !== current) return;
  failed.add(current);
  advancing = true;
  try { await advance(); } finally { advancing = false; }
}

// ─── Formatação ──────────────────────────────────────────────────────────────
function urlOf(item) { return item ? galleryImageCandidates(item, 'full')[0] || '' : ''; }
function thumbOf(item) { return galleryImageCandidates(item, 'thumb')[0] || ''; }
function fullDate(value) { return value ? new Date(value).toLocaleDateString('pt-BR') : ''; }
function shortDate(value) { return value ? new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : ''; }
function dayMonth(value) { return value ? new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : ''; }
function relativeTo(value) {
  const days = Math.round((new Date(props.file.createdAt) - new Date(value)) / 86400000);
  if (days > 0) return days >= 60 ? `${Math.round(days / 30)} meses antes` : (days === 1 ? '1 dia antes' : `${days} dias antes`);
  if (days < 0) return days === -1 ? '1 dia depois' : `${-days} dias depois`;
  return 'mesmo dia';
}
function goToAppointment(appointmentId) {
  const patientId = props.file?.patient?._id || props.patientId;
  if (!appointmentId || !patientId) return;
  emit('close');
  router.push({ name: 'atendimento-em-andamento', params: { appointmentId, patientId } });
}
function formatDate(dateString) {
  if (!dateString) return '—';
  return new Date(dateString).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function formatAppointment(appointment) {
  if (!appointment) return '';
  const date = appointment.startTime ? new Date(appointment.startTime).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : null;
  return [appointment.type || 'Atendimento', date].filter(Boolean).join(' · ');
}
</script>

<style scoped>
.mv { position: fixed; inset: 0; z-index: 5000; background: var(--branco); display: flex; flex-direction: column; color: var(--ds-slate-900); font-size: 14px; }
.mv button { font-family: inherit; }
.mv button:focus-visible, .mv textarea:focus-visible, .mv input:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; }
.mv-spacer { flex: 1; }

.mv-head { height: 64px; flex-shrink: 0; display: flex; align-items: center; gap: 12px; padding: 0 16px 0 12px; border-bottom: 1px solid var(--ds-border-subtle); }
.mv-back { height: 40px; padding: 0 12px 0 8px; border: none; border-radius: 10px; background: transparent; color: var(--ds-slate-700); font-size: 14px; font-weight: 500; display: flex; align-items: center; gap: 6px; cursor: pointer; flex-shrink: 0; }
.mv-back:hover { background: var(--ds-slate-100); }
.mv-head-sep { width: 1px; height: 28px; background: var(--ds-border); flex-shrink: 0; }
.mv-head-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.mv-head-text strong { font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mv-head-text span { font-size: 12px; color: var(--ds-slate-500); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mv-btn { height: 38px; padding: 0 12px; border: 1px solid var(--ds-slate-200); border-radius: 10px; background: var(--branco); color: var(--ds-slate-700); font-size: 14px; font-weight: 500; display: flex; align-items: center; gap: 6px; cursor: pointer; white-space: nowrap; flex-shrink: 0; }
.mv-btn:hover:not(:disabled) { background: var(--ds-slate-100); }
.mv-btn:disabled { opacity: 0.6; cursor: default; }
.mv-btn.is-soft { border-color: transparent; background: var(--ds-indigo-50); color: var(--ds-brand-700); font-weight: 600; }
.mv-btn.is-icon { width: 38px; padding: 0; justify-content: center; }
.mv-btn.is-ghost { border-color: transparent; background: transparent; color: var(--ds-slate-500); }
.mv-seg { display: flex; padding: 3px; border-radius: 10px; background: var(--ds-slate-100); gap: 2px; flex-shrink: 0; }
.mv-seg button { height: 32px; padding: 0 12px; border: none; border-radius: 8px; background: transparent; font-size: 13px; color: var(--ds-slate-500); cursor: pointer; }
.mv-seg button.is-on { background: var(--branco); box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08); font-weight: 600; color: var(--ds-slate-900); }
.mv-more-wrap { position: relative; flex-shrink: 0; }
.mv-menu { position: absolute; right: 0; top: calc(100% + 6px); z-index: 10; min-width: 230px; padding: 6px; background: var(--branco); border: 1px solid var(--ds-border); border-radius: 12px; box-shadow: 0 16px 40px rgba(15, 23, 42, 0.16); display: flex; flex-direction: column; }
.mv-menu button { display: flex; align-items: center; gap: 10px; height: 38px; padding: 0 10px; border: none; border-radius: 8px; background: none; color: var(--ds-slate-700); font-size: 14px; cursor: pointer; text-align: left; }
.mv-menu button:hover { background: var(--ds-brand-50); }
.mv-menu button.is-danger { color: var(--ds-red-700); }
.mv-menu button.is-danger:hover { background: var(--ds-red-50); }
.mv-show-m { display: none !important; }

.mv-body { flex: 1; min-height: 0; display: flex; position: relative; }
.mv-left { flex: 1; min-width: 0; display: flex; flex-direction: column; background: var(--ds-slate-50); position: relative; }
.mv-stage { flex: 1; min-height: 0; position: relative; display: flex; align-items: center; justify-content: center; padding: 24px 80px 76px; overflow: hidden; touch-action: pan-y; }
.mv-photo { max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 14px; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.14); background: var(--branco); transition: transform 120ms ease-out, opacity 200ms ease; opacity: 0; touch-action: none; user-select: none; }
.mv-photo.loaded { opacity: 1; }
.image-loading { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: var(--ds-slate-400); pointer-events: none; }
.spinner { animation: mv-spin 1s linear infinite; }
@keyframes mv-spin { to { transform: rotate(360deg); } }
.viewer-error { position: absolute; z-index: 3; display: grid; gap: 10px; justify-items: center; max-width: 320px; padding: 18px 20px; background: var(--branco); border: 1px solid var(--ds-red-200); border-radius: 12px; color: var(--ds-red-900); text-align: center; font-size: 14px; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.1); }
.viewer-error button { height: 34px; padding: 0 12px; border: 1px solid var(--ds-slate-200); border-radius: 8px; background: var(--branco); color: var(--ds-slate-700); font-weight: 500; cursor: pointer; }
.mv-arrow { position: absolute; top: 50%; transform: translateY(-50%); width: 40px; height: 40px; border-radius: 999px; border: 1px solid var(--ds-border); background: var(--branco); color: var(--ds-slate-700); display: flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08); z-index: 2; }
.mv-arrow:hover { background: var(--ds-slate-50); }
.mv-arrow.is-left { left: 20px; }
.mv-arrow.is-right { right: 20px; }

.mv-tools { position: absolute; left: 50%; bottom: 20px; transform: translateX(-50%); display: flex; align-items: center; gap: 2px; padding: 4px; border-radius: 12px; background: var(--branco); border: 1px solid var(--ds-border); box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08); z-index: 4; }
.mv-strip ~ .mv-tools, .mv-left:has(.mv-strip) .mv-tools { bottom: 102px; }
/* Comparar: a barra fica à direita da linha do aviso, abaixo das duas fotos. */
.mv-tools.is-compare { left: auto; right: 24px; transform: none; bottom: 12px; }
.mv-left:has(.mv-strip) .mv-tools.is-compare { bottom: 95px; }
.mv-tools button { width: 34px; height: 34px; border: none; border-radius: 8px; background: transparent; color: var(--ds-slate-700); display: flex; align-items: center; justify-content: center; cursor: pointer; }
.mv-tools button:hover:not(:disabled) { background: var(--ds-slate-100); }
.mv-tools button:disabled { opacity: 0.4; cursor: default; }
.mv-tools .mv-zoom-value { width: auto; min-width: 52px; font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; }
.mv-tools-sep { width: 1px; height: 20px; background: var(--ds-border); margin: 0 4px; }

.mv-compare { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 20px 24px 12px; gap: 10px; }
.mv-compare.is-side { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: minmax(0, 1fr) auto; gap: 12px 16px; }
.mv-cmp-col { margin: 0; display: flex; flex-direction: column; gap: 10px; min-height: 0; min-width: 0; }
.mv-cmp-col figcaption, .mv-slide-head { display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 30px; }
.mv-cmp-col figcaption strong, .mv-slide-head strong { font-size: 14px; font-weight: 600; white-space: nowrap; }
.mv-cmp-meta { font-size: 13px; color: var(--ds-slate-500); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.mv-cmp-pill { height: 24px; padding: 0 9px; border-radius: 999px; font-size: 12px; font-weight: 700; display: flex; align-items: center; flex-shrink: 0; }
.mv-cmp-pill.is-before { background: var(--ds-slate-100); color: var(--ds-slate-600); }
.mv-cmp-pill.is-after { background: var(--ds-emerald-50); color: var(--ds-emerald-700); }
.mv-cmp-frame, .mv-slide-frame { flex: 1; min-height: 0; border-radius: 14px; overflow: hidden; background: var(--ds-slate-100); display: flex; align-items: center; justify-content: center; position: relative; touch-action: none; }
.mv-cmp-frame img, .mv-slide-frame img { max-width: 100%; max-height: 100%; object-fit: contain; transition: transform 120ms ease-out; user-select: none; }
.mv-slide-after { position: absolute; inset: 0; margin: auto; }
.mv-slide-line { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--branco); box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.15); pointer-events: none; }
.mv-slide-line span { position: absolute; top: 50%; left: 50%; width: 28px; height: 28px; margin: -14px 0 0 -14px; border-radius: 999px; background: var(--branco); box-shadow: 0 2px 8px rgba(15, 23, 42, 0.25); }
.mv-slide-range { width: 100%; accent-color: var(--azul-principal); }
.mv-slide-side { display: flex; align-items: center; gap: 8px; min-width: 0; }
.mv-slide-frame { cursor: ew-resize; }
.mv-choose { display: flex; flex-direction: column; gap: 8px; padding: 10px; border: 1px solid var(--ds-brand-100); border-radius: 12px; background: var(--branco); flex-shrink: 0; }
.mv-choose-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; }
.mv-choose-list { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 2px; }
.mv-choose-list button { flex-shrink: 0; width: 64px; padding: 0; border: 2px solid transparent; border-radius: 10px; background: none; display: flex; flex-direction: column; gap: 3px; align-items: center; cursor: pointer; }
.mv-choose-list button img { width: 60px; height: 60px; border-radius: 8px; object-fit: cover; display: block; }
.mv-choose-list button small { font-size: 11px; color: var(--ds-slate-500); }
.mv-choose-list button.is-on { border-color: var(--azul-principal); }
.mv-cmp-note { grid-column: 1 / -1; margin: 0; min-height: 44px; padding-right: 230px; display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--ds-slate-500); }
.mv-mini { height: 30px; padding: 0 10px; border: 1px solid var(--ds-slate-200); border-radius: 8px; background: var(--branco); color: var(--ds-slate-700); font-size: 12px; font-weight: 500; display: flex; align-items: center; gap: 4px; cursor: pointer; white-space: nowrap; flex-shrink: 0; }
.mv-mini:hover:not(:disabled) { background: var(--ds-slate-100); }
.mv-mini.is-soft { border-color: transparent; background: var(--ds-indigo-50); color: var(--ds-brand-700); font-weight: 600; }
.mv-mini.is-primary { border: none; background: var(--azul-principal); color: var(--branco); font-weight: 600; }
.mv-mini:disabled { opacity: 0.6; cursor: default; }

.mv-strip { flex-shrink: 0; display: flex; align-items: center; justify-content: safe center; gap: 8px; padding: 12px 20px 14px; border-top: 1px solid var(--ds-border-subtle); background: var(--branco); overflow-x: auto; }
.mv-strip-label { font-size: 12px; font-weight: 600; color: var(--ds-slate-500); margin-right: 4px; white-space: nowrap; }
.mv-thumb { position: relative; width: 56px; height: 56px; flex-shrink: 0; padding: 0; border-radius: 10px; overflow: hidden; cursor: pointer; background: var(--ds-slate-100); border: 2px solid transparent; opacity: 0.85; transition: border-color 150ms ease, opacity 150ms ease; }
.mv-thumb:hover { border-color: var(--ds-brand-200); opacity: 1; }
.mv-thumb.is-active { border-color: var(--azul-principal); opacity: 1; }
.mv-thumb.is-before { border-color: var(--ds-slate-400); opacity: 1; }
.mv-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.mv-dots { display: none; }

.mv-panel { width: 360px; flex-shrink: 0; border-left: 1px solid var(--ds-border-subtle); overflow: auto; padding: 20px; box-sizing: border-box; display: flex; flex-direction: column; gap: 20px; background: var(--branco); }
.mv-grip { display: none; }
.mv-sec { display: flex; flex-direction: column; gap: 8px; }
.mv-sec-head { display: flex; align-items: center; justify-content: space-between; }
.mv-label { font-size: 13px; font-weight: 600; color: var(--ds-slate-700); }
.mv-icon-btn { width: 28px; height: 28px; border: none; border-radius: 7px; background: none; color: var(--ds-slate-400); display: flex; align-items: center; justify-content: center; cursor: pointer; }
.mv-icon-btn:hover { background: var(--ds-slate-100); color: var(--ds-slate-700); }
.mv-desc { margin: 0; font-size: 14px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
.mv-empty-btn { align-self: flex-start; border: none; background: none; padding: 0; color: var(--ds-brand-700); font-size: 14px; font-weight: 500; cursor: pointer; }
.empty-value { font-size: 14px; color: var(--ds-slate-400); }
.mv-desc-form { display: flex; flex-direction: column; gap: 8px; }
.mv-desc-form textarea { border: 1px solid var(--azul-principal); box-shadow: 0 0 0 3px var(--ds-indigo-50); border-radius: 10px; padding: 10px 12px; font: inherit; font-size: 14px; line-height: 1.45; resize: vertical; outline: none; }
.mv-desc-actions { display: flex; justify-content: flex-end; gap: 6px; }
.mv-tags { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.mv-tag { height: 28px; padding: 0 10px; border-radius: 999px; background: var(--ds-indigo-50); color: var(--ds-brand-700); font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 6px; border: none; }
.mv-tag button { width: 16px; height: 16px; padding: 0; border: none; background: none; color: var(--ds-brand-400); display: flex; align-items: center; justify-content: center; cursor: pointer; border-radius: 999px; }
.mv-tag button:hover { color: var(--ds-brand-700); background: var(--ds-brand-100); }
.mv-tag.is-add { background: var(--branco); border: 1px dashed var(--ds-slate-300); color: var(--ds-slate-500); font-weight: 500; cursor: pointer; gap: 4px; }
.mv-tag-add-wrap { position: relative; }
.mv-tag-menu { position: absolute; left: 0; top: calc(100% + 6px); z-index: 6; width: 260px; padding: 10px; background: var(--branco); border: 1px solid var(--ds-border); border-radius: 12px; box-shadow: 0 16px 40px rgba(15, 23, 42, 0.16); display: flex; flex-direction: column; gap: 10px; }
.mv-tag-menu-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.mv-tag-menu-chips button { height: 28px; padding: 0 10px; border: 1px solid var(--ds-slate-200); border-radius: 999px; background: var(--branco); color: var(--ds-slate-700); font-size: 13px; cursor: pointer; }
.mv-tag-menu-chips button:hover { background: var(--ds-brand-50); border-color: var(--ds-brand-200); }
.mv-tag-menu input { width: 100%; height: 34px; box-sizing: border-box; border: 1px solid var(--ds-slate-200); border-radius: 8px; padding: 0 10px; font: inherit; font-size: 13px; }
.mv-divider { height: 1px; background: var(--ds-border-subtle); margin: 0 -20px; flex-shrink: 0; }
.mv-sugg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.mv-sugg button { display: flex; flex-direction: column; gap: 2px; padding: 0 0 7px; border: 1px solid var(--ds-border); border-radius: 10px; background: var(--branco); overflow: hidden; cursor: pointer; text-align: left; }
.mv-sugg button:hover { border-color: var(--ds-brand-200); }
.mv-sugg img { width: 100%; aspect-ratio: 1; object-fit: cover; display: block; margin-bottom: 4px; }
.mv-sugg strong { padding: 0 8px; font-size: 12px; font-weight: 600; }
.mv-sugg span { padding: 0 8px; font-size: 11px; color: var(--ds-slate-400); }
.mv-hint { font-size: 12px; color: var(--ds-slate-400); }
.mv-row-text { display: flex; align-items: center; gap: 8px; font-size: 14px; }
.mv-appt { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--ds-border); border-radius: 12px; background: var(--branco); cursor: pointer; text-align: left; width: 100%; }
.mv-appt:hover:not(:disabled) { border-color: var(--ds-brand-200); background: var(--ds-slate-50); }
.mv-appt:disabled { cursor: default; }
.mv-appt.is-small { padding: 8px 12px; }
.mv-appt-icon { width: 34px; height: 34px; border-radius: 10px; background: var(--ds-emerald-50); color: var(--ds-emerald-700); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.mv-appt-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.mv-appt-text strong { font-size: 13px; font-weight: 600; }
.mv-appt-text span { font-size: 12px; color: var(--ds-slate-500); }
.mv-appt-go { color: var(--ds-slate-400); flex-shrink: 0; }
.mv-file { gap: 6px; font-size: 13px; }
.mv-person { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
.mv-file > div { display: flex; justify-content: space-between; gap: 12px; }
.mv-file > div > span:first-child { color: var(--ds-slate-500); flex-shrink: 0; }
.mv-ellipsis { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mv-sheet-scrim { display: none; }
.mv-nav { display: none; }

.mv-fade-enter-active, .mv-fade-leave-active { transition: opacity 200ms ease; }
.mv-fade-enter-from, .mv-fade-leave-to { opacity: 0; }

@media (max-width: 1080px) {
  .mv-panel { width: 320px; }
  .mv-stage { padding: 20px 64px 76px; }
}

@media (max-width: 768px) {
  .mv-head { height: 56px; padding: 0 4px; gap: 4px; }
  .mv-back span, .mv-head-sep, .mv-hide-m, .mv-seg { display: none; }
  .mv-back { width: 44px; height: 44px; padding: 0; justify-content: center; }
  .mv-show-m { display: flex !important; }
  .mv-btn.is-icon { border: none; width: 44px; height: 44px; }
  .mv-head-text { flex: 1; }
  .mv-spacer { display: none; }
  .mv-compare .mv-spacer, .mv-slide-head .mv-spacer { display: block; }
  .mv-stage { padding: 16px 16px 28px; }
  .mv-photo { border-radius: 12px; }
  .mv-arrow, .mv-tools { display: none; }
  /* Tira de miniaturas também no celular (como nas referências de galeria):
     deslizar/tocar muda a foto e as vizinhas ficam visíveis embaixo,
     substituindo as bolinhas de posição. */
  .mv-strip { padding: 10px 12px; }
  .mv-strip-label { display: none; }
  .mv-thumb { width: 48px; height: 48px; }
  .mv-dots { display: none; }
  .mv-compare { padding: 12px; }
  .mv-slide-head { gap: 6px; }
  .mv-slide-head strong { font-size: 13px; }
  .mv-slide-head .mv-cmp-pill { height: 22px; padding: 0 7px; font-size: 11px; }
  .mv-mini.is-icon-m { width: 36px; height: 36px; padding: 0; justify-content: center; flex-shrink: 0; }
  .mv-slide-range { height: 28px; }
  .mv-cmp-note { min-height: 0; padding-right: 0; justify-content: center; }
  .mv-panel {
    /* Acima da barra inferior (54px do botão + 12px de padding + borda, com
       safe-area): com bottom:0 a folha ficava atrás da barra e a última
       seção (Arquivo) era cortada. */
    position: fixed; left: 0; right: 0; bottom: calc(67px + env(safe-area-inset-bottom)); z-index: 10; width: auto; border-left: none;
    max-height: min(78%, calc(100% - 56px - 67px - env(safe-area-inset-bottom)));
    border-radius: 20px 20px 0 0; padding: 8px 16px 20px; gap: 16px;
    box-shadow: 0 -10px 30px rgba(15, 23, 42, 0.18); transform: translateY(105%); transition: transform 240ms cubic-bezier(0.16, 1, 0.3, 1); visibility: hidden;
  }
  .mv-panel.is-sheet-open { transform: none; visibility: visible; }
  .mv-grip { display: block; align-self: center; width: 40px; height: 4px; border-radius: 4px; background: var(--ds-slate-200); flex-shrink: 0; }
  .mv-sheet-scrim { display: block; position: fixed; inset: 0; z-index: 9; background: rgba(15, 23, 42, 0.35); }
  .mv-divider { margin: 0 -16px; }
  .mv-desc { font-size: 15px; }
  .mv-tag { height: 30px; padding: 0 12px; }
  .mv-desc-form textarea { font-size: 16px; }
  .mv-nav { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); flex-shrink: 0; padding: 6px 6px calc(6px + env(safe-area-inset-bottom)); background: var(--branco); border-top: 1px solid var(--ds-border-subtle); position: relative; z-index: 11; }
  .mv-nav button { height: 54px; border: none; border-radius: 12px; background: none; color: var(--ds-slate-700); font-size: 12px; font-weight: 500; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; cursor: pointer; }
  .mv-nav button.is-on { background: var(--ds-indigo-50); color: var(--ds-brand-700); font-weight: 600; }
  .mv-nav button:disabled { opacity: 0.4; cursor: default; }
}

@media (prefers-reduced-motion: reduce) {
  .mv-photo, .mv-cmp-frame img, .mv-slide-frame img, .mv-panel { transition: none; }
  .spinner { animation: none; }
}
</style>

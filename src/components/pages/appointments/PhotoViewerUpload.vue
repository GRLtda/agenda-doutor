<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { IMAGE_ACCEPT, isSupportedPhoto, tooLargeHeif, HEIF_LIMIT_ERROR, isHeif, previewHeif } from '@/utils/imageUpload'
import { ANGLE_TAGS, MOMENT_TAGS, formatBytes, normalizeCustomTag, recallUploadFolder, rememberUploadFolder, tagLabel } from '@/utils/galleryPhoto'
import { ChevronLeft, ChevronRight, Copy, Images, Pin, Plus, Tag, Upload, X } from 'lucide-vue-next'
import GalleryFolderPicker from '@/components/pages/patients/GalleryFolderPicker.vue'

// Tela de enviar fotos (galeria e atendimento): palco claro, miniaturas que
// reordenam, pasta opcional que pode ficar lembrada e descrição/tags por foto.
// Documentação: docs/galeria-pacientes.md#enviar-fotos
const props = defineProps({
  visible: { type: Boolean, default: false },
  files: { type: Array, default: () => [] },
  existingCount: { type: Number, default: 0 },
  maxAttachments: { type: Number, default: 40 },
  // Com paciente, mostra a escolha de pasta (v-model:folder).
  patientId: { type: String, default: '' },
  folder: { type: String, default: '' },
  subtitle: { type: String, default: '' },
})
const emit = defineEmits(['close', 'upload', 'update:folder'])

const photos = ref([])
const index = ref(0)
const addInput = ref(null)
const validationError = ref('')
const confirmingDiscard = ref(false)
const remember = ref(true)
const rememberedFolder = ref('')
const folderNames = ref({})
const customTags = ref([])
const addingTag = ref(false)
const tagDraft = ref('')
const tagInput = ref(null)
const dragFrom = ref(-1)
let sequence = 0

const current = computed(() => photos.value[index.value] || null)
const count = computed(() => photos.value.length)
const plural = (n) => `${n} foto${n === 1 ? '' : 's'}`
const canAddMore = computed(() => props.existingCount + count.value < props.maxAttachments)
const totalSize = computed(() => formatBytes(photos.value.reduce((s, p) => s + (p.file?.size || 0), 0)))
const folderName = computed(() => (props.folder ? folderNames.value[props.folder] || '' : ''))
const isRemembered = computed(() => !!props.folder && props.folder === rememberedFolder.value)
const folderHint = computed(() => {
  if (!props.folder) return 'As fotos ficam em Todas as fotos'
  if (isRemembered.value) return 'Usada no último envio'
  return count.value === 1 ? 'A foto vai para esta pasta' : `As ${count.value} fotos vão para esta pasta`
})
const rememberHint = computed(() => (remember.value
  ? `Os próximos envios deste paciente já começam em ${folderName.value || 'esta pasta'}.`
  : 'Só este envio. O próximo começa sem pasta.'))
const sendLabel = computed(() => (folderName.value ? `Enviar ${plural(count.value)} para ${folderName.value}` : `Enviar ${plural(count.value)}`))
const summary = computed(() => [plural(count.value), totalSize.value, props.patientId ? (folderName.value ? `pasta ${folderName.value}` : 'sem pasta') : null].filter(Boolean).join(' · '))
const extraTags = computed(() => {
  const known = new Set([...ANGLE_TAGS, ...MOMENT_TAGS].map((t) => t.id))
  const ids = [...customTags.value, ...photos.value.flatMap((p) => p.tags)].filter((t) => !known.has(t))
  return [...new Set(ids)].map((id) => ({ id, label: tagLabel(id) }))
})

function makePhoto(file) {
  sequence += 1
  const id = `foto-${sequence}`
  if (!isHeif(file)) return { id, file, preview: URL.createObjectURL(file), description: '', tags: [] }
  const find = () => photos.value.find(p => p.id === id)
  previewHeif(file, () => !find()).then(blob => {
    const photo = find()
    if (photo && blob) photo.preview = URL.createObjectURL(blob)
  }).catch(() => {
    const photo = find()
    if (photo) photo.previewError = true
  })
  return { id, file, preview: '', description: '', tags: [] }
}
function revokeAll() {
  photos.value.forEach((p) => p.preview && URL.revokeObjectURL(p.preview))
}

watch(() => props.files, (list) => {
  if (!list?.length) return
  revokeAll()
  const slots = Math.max(0, props.maxAttachments - props.existingCount)
  photos.value = list.slice(0, slots).map(makePhoto)
  index.value = 0
}, { immediate: true })

watch(() => props.visible, (visible) => {
  if (visible) {
    confirmingDiscard.value = false
    validationError.value = ''
    remember.value = true
    rememberedFolder.value = ''
    // Sem pasta definida pela tela de origem: começa na pasta lembrada da paciente.
    if (props.patientId && !props.folder) {
      const recalled = recallUploadFolder(props.patientId)
      if (recalled) {
        rememberedFolder.value = recalled
        emit('update:folder', recalled)
      }
    }
    window.addEventListener('keydown', onKeydown)
    return
  }
  window.removeEventListener('keydown', onKeydown)
  revokeAll()
  photos.value = []
  customTags.value = []
  addingTag.value = false
  tagDraft.value = ''
  index.value = 0
}, { immediate: true })

function select(i) { index.value = i }
function prev() { if (count.value > 1) index.value = (index.value - 1 + count.value) % count.value }
function next() { if (count.value > 1) index.value = (index.value + 1) % count.value }

function hasTag(id) { return !!current.value?.tags.includes(id) }
function toggleTag(id) {
  const photo = current.value
  if (!photo) return
  photo.tags = photo.tags.includes(id) ? photo.tags.filter((t) => t !== id) : [...photo.tags, id]
}
async function startTag() {
  addingTag.value = true
  tagDraft.value = ''
  await nextTick()
  tagInput.value?.focus()
}
function commitTag() {
  const id = normalizeCustomTag(tagDraft.value)
  addingTag.value = false
  tagDraft.value = ''
  if (!id) return
  if (!customTags.value.includes(id)) customTags.value = [...customTags.value, id]
  if (!hasTag(id)) toggleTag(id)
}
function copyTagsToAll() {
  const tags = [...(current.value?.tags || [])]
  photos.value.forEach((p) => { p.tags = [...tags] })
}

function remove(i) {
  const [photo] = photos.value.splice(i, 1)
  if (photo?.preview) URL.revokeObjectURL(photo.preview)
  if (!photos.value.length) {
    emit('close')
    return
  }
  if (index.value >= photos.value.length) index.value = photos.value.length - 1
  else if (i < index.value) index.value -= 1
}

function addMore() { addInput.value?.click() }
function onAddFiles(event) {
  const list = Array.from(event.target.files || [])
  event.target.value = ''
  validationError.value = ''
  if (!list.length) return
  if (list.some(tooLargeHeif)) {
    validationError.value = HEIF_LIMIT_ERROR
    return
  }
  if (list.some((f) => !isSupportedPhoto(f))) {
    validationError.value = 'Use fotos PNG, JPG, WebP, HEIC ou HEIF.'
    return
  }
  const slots = props.maxAttachments - props.existingCount - photos.value.length
  if (slots <= 0) return
  if (list.length > slots) validationError.value = `Cabem mais ${slots} foto(s). As demais não foram adicionadas.`
  const added = list.slice(0, slots).map(makePhoto)
  photos.value = [...photos.value, ...added]
  index.value = photos.value.length - added.length
}

// Reordenar arrastando as miniaturas (a ordem é a do envio).
function onDragStart(i, event) {
  dragFrom.value = i
  event.dataTransfer.effectAllowed = 'move'
}
function onDrop(i) {
  const from = dragFrom.value
  dragFrom.value = -1
  if (from < 0 || from === i) return
  const selectedId = current.value?.id
  const list = [...photos.value]
  const [moved] = list.splice(from, 1)
  list.splice(i, 0, moved)
  photos.value = list
  index.value = Math.max(0, list.findIndex((p) => p.id === selectedId))
}

function requestClose() {
  if (photos.value.length) confirmingDiscard.value = true
  else emit('close')
}
function discard() {
  confirmingDiscard.value = false
  emit('close')
}

function send() {
  if (!count.value) return
  if (props.patientId) rememberUploadFolder(props.patientId, remember.value ? props.folder : '')
  emit('upload', photos.value.map((p) => ({ file: p.file, description: p.description.trim(), tags: [...p.tags] })))
}

function onKeydown(event) {
  if (!props.visible) return
  const typing = ['INPUT', 'TEXTAREA'].includes(event.target?.tagName)
  if (event.key === 'Escape') {
    if (typing) { event.target.blur(); return }
    if (confirmingDiscard.value) confirmingDiscard.value = false
    else requestClose()
    return
  }
  if (typing) return
  if (event.key === 'ArrowLeft') prev()
  if (event.key === 'ArrowRight') next()
}
function onFolderMissing() {
  rememberedFolder.value = ''
  rememberUploadFolder(props.patientId, '')
  emit('update:folder', '')
}
function onFoldersLoaded(list) {
  folderNames.value = Object.fromEntries(list.map((f) => [f._id, f.name]))
}
function onFolderCreated(folder) {
  folderNames.value = { ...folderNames.value, [folder._id]: folder.name }
}
function sendWithoutFolder() {
  rememberedFolder.value = ''
  emit('update:folder', '')
}

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  revokeAll()
  photos.value = []
})
</script>

<template>
  <Teleport to="body">
    <Transition name="pvu-fade">
      <div v-if="visible && photos.length" class="pvu-layer" @click.self="requestClose">
        <div class="pvu" role="dialog" aria-modal="true" :aria-label="`Enviar ${plural(count)}`">
          <header class="pvu-head">
            <span class="pvu-head-icon"><Upload :size="18" /></span>
            <div class="pvu-head-text">
              <strong>Enviar {{ plural(count) }}</strong>
              <span v-if="subtitle">{{ subtitle }}</span>
            </div>
            <span class="pvu-counter-m">{{ index + 1 }} de {{ count }}</span>
            <button type="button" class="pvu-close" aria-label="Fechar" @click="requestClose"><X :size="20" /></button>
          </header>

          <div class="pvu-body">
            <div class="pvu-left">
              <div class="pvu-stage">
                <img v-if="current?.preview" :key="current.id" :src="current.preview" :alt="`Foto ${index + 1}`" class="pvu-photo" />
                <span v-else role="status">{{ current?.previewError ? 'Prévia indisponível. A foto será validada no envio.' : 'Preparando prévia…' }}</span>
                <template v-if="count > 1">
                  <button type="button" class="pvu-arrow is-left" aria-label="Foto anterior" @click="prev"><ChevronLeft :size="20" /></button>
                  <button type="button" class="pvu-arrow is-right" aria-label="Próxima foto" @click="next"><ChevronRight :size="20" /></button>
                </template>
                <span class="pvu-counter">{{ index + 1 }} de {{ count }}</span>
              </div>
              <div class="pvu-strip">
                <div
                  v-for="(p, i) in photos"
                  :key="p.id"
                  class="pvu-thumb"
                  :class="{ 'is-active': i === index, 'is-dragging': dragFrom === i }"
                  draggable="true"
                  @dragstart="onDragStart(i, $event)"
                  @dragover.prevent
                  @drop.prevent="onDrop(i)"
                  @dragend="dragFrom = -1"
                >
                  <button type="button" class="pvu-thumb-open" :aria-label="`Foto ${i + 1}`" :aria-current="i === index ? 'true' : undefined" @click="select(i)">
                    <img v-if="p.preview" :src="p.preview" alt="" /><span v-else>{{ i + 1 }}</span>
                  </button>
                  <span v-if="p.tags.length || p.description.trim()" class="pvu-thumb-meta"><Tag :size="10" />{{ p.tags.length || '' }}</span>
                  <button type="button" class="pvu-thumb-remove" :aria-label="`Tirar a foto ${i + 1}`" @click="remove(i)"><X :size="12" /></button>
                </div>
                <button v-if="canAddMore" type="button" class="pvu-more" @click="addMore"><Plus :size="18" /><span>Mais fotos</span></button>
                <span class="pvu-spacer"></span>
                <span v-if="count > 1" class="pvu-strip-hint">Arraste para reordenar</span>
              </div>
              <input ref="addInput" type="file" :accept="IMAGE_ACCEPT" multiple hidden @change="onAddFiles" />
            </div>

            <aside class="pvu-panel">
              <section v-if="patientId" class="pvu-section pvu-folder">
                <div class="pvu-label-row"><span class="pvu-label">Pasta</span><span class="pvu-aside">opcional · {{ count === 1 ? 'vale para a foto' : `vale para as ${count} fotos` }}</span></div>
                <GalleryFolderPicker
                  :model-value="folder"
                  :patient-id="patientId"
                  :hint="folderHint"
                  :count="count"
                  @update:model-value="emit('update:folder', $event)"
                  @loaded="onFoldersLoaded"
                  @created="onFolderCreated"
                  @missing="onFolderMissing"
                />
                <div v-if="isRemembered" class="pvu-remembered">
                  <Pin :size="14" /><span>Lembrada do último envio.</span>
                  <button type="button" @click="sendWithoutFolder">Enviar sem pasta</button>
                </div>
                <button v-if="folder" type="button" class="pvu-switch-row" role="switch" :aria-checked="remember ? 'true' : 'false'" @click="remember = !remember">
                  <span class="pvu-switch" :class="{ 'is-on': remember }"><span></span></span>
                  <span class="pvu-switch-text"><strong>Manter nesta pasta</strong><span>{{ rememberHint }}</span></span>
                </button>
              </section>
              <div v-if="patientId" class="pvu-divider"></div>

              <section v-if="current" class="pvu-section">
                <div class="pvu-current">
                  <img :src="current.preview" alt="" />
                  <div><strong>Foto {{ index + 1 }}</strong><span>{{ current.file.name }} · {{ formatBytes(current.file.size) }}</span></div>
                </div>
                <label class="pvu-field">
                  <span class="pvu-label">Descrição</span>
                  <textarea v-model="current.description" rows="2" maxlength="500" placeholder="Adicionar uma descrição…"></textarea>
                </label>
                <div class="pvu-group">
                  <span class="pvu-label">Ângulo</span>
                  <div class="pvu-chips">
                    <button v-for="t in ANGLE_TAGS" :key="t.id" type="button" class="pvu-chip" :class="{ 'is-on': hasTag(t.id) }" :aria-pressed="hasTag(t.id) ? 'true' : 'false'" @click="toggleTag(t.id)">{{ t.label }}</button>
                  </div>
                </div>
                <div class="pvu-group">
                  <span class="pvu-label">Momento</span>
                  <div class="pvu-chips">
                    <button v-for="t in [...MOMENT_TAGS, ...extraTags]" :key="t.id" type="button" class="pvu-chip" :class="{ 'is-on': hasTag(t.id) }" :aria-pressed="hasTag(t.id) ? 'true' : 'false'" @click="toggleTag(t.id)">{{ t.label }}</button>
                    <form v-if="addingTag" class="pvu-tag-form" @submit.prevent="commitTag">
                      <input ref="tagInput" v-model="tagDraft" maxlength="20" placeholder="Nova tag" aria-label="Nova tag" @blur="commitTag" />
                    </form>
                    <button v-else type="button" class="pvu-chip is-add" @click="startTag"><Plus :size="13" />Outra tag</button>
                  </div>
                </div>
                <button v-if="count > 1" type="button" class="pvu-copy" :disabled="!current.tags.length" @click="copyTagsToAll"><Copy :size="14" />Usar estas tags nas {{ count }} fotos</button>
                <p v-if="validationError" class="pvu-error" role="alert">{{ validationError }}</p>
              </section>
            </aside>
          </div>

          <footer class="pvu-foot">
            <template v-if="confirmingDiscard">
              <span class="pvu-discard-text"><strong>Descartar {{ count === 1 ? 'a foto' : `as ${count} fotos` }}?</strong> Nada foi enviado ainda.</span>
              <span class="pvu-spacer"></span>
              <button type="button" class="pvu-btn pvu-btn-outline is-grow" @click="confirmingDiscard = false">Continuar editando</button>
              <button type="button" class="pvu-btn pvu-btn-danger is-grow" @click="discard">Descartar</button>
            </template>
            <template v-else>
              <span class="pvu-summary"><Images :size="16" />{{ summary }}</span>
              <span class="pvu-spacer"></span>
              <button type="button" class="pvu-btn pvu-btn-outline" @click="requestClose">Cancelar</button>
              <button type="button" class="pvu-btn pvu-btn-primary" @click="send"><Upload :size="16" /><span class="pvu-send-long">{{ sendLabel }}</span><span class="pvu-send-short">Enviar {{ plural(count) }}</span></button>
            </template>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.pvu-layer { position: fixed; inset: 0; z-index: 9999; background: rgba(15, 23, 42, 0.42); display: flex; padding: 28px 40px; box-sizing: border-box; font-family: inherit; }
.pvu { flex: 1; min-width: 0; background: var(--branco); border-radius: 20px; box-shadow: 0 30px 80px rgba(15, 23, 42, 0.28); display: flex; flex-direction: column; overflow: hidden; color: var(--ds-slate-900); font-size: 14px; animation: pvu-up 220ms cubic-bezier(0.16, 1, 0.3, 1) both; }
@keyframes pvu-up { from { transform: translateY(24px); opacity: 0; } to { transform: none; opacity: 1; } }
.pvu button { font-family: inherit; }
.pvu button:focus-visible, .pvu textarea:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; }

.pvu-head { height: 68px; flex-shrink: 0; display: flex; align-items: center; gap: 14px; padding: 0 20px 0 24px; border-bottom: 1px solid var(--ds-border-subtle); }
.pvu-head-icon { width: 38px; height: 38px; border-radius: 11px; background: var(--ds-indigo-50); color: var(--azul-principal); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.pvu-head-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.pvu-head-text strong { font-size: 17px; font-weight: 600; }
.pvu-head-text span { font-size: 13px; color: var(--ds-slate-500); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pvu-counter-m { display: none; font-size: 13px; color: var(--ds-slate-500); }
.pvu-close { width: 38px; height: 38px; border: none; border-radius: 10px; background: transparent; color: var(--ds-slate-500); display: flex; align-items: center; justify-content: center; cursor: pointer; }
.pvu-close:hover { background: var(--ds-slate-100); }

.pvu-body { flex: 1; min-height: 0; display: flex; }
.pvu-left { flex: 1; min-width: 0; display: flex; flex-direction: column; background: var(--ds-slate-50); }
.pvu-stage { flex: 1; min-height: 0; position: relative; display: flex; align-items: center; justify-content: center; padding: 24px 72px; }
.pvu-photo { max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 14px; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.14); background: var(--branco); animation: pvu-photo 180ms ease-out both; }
@keyframes pvu-photo { from { opacity: 0.4; } to { opacity: 1; } }
.pvu-arrow { position: absolute; top: 50%; transform: translateY(-50%); width: 40px; height: 40px; border-radius: 999px; border: 1px solid var(--ds-border); background: var(--branco); color: var(--ds-slate-700); display: flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08); }
.pvu-arrow:hover { background: var(--ds-slate-50); }
.pvu-arrow.is-left { left: 20px; }
.pvu-arrow.is-right { right: 20px; }
.pvu-counter { position: absolute; left: 24px; top: 20px; height: 28px; padding: 0 10px; border-radius: 999px; background: var(--branco); border: 1px solid var(--ds-border); font-size: 12px; font-weight: 600; color: var(--ds-slate-700); display: flex; align-items: center; }

.pvu-strip { flex-shrink: 0; display: flex; align-items: center; gap: 10px; padding: 14px 24px 18px; border-top: 1px solid var(--ds-border-subtle); background: var(--branco); overflow-x: auto; }
.pvu-thumb { position: relative; width: 76px; height: 76px; flex-shrink: 0; border-radius: 12px; border: 2px solid transparent; box-sizing: border-box; background: var(--ds-slate-100); cursor: grab; transition: border-color 150ms ease, opacity 150ms ease; }
.pvu-thumb:hover { border-color: var(--ds-brand-200); }
.pvu-thumb.is-active { border-color: var(--azul-principal); box-shadow: 0 0 0 3px var(--ds-brand-100); }
.pvu-thumb.is-dragging { opacity: 0.4; }
.pvu-thumb-open { position: absolute; inset: 0; padding: 0; border: none; background: none; border-radius: 10px; overflow: hidden; cursor: pointer; }
.pvu-thumb-open img { width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none; }
.pvu-thumb-meta { position: absolute; left: 5px; bottom: 5px; height: 18px; padding: 0 6px; border-radius: 999px; background: rgba(255, 255, 255, 0.95); color: var(--ds-emerald-700); font-size: 11px; font-weight: 600; display: flex; align-items: center; gap: 3px; pointer-events: none; }
.pvu-thumb-remove { position: absolute; right: 4px; top: 4px; width: 22px; height: 22px; border-radius: 999px; border: none; background: rgba(15, 23, 42, 0.6); color: var(--branco); display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; }
.pvu-thumb-remove:hover { background: var(--ds-red-600); }
.pvu-more { width: 76px; height: 76px; flex-shrink: 0; border: 1.5px dashed var(--ds-slate-300); border-radius: 12px; background: var(--branco); color: var(--ds-slate-500); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; font-size: 12px; font-weight: 500; cursor: pointer; }
.pvu-more:hover { background: var(--ds-slate-100); }
.pvu-spacer { flex: 1; }
.pvu-strip-hint { font-size: 12px; color: var(--ds-slate-400); white-space: nowrap; }

.pvu-panel { width: 380px; flex-shrink: 0; border-left: 1px solid var(--ds-border-subtle); overflow: auto; padding: 20px; box-sizing: border-box; display: flex; flex-direction: column; gap: 22px; }
.pvu-section { display: flex; flex-direction: column; gap: 14px; }
.pvu-folder { gap: 8px; }
.pvu-divider { height: 1px; background: var(--ds-border-subtle); margin: 0 -20px; flex-shrink: 0; }
.pvu-label-row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.pvu-label { font-size: 13px; font-weight: 600; color: var(--ds-slate-700); }
.pvu-aside { font-size: 12px; color: var(--ds-slate-400); }
.pvu-remembered { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--ds-brand-700); background: var(--ds-brand-50); border: 1px solid var(--ds-brand-100); border-radius: 10px; padding: 8px 10px; }
.pvu-remembered span { flex: 1; }
.pvu-remembered button { border: none; background: none; color: var(--ds-brand-700); font-weight: 600; font-size: 12px; cursor: pointer; padding: 0; white-space: nowrap; }
.pvu-switch-row { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border: 1px solid var(--ds-border-subtle); border-radius: 12px; background: var(--branco); cursor: pointer; text-align: left; }
.pvu-switch { width: 36px; height: 20px; border-radius: 999px; flex-shrink: 0; position: relative; margin-top: 1px; background: var(--ds-slate-300); transition: background 150ms ease; }
.pvu-switch span { position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 999px; background: var(--branco); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2); transition: left 150ms ease; }
.pvu-switch.is-on { background: var(--azul-principal); }
.pvu-switch.is-on span { left: 18px; }
.pvu-switch-text { display: flex; flex-direction: column; gap: 2px; }
.pvu-switch-text strong { font-size: 13px; font-weight: 600; color: var(--ds-slate-900); }
.pvu-switch-text span { font-size: 12px; color: var(--ds-slate-500); line-height: 1.4; }

.pvu-current { display: flex; align-items: center; gap: 10px; }
.pvu-current img { width: 40px; height: 40px; border-radius: 10px; object-fit: cover; flex-shrink: 0; }
.pvu-current div { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.pvu-current strong { font-size: 14px; font-weight: 600; }
.pvu-current span { font-size: 12px; color: var(--ds-slate-400); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pvu-field { display: flex; flex-direction: column; gap: 6px; }
.pvu-field textarea { min-height: 64px; border: 1px solid var(--ds-slate-200); border-radius: 10px; padding: 10px 12px; font: inherit; font-size: 14px; color: var(--ds-slate-900); line-height: 1.45; resize: vertical; box-sizing: border-box; }
.pvu-field textarea:focus { outline: none; border-color: var(--azul-principal); box-shadow: 0 0 0 3px var(--ds-indigo-50); }
.pvu-group { display: flex; flex-direction: column; gap: 8px; }
.pvu-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.pvu-chip { height: 30px; padding: 0 12px; border-radius: 999px; font-size: 13px; cursor: pointer; display: flex; align-items: center; gap: 4px; border: 1px solid var(--ds-slate-200); background: var(--branco); color: var(--ds-slate-700); font-weight: 500; transition: background 150ms ease, border-color 150ms ease; }
.pvu-chip:hover { background: var(--ds-slate-100); }
.pvu-chip.is-on { border-color: var(--azul-principal); background: var(--ds-indigo-50); color: var(--ds-brand-700); font-weight: 600; }
.pvu-chip.is-add { border-style: dashed; border-color: var(--ds-slate-300); color: var(--ds-slate-500); }
.pvu-tag-form input { height: 30px; width: 120px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--azul-principal); box-shadow: 0 0 0 3px var(--ds-indigo-50); font: inherit; font-size: 13px; outline: none; box-sizing: border-box; }
.pvu-copy { align-self: flex-start; height: 32px; padding: 0 10px; border: 1px solid var(--ds-slate-200); border-radius: 8px; background: var(--branco); color: var(--ds-slate-700); font-size: 13px; font-weight: 500; display: flex; align-items: center; gap: 6px; cursor: pointer; }
.pvu-copy:hover:not(:disabled) { background: var(--ds-slate-100); }
.pvu-copy:disabled { opacity: 0.5; cursor: default; }
.pvu-error { margin: 0; color: var(--ds-red-700); font-size: 13px; }

.pvu-foot { height: 72px; flex-shrink: 0; display: flex; align-items: center; gap: 10px; padding: 0 20px 0 24px; border-top: 1px solid var(--ds-border-subtle); }
.pvu-summary { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--ds-slate-500); min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pvu-summary svg { color: var(--ds-slate-400); flex-shrink: 0; }
.pvu-discard-text { color: var(--ds-red-900); font-size: 14px; }
.pvu-discard-text strong { font-weight: 600; }
.pvu-btn { height: 42px; padding: 0 16px; border-radius: 10px; font-size: 14px; display: flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; white-space: nowrap; flex-shrink: 0; }
.pvu-btn-outline { border: 1px solid var(--ds-slate-200); background: var(--branco); color: var(--ds-slate-700); font-weight: 500; }
.pvu-btn-outline:hover { background: var(--ds-slate-100); }
.pvu-btn-primary { padding: 0 18px; border: none; background: linear-gradient(180deg, var(--azul-escuro), var(--azul-principal)); color: var(--branco); font-weight: 600; max-width: 420px; }
.pvu-btn-primary .pvu-send-long { overflow: hidden; text-overflow: ellipsis; }
.pvu-btn-danger { border: none; background: var(--ds-red-600); color: var(--branco); font-weight: 600; }
.pvu-send-short { display: none; }

.pvu-fade-enter-active, .pvu-fade-leave-active { transition: opacity 200ms ease; }
.pvu-fade-enter-from, .pvu-fade-leave-to { opacity: 0; }

@media (max-width: 1080px) {
  .pvu-layer { padding: 16px; }
  .pvu-panel { width: 340px; }
  .pvu-stage { padding: 20px 64px; }
}

@media (max-width: 768px) {
  .pvu-layer { padding: 0; }
  .pvu { border-radius: 0; animation: none; }
  .pvu-head { height: 56px; padding: 0 16px 0 12px; gap: 8px; }
  .pvu-head-icon, .pvu-head-text span { display: none; }
  .pvu-head-text strong { font-size: 16px; }
  .pvu-counter-m { display: block; }
  .pvu-close { order: -1; width: 44px; height: 44px; margin-left: -8px; color: var(--ds-slate-700); }
  .pvu-body { flex-direction: column; overflow: auto; }
  .pvu-left { flex: 0 0 auto; }
  .pvu-stage { height: 44vh; min-height: 280px; flex: 0 0 auto; padding: 16px; }
  .pvu-photo { border-radius: 12px; }
  .pvu-arrow, .pvu-counter, .pvu-strip-hint { display: none; }
  .pvu-strip { padding: 10px 12px; gap: 8px; border-bottom: 1px solid var(--ds-border-subtle); }
  .pvu-thumb, .pvu-more { width: 60px; height: 60px; border-radius: 10px; }
  .pvu-more span { display: none; }
  .pvu-thumb-remove { width: 20px; height: 20px; }
  .pvu-panel { width: auto; border-left: none; overflow: visible; padding: 14px 16px 20px; gap: 16px; }
  .pvu-divider, .pvu-label-row, .pvu-current { display: none; }
  .pvu-switch-row { border: none; padding: 0; align-items: center; }
  .pvu-switch-text strong { font-size: 13px; font-weight: 500; color: var(--ds-slate-700); }
  .pvu-switch-text span { display: none; }
  .pvu-field textarea { font-size: 16px; min-height: 48px; }
  .pvu-chip { height: 36px; padding: 0 14px; }
  .pvu-foot { height: auto; padding: 10px 12px calc(10px + env(safe-area-inset-bottom)); gap: 8px; }
  .pvu-summary { display: none; }
  .pvu-btn { height: 48px; font-size: 15px; border-radius: 12px; }
  .pvu-btn-primary { flex: 1; max-width: none; }
  .pvu-send-long { display: none; }
  .pvu-send-short { display: inline; }
  .pvu-foot { flex-wrap: wrap; }
  .pvu-foot .pvu-spacer { display: none; }
  .pvu-discard-text { width: 100%; padding: 2px 2px 4px; }
  .pvu-btn.is-grow { flex: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .pvu, .pvu-photo { animation: none; }
}
</style>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, ChevronDown, ChevronRight, Folder, FolderPlus, Search } from 'lucide-vue-next'
import { createGalleryFolder, galleryError, listGalleryFolders } from '@/api/gallery'

// Escolha da pasta (opcional) na tela de enviar fotos. No computador abre uma
// lista sob o botão; no celular, uma folha que sobe de baixo. Dá para criar a
// pasta ali mesmo. Documentação: docs/galeria-pacientes.md#enviar-fotos
const props = defineProps({
  patientId: { type: String, required: true },
  modelValue: { type: String, default: '' },
  hint: { type: String, default: '' },
  // Linha acima do nome no celular (onde a dica não aparece).
  label: { type: String, default: 'Pasta (opcional)' },
  count: { type: Number, default: 1 },
  disabled: Boolean,
})
const emit = defineEmits(['update:modelValue', 'created', 'missing', 'loaded'])

const folders = ref([])
const loading = ref(false)
const loaded = ref(false)
const loadError = ref('')
const open = ref(false)
const query = ref('')
const creating = ref(false)
const newName = ref('')
const createError = ref('')
const saving = ref(false)
const root = ref(null)
const createInput = ref(null)
const searchInput = ref(null)
const mobile = ref(false)
let media = null
let revision = 0

const current = computed(() => folders.value.find((f) => f._id === props.modelValue) || null)
const name = computed(() => (props.modelValue ? current.value?.name || (loaded.value ? 'Sem pasta' : 'Carregando…') : 'Sem pasta'))
const scopeText = computed(() => (props.count === 1 ? 'vale para a foto' : `vale para as ${props.count} fotos`))
const filtered = computed(() => {
  const q = query.value.trim().toLocaleLowerCase('pt-BR')
  return q ? folders.value.filter((f) => f.name.toLocaleLowerCase('pt-BR').includes(q)) : folders.value
})
const dayMonth = (d) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
function folderMeta(folder) {
  const n = folder.fileCount || 0
  if (!n) return 'vazia'
  const last = folder.cover?.createdAt
  return `${n} foto${n === 1 ? '' : 's'}${last ? ` · última em ${dayMonth(last)}` : ''}`
}

async function load() {
  const token = ++revision
  loading.value = true
  try {
    const list = await listGalleryFolders(props.patientId)
    if (token !== revision) return
    folders.value = Array.isArray(list) ? list : []
    loadError.value = ''
    loaded.value = true
    emit('loaded', folders.value)
    // A pasta lembrada pode ter sido excluída em outro aparelho.
    if (props.modelValue && !folders.value.some((f) => f._id === props.modelValue)) emit('missing')
  } catch (cause) {
    if (token === revision) loadError.value = galleryError(cause)
  } finally {
    if (token === revision) loading.value = false
  }
}
watch(() => props.patientId, () => { folders.value = []; loaded.value = false; load() }, { immediate: true })

function toggle() {
  if (props.disabled) return
  open.value ? close() : show()
}
async function show() {
  open.value = true
  query.value = ''
  creating.value = false
  if (!loaded.value && !loading.value) load()
  await nextTick()
  if (!mobile.value) searchInput.value?.focus()
}
function close() {
  open.value = false
  creating.value = false
  createError.value = ''
}
function pick(id) {
  emit('update:modelValue', id)
  close()
}
async function startCreate() {
  creating.value = true
  createError.value = ''
  newName.value = query.value.trim()
  await nextTick()
  createInput.value?.focus()
}
async function create() {
  const value = newName.value.trim()
  if (!value || saving.value) return
  saving.value = true
  createError.value = ''
  const patientId = props.patientId
  try {
    const folder = await createGalleryFolder(patientId, value)
    if (patientId !== props.patientId) return
    folders.value = [...folders.value, { ...folder, fileCount: 0 }].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    emit('created', folder)
    pick(folder._id)
  } catch (cause) {
    createError.value = galleryError(cause)
  } finally {
    saving.value = false
  }
}

function onDocPointer(event) {
  if (open.value && !mobile.value && root.value && !root.value.contains(event.target)) close()
}
function onKey(event) {
  if (open.value && event.key === 'Escape') {
    event.stopPropagation()
    close()
  }
}
const syncMedia = () => { mobile.value = !!media?.matches }
onMounted(() => {
  media = window.matchMedia?.('(max-width: 768px)') || null
  syncMedia()
  media?.addEventListener?.('change', syncMedia)
  document.addEventListener('pointerdown', onDocPointer, true)
  document.addEventListener('keydown', onKey, true)
})
onBeforeUnmount(() => {
  revision++
  media?.removeEventListener?.('change', syncMedia)
  document.removeEventListener('pointerdown', onDocPointer, true)
  document.removeEventListener('keydown', onKey, true)
})
defineExpose({ show, close })
</script>

<template>
  <div ref="root" class="gfp">
    <button
      type="button"
      class="gfp-trigger"
      :class="{ 'is-open': open && !mobile }"
      :disabled="disabled"
      aria-haspopup="listbox"
      :aria-expanded="open ? 'true' : 'false'"
      @click="toggle"
    >
      <span class="gfp-icon" :class="{ 'is-set': !!modelValue }"><Folder :size="17" /></span>
      <span class="gfp-text">
        <span class="gfp-over">{{ label }}</span>
        <strong>{{ name }}</strong>
        <span v-if="hint" class="gfp-hint">{{ hint }}</span>
      </span>
      <ChevronRight v-if="mobile" :size="16" class="gfp-chev" />
      <ChevronDown v-else :size="16" class="gfp-chev" :class="{ 'is-open': open }" />
    </button>

    <!-- computador: lista sob o botão -->
    <div v-if="open && !mobile" class="gfp-pop" role="listbox" aria-label="Pastas">
      <label class="gfp-search"><Search :size="15" /><input ref="searchInput" v-model="query" type="search" placeholder="Buscar pasta" aria-label="Buscar pasta" @keydown.enter.prevent="filtered[0] ? pick(filtered[0]._id) : startCreate()" /></label>
      <div class="gfp-list">
        <button v-if="!query" type="button" class="gfp-opt" role="option" :aria-selected="!modelValue ? 'true' : 'false'" :class="{ 'is-sel': !modelValue }" @click="pick('')">
          <span class="gfp-oicon"><Folder :size="15" /></span>
          <span class="gfp-otext"><span>Sem pasta</span><small>Fica só em Todas as fotos</small></span>
          <Check v-if="!modelValue" :size="16" class="gfp-check" />
        </button>
        <button v-for="f in filtered" :key="f._id" type="button" class="gfp-opt" role="option" :aria-selected="f._id === modelValue ? 'true' : 'false'" :class="{ 'is-sel': f._id === modelValue }" @click="pick(f._id)">
          <span class="gfp-oicon is-set"><Folder :size="15" /></span>
          <span class="gfp-otext"><span>{{ f.name }}</span><small>{{ folderMeta(f) }}</small></span>
          <Check v-if="f._id === modelValue" :size="16" class="gfp-check" />
        </button>
        <p v-if="loading && !folders.length" class="gfp-note">Carregando pastas…</p>
        <p v-else-if="loadError" class="gfp-note is-error">{{ loadError }} <button type="button" @click="load">Tentar de novo</button></p>
        <p v-else-if="query && !filtered.length" class="gfp-note">Nenhuma pasta com “{{ query.trim() }}”.</p>
      </div>
      <div class="gfp-sep"></div>
      <form v-if="creating" class="gfp-create" @submit.prevent="create">
        <label class="gfp-create-field"><FolderPlus :size="15" /><input ref="createInput" v-model="newName" maxlength="80" placeholder="Nome da pasta" aria-label="Nome da nova pasta" :disabled="saving" /></label>
        <button type="submit" class="gfp-create-btn" :disabled="saving || !newName.trim()">{{ saving ? 'Criando…' : 'Criar' }}</button>
      </form>
      <button v-else type="button" class="gfp-new" @click="startCreate"><FolderPlus :size="15" />{{ query.trim() ? `Criar “${query.trim()}”` : 'Nova pasta' }}</button>
      <p v-if="createError" class="gfp-note is-error" role="alert">{{ createError }}</p>
    </div>

    <!-- celular: folha de baixo -->
    <Teleport to="body">
      <Transition name="gfp-sheet">
        <div v-if="open && mobile" class="gfp-sheet-layer" @click.self="close">
          <div class="gfp-sheet" role="dialog" aria-modal="true" aria-label="Salvar em">
            <span class="gfp-grip"></span>
            <div class="gfp-sheet-head"><strong>Salvar em</strong><span>{{ scopeText }}</span></div>
            <div class="gfp-sheet-list">
              <button type="button" class="gfp-opt is-big" :class="{ 'is-sel': !modelValue }" @click="pick('')">
                <span class="gfp-oicon"><Folder :size="16" /></span>
                <span class="gfp-otext"><span>Sem pasta</span><small>Fica só em Todas as fotos</small></span>
                <Check v-if="!modelValue" :size="18" class="gfp-check" />
              </button>
              <button v-for="f in folders" :key="f._id" type="button" class="gfp-opt is-big" :class="{ 'is-sel': f._id === modelValue }" @click="pick(f._id)">
                <span class="gfp-oicon is-set"><Folder :size="16" /></span>
                <span class="gfp-otext"><span>{{ f.name }}</span><small>{{ folderMeta(f) }}</small></span>
                <Check v-if="f._id === modelValue" :size="18" class="gfp-check" />
              </button>
              <p v-if="loading && !folders.length" class="gfp-note">Carregando pastas…</p>
              <p v-else-if="loadError" class="gfp-note is-error">{{ loadError }} <button type="button" @click="load">Tentar de novo</button></p>
            </div>
            <form v-if="creating" class="gfp-create is-big" @submit.prevent="create">
              <label class="gfp-create-field"><FolderPlus :size="16" /><input ref="createInput" v-model="newName" maxlength="80" placeholder="Nome da pasta" aria-label="Nome da nova pasta" :disabled="saving" enterkeyhint="done" /></label>
              <button type="submit" class="gfp-create-btn" :disabled="saving || !newName.trim()">{{ saving ? 'Criando…' : 'Criar' }}</button>
            </form>
            <button v-else type="button" class="gfp-new-big" @click="startCreate"><FolderPlus :size="17" />Nova pasta</button>
            <p v-if="createError" class="gfp-note is-error" role="alert">{{ createError }}</p>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.gfp { position: relative; font-size: 14px; color: var(--ds-slate-900); }
.gfp-trigger { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border: 1px solid var(--ds-slate-200); border-radius: 12px; background: var(--branco); cursor: pointer; font: inherit; text-align: left; box-sizing: border-box; transition: border-color 150ms ease, box-shadow 150ms ease; }
.gfp-trigger:hover:not(:disabled) { border-color: var(--ds-brand-200); }
.gfp-trigger.is-open { border-color: var(--azul-principal); box-shadow: 0 0 0 3px var(--ds-indigo-50); }
.gfp-trigger:disabled { opacity: 0.6; cursor: default; }
.gfp-trigger:focus-visible, .gfp button:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; }
.gfp-icon { width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; background: var(--ds-slate-100); color: var(--ds-slate-400); }
.gfp-icon.is-set { background: var(--ds-indigo-50); color: var(--azul-principal); }
.gfp-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.gfp-text strong { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gfp-over { display: none; font-size: 12px; color: var(--ds-slate-500); }
.gfp-hint { font-size: 12px; color: var(--ds-slate-500); }
.gfp-chev { color: var(--ds-slate-400); flex-shrink: 0; transition: transform 200ms ease; }
.gfp-chev.is-open { transform: rotate(180deg); }

.gfp-pop { position: absolute; left: 0; right: 0; top: calc(100% + 6px); z-index: 20; background: var(--branco); border: 1px solid var(--ds-border); border-radius: 14px; box-shadow: 0 16px 40px rgba(15, 23, 42, 0.16); padding: 6px; display: flex; flex-direction: column; animation: gfp-pop 160ms ease-out both; transform-origin: top center; }
@keyframes gfp-pop { from { opacity: 0; transform: translateY(-4px) scale(0.98); } to { opacity: 1; transform: none; } }
.gfp-search { display: flex; align-items: center; gap: 8px; height: 38px; padding: 0 10px; margin: 2px 2px 6px; border-radius: 9px; background: var(--ds-slate-50); color: var(--ds-slate-400); }
.gfp-search input { flex: 1; min-width: 0; border: none; background: transparent; font: inherit; font-size: 13px; color: var(--ds-slate-900); outline: none; }
.gfp-list { max-height: 260px; overflow: auto; display: flex; flex-direction: column; }
.gfp-opt { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: none; border-radius: 10px; background: transparent; cursor: pointer; font: inherit; text-align: left; width: 100%; }
.gfp-opt:hover { background: var(--ds-brand-50); }
.gfp-opt.is-sel { background: var(--ds-brand-50); }
.gfp-opt.is-big { padding: 12px 10px; }
.gfp-oicon { width: 30px; height: 30px; border-radius: 9px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; background: var(--ds-slate-100); color: var(--ds-slate-400); }
.gfp-oicon.is-set { background: var(--ds-indigo-50); color: var(--azul-principal); }
.gfp-otext { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.gfp-otext span { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gfp-otext small { font-size: 12px; color: var(--ds-slate-400); }
.is-big .gfp-otext span { font-size: 15px; }
.gfp-check { color: var(--azul-principal); flex-shrink: 0; }
.gfp-note { margin: 6px 10px; font-size: 13px; color: var(--ds-slate-500); }
.gfp-note.is-error { color: var(--ds-red-700); }
.gfp-note button { border: none; background: none; color: var(--ds-brand-700); font: inherit; font-weight: 600; cursor: pointer; padding: 0; }
.gfp-sep { height: 1px; background: var(--ds-border-subtle); margin: 6px 4px; }
.gfp-new { display: flex; align-items: center; gap: 8px; height: 38px; padding: 0 10px; border: none; border-radius: 9px; background: transparent; color: var(--ds-brand-700); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.gfp-new:hover { background: var(--ds-brand-50); }
.gfp-create { display: flex; align-items: center; gap: 8px; padding: 4px; }
.gfp-create-field { flex: 1; min-width: 0; height: 36px; border: 1px solid var(--ds-brand-200); border-radius: 9px; padding: 0 10px; display: flex; align-items: center; gap: 8px; color: var(--azul-principal); box-shadow: 0 0 0 3px var(--ds-indigo-50); background: var(--branco); }
.gfp-create-field input { flex: 1; min-width: 0; border: none; outline: none; font: inherit; font-size: 13px; color: var(--ds-slate-900); background: transparent; }
.gfp-create-btn { height: 36px; padding: 0 12px; border: none; border-radius: 9px; background: var(--azul-principal); color: var(--branco); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap; }
.gfp-create-btn:disabled { opacity: 0.55; cursor: default; }
.gfp-create.is-big .gfp-create-field, .gfp-create.is-big .gfp-create-btn { height: 46px; font-size: 15px; }
.gfp-create.is-big .gfp-create-field input { font-size: 16px; }

.gfp-sheet-layer { position: fixed; inset: 0; z-index: 10050; background: rgba(15, 23, 42, 0.4); display: flex; align-items: flex-end; }
.gfp-sheet { width: 100%; max-height: 80vh; overflow: auto; background: var(--branco); border-radius: 20px 20px 0 0; padding: 8px 12px calc(16px + env(safe-area-inset-bottom)); box-sizing: border-box; display: flex; flex-direction: column; gap: 4px; box-shadow: 0 -10px 30px rgba(15, 23, 42, 0.18); font-size: 14px; color: var(--ds-slate-900); font-family: inherit; }
.gfp-grip { align-self: center; width: 40px; height: 4px; border-radius: 4px; background: var(--ds-slate-200); margin: 2px 0 10px; }
.gfp-sheet-head { display: flex; align-items: center; justify-content: space-between; padding: 0 4px 8px; }
.gfp-sheet-head strong { font-size: 16px; font-weight: 600; }
.gfp-sheet-head span { font-size: 12px; color: var(--ds-slate-400); }
.gfp-sheet-list { display: flex; flex-direction: column; }
.gfp-new-big { margin-top: 6px; height: 48px; border: 1px dashed var(--ds-brand-200); border-radius: 12px; background: var(--ds-brand-50); color: var(--ds-brand-700); font: inherit; font-weight: 600; font-size: 15px; display: flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; }
.gfp-sheet-enter-active, .gfp-sheet-leave-active { transition: opacity 200ms ease; }
.gfp-sheet-enter-active .gfp-sheet, .gfp-sheet-leave-active .gfp-sheet { transition: transform 240ms cubic-bezier(0.16, 1, 0.3, 1); }
.gfp-sheet-enter-from, .gfp-sheet-leave-to { opacity: 0; }
.gfp-sheet-enter-from .gfp-sheet, .gfp-sheet-leave-to .gfp-sheet { transform: translateY(100%); }

@media (max-width: 768px) {
  .gfp-over { display: block; }
  .gfp-hint { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .gfp-pop { animation: none; }
  .gfp-sheet-enter-active .gfp-sheet, .gfp-sheet-leave-active .gfp-sheet { transition: none; }
}
</style>

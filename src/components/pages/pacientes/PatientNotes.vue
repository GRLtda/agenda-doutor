<script setup>
// Anotações da ficha: a lista de um lado e, do outro, a anotação aberta para ler ou escrever.
// O atendimento usa outra tela (PatientNotesTab, modo compacto).
import { computed, nextTick, ref, watch } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientPanel from './PatientPanel.vue'
import PatientSplit from './PatientSplit.vue'
import PatientSplitRow from './PatientSplitRow.vue'
import { usePatientNotesStore } from '@/stores/patientNotes'
import { useToast } from '@/lib/toast'
import { noteHtml, noteTitle } from '@/utils/noteText'
import { hourLabel, visitDay } from '@/utils/patientSituation'
import { lazyComponent } from '@/utils/lazyComponent'
const PatientNoteEditor = lazyComponent(() => import('./PatientNoteEditor.vue')) // o editor é pesado: só vem quando alguém escreve
const props = defineProps({
  patientId: { type: String, default: '' },
  loading: Boolean,
  canEdit: Boolean,
  drafts: { type: Object, default: () => ({}) }, // textos ainda não salvos; ficam na ficha para não sumir ao trocar de aba
})
const emit = defineEmits(['ask'])
const store = usePatientNotesStore()
const toast = useToast()

// ---- Lista ----
const state = ref('waiting') // waiting | ready | failed
async function load() {
  const { patientId } = props
  if (!patientId) return
  state.value = 'waiting'
  const { success } = await store.fetchNotes(patientId)
  if (patientId === props.patientId) state.value = success ? 'ready' : 'failed'
}
watch(() => props.patientId, load, { immediate: true })
const notes = computed(() => (state.value === 'ready' ? store.notes : []))
const newKey = computed(() => `novo-${props.patientId}`)
const hasNew = computed(() => newKey.value in props.drafts)

// ---- Aberta ----
const selected = ref(null) // null: ninguém escolheu ainda
const split = ref(null)
const isWriting = computed(() => hasNew.value && (selected.value === newKey.value || !notes.value.length))
const current = computed(() => (isWriting.value ? null : notes.value.find(({ _id }) => _id === selected.value) || notes.value[0]))
const openKey = computed(() => (isWriting.value ? newKey.value : current.value?._id))
const isEditing = computed(() => props.canEdit && openKey.value in props.drafts)
const text = computed({ get: () => props.drafts[openKey.value] || '', set: value => { props.drafts[openKey.value] = value } })
const hasChanges = computed(() => text.value.trim() !== (current.value?.content || '').trim())
function pick(id) {
  if (id !== openKey.value && isEditing.value && !hasChanges.value) delete props.drafts[openKey.value] // nada foi escrito
  selected.value = id
  split.value?.toTop()
}
const isDraft = ({ _id, content }) => props.canEdit && _id in props.drafts && props.drafts[_id].trim() !== content.trim()
function write() { if (!hasNew.value) props.drafts[newKey.value] = ''; pick(newKey.value) }
function edit() { props.drafts[current.value._id] = current.value.content; pick(current.value._id) }

const authorOf = note => note.author?.nickname || note.author?.name || 'Equipe'
const dateOf = note => `${visitDay(note.createdAt)}, ${hourLabel(note.createdAt)}`

// ---- Ações ----
const isSaving = ref(false)
async function save() {
  if (isSaving.value || !text.value.trim() || !hasChanges.value) return
  isSaving.value = true
  const key = openKey.value
  const isNew = isWriting.value
  const { success, error, data } = isNew ? await store.createNote(props.patientId, text.value) : await store.updateNoteContent(key, text.value)
  isSaving.value = false
  if (!success) return toast.error(error)
  if (isNew && selected.value === key) selected.value = data._id
  delete props.drafts[key]
  toast.success(isNew ? 'Anotação salva.' : 'Anotação atualizada.')
}
function discard(key) { delete props.drafts[key]; if (key === newKey.value) selected.value = null }
function cancel() {
  const key = openKey.value
  if (!hasChanges.value) return discard(key)
  emit('ask', { title: 'Descartar o que você escreveu?', description: 'O texto que ainda não foi salvo se perde.', confirmLabel: 'Descartar', cancelLabel: 'Continuar escrevendo', variant: 'dangerous', run: () => discard(key) })
}
const pinningId = ref(null)
async function togglePin(note) {
  if (pinningId.value) return
  pinningId.value = note._id
  selected.value = note._id // ela muda de lugar na lista e continua aberta
  const { success, error } = await store.togglePin(note._id, note.isPinned)
  pinningId.value = null
  if (!success) toast.error(error)
}
function askDelete(note) {
  emit('ask', {
    title: 'Excluir esta anotação?', description: 'Não dá para desfazer.', confirmLabel: 'Excluir', cancelLabel: 'Cancelar', variant: 'dangerous',
    run: async () => {
      const { success, error } = await store.deleteNote(note._id)
      if (!success) return toast.error(error)
      delete props.drafts[note._id]
      selected.value = null
      await nextTick()
      toast.success('Anotação excluída.')
    },
  })
}
async function more() {
  const { success, error } = await store.fetchMoreNotes(props.patientId) || {}
  if (success === false) toast.error(error)
}
</script>

<template>
  <PatientPanel v-if="state === 'failed' || (state === 'ready' && !notes.length && !isWriting)" class="is-alone" title="Anotações" flush>
    <div class="note">
      <template v-if="state === 'failed'">
        <strong>As anotações não carregaram</strong>
        <p>Confira sua conexão e tente de novo.</p>
        <AppButton size="sm" variant="outline" @click="load"><AnimatedIcon name="refresh" :size="16" />Tentar de novo</AppButton>
      </template>
      <template v-else>
        <strong>Nenhuma anotação ainda</strong>
        <p>Guarde aqui o que a equipe precisa lembrar sobre este paciente.</p>
        <AppButton v-if="canEdit" size="sm" variant="primary" @click="write"><AnimatedIcon name="edit" :size="16" />Escrever anotação</AppButton>
      </template>
    </div>
  </PatientPanel>

  <PatientSplit v-else ref="split" :is-open="Boolean(selected)" back="Todas as anotações" :aria-busy="state === 'waiting'" @back="selected = null">
    <template #list>
      <PatientPanel title="Anotações" flush>
        <template v-if="canEdit" #actions><AppButton size="sm" variant="outline" :disabled="state === 'waiting'" @click="write"><AnimatedIcon name="add" :size="16" />Nova</AppButton></template>
        <ul v-if="state === 'waiting'" aria-hidden="true"><li v-for="n in 5" :key="n" class="waiting"><AppSkeleton :width="`${78 - (n % 3) * 14}%`" height="14px" /><AppSkeleton width="48%" height="12px" /></li></ul>
        <ul v-else>
          <li v-if="hasNew"><PatientSplitRow :title="drafts[newKey].trim() ? noteTitle(drafts[newKey]) : 'Nova anotação'" :detail="drafts[newKey].trim() ? 'Ainda não foi salva' : 'Em branco'" :is-current="isWriting" @click="pick(newKey)"><span v-if="drafts[newKey].trim()" class="badge">Rascunho</span></PatientSplitRow></li>
          <li v-for="item in notes" :key="item._id">
            <PatientSplitRow :title="noteTitle(item.content)" :detail="`${authorOf(item)} · ${visitDay(item.createdAt)}`" :is-current="current?._id === item._id" @click="pick(item._id)">
              <span v-if="isDraft(item)" class="badge">Rascunho</span>
              <span v-else-if="item.isPinned" class="pinned" role="img" aria-label="Fixada" title="Fixada"><AnimatedIcon name="pin" :size="16" /></span>
            </PatientSplitRow>
          </li>
          <li v-if="store.pagination.hasMore"><button type="button" class="more" :disabled="store.isFetchingMore" @click="more">{{ store.isFetchingMore ? 'Carregando…' : 'Ver mais antigas' }}</button></li>
        </ul>
      </PatientPanel>
    </template>

    <PatientPanel v-if="state === 'waiting'" title="Anotação" flush>
      <div class="lines" aria-hidden="true"><AppSkeleton v-for="width in ['92%', '84%', '88%', '46%']" :key="width" :width="width" height="14px" /></div>
    </PatientPanel>
    <PatientPanel v-else-if="isEditing" :key="`${openKey}-escrever`" :title="isWriting ? 'Nova anotação' : 'Editar anotação'" flush>
      <template #actions>
        <span class="tools">
          <AppButton size="sm" variant="outline" :disabled="isSaving" @click="cancel">Cancelar</AppButton>
          <AppButton size="sm" variant="primary" :loading="isSaving" :disabled="isSaving || !text.trim() || !hasChanges" @click="save">Salvar</AppButton>
        </span>
      </template>
      <PatientNoteEditor v-model="text" />
    </PatientPanel>
    <PatientPanel v-else :key="current._id" :title="authorOf(current)" :hint="dateOf(current)" flush>
      <template v-if="canEdit" #actions>
        <span class="tools">
          <AppButton size="sm" variant="outline" @click="edit"><AnimatedIcon name="edit" :size="16" />Editar</AppButton>
          <AppDropdownActions menu-width="180px" :disabled="pinningId === current._id">
            <template #icon><AnimatedIcon name="more" :size="20" /></template>
            <template #default="{ close }">
              <button type="button" class="dropdown-item" @click="close(); togglePin(current)"><AnimatedIcon :name="current.isPinned ? 'unpin' : 'pin'" :size="16" />{{ current.isPinned ? 'Desafixar' : 'Fixar no topo' }}</button>
              <button type="button" class="dropdown-item danger" @click="close(); askDelete(current)"><AnimatedIcon name="trash" :size="16" />Excluir</button>
            </template>
          </AppDropdownActions>
        </span>
      </template>
      <div class="reader ds-enter" tabindex="0" role="region" aria-label="Texto da anotação"><div class="note-text" v-html="noteHtml(current.content)" /></div>
    </PatientPanel>
  </PatientSplit>
</template>

<style scoped>
.is-alone { flex: 1; }
ul { margin: 0; padding: 0; list-style: none; }
li + li { border-top: 1px solid var(--ds-border); }
.tools { display: flex; flex: none; align-items: center; gap: var(--ds-space-1); }
.waiting { display: grid; align-content: center; gap: 8px; min-height: 62px; padding: 10px var(--ds-space-4); }
.lines { display: grid; gap: 14px; padding: var(--ds-space-4); }
.badge { padding: 3px 8px; border-radius: 999px; background: var(--ds-amber-100); font-size: 12px; font-weight: 500; color: var(--ds-amber-700); }
.pinned { display: grid; color: var(--azul-principal); }
.more { width: 100%; min-height: 48px; padding: 0 var(--ds-space-4); border: 0; background: none; font: inherit; font-size: var(--ds-font-sm); text-align: left; color: var(--ds-text-muted); cursor: pointer; }
.more:hover { background: var(--ds-surface-subtle); color: var(--ds-text); }
.more:focus-visible, .reader:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.reader { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: var(--ds-space-4); }

/* O mesmo texto na leitura e no editor: não muda de cara ao abrir para editar. */
.patient-split :deep(.note-text) { max-width: 68ch; outline: none; overflow-wrap: anywhere; font-size: var(--ds-font-base); line-height: 1.6; color: var(--ds-text); }
.patient-split :deep(.note-text > :first-child) { margin-top: 0; }
.patient-split :deep(.note-text > :last-child) { margin-bottom: 0; }
.patient-split :deep(.note-text :is(p, ul, ol, blockquote, pre)) { margin: 0 0 12px; }
.patient-split :deep(.note-text li p) { margin: 0; }
.patient-split :deep(.note-text :is(h1, h2, h3, h4)) { margin: 18px 0 6px; font-size: 16px; font-weight: 600; line-height: 1.4; }
.patient-split :deep(.note-text ul) { padding-left: 20px; list-style: disc; }
.patient-split :deep(.note-text ol) { padding-left: 20px; list-style: decimal; }
.patient-split :deep(.note-text li + li) { margin-top: 4px; }
.patient-split :deep(.note-text :is(strong, b)) { font-weight: 600; }
.patient-split :deep(.note-text blockquote) { padding-left: 12px; border-left: 2px solid var(--ds-border); color: var(--ds-text-muted); }

.note { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); padding: var(--ds-space-6, 32px) var(--ds-space-4); text-align: center; }
.note strong { font-size: var(--ds-font-base); font-weight: 600; }
.note p { max-width: 340px; margin: 0; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
@media (max-width: 768px) { .patient-split :deep(.note-editor .note-text) { font-size: 16px; } }
@container (max-width: 620px) { .reader { flex: none; overflow: visible; } }
</style>

<script setup>
import { ref, onMounted, computed, watch } from 'vue'
import { usePatientNotesStore } from '@/stores/patientNotes'
import { usePermissions } from '@/composables/usePermissions'
import { useAuthStore } from '@/stores/auth'
import { useToast } from 'vue-toastification'
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import { Markdown } from 'tiptap-markdown'
import EditorToolbar from '@/components/shared/EditorToolbar.vue'
import {
  Plus,
  MessageSquare,
  Send,
  Quote,
  Layout,
  ArrowLeft,
  Pencil
} from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import PatientTabHeader from '@/components/pages/pacientes/PatientTabHeader.vue'
import PatientNoteCard from '@/components/pages/pacientes/PatientNoteCard.vue'

const props = defineProps({
  patientId: {
    type: String,
    required: true
  },
  compactMode: {
    type: Boolean,
    default: false
  }
})

// Criar, fixar e excluir anotações exige pacientes.edit; sem isso a lista é só leitura.
const { can } = usePermissions()
const canEditNotes = computed(() => can('pacientes.edit'))
const notesStore = usePatientNotesStore()
const authStore = useAuthStore()
const toast = useToast()

const isSubmitting = ref(false)
const showEditorMobile = ref(false) // State for mobile toggle

// Tiptap Editor setup
const editor = useEditor({
  content: '',
  extensions: [
    StarterKit,
    Underline,
    Markdown.configure({
      html: false, // Maintain sanity by avoiding HTML in MD if possible
      tightLists: true,
      bulletListMarker: '-',
    })
  ],
  editorProps: {
    attributes: {
      class: 'prose focus:outline-none max-w-none min-h-[200px] p-6',
    },
  },
})

const loadMoreSentinel = ref(null)

onMounted(async () => {
  await notesStore.fetchNotes(props.patientId)
  setupInfiniteScroll()
})

function setupInfiniteScroll() {
  const observer = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting) {
      handleLoadMore()
    }
  }, {
    root: document.querySelector('.notes-feed'),
    threshold: 0.1
  })

  if (loadMoreSentinel.value) {
    observer.observe(loadMoreSentinel.value)
  }
}

async function handleLoadMore() {
  if (notesStore.pagination.hasMore && !notesStore.isFetchingMore) {
    await notesStore.fetchMoreNotes(props.patientId)
  }
}

const sortedNotes = computed(() => notesStore.notes)

// Edição usa o mesmo editor; o rascunho que estava nele volta ao salvar ou cancelar.
const editingNote = ref(null)
let draft = ''
function startEditing(note) {
  if (!editingNote.value) draft = editor.value.storage.markdown.getMarkdown()
  editingNote.value = note
  editor.value.commands.setContent(note.content)
  editor.value.commands.focus('end')
  showEditorMobile.value = true
}
function stopEditing() {
  editingNote.value = null
  editor.value.commands.setContent(draft)
  draft = ''
  showEditorMobile.value = false
}

async function handleSaveNote() {
  const content = editor.value.storage.markdown.getMarkdown()

  if (!content || content.trim() === '') {
    toast.warning('O conteúdo da nota não pode estar vazio.')
    return
  }

  isSubmitting.value = true
  const editing = editingNote.value
  const { success, error } = editing
    ? await notesStore.updateNoteContent(editing._id, content)
    : await notesStore.createNote(props.patientId, content)

  if (success && editing) {
    stopEditing()
    toast.success('Anotação atualizada.')
  } else if (success) {
    editor.value.commands.setContent('')
    toast.success('Anotação postada com sucesso!')
    showEditorMobile.value = false // Return to list on mobile
  } else {
    toast.error(error)
  }
  isSubmitting.value = false
}

async function handleDeleteNote(noteId) {
  if (!confirm('Tem certeza que deseja excluir esta anotação?')) return

  const { success, error } = await notesStore.deleteNote(noteId)
  if (success) {
    if (editingNote.value?._id === noteId) stopEditing()
    toast.success('Anotação excluída.')
  } else {
    toast.error(error)
  }
}

async function handleTogglePin(note) {
  const { success, error } = await notesStore.togglePin(note._id, note.isPinned)
  if (!success) {
    toast.error(error)
  }
}

</script>

<template>
  <div class="patient-notes-redesign" :class="{ 'is-compact': compactMode }">
    <PatientTabHeader
      v-if="!compactMode"
      :icon="MessageSquare"
      title="Anotações"
      subtitle="Registre e consulte observações sobre o paciente."
    />

    <!-- Main Content Grid -->
    <div class="notes-grid" :class="{ 'notes-grid--read-only': !canEditNotes }">

      <!-- LEFT COLUMN: EXISTING NOTES FEED -->
      <section class="notes-column list-column" :class="{ 'hidden-mobile': showEditorMobile }">
        <div class="column-header">
          <h3><MessageSquare class="title-icon" :size="20" /> Histórico de Notas</h3>
          <span class="count-badge">{{ notesStore.pagination.totalCount }}</span>


          <!-- Mobile Only Add Button -->
          <button v-if="canEditNotes" @click="showEditorMobile = true" class="mobile-add-btn ml-auto" :class="{ 'md:hidden': !compactMode }">
            <Plus :size="20" />
          </button>
        </div>

        <div v-if="notesStore.isLoading && notesStore.notes.length === 0" class="loading-container">
          <div class="loader"></div>
          <p>Carregando anotações...</p>
        </div>

        <TransitionGroup
          v-else-if="sortedNotes.length > 0"
          name="list"
          tag="div"
          class="notes-feed"
        >
          <PatientNoteCard
            v-for="note in sortedNotes"
            :key="note._id"
            :note="note"
            :readonly="!canEditNotes"
            @toggle-pin="handleTogglePin"
            @edit="startEditing"
            @delete="handleDeleteNote"
          />
          <div
            key="sentinel"
            ref="loadMoreSentinel"
            class="load-more-sentinel"
            :class="{ 'hidden': !notesStore.pagination.hasMore }"
          >
            <div v-if="notesStore.isFetchingMore" class="fetch-more-loader">
              <div class="mini-loader"></div>
              <span>Carregando mais notas...</span>
            </div>
          </div>
        </TransitionGroup>

        <div v-else class="empty-notes">
          <div class="empty-icon">
            <Quote :size="48" />
          </div>
          <h4>Nenhuma anotação ainda</h4>
          <p>As notas que você criar aparecerão aqui no histórico.</p>
        </div>
      </section>

      <!-- RIGHT COLUMN: EDITOR -->
      <section v-if="canEditNotes" class="notes-column editor-column" :class="{ 'hidden-mobile': !showEditorMobile }">
        <div class="column-header">
          <!-- Mobile Only Back Button -->
          <button @click="showEditorMobile = false" class="mobile-back-btn mr-2" :class="{ 'md:hidden': !compactMode }">
            <ArrowLeft :size="20" />
          </button>
          <h3 v-if="editingNote"><Pencil class="title-icon" :size="20" /> Editar Anotação</h3>
          <h3 v-else><Plus class="title-icon" :size="20" /> Nova Anotação</h3>
          <AppButton v-if="editingNote" variant="outline" size="sm" class="header-cancel-btn" :disabled="isSubmitting" @click="stopEditing">Cancelar</AppButton>
          <AppButton
            @click="handleSaveNote"
            variant="primary"
            size="sm"
            class="header-save-btn"
            :disabled="isSubmitting || !editor || editor.isEmpty"
          >
            <Send :size="14" />
            <span class="header-save-label">Salvar</span>
          </AppButton>
        </div>

        <div class="editor-container-card">
          <div v-if="!editingNote" class="editor-user-info">
            <div class="user-avatar">{{ authStore.user?.name?.charAt(0) }}</div>
            <span class="user-label">Postando como <strong>{{ authStore.user?.nickname || authStore.user?.name }}</strong></span>
          </div>

          <div class="tiptap-editor-wrapper">
            <EditorToolbar v-if="editor" :editor="editor" />
            <div class="editor-scroll-area" @click="editor?.commands.focus()">
              <EditorContent :editor="editor" />
            </div>

          </div>
        </div>

        <!-- Tip Card -->
        <div class="tips-card" v-if="!compactMode">
          <div class="tip-icon"><Layout :size="18" /></div>
          <div class="tip-content">
            <h4>Dica Organizacional</h4>
            <p>Fixe notas importantes no topo para visualizá-las rapidamente sempre que abrir o perfil do paciente.</p>
          </div>
        </div>
      </section>

    </div>
  </div>
</template>

<style scoped>
/* List Transitions */
.list-enter-active,
.list-leave-active {
  transition: all 0.5s ease;
}

.list-enter-from,
.list-leave-to {
  opacity: 0;
  transform: translateX(30px);
}


.patient-notes-redesign.is-compact {
  padding: 1rem 0.5rem 0.5rem 0.5rem;
}

.notes-grid {
  display: flex;
  flex-direction: column; /* Mobile first: stacking */
  gap: 2rem;
}

@media (min-width: 1024px) {
  .patient-notes-redesign:not(.is-compact) .notes-grid--read-only { grid-template-columns: minmax(0, 1fr); }
  /* Apply desktop grid layout ONLY if NOT in compact mode */
  .patient-notes-redesign:not(.is-compact) .notes-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: start;
  }

  /* On desktop, keep list on left and editor on right as per user's split request */
  .patient-notes-redesign:not(.is-compact) .list-column { order: 1; height: 560px; } /* Altura fixa na coluna */
  .patient-notes-redesign:not(.is-compact) .editor-column { order: 2; }
}

/* Force Mobile Styles when in Compact Mode (overriding desktop) */
.patient-notes-redesign.is-compact .notes-grid {
    display: block; /* Stack */
}

.patient-notes-redesign.is-compact .editor-column { order: 1; }
.patient-notes-redesign.is-compact .list-column {
  order: 2;
  height: clamp(280px, 52vh, 550px);
}

.patient-notes-redesign.is-compact .hidden-mobile {
    display: none !important;
}

.patient-notes-redesign.is-compact .mobile-add-btn,
.patient-notes-redesign.is-compact .mobile-back-btn {
    display: flex;
}

.patient-notes-redesign.is-compact .mobile-add-btn {
    margin-left: auto;
    background: var(--ds-sky-100);
    width: 32px;
    height: 32px;
    align-items: center;
    justify-content: center;
}

/* Compact Mode: Ensure editor footer is always visible */
.patient-notes-redesign.is-compact .editor-container-card {
    height: clamp(300px, 58vh, 460px);
    max-height: clamp(300px, 58vh, 460px);
    display: flex;
    flex-direction: column;
}

.patient-notes-redesign.is-compact .tiptap-editor-wrapper {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
}

.patient-notes-redesign.is-compact .editor-scroll-area {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
}

.patient-notes-redesign.is-compact :deep(.ProseMirror) {
    min-height: 100px;
    padding: 1rem;
}

@media (max-width: 1023px) {
  .notes-grid {
    display: block; /* Stack or just toggled visibility */
  }

  /* On mobile, make the editor appear on top */
  .editor-column { order: 1; }
  .list-column { order: 2; height: clamp(280px, 52vh, 550px); }

  .hidden-mobile {
    display: none !important;
  }
}

.mobile-add-btn, .mobile-back-btn {
  display: none; /* Hidden by default on desktop via media query or utility */
  background: none;
  border: none;
  color: var(--azul-principal);
  background-color: var(--ds-indigo-100);
  cursor: pointer;
  padding: 0.25rem;
  border-radius: 50%;
  transition: background 0.2s;
}

@media (max-width: 1023px) {
  .mobile-add-btn, .mobile-back-btn {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  /* Push add button to right */
  .mobile-add-btn {
    margin-left: auto;
    background: var(--ds-sky-100); /* Light blue background for visibility */
    width: 32px;
    height: 32px;
  }
}

.notes-column {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0; /* Evita que o grid estoure a tela se o conteudo for largo */
}

.column-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding-bottom: 0.5rem;
  border-bottom: 2px solid var(--ds-slate-100);
  flex-shrink: 0; /* Header não encolhe */
}

.column-header h3 {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1rem;
  font-weight: 600;
}

.header-save-btn {
  margin-left: auto;
  margin-right: 0;
}

.header-save-btn :deep(.button-content) {
  gap: 0.35rem;
}

.count-badge {
  background: var(--ds-slate-200);
  color: var(--ds-slate-600);
  padding: 0.1rem 0.6rem;
  border-radius: 20px;
  font-size: 0.8rem;
  font-weight: 600;
}

/* Feed Column */
.notes-feed {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  flex: 1; /* Ocupa o espaço restante */
  overflow-y: auto; /* Scroll apenas aqui */
  overflow-x: hidden; /* Evita scroll horizontal na animação */
  min-height: 0; /* Importante para flex nested scrolling */
  padding-right: 0.5rem;
  padding-bottom: 0.5rem;
}

/* Custom scrollbar for feed */
.notes-feed::-webkit-scrollbar {
  width: 6px;
}
.notes-feed::-webkit-scrollbar-track {
  background: var(--ds-slate-100);
  border-radius: 10px;
}
.notes-feed::-webkit-scrollbar-thumb {
  background: var(--ds-slate-300);
  border-radius: 10px;
}

/* Editor Column */
.editor-container-card {
  background: white;
  border-radius: 12px;
  border: 1px solid var(--ds-slate-200);
  overflow: hidden;
  box-shadow: 0 4px 15px rgba(0,0,0,0.05);
  display: flex;
  flex-direction: column;
}

.editor-user-info {
  padding: 1rem 1.25rem;
  background: var(--ds-slate-50);
  border-bottom: 1px solid var(--ds-slate-100);
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.editor-user-info .user-avatar {
  width: 28px;
  height: 28px;
  background: var(--ds-blue-500);
  color: white;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: bold;
  font-size: 0.75rem;
}

.user-label {
  font-size: 0.85rem;
  color: var(--ds-slate-500);
}

.tiptap-editor-wrapper {
  display: flex;
  flex-direction: column;
  flex: 1; /* Ocupa o espaço restante do card */
  min-height: 0; /* Crucial para scroll interno funcionar no flex */
}

.editor-scroll-area {
  flex: 1; /* Cresce para ocupar o espaço */
  min-height: 150px;
  max-height: none; /* Remove limitação fixa, usa o espaço do pai */
  cursor: text;
  overflow-y: auto;
  border-bottom: 1px solid var(--ds-slate-100);
}

/* Tiptap specific resets and live preview */
:deep(.ProseMirror) {
  outline: none;
  min-height: 200px;
  padding: 1.5rem;
}

:deep(.ProseMirror strong),
:deep(.ProseMirror b) {
  font-weight: 800 !important;
  color: var(--ds-black) !important;
}

:deep(.ProseMirror em),
:deep(.ProseMirror i) {
  font-style: italic !important;
}

:deep(.ProseMirror del),
:deep(.ProseMirror s),
:deep(.ProseMirror strike) {
  text-decoration: line-through !important;
  color: var(--ds-slate-400) !important;
}

:deep(.ProseMirror code) {
  background: var(--ds-slate-100) !important;
  color: var(--ds-slate-800) !important; /* Cor mais neutra, removendo o vermelho */
  padding: 0.2rem 0.4rem !important;
  border-radius: 4px !important;
  font-family: monospace !important;
  font-size: 0.9em !important;
}

:deep(.ProseMirror p.is-editor-empty:first-child::before) {
  content: "Comece a escrever aqui...";
  float: left;
  color: var(--ds-slate-400);
  pointer-events: none;
  height: 0;
}

.hint {
  font-size: 0.75rem;
  color: var(--ds-slate-400);
  flex: 1;
  min-width: 0;
}

@media (max-width: 768px) {
  .hint {
    display: none;
  }
}




@media (max-width: 480px) {
  .header-save-btn {
    min-width: 34px;
    width: 34px;
    height: 34px;
    padding: 0;
    border-radius: 999px;
  }

  .header-save-label {
    display: none;
  }

  .header-save-btn :deep(.button-content) {
    gap: 0;
  }
}

.tips-card {
  background: var(--ds-slate-100);
  border-radius: 12px;
  padding: 1.25rem;
  border: 1px solid var(--ds-sky-200);
  display: flex;
  gap: 1rem;
}

.tip-icon {
  color: var(--ds-sky-700);
  background: white;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.tip-content h4 {
  margin: 0 0 0.25rem;
  color: var(--ds-sky-900);
  font-size: 0.9rem;
  font-weight: 700;
}

.tip-content p {
  margin: 0;
  color: var(--ds-sky-800);
  font-size: 0.85rem;
  line-height: 1.4;
}

/* Prose/Markdown styling inside feed */
.prose :deep(h1), .prose :deep(h2), .prose :deep(h3) { margin-top: 0.75rem; margin-bottom: 0.4rem; color: var(--ds-slate-800); font-weight: 700; }
.prose :deep(h1) { font-size: 1.25rem; }
.prose :deep(h2) { font-size: 1.1rem; }
.prose :deep(h3) { font-size: 1rem; }
.prose :deep(p) { margin-bottom: 0.5rem; }
.prose :deep(ul), .prose :deep(ol) { margin-left: 1.25rem; margin-bottom: 0.5rem; }
.prose :deep(li) { margin-bottom: 0.25rem; }
.prose :deep(blockquote) { border-left: 4px solid var(--ds-slate-200); padding-left: 1rem; color: var(--ds-slate-500); font-style: italic; }
.prose :deep(strong), .prose :deep(b) { font-weight: 800 !important; color: var(--ds-black) !important; display: inline !important; }
.prose :deep(em), .prose :deep(i) { font-style: italic !important; display: inline !important; }
.prose :deep(del), .prose :deep(s), .prose :deep(strike) { text-decoration: line-through !important; color: var(--ds-slate-400) !important; }
.prose :deep(code) {
  background: var(--ds-slate-100) !important;
  color: var(--ds-slate-800) !important; /* Cor mais neutra aqui também */
  padding: 0.2rem 0.4rem !important;
  border-radius: 4px !important;
  font-family: monospace !important;
  font-size: 0.9em !important;
}

/* Empty state */
.empty-notes {
  text-align: center;
  padding: 3rem 1rem;
  background: var(--ds-slate-50);
  border-radius: 12px;
  border: 2px dashed var(--ds-slate-200);
}

.empty-icon {
  display: flex;
  justify-content: center;
  margin-bottom: 1rem;
  color: var(--azul-principal);
  opacity: 0.2;
}

.empty-notes h4 {
  margin: 0 0 0.5rem;
  color: var(--ds-slate-600);
}

.empty-notes p {
  color: var(--ds-slate-400);
  font-size: 0.9rem;
}

.loading-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 3rem;
  color: var(--ds-slate-500);
}

.loader {
  border: 3px solid var(--ds-slate-100);
  border-top: 3px solid var(--ds-blue-500);
  border-radius: 50%;
  width: 24px;
  height: 24px;
  animation: spin 1s linear infinite;
  margin-bottom: 0.75rem;
}

.load-more-sentinel {
  padding: 1rem;
  display: flex;
  justify-content: center;
  min-height: 50px;
}

.load-more-sentinel.hidden {
  display: none;
  padding: 0;
  min-height: 0;
}

.fetch-more-loader {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: var(--ds-slate-500);
  font-size: 0.85rem;
}

.mini-loader {
  border: 2px solid var(--ds-slate-100);
  border-top: 2px solid var(--ds-blue-500);
  border-radius: 50%;
  width: 16px;
  height: 16px;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
</style>



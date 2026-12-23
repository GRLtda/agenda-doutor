<script setup>
// Cartão de anotação do paciente. Usado no histórico de notas do paciente (PatientNotesTab)
// e na visão geral do atendimento (AttendanceOverview). Documentação: docs/componentes-compartilhados.md
import { computed } from 'vue'
import { Marked } from 'marked'
import { Calendar, Pencil, Pin, PinOff, Trash2 } from 'lucide-vue-next'
import { sanitizeRecordHtml } from '@/utils/recordHtml'

const marked = new Marked()

const props = defineProps({
  // { _id, content (markdown), isPinned, createdAt, author?: { name, nickname } }
  note: { type: Object, required: true },
  // Sem fixar/excluir: só leitura (visão geral do atendimento).
  readonly: { type: Boolean, default: false },
  // Limita a quantidade de linhas do texto (0 = mostra tudo).
  maxLines: { type: Number, default: 0 },
})
defineEmits(['toggle-pin', 'edit', 'delete'])

const authorName = computed(() => props.note.author?.nickname || props.note.author?.name || 'Equipe')
const initial = computed(() => (props.note.author?.name || props.note.author?.nickname || 'E').charAt(0))

const dateLabel = computed(() => new Date(props.note.createdAt).toLocaleDateString('pt-BR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
}))

// O marked renderiza igual em todas as telas; o HTML sempre passa pela limpeza antes do v-html.
const html = computed(() => {
  if (!props.note.content) return ''
  try {
    return sanitizeRecordHtml(marked.parse(props.note.content))
  } catch (err) {
    console.error('Marked parsing error:', err)
    return sanitizeRecordHtml(props.note.content)
  }
})
</script>

<template>
  <div class="note-card" :class="{ pinned: note.isPinned }">
    <div v-if="note.isPinned" class="pinned-indicator"><Pin :size="12" /> FIXADO</div>

    <div class="note-header">
      <div class="note-author">
        <div class="author-avatar">{{ initial }}</div>
        <div class="author-details">
          <span class="author-name">{{ authorName }}</span>
          <span class="note-date"><Calendar :size="12" /> {{ dateLabel }}</span>
        </div>
      </div>
      <div v-if="!readonly" class="note-actions">
        <button
          type="button"
          class="action-btn"
          :title="note.isPinned ? 'Desafixar' : 'Fixar'"
          :aria-label="note.isPinned ? 'Desafixar nota' : 'Fixar nota'"
          :class="{ active: note.isPinned }"
          @click="$emit('toggle-pin', note)"
        >
          <PinOff v-if="note.isPinned" :size="18" />
          <Pin v-else :size="18" />
        </button>
        <button type="button" class="action-btn" title="Editar" aria-label="Editar nota" @click="$emit('edit', note)">
          <Pencil :size="18" />
        </button>
        <button type="button" class="action-btn delete" title="Excluir" aria-label="Excluir nota" @click="$emit('delete', note._id)">
          <Trash2 :size="18" />
        </button>
      </div>
    </div>

    <div
      class="note-content prose"
      :class="{ 'is-clamped': maxLines > 0 }"
      :style="maxLines > 0 ? { '--note-lines': maxLines } : undefined"
      v-html="html"
    ></div>
  </div>
</template>

<style scoped>
.note-card {
  background: var(--ds-surface);
  border-radius: var(--ds-radius-lg);
  padding: 1.25rem;
  border: 1px solid var(--ds-slate-200);
  position: relative;
  transition: border-color var(--ds-duration-fast) ease, box-shadow var(--ds-duration-fast) ease;
  box-shadow: 0 2px 4px rgb(0 0 0 / 0.02);
}
.note-card:hover {
  border-color: var(--ds-slate-300);
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.05);
}
.note-card.pinned {
  border: 1px solid var(--ds-blue-500);
  background: var(--ds-slate-100);
}
.pinned-indicator {
  position: absolute;
  top: 0;
  right: 2rem;
  background: var(--ds-blue-500);
  color: var(--branco);
  padding: 2px 8px;
  font-size: 0.65rem;
  font-weight: 800;
  border-bottom-left-radius: 6px;
  border-bottom-right-radius: 6px;
  display: flex;
  align-items: center;
  gap: 0.25rem;
  letter-spacing: 0.05em;
}
.note-header { display: flex; justify-content: space-between; margin-bottom: 1rem; }
.note-author { display: flex; align-items: center; gap: 0.75rem; min-width: 0; }
.author-avatar {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  background: var(--ds-slate-100);
  color: var(--ds-slate-600);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: bold;
  border: 1px solid var(--ds-slate-200);
}
.author-details { display: flex; flex-direction: column; min-width: 0; }
.author-name { font-weight: 600; color: var(--ds-slate-800); font-size: 0.95rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.note-date { font-size: 0.75rem; color: var(--ds-slate-400); display: flex; align-items: center; gap: 0.25rem; }
.note-actions { display: flex; gap: 0.25rem; }
.action-btn {
  background: none;
  border: none;
  padding: 0.4rem;
  border-radius: 6px;
  color: var(--ds-slate-400);
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) ease, color var(--ds-duration-fast) ease;
}
.action-btn:hover { background: var(--ds-slate-100); color: var(--ds-blue-500); }
.action-btn:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; }
.action-btn.active { color: var(--ds-blue-500); }
.action-btn.delete:hover { background: var(--ds-red-100); color: var(--ds-red-500); }
.note-content { color: var(--ds-slate-700); line-height: 1.5; font-size: 0.95rem; }
.note-content.is-clamped {
  display: -webkit-box;
  -webkit-line-clamp: var(--note-lines);
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* Markdown dentro do cartão */
.prose :deep(h1), .prose :deep(h2), .prose :deep(h3) { margin-top: 0.75rem; margin-bottom: 0.4rem; color: var(--ds-slate-800); font-weight: 700; }
.prose :deep(h1) { font-size: 1.25rem; }
.prose :deep(h2) { font-size: 1.1rem; }
.prose :deep(h3) { font-size: 1rem; }
.prose :deep(p) { margin-bottom: 0.5rem; }
.prose :deep(p:last-child) { margin-bottom: 0; }
.prose :deep(ul), .prose :deep(ol) { margin-left: 1.25rem; margin-bottom: 0.5rem; }
.prose :deep(li) { margin-bottom: 0.25rem; }
.prose :deep(blockquote) { border-left: 4px solid var(--ds-slate-200); padding-left: 1rem; color: var(--ds-slate-500); font-style: italic; }
.prose :deep(strong), .prose :deep(b) { font-weight: 800; color: var(--ds-black); }
.prose :deep(em), .prose :deep(i) { font-style: italic; }
.prose :deep(del), .prose :deep(s), .prose :deep(strike) { text-decoration: line-through; color: var(--ds-slate-400); }
.prose :deep(code) {
  background: var(--ds-slate-100);
  color: var(--ds-slate-800);
  padding: 0.2rem 0.4rem;
  border-radius: 4px;
  font-family: monospace;
  font-size: 0.9em;
}
</style>

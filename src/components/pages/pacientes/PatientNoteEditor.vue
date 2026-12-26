<script setup>
// Onde se escreve a anotação: poucos botões em cima e o texto embaixo. O valor é markdown, igual ao que a API guarda.
import { EditorContent, useEditor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from 'tiptap-markdown'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
const content = defineModel({ type: String, default: '' })
const editor = useEditor({
  content: content.value,
  autofocus: 'end',
  extensions: [StarterKit, Markdown.configure({ html: false, tightLists: true, bulletListMarker: '-' })],
  editorProps: { attributes: { class: 'note-text', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Texto da anotação' } },
  onUpdate: ({ editor: current }) => { content.value = current.storage.markdown.getMarkdown() },
})
const TOOLS = [
  { icon: 'bold', label: 'Negrito', name: 'bold', run: chain => chain.toggleBold() },
  { icon: 'italic', label: 'Itálico', name: 'italic', run: chain => chain.toggleItalic() },
  { icon: 'heading', label: 'Título', name: 'heading', run: chain => chain.toggleHeading({ level: 3 }) },
  { icon: 'bullets', label: 'Lista', name: 'bulletList', run: chain => chain.toggleBulletList() },
  { icon: 'numbers', label: 'Lista numerada', name: 'orderedList', run: chain => chain.toggleOrderedList() },
]
</script>

<template>
  <div v-if="editor" class="note-editor">
    <!-- mousedown.prevent: o texto continua selecionado e o teclado do celular não fecha. -->
    <div class="format" role="toolbar" aria-label="Formatação">
      <button v-for="tool in TOOLS" :key="tool.name" type="button" :title="tool.label" :aria-label="tool.label" :aria-pressed="editor.isActive(tool.name)" @mousedown.prevent @click="tool.run(editor.chain().focus()).run()"><AnimatedIcon :name="tool.icon" :size="18" /></button>
    </div>
    <div class="paper" @click.self="editor.commands.focus('end')">
      <p v-if="editor.isEmpty" class="hint" aria-hidden="true">Escreva aqui…</p>
      <EditorContent :editor="editor" />
    </div>
  </div>
</template>

<style scoped>
.note-editor { flex: 1; display: flex; flex-direction: column; min-height: 0; }
.format { display: flex; gap: 2px; padding: 6px var(--ds-space-3); border-bottom: 1px solid var(--ds-border); }
.format button { display: grid; place-items: center; width: 36px; height: 36px; padding: 0; border: 0; border-radius: 8px; background: none; color: var(--ds-text-muted); cursor: pointer; transition: background-color var(--ds-duration-base) ease; }
.format button:hover { background: var(--ds-surface-muted); color: var(--ds-text); }
.format button[aria-pressed='true'] { background: var(--ds-surface-brand); color: var(--azul-principal); }
.format button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.paper { position: relative; flex: 1 1 0; min-height: 220px; overflow-y: auto; overscroll-behavior: contain; padding: var(--ds-space-4); cursor: text; }
.hint { position: absolute; margin: 0; font-size: var(--ds-font-base); line-height: 1.6; color: var(--ds-text-muted); pointer-events: none; }
@media (max-width: 768px) {
  .format button { width: 44px; height: 44px; }
  .paper, .hint { font-size: 16px; }
  .paper { min-height: 46dvh; }
}
</style>

<script setup>
// Escrever um modelo de termo, com dados do paciente que entram sozinhos. Documentação: docs/termos-e-anamneses.md
import { procedureLabel } from '@/utils/procedureCatalog'
import { ref, onMounted, onBeforeUnmount, computed } from 'vue'
import { useConsentTermsStore } from '@/stores/consent-terms'
import { apiMessage } from '@/utils/apiError'
import { useToast } from '@/lib/toast'
import StepDrawer from '@/components/global/StepDrawer.vue'
import FormInput from '@/components/global/FormInput.vue'
import StyledMultiSelect from '@/components/global/StyledMultiSelect.vue'
import { useProceduresStore } from '@/stores/procedures'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'
import EditorToolbar from '@/components/shared/EditorToolbar.vue'

// TipTap imports
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import { Node, mergeAttributes, InputRule } from '@tiptap/core'

const VariableNode = Node.create({
  name: 'variable',
  group: 'inline',
  inline: true,
  atom: true,

  addAttributes() {
    return {
      label: {
        default: null,
        parseHTML: element => element.getAttribute('data-label'),
        renderHTML: attributes => {
          return {
            'data-label': attributes.label,
          }
        },
      },
    }
  },

  addInputRules() {
    return [
      new InputRule({
        find: /({[a-zA-Z0-9_]+})$/,
        handler: ({ state, range, match }) => {
          const { tr } = state
          tr.replaceWith(range.from, range.to, this.type.create({ label: match[1] }))
        },
      }),
    ]
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-type="variable"]',
      },
    ]
  },

  renderHTML({ node, HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { class: 'variable-tag', 'data-type': 'variable' }), node.attrs.label]
  },
})

const props = defineProps({
  templateIdToEdit: { type: String, default: null },
  templateToDuplicate: { type: Object, default: null },
})

const emit = defineEmits(['close'])

const consentTermsStore = useConsentTermsStore()
const toast = useToast()

const isLoading = ref(false)
const isOpening = ref(true) // só ao abrir; salvando, o texto continua à vista
const submitError = ref('')
const templateName = ref('')
const nameError = ref('')
const contentError = ref('')

const isEditMode = computed(() => !!props.templateIdToEdit)

// Procedimentos que pedem este termo: no atendimento ele aparece como "Sugerido".
const proceduresStore = useProceduresStore()
const linkedProcedures = ref([])
const procedureOptions = computed(() => proceduresStore.procedures.map((p) => ({ value: p._id, label: procedureLabel(p) })))

// Tags disponíveis para inserção
const availableTags = [
  { tag: '{paciente}', label: 'Nome completo' },
  { tag: '{primeiro_nome}', label: 'Primeiro nome' },
  { tag: '{cpf}', label: 'CPF' },
  { tag: '{data_nascimento}', label: 'Data de nascimento' },
  { tag: '{data_atual}', label: 'Data de hoje' },
  { tag: '{clinica}', label: 'Nome da clínica' },
  { tag: '{nome_medico}', label: 'Nome do profissional' },
]

// Formato de tag para exibir no editor (estilizado como highlight)
function insertTag(tag) {
  if (editor.value) {
    editor.value.chain().focus().insertContent({
      type: 'variable',
      attrs: { label: tag }
    }).insertContent(' ').run() // Adiciona espaço após a tag
  }
}

function processContent(content) {
  if (!content) return ''
  // Substitui variáveis no formato {texto} por spans compatíveis com o Node
  return content.replace(/({[a-zA-Z0-9_]+})/g, (match) => {
    return `<span data-type="variable" data-label="${match}">${match}</span>`
  })
}

function cleanContentForSave(html) {
  if (!html) return ''
  return html.replace(/<span[^>]*data-type="variable"[^>]*>([^<]+)<\/span>/g, '$1')
}

// Setup TipTap Editor
const editor = useEditor({
  content: '',
  extensions: [
    StarterKit,
    Underline,
    VariableNode,
  ],
  editorProps: {
    attributes: {
      class: 'prose focus:outline-none max-w-none consent-editor-content',
    },
  },
})

onMounted(async () => {
  isLoading.value = true
  if (proceduresStore.procedures.length === 0) proceduresStore.fetchProcedures()
  try {
    if (props.templateToDuplicate) {
      templateName.value = `${props.templateToDuplicate.name} (Cópia)`
      linkedProcedures.value = (props.templateToDuplicate.procedures || []).map(String)
      // Aguarda o editor estar pronto
      setTimeout(() => {
        if (editor.value) {
          editor.value.commands.setContent(processContent(props.templateToDuplicate.content) || '')
        }
      }, 100)
    } else if (props.templateIdToEdit) {
      const template = await consentTermsStore.fetchTemplateById(props.templateIdToEdit)
      if (template) {
        templateName.value = template.name
        linkedProcedures.value = (template.procedures || []).map(String)
        setTimeout(() => {
          if (editor.value) {
            editor.value.commands.setContent(processContent(template.content) || '')
          }
        }, 100)
      } else {
        toast.error('Erro ao carregar modelo.')
        emit('close')
      }
    } else {
      // Novo template - conteúdo padrão em HTML
      const defaultContent = `
        <h1>Termo de Consentimento</h1>
        <p>Eu, <strong>{paciente}</strong>, portador(a) do CPF <strong>{cpf}</strong>, declaro que:</p>
        <ol>
          <li>Fui devidamente informado(a) sobre os procedimentos a serem realizados.</li>
          <li>Tive a oportunidade de esclarecer todas as minhas dúvidas.</li>
          <li>Autorizo a realização do(s) procedimento(s) proposto(s).</li>
        </ol>
        <p><strong>Local:</strong> {clinica}</p>
        <p><strong>Data:</strong> {data_atual}</p>
      `
      setTimeout(() => {
        if (editor.value) {
          editor.value.commands.setContent(processContent(defaultContent))
        }
      }, 100)
    }
  } finally {
    setTimeout(() => {
      isLoading.value = false
      isOpening.value = false
    }, 300)
  }
})

onBeforeUnmount(() => {
  editor.value?.destroy()
})

function focusEditor() {
  if (editor.value && !editor.value.isFocused) {
    editor.value.chain().focus().run()
  }
}

async function handleSubmit() {
  if (isLoading.value) return
  submitError.value = nameError.value = contentError.value = ''
  if (!templateName.value.trim()) {
    nameError.value = 'Dê um nome ao modelo.'
    return
  }
  
  const content = editor.value?.getHTML() || ''
  if (!content.trim() || content === '<p></p>') {
    contentError.value = 'Escreva o texto do termo.'
    return
  }

  isLoading.value = true
  try {
    const payload = {
      name: templateName.value.trim(),
      content: cleanContentForSave(content),
      procedures: linkedProcedures.value,
    }

    if (isEditMode.value) {
      await consentTermsStore.updateTemplate(props.templateIdToEdit, payload)
      toast.success('Modelo atualizado com sucesso!')
    } else {
      await consentTermsStore.createTemplate(payload)
      toast.success('Modelo criado com sucesso!')
    }
    emit('close')
  } catch (error) {
    submitError.value = apiMessage(error, 'O modelo não foi salvo porque a conexão caiu. Seu texto continua aqui; tente de novo.')
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <StepDrawer
    size="xl"
    :title="isEditMode ? 'Editar modelo' : 'Novo modelo de termo'"
    subtitle="O paciente lê e assina este texto."
    :finish-label="isEditMode ? 'Salvar alterações' : 'Criar modelo'"
    :finish-icon="stepIcon('tick')"
    error-title="Não foi possível salvar."
    :loading="isLoading"
    :error="submitError"
    @finish="handleSubmit"
    @close="emit('close')"
  >
    <div v-if="isOpening" class="waiting" role="status" aria-label="Carregando modelo" aria-busy="true"><AppSkeleton height="190px" border-radius="16px" /><AppSkeleton height="420px" border-radius="16px" /></div>

    <template v-else>
      <PatientPanel title="Modelo">
        <div class="fields">
          <FormInput v-model="templateName" label="Nome" placeholder="Ex.: Termo de toxina botulínica" :error="nameError" @update:model-value="nameError = ''" />
          <div>
            <StyledMultiSelect v-model="linkedProcedures" label="Procedimentos que pedem este termo" :options="procedureOptions" placeholder="Nenhum (opcional)" />
            <p class="help">No atendimento deles, o termo aparece como sugerido.</p>
          </div>
        </div>
      </PatientPanel>

      <PatientPanel title="Texto do termo" flush>
        <EditorToolbar v-if="editor" :editor="editor" />
        <div class="paper" @click="focusEditor"><EditorContent v-if="editor" :editor="editor" /></div>
        <div class="tags">
          <p>Toque para pôr no texto. O sistema troca pelo dado de cada paciente.</p>
          <div><button v-for="item in availableTags" :key="item.tag" type="button" :title="`Entra no texto como ${item.tag}`" @click="insertTag(item.tag)">{{ item.label }}</button></div>
        </div>
        <p v-if="contentError" class="error" role="alert">{{ contentError }}</p>
      </PatientPanel>
    </template>
  </StepDrawer>
</template>

<style scoped>
.waiting { display: grid; gap: var(--ds-space-4); }
.help { margin: 6px 0 0; font-size: var(--ds-font-sm); line-height: 1.4; color: var(--ds-text-muted); }
.paper { overflow-y: auto; min-height: 300px; max-height: 60vh; padding: var(--ds-space-5) var(--ds-space-6); font-size: var(--ds-font-md); line-height: 1.6; cursor: text; }
.tags { display: grid; gap: var(--ds-space-3); padding: var(--ds-space-3) var(--ds-space-4); border-top: 1px solid var(--ds-border); }
.tags p { margin: 0; font-size: var(--ds-font-sm); line-height: 1.4; color: var(--ds-text-muted); }
.tags > div { display: flex; flex-wrap: wrap; gap: 6px; }
.tags button { min-height: 32px; padding: 0 10px; border: 1px solid var(--ds-border-control); border-radius: var(--ds-radius-sm); background: var(--ds-control-bg); font: inherit; font-size: var(--ds-font-sm); color: var(--ds-text-secondary); cursor: pointer; }
.tags button:hover { border-color: var(--ds-border-control-hover); color: var(--ds-text); }
.tags button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
.error { margin: 0; padding: var(--ds-space-3) var(--ds-space-4); border-top: 1px solid var(--ds-border-danger); font-size: var(--ds-font-xs); font-weight: 500; color: var(--ds-text-danger); }

.paper :deep(.ProseMirror) { min-height: 100%; outline: none; }
.paper :deep(.ProseMirror p) { margin: 0 0 0.75rem; }
.paper :deep(.ProseMirror :is(h1, h2, h3)) { margin: 0 0 0.75rem; font-weight: 600; line-height: 1.3; color: var(--ds-text); }
.paper :deep(.ProseMirror h1) { font-size: 1.5rem; }
.paper :deep(.ProseMirror h2) { font-size: 1.25rem; }
.paper :deep(.ProseMirror h3) { font-size: 1.1rem; }
.paper :deep(.ProseMirror :is(ul, ol)) { margin: 0 0 0.75rem; padding-left: 1.5rem; }
.paper :deep(.ProseMirror ul) { list-style: disc; }
.paper :deep(.ProseMirror ol) { list-style: decimal; }
.paper :deep(.ProseMirror li) { margin-bottom: 0.25rem; }
.paper :deep(.ProseMirror blockquote) { margin: 0 0 0.75rem; padding-left: 1rem; border-left: 3px solid var(--ds-border-control); color: var(--ds-text-secondary); }
.paper :deep(.ProseMirror strong) { font-weight: 700; }
.paper :deep(.ProseMirror code) { padding: 0.125rem 0.25rem; border-radius: 0.25rem; background: var(--ds-surface-muted); font-size: 0.875em; }
.paper :deep(.variable-tag) { display: inline-block; margin: 0 0.1rem; padding: 0 0.375rem; border-radius: 0.25rem; background: var(--ds-surface-brand); font-size: 0.9em; font-weight: 500; color: var(--azul-principal); user-select: all; }
.paper :deep(.variable-tag.ProseMirror-selectednode) { outline: 1px solid var(--azul-principal); }
@media (max-width: 640px) { .paper { min-height: 250px; padding: var(--ds-space-4) var(--ds-space-3); } .tags { padding-inline: var(--ds-space-3); } .tags button { min-height: 40px; } }
</style>

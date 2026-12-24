<script setup lang="ts">
// Detalhes de uma mensagem automática: ligar, trocar o modelo e ver o texto que o paciente recebe.
import { computed, ref } from 'vue'
import { Info, Pencil } from 'lucide-vue-next'
import MessageTemplateSelect from '@/components/global/MessageTemplateSelect.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import Switch from '@/components/global/Switch.vue'

interface Template { _id: string; name: string; title?: string; content?: string; footer?: string; interactive?: { enabled?: boolean; buttons?: { displayText: string }[] } }
const props = defineProps<{ name: string; when: string; note?: string; templateId: string | null; isActive: boolean; templates: Template[]; canEdit: boolean; saving: boolean; error: string }>()
const emit = defineEmits<{ close: []; save: [value: { templateId: string; isActive: boolean }] }>()

const selectedId = ref(props.templateId ?? undefined)
const active = ref(props.isActive)
const fieldError = ref('')
const template = computed(() => props.templates.find(item => item._id === selectedId.value))
const options = computed(() => props.templates.map(item => ({ value: item._id, label: item.name })))
const buttons = computed(() => (template.value?.interactive?.enabled ? template.value.interactive.buttons || [] : []))

function save() {
  if (!selectedId.value) { fieldError.value = 'Escolha um modelo de mensagem.'; return }
  emit('save', { templateId: selectedId.value, isActive: active.value })
}
</script>

<template>
  <StepDrawer size="md" :title="name" :subtitle="when" finish-label="Salvar" :loading="saving" :error="error" error-title="Não foi possível salvar." :hide-finish="!canEdit" :cancel-label="canEdit ? 'Cancelar' : 'Fechar'" @finish="save" @close="emit('close')">
    <div class="message-drawer">
      <div class="send-card">
        <div><h3>Envio automático</h3><p>{{ active ? 'Ligado' : 'Desligado' }}</p></div>
        <Switch v-if="canEdit" v-model="active" :disabled="saving" :aria-label="`Enviar ${name}`" />
      </div>
      <p v-if="note" class="message-note"><Info :size="16" aria-hidden="true" /> {{ note }}</p>
      <MessageTemplateSelect v-if="canEdit" v-model="selectedId" label="Modelo de mensagem" placeholder="Escolha o modelo" :options="options" :error="fieldError" :disabled="saving" @update:model-value="fieldError = ''" />
      <section v-if="template" class="message-preview">
        <header><span>{{ canEdit ? 'Prévia da mensagem' : template.name }}</span><RouterLink v-if="canEdit" :to="{ name: 'marketing-modelos' }"><Pencil :size="14" aria-hidden="true" /> Editar modelos</RouterLink></header>
        <h4 v-if="template.title">{{ template.title }}</h4>
        <p>{{ template.content }}</p>
        <small v-if="template.footer">{{ template.footer }}</small>
        <div v-if="buttons.length" class="preview-buttons"><span v-for="button in buttons" :key="button.displayText">{{ button.displayText }}</span></div>
      </section>
    </div>
  </StepDrawer>
</template>

<style scoped>
.message-drawer { display: flex; flex-direction: column; gap: 1rem; }
.send-card { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 1rem; border: 1px solid var(--ds-slate-200); border-radius: 0.75rem; }
.send-card h3 { margin: 0; font-size: 0.875rem; font-weight: 600; color: var(--ds-slate-900); }
.send-card p { margin: 0.125rem 0 0; font-size: 0.75rem; color: var(--ds-slate-500); }
.message-note { display: flex; align-items: flex-start; gap: 0.5rem; margin: 0; font-size: 0.8125rem; line-height: 1.5; color: var(--ds-slate-600); }
.message-note svg { flex-shrink: 0; margin-top: 2px; color: var(--ds-slate-400); }
/* Mesma prévia dos cartões de Modelos de Mensagem. */
.message-preview { display: flex; flex-direction: column; gap: 0.5rem; padding: 1rem; border: 1px solid var(--ds-slate-200); border-radius: 0.6rem; background: var(--ds-slate-50); }
.message-preview header { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; font-size: 0.75rem; font-weight: 600; color: var(--ds-slate-500); }
.message-preview header a { display: inline-flex; align-items: center; gap: 0.35rem; color: var(--azul-principal); }
.message-preview h4 { margin: 0; font-size: 0.875rem; font-weight: 700; color: var(--ds-slate-800); }
.message-preview p { margin: 0; font-size: 0.875rem; line-height: 1.5; white-space: pre-line; overflow-wrap: anywhere; color: var(--ds-slate-700); }
.message-preview small { font-size: 0.75rem; color: var(--ds-slate-500); }
.preview-buttons { display: flex; flex-direction: column; gap: 0.35rem; }
.preview-buttons span { padding: 0.5rem; border: 1px solid var(--ds-slate-200); border-radius: 0.5rem; background: var(--branco); font-size: 0.8125rem; font-weight: 500; text-align: center; color: var(--azul-principal); }
</style>

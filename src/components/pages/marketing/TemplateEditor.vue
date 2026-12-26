<script setup>
// Editor de modelo: o texto de um lado e, do outro, a mensagem como chega no WhatsApp. Docs: docs/modelos-whatsapp.md
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useToast } from '@/lib/toast'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppChoice from '@/components/global/AppChoice.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import FormInput from '@/components/global/FormInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import Switch from '@/components/global/Switch.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import MarketingPage from '@/features/marketing/components/MarketingPage.vue'
import PhoneChat from '@/features/marketing/components/PhoneChat.vue'
import { useAuthStore } from '@/stores/auth'
import { useClinicStore } from '@/stores/clinic'
import { useCrmTemplatesStore } from '@/stores/crmTemplates'
import { getAppointmentConfirmationAccess } from '@/api/crm'
import { fieldName, sampleMessage } from '@/features/marketing/messagePreview'

const props = defineProps({
  templateId: { type: String, default: null },
})

const emit = defineEmits(['close', 'save'])

const templatesStore = useCrmTemplatesStore()
const clinicStore = useClinicStore()
const authStore = useAuthStore()
const toast = useToast()

const templateName = ref('')
const templateTitle = ref('')
const templateContent = ref('')
const templateFooter = ref('')
const templateTags = ref('')
const interactiveEnabled = ref(false)
const interactiveButtonType = ref('reply')
const interactiveButtons = ref([
  { displayText: '', id: '', url: '', phoneNumber: '', action: 'none' },
])
const isMissing = ref(false) // tentou salvar sem nome ou sem mensagem
const isLoading = ref(false)
const showAllVariables = ref(false)
const messageTextarea = ref(null)

const isEditMode = computed(() => Boolean(props.templateId))
const availableVariables = computed(() => templatesStore.availableVariables)
const visibleVariables = computed(() => (showAllVariables.value ? availableVariables.value : availableVariables.value.slice(0, 6)))
const messageLength = computed(() => templateContent.value.length)
const activeClinic = computed(() => clinicStore.currentClinic || authStore.user?.clinic || {})
const confirmationActionEnabled = ref(false)
let confirmationAccessGeneration = 0
watch(() => activeClinic.value?._id || activeClinic.value?.id || (typeof activeClinic.value === 'string' ? activeClinic.value : null), async (clinic) => {
  const generation = ++confirmationAccessGeneration
  confirmationActionEnabled.value = false
  if (!clinic) return
  try {
    const { data } = await getAppointmentConfirmationAccess()
    if (generation === confirmationAccessGeneration) confirmationActionEnabled.value = data?.enabled === true
  } catch {
    // Optional pilot capability fails closed; existing template editing remains available.
    if (generation === confirmationAccessGeneration) confirmationActionEnabled.value = false
  }
}, { immediate: true })

const visibleInteractiveButtons = computed(() =>
  interactiveButtons.value
    .map((button, index) => ({
      type: interactiveButtonType.value,
      displayText: button.displayText?.trim(),
      id: button.id?.trim() || `btn_${index + 1}`,
      url: button.url?.trim(),
      phoneNumber: button.phoneNumber?.trim(),
      action: interactiveButtonType.value === 'reply' ? button.action || 'none' : 'none',
    }))
    .filter((button) => {
      if (!button.displayText) return false
      if (button.type === 'url') return Boolean(button.url)
      if (button.type === 'call') return Boolean(button.phoneNumber)
      return true
    }),
)

// A prévia segue o que a pessoa escreve, com dados de exemplo no lugar dos campos.
const clinic = computed(() => ({ name: activeClinic.value?.name || 'Sua clínica', logoUrl: activeClinic.value?.logoUrl }))
const bubble = computed(() => (templateContent.value
  ? { key: 'preview', ...sampleMessage({ title: templateTitle.value, content: templateContent.value, footer: templateFooter.value, interactive: { enabled: interactiveEnabled.value, buttons: visibleInteractiveButtons.value } }, clinic.value.name) }
  : { key: 'preview', content: '_Sua mensagem aparece aqui enquanto você escreve._' }))

onMounted(async () => {
  if (isEditMode.value) {
    isLoading.value = true
    const { success, data } = await templatesStore.getTemplateById(props.templateId)

    if (success && data) {
      templateName.value = data.name
      templateTitle.value = data.title || ''
      templateContent.value = data.content
      templateFooter.value = data.footer || ''
      templateTags.value = Array.isArray(data.tags) ? data.tags.join(', ') : ''
      interactiveEnabled.value = Boolean(data.interactive?.enabled)
      interactiveButtonType.value = data.interactive?.buttons?.[0]?.type || 'reply'
      interactiveButtons.value = Array.isArray(data.interactive?.buttons) && data.interactive.buttons.length
        ? data.interactive.buttons.slice(0, 3).map((button) => ({
            displayText: button.displayText || button.text || '',
            id: button.id || '',
            url: button.url || '',
            phoneNumber: button.phoneNumber || '',
            action: button.action || 'none',
          }))
        : [{ displayText: '', id: '', url: '', phoneNumber: '', action: 'none' }]
    } else {
      toast.error('Não foi possível carregar o modelo para edição.')
      emit('close')
    }

    isLoading.value = false
  }

  if (templatesStore.availableVariables.length <= 6) {
    templatesStore.fetchVariables()
  }
})

async function replaceTextareaSelection(replacement, selectionOffset = replacement.length) {
  const textarea = messageTextarea.value?.el
  const start = textarea?.selectionStart ?? templateContent.value.length
  const end = textarea?.selectionEnd ?? start

  templateContent.value = `${templateContent.value.slice(0, start)}${replacement}${templateContent.value.slice(end)}`

  await nextTick()
  textarea?.focus()
  const cursorPosition = start + selectionOffset
  textarea?.setSelectionRange(cursorPosition, cursorPosition)
}

function insertVariable(variable) {
  replaceTextareaSelection(variable)
}

async function applyFormatting(marker) {
  const textarea = messageTextarea.value?.el
  const start = textarea?.selectionStart ?? templateContent.value.length
  const end = textarea?.selectionEnd ?? start
  const selectedText = templateContent.value.slice(start, end) || 'texto'
  const replacement = `${marker}${selectedText}${marker}`

  templateContent.value = `${templateContent.value.slice(0, start)}${replacement}${templateContent.value.slice(end)}`

  await nextTick()
  textarea?.focus()
  textarea?.setSelectionRange(start + marker.length, start + marker.length + selectedText.length)
}

function addInteractiveButton() {
  if (interactiveButtons.value.length >= 3) return
  interactiveButtons.value.push({ displayText: '', id: '', url: '', phoneNumber: '', action: 'none' })
}

function setButtonAction(button, action) {
  if (action === 'confirm_appointment' && !confirmationActionEnabled.value) return
  button.action = action
  if (action === 'confirm_appointment' && !button.displayText.trim()) {
    button.displayText = 'Confirmar consulta'
  }
}

const buttonTypes = [{ value: 'reply', label: 'Resposta' }, { value: 'url', label: 'Link' }, { value: 'call', label: 'Telefone' }]
const marks = [['*', 'Negrito', 'B'], ['_', 'Itálico', 'I'], ['~', 'Riscado', 'S']]
const buttonActionOptions = [
  { value: 'none', label: 'Enviar resposta' },
  { value: 'confirm_appointment', label: 'Confirmar consulta' },
]

function removeInteractiveButton(index) {
  interactiveButtons.value.splice(index, 1)
  if (!interactiveButtons.value.length) {
    interactiveButtons.value.push({ displayText: '', id: '', url: '', phoneNumber: '', action: 'none' })
  }
}

async function handleSave() {
  isMissing.value = !templateName.value.trim() || !templateContent.value.trim()
  if (isMissing.value) {
    toast.error('Escreva o nome e a mensagem do modelo.')
    return
  }

  const payload = {
    name: templateName.value.trim(),
    title: templateTitle.value.trim(),
    content: templateContent.value,
    footer: templateFooter.value.trim(),
    tags: templateTags.value
      ? templateTags.value
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean)
      : [],
    interactive: {
      enabled: interactiveEnabled.value && visibleInteractiveButtons.value.length > 0,
      type: 'buttons',
      buttons: visibleInteractiveButtons.value.map((button) => ({
        type: button.type,
        displayText: button.displayText,
        id: button.id,
        url: button.url,
        phoneNumber: button.phoneNumber,
        action: button.action,
      })),
      buttonText: '',
      listSections: [],
    },
  }

  const result = isEditMode.value
    ? await templatesStore.updateTemplate(props.templateId, payload)
    : await templatesStore.createTemplate(payload)

  if (result.success) emit('save')
}
</script>

<template>
  <MarketingPage class="template-editor" :title="isEditMode ? 'Editar modelo' : 'Novo modelo'" subtitle="Escreva uma vez e use sempre.">
    <template #actions>
      <AppButton size="sm" variant="outline" @click="emit('close')">Cancelar</AppButton>
      <AppButton size="sm" variant="primary" :loading="templatesStore.isLoading && !isLoading" :disabled="isLoading" @click="handleSave"><span>Salvar<span class="rest"> modelo</span></span></AppButton>
    </template>

    <div class="columns">
      <PatientPanel class="writing" title="Texto" :aria-busy="isLoading">
        <div v-if="isLoading" class="form" aria-label="Carregando modelo"><AppSkeleton v-for="n in 4" :key="n" :height="n === 3 ? '180px' : '40px'" border-radius="8px" /></div>
        <div v-else class="form">
          <div class="fields">
            <FormInput v-model="templateName" label="Nome do modelo" required placeholder="Ex: Confirmação de consulta" autocomplete="off" :error="isMissing && !templateName.trim() ? 'Escreva um nome.' : ''" />
            <FormInput v-model="templateTags" label="Etiquetas" placeholder="Consulta, lembrete" autocomplete="off" />
          </div>

          <div class="message">
            <div class="message-head">
              <span class="label">Mensagem <b aria-hidden="true">*</b></span>
              <div class="marks" role="group" aria-label="Formatação da mensagem"><button v-for="[mark, name, letter] in marks" :key="mark" type="button" :title="name" :aria-label="name" :class="`is-${letter}`" @click="applyFormatting(mark)">{{ letter }}</button></div>
            </div>
            <AppTextarea ref="messageTextarea" v-model="templateContent" :rows="7" :max-rows="14" aria-label="Mensagem" placeholder="Olá {primeiro_nome}, sua consulta está confirmada para {data_consulta} às {hora_consulta}." :error="isMissing && !templateContent.trim() ? 'Escreva a mensagem.' : ''" />
            <small class="quiet">{{ messageLength }} {{ messageLength === 1 ? 'caractere' : 'caracteres' }}</small>
          </div>

          <div>
            <p class="label">Preenchidos sozinhos</p>
            <div class="variables">
              <button v-for="{ variable, description } in visibleVariables" :key="variable" type="button" class="variable" :title="description" @click="insertVariable(variable)">{{ fieldName(variable) }}</button>
              <button v-if="availableVariables.length > 6" type="button" class="variable more" :aria-expanded="showAllVariables" @click="showAllVariables = !showAllVariables">{{ showAllVariables ? 'Ver menos' : `Mais ${availableVariables.length - 6}` }}</button>
            </div>
          </div>

          <div class="fields">
            <FormInput v-model="templateTitle" label="Título" placeholder="Ex: Sua consulta está confirmada" :input-attrs="{ maxlength: 60 }" />
            <FormInput v-model="templateFooter" label="Rodapé" placeholder="Ex: Equipe {clinica}" :input-attrs="{ maxlength: 60 }" />
          </div>

          <section class="extras">
            <div class="extras-head"><div><p class="label">Botões na mensagem</p><small class="quiet">Até três respostas rápidas.</small></div><Switch v-model="interactiveEnabled" aria-label="Ativar botões na mensagem" /></div>
            <template v-if="interactiveEnabled">
              <AppChoice v-model="interactiveButtonType" class="button-type-control" label="O que o botão faz" :options="buttonTypes" />
              <div v-for="(button, index) in interactiveButtons" :key="index" class="button-row">
                <FormInput v-model="button.displayText" label="Texto do botão" placeholder="Ex: Confirmar" :input-attrs="{ maxlength: 20, 'aria-label': `Texto do botão ${index + 1}` }" />
                <template v-if="interactiveButtonType === 'reply'">
                  <StyledSelect v-if="confirmationActionEnabled" :model-value="button.action || 'none'" label="Ao clicar" :options="buttonActionOptions" @update:model-value="setButtonAction(button, $event)" />
                  <FormInput v-if="button.action !== 'confirm_appointment'" v-model="button.id" label="Código (opcional)" placeholder="Ex: confirmar" :input-attrs="{ maxlength: 256, 'aria-label': `ID interno do botão ${index + 1}` }" />
                  <p v-else class="quiet">Confirma o atendimento vinculado à mensagem e atualiza a agenda.</p>
                </template>
                <FormInput v-else-if="interactiveButtonType === 'url'" v-model="button.url" label="Endereço do link" placeholder="Ex: {link_anamnese}" :input-attrs="{ maxlength: 256, 'aria-label': `URL do botão ${index + 1}` }" />
                <FormInput v-else v-model="button.phoneNumber" label="Telefone" placeholder="Ex: 5511999999999" :input-attrs="{ maxlength: 20, 'aria-label': `Telefone do botão ${index + 1}` }" />
                <AppButton class="remove" variant="outline" :disabled="interactiveButtons.length === 1" title="Remover botão" aria-label="Remover botão" @click="removeInteractiveButton(index)"><AnimatedIcon name="trash" :size="16" /></AppButton>
              </div>
              <p v-if="interactiveButtonType === 'reply' && interactiveButtons.some(button => button.action === 'confirm_appointment')" class="quiet">Use este modelo em lembretes ou workflows vinculados a uma consulta. Envios de teste não alteram atendimentos.</p>
              <AppButton size="sm" variant="outline" class="add" :disabled="interactiveButtons.length >= 3" @click="addInteractiveButton"><AnimatedIcon name="add" :size="16" />Adicionar botão</AppButton>
            </template>
          </section>
        </div>
      </PatientPanel>

      <PatientPanel class="preview" title="No WhatsApp" hint="Com dados de exemplo" flush><PhoneChat :clinic="clinic" :bubbles="isLoading ? [] : [bubble]" /></PatientPanel>
    </div>
  </MarketingPage>
</template>

<style scoped>
.columns { display: grid; flex: 1 1 0; grid-template-columns: minmax(0, 1.35fr) minmax(320px, 1fr); gap: var(--ds-space-4); min-height: 460px; }
.columns > * { min-height: 0; }
/* O texto rola dentro do bloco: a prévia fica sempre à vista. */
.writing :deep(> .card) { overflow-y: auto; overscroll-behavior: contain; }
.form, .extras { display: grid; gap: var(--ds-space-5); }
p { margin: 0; }
.label { font-size: var(--ds-font-base); font-weight: 500; }
.label b { font-weight: inherit; color: var(--ds-red-500); }
.quiet { font-size: var(--ds-font-sm); line-height: 1.45; color: var(--ds-text-muted); }
.message { display: grid; gap: var(--ds-space-2); }
.message .quiet { justify-self: end; font-variant-numeric: tabular-nums; }
.message-head, .extras-head { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); }
.marks { display: flex; gap: 2px; }
.marks button { width: 32px; height: 32px; padding: 0; border: 0; border-radius: var(--ds-radius-sm); background: none; font: inherit; font-size: var(--ds-font-base); color: var(--ds-text-secondary); cursor: pointer; }
.marks button:hover { background: var(--ds-surface-subtle); color: var(--ds-text); }
.marks .is-B { font-weight: 700; }
.marks .is-I { font-style: italic; }
.marks .is-S { text-decoration: line-through; }
.variables { display: flex; flex-wrap: wrap; gap: var(--ds-space-2); margin-top: var(--ds-space-2); }
.variable { height: 32px; padding: 0 var(--ds-space-3); border: 0; border-radius: 99px; background: var(--ds-surface-brand); font: inherit; font-size: var(--ds-font-sm); font-weight: 500; color: var(--azul-principal); cursor: pointer; }
.variable:hover { background: color-mix(in srgb, var(--azul-principal) 14%, var(--ds-surface)); }
.variable.more { background: none; color: var(--ds-text-muted); }
.variable.more:hover { color: var(--ds-text); }
:is(.marks button, .variable):focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
.extras { padding-top: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
.button-row { display: flex; align-items: flex-end; gap: var(--ds-space-3); }
.button-row > :not(.remove) { flex: 1 1 0; min-width: 0; }
.button-row .quiet { align-self: center; }
.remove { flex: none; width: var(--ds-control-height); padding: 0; }
.add { justify-self: start; }
@container (max-width: 760px) {
  .columns { flex: none; grid-template-columns: minmax(0, 1fr); }
  .writing :deep(> .card) { overflow: visible; }
  .preview { min-height: 320px; }
}
@media (max-width: 768px) {
  .rest { display: none; }
  .marks button, .variable { min-width: 40px; height: 40px; }
  .button-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; }
  .button-row > :not(.remove) { grid-column: 1; }
  .remove { grid-row: 1; grid-column: 2; }
}
</style>

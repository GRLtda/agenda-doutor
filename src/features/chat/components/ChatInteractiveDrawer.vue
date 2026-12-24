<script setup>
// Enviar botões ou lista (StepDrawer de uma etapa). O que cada botão faz quando o paciente toca é decidido aqui
// e guardado no servidor; o WhatsApp só devolve qual opção foi escolhida. Contrato: api-clinic/docs/chat/BOTOES.md
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useToast } from 'vue-toastification'
import { ImagePlus, Plus, Send, Trash2 } from 'lucide-vue-next'
import StepDrawer from '@/components/global/StepDrawer.vue'
import FormInput from '@/components/global/FormInput.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import AppButton from '@/components/global/AppButton.vue'
import { getConversationAppointments } from '@/api/chat'
import ChatMessage from './ChatMessage.vue'
import { useChatStore } from '@/stores/chat'
import { CHAT_TIME_ZONE, chatErrorMessage, contactName, kindFromFile, validateAttachment } from '../chatFormat'
import { INTERACTIVE_PRESETS, interactiveError, needsAppointment, buildInteractivePayload } from '../chatInteractive'

const props = defineProps({ conversation: { type: Object, required: true } })
const emit = defineEmits(['close'])
const chat = useChatStore()
const toast = useToast()

const form = ref(INTERACTIVE_PRESETS[0].build())
const presetId = ref(INTERACTIVE_PRESETS[0].id)
const appointments = ref([])
const patientLinked = ref(true)
const sending = ref(false)
const error = ref('')

onMounted(async () => {
  try {
    const { data } = await getConversationAppointments(props.conversation.id)
    appointments.value = data.data || []
    patientLinked.value = data.patientLinked !== false
  } catch { /* sem consultas: os botões de consulta ficam desabilitados */ }
})

const appointmentOptions = computed(() => appointments.value.map(a => ({
  value: a.id,
  label: new Date(a.startTime).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: CHAT_TIME_ZONE }),
})))
const kindOptions = [{ value: 'buttons', label: 'Botões (até 3)' }, { value: 'list', label: 'Lista (até 10)' }]
const optionKinds = [{ value: 'reply', label: 'Resposta' }, { value: 'url', label: 'Abrir link' }, { value: 'call', label: 'Ligar' }]
const actions = [
  { value: 'none', label: 'Só registrar a resposta' },
  { value: 'info', label: 'Responder com um texto' },
  { value: 'handoff', label: 'Chamar a recepção' },
  { value: 'confirm_appointment', label: 'Confirmar consulta' },
  { value: 'cancel_appointment', label: 'Cancelar consulta (pede confirmação)' },
  { value: 'reschedule_request', label: 'Pedir para remarcar' },
]
const isList = computed(() => form.value.kind === 'list')
const maxOptions = computed(() => (isList.value ? 10 : 3))

function choosePreset(id) {
  const preset = INTERACTIVE_PRESETS.find(p => p.id === id)
  if (!preset) return
  presetId.value = id
  form.value = preset.build({ appointmentId: appointments.value[0]?.id || '' })
  error.value = ''
}
function addOption() {
  if (form.value.options.length < maxOptions.value) form.value.options.push({ label: '', description: '', kind: 'reply', url: '', phone: '', action: { type: 'none', text: '', appointmentId: appointments.value[0]?.id || '' } })
}
function removeOption(index) { form.value.options.splice(index, 1) }
function setKind(kind) {
  form.value.kind = kind
  if (kind === 'buttons') form.value.options = form.value.options.slice(0, 3)
}
function setOptionKind(option, kind) {
  option.kind = kind
  if (kind !== 'reply') option.action.type = 'none'
}

// --- Imagem (opcional): vai como uma mensagem logo antes, porque o WhatsApp da clínica não junta imagem e botões ---
const image = ref(null)
const imageError = ref('')
const imageInput = ref(null)
function dropImage() {
  if (image.value) URL.revokeObjectURL(image.value.url)
  image.value = null
}
function onImage(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  imageError.value = validateAttachment(file) || (kindFromFile(file) === 'image' ? '' : 'Escolha uma foto (JPG ou PNG).')
  if (imageError.value) return
  dropImage()
  image.value = { file, url: URL.createObjectURL(file) }
}
onBeforeUnmount(dropImage)

// --- Prévia: o mesmo balão da conversa ---
const now = new Date().toISOString()
const previewBase = { direction: 'outbound', source: 'crm', status: 'sent', sentAt: now, _local: true, reactions: [] }
const previewMessage = computed(() => ({
  ...previewBase, id: 'previa', type: 'interactive', text: form.value.body || 'Escreva a mensagem',
  interactive: { kind: form.value.kind, title: form.value.title || 'Título', footer: form.value.footer, buttonText: form.value.buttonText, options: form.value.options.map(o => ({ ...o, label: o.label || 'Texto do botão' })) },
}))
const previewImage = computed(() => image.value && ({ ...previewBase, id: 'previa-imagem', type: 'image', text: '', _preview: image.value.url, media: { status: 'stored' } }))

async function finish() {
  error.value = interactiveError(form.value, { patientLinked: patientLinked.value, appointments: appointments.value })
  if (error.value) return
  sending.value = true
  const id = props.conversation.id
  const payload = buildInteractivePayload(form.value)
  chat.sendInteractiveWithImage(id, payload, image.value?.file || null).then(result => {
    if (!result.ok) toast.error(chatErrorMessage(result.error, 'Os botões não foram enviados.'))
  })
  sending.value = false
  emit('close')
}
</script>

<template>
  <StepDrawer
    size="md"
    title="Mensagem com botões"
    :subtitle="`${contactName(conversation.contact)} responde só tocando em uma opção.`"
    finish-label="Enviar"
    :finish-icon="Send"
    :loading="sending"
    :error="error"
    error-title="Confira a mensagem."
    @finish="finish"
    @close="emit('close')"
  >
    <div class="ix">
      <section class="ix__preview" aria-label="Prévia da mensagem">
        <span class="ix__preview-label">Prévia</span>
        <ChatMessage v-if="previewImage" :message="previewImage" :can-reply="false" />
        <ChatMessage :message="previewMessage" :first="!previewImage" :can-reply="false" />
      </section>

      <div class="ix__presets" role="radiogroup" aria-label="Modelos prontos">
        <button
          v-for="p in INTERACTIVE_PRESETS"
          :key="p.id"
          type="button"
          role="radio"
          class="ix__preset"
          :class="{ 'is-selected': presetId === p.id }"
          :aria-checked="presetId === p.id"
          :disabled="needsAppointment(p) && !appointments.length"
          :title="needsAppointment(p) && !appointments.length ? 'O paciente vinculado precisa ter uma consulta futura.' : ''"
          @click="choosePreset(p.id)"
        >{{ p.label }}</button>
      </div>

      <StyledSelect :model-value="form.kind" label="Formato" :options="kindOptions" @update:model-value="setKind" />
      <div class="ix__image">
        <span class="ix__label">Imagem (opcional)</span>
        <div v-if="image" class="ix__image-row">
          <img :src="image.url" alt="Imagem escolhida" />
          <AppButton variant="outline" size="sm" @click="imageInput.click()">Trocar</AppButton>
          <AppButton variant="ghost" size="sm" :icon="Trash2" @click="dropImage">Remover</AppButton>
        </div>
        <button v-else type="button" class="ix__image-add" @click="imageInput.click()"><ImagePlus :size="18" aria-hidden="true" /> Escolher imagem</button>
        <p v-if="imageError" class="ix__error" role="alert">{{ imageError }}</p>
        <p v-else-if="image" class="ix__hint">A imagem chega primeiro e os botões logo abaixo dela.</p>
        <input ref="imageInput" type="file" accept="image/jpeg,image/png" class="sr-only" tabindex="-1" aria-hidden="true" @change="onImage" />
      </div>
      <FormInput v-model="form.title" label="Título (até 60)" placeholder="Ex.: Nossa clínica" />
      <AppTextarea v-model="form.body" label="Mensagem" :rows="3" :maxlength="1024" placeholder="Explique o que a pessoa deve escolher" />
      <FormInput v-model="form.footer" label="Rodapé (opcional)" />
      <FormInput v-if="isList" v-model="form.buttonText" label="Texto que abre a lista (até 20)" />

      <fieldset v-for="(option, i) in form.options" :key="i" class="ix__option">
        <legend>{{ isList ? 'Opção' : 'Botão' }} {{ i + 1 }}</legend>
        <FormInput v-model="option.label" :label="`Texto (até ${isList ? 24 : 20})`" />
        <FormInput v-if="isList" v-model="option.description" label="Descrição (opcional, até 72)" />
        <StyledSelect v-if="!isList" :model-value="option.kind" label="Tipo" :options="optionKinds" @update:model-value="setOptionKind(option, $event)" />
        <FormInput v-if="option.kind === 'url'" v-model="option.url" label="Link (https://)" />
        <FormInput v-if="option.kind === 'call'" v-model="option.phone" label="Telefone" />
        <template v-if="option.kind === 'reply'">
          <StyledSelect v-model="option.action.type" label="Quando o paciente tocar" :options="actions" />
          <AppTextarea v-if="option.action.type === 'info'" v-model="option.action.text" label="Texto enviado em resposta" :rows="2" :maxlength="1024" />
          <StyledSelect
            v-if="['confirm_appointment', 'cancel_appointment', 'reschedule_request'].includes(option.action.type)"
            v-model="option.action.appointmentId"
            label="Consulta"
            :options="appointmentOptions"
            :placeholder="patientLinked ? 'Sem consulta futura' : 'Vincule um paciente à conversa'"
          />
        </template>
        <AppButton v-if="form.options.length > 1" variant="ghost" size="sm" :icon="Trash2" @click="removeOption(i)">Remover</AppButton>
      </fieldset>
      <AppButton v-if="form.options.length < maxOptions" variant="outline" :icon="Plus" @click="addOption">Adicionar {{ isList ? 'opção' : 'botão' }}</AppButton>
    </div>
  </StepDrawer>
</template>

<style scoped>
.ix { display: flex; flex-direction: column; gap: var(--ds-space-4); min-width: 0; }
.ix__preview { position: relative; display: flex; flex-direction: column; padding: var(--ds-space-8) var(--ds-space-4) var(--ds-space-4); border-radius: var(--ds-radius-md); background: var(--ds-chat-bg); }
.ix__preview :deep(.chat-msg__wrap) { max-width: 88%; }
.ix__preview :deep(.chat-msg) { pointer-events: none; }
.ix__preview :deep(.chat-msg__visual) { height: 130px; aspect-ratio: auto !important; }
.ix__preview-label { position: absolute; top: var(--ds-space-2); left: var(--ds-space-3); font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-muted); }
.ix__image { display: flex; flex-direction: column; gap: var(--ds-space-2); }
.ix__label { font-size: var(--ds-font-sm); font-weight: 500; color: var(--ds-text-secondary); }
.ix__image-row { display: flex; align-items: center; gap: var(--ds-space-2); }
.ix__image-row img { width: 64px; height: 64px; object-fit: cover; border-radius: var(--ds-radius-sm); }
.ix__image-add { display: flex; align-items: center; justify-content: center; gap: var(--ds-space-2); min-height: 48px; border: 1px dashed var(--ds-border-control-hover); border-radius: var(--ds-radius-control); background: var(--ds-surface); color: var(--azul-principal); font: inherit; font-size: var(--ds-font-sm); font-weight: 600; cursor: pointer; }
.ix__image-add:hover { border-color: var(--azul-principal); background: var(--ds-brand-50); }
.ix__image-add:focus-visible { outline: none; box-shadow: var(--ds-ring); }
.ix__hint { margin: 0; font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.ix__error { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-danger); }
.ix__presets { display: flex; flex-wrap: wrap; gap: var(--ds-space-2); }
.ix__preset { padding: 6px var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: 999px; background: var(--ds-surface); font: inherit; font-size: var(--ds-font-sm); color: var(--ds-text); cursor: pointer; }
.ix__preset:focus-visible { outline: none; box-shadow: var(--ds-ring); }
.ix__preset.is-selected { border-color: var(--ds-border-focus); background: var(--ds-surface-brand); }
.ix__preset:disabled { opacity: 0.5; cursor: not-allowed; }
.ix__option { display: flex; flex-direction: column; gap: var(--ds-space-3); min-width: 0; margin: 0; padding: var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); }
.ix__option legend { padding: 0 var(--ds-space-2); font-size: var(--ds-font-xs); font-weight: 700; color: var(--ds-text-muted); }
</style>

<script setup>
// Enviar botões ou lista (StepDrawer de uma etapa). O que cada botão faz quando o paciente toca é decidido aqui
// e guardado no servidor; o WhatsApp só devolve qual opção foi escolhida. Contrato: api-clinic/docs/chat/BOTOES.md
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useToast } from '@/lib/toast'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import ChipChoice from '@/components/global/ChipChoice.vue'
import RowTool from '@/components/global/RowTool.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import FormInput from '@/components/global/FormInput.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import AppButton from '@/components/global/AppButton.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'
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
const presets = computed(() => INTERACTIVE_PRESETS.map(preset => {
  const isBlocked = needsAppointment(preset) && !appointments.value.length
  return { value: preset.id, label: preset.label, disabled: isBlocked, title: isBlocked ? 'O paciente vinculado precisa ter uma consulta futura.' : undefined }
}))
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
    :finish-icon="stepIcon('send')"
    :loading="sending"
    :error="error"
    error-title="Confira a mensagem."
    @finish="finish"
    @close="emit('close')"
  >
    <PatientPanel title="Como vai chegar" flush>
      <div class="preview" aria-label="Prévia da mensagem">
        <ChatMessage v-if="previewImage" :message="previewImage" :can-reply="false" />
        <ChatMessage :message="previewMessage" :first="!previewImage" :can-reply="false" />
      </div>
    </PatientPanel>

    <PatientPanel title="Começar de um modelo"><ChipChoice :model-value="presetId" :options="presets" label="Modelos prontos" @update:model-value="choosePreset" /></PatientPanel>

    <PatientPanel title="Mensagem">
      <div class="fields">
        <ChipChoice class="wide" :model-value="form.kind" :options="kindOptions" label="Formato" @update:model-value="setKind" />
        <FormInput v-model="form.title" class="wide" label="Título (até 60)" placeholder="Ex.: Nossa clínica" />
        <AppTextarea v-model="form.body" class="wide" label="Texto" :rows="3" :maxlength="1024" placeholder="Explique o que a pessoa deve escolher" />
        <FormInput v-model="form.footer" :class="{ wide: !isList }" label="Rodapé (opcional)" />
        <FormInput v-if="isList" v-model="form.buttonText" label="Abre a lista (até 20)" />
        <div class="wide photo">
          <img v-if="image" :src="image.url" alt="Imagem escolhida" />
          <AppButton size="sm" variant="outline" @click="imageInput.click()"><AnimatedIcon name="addPhoto" :size="16" />{{ image ? 'Trocar imagem' : 'Pôr uma imagem' }}</AppButton>
          <RowTool v-if="image" icon="trash" label="Remover imagem" @click="dropImage" />
          <p v-if="imageError" class="error" role="alert">{{ imageError }}</p>
          <p v-else-if="image">A imagem chega primeiro e os botões logo abaixo dela.</p>
          <input ref="imageInput" type="file" accept="image/jpeg,image/png" class="sr-only" tabindex="-1" aria-hidden="true" @change="onImage" />
        </div>
      </div>
    </PatientPanel>

    <PatientPanel v-for="(option, i) in form.options" :key="i" :title="`${isList ? 'Opção' : 'Botão'} ${i + 1}`">
      <template v-if="form.options.length > 1" #actions><RowTool icon="trash" :label="`Remover ${isList ? 'opção' : 'botão'} ${i + 1}`" @click="removeOption(i)" /></template>
      <div class="fields">
        <FormInput v-model="option.label" :label="`Texto (até ${isList ? 24 : 20})`" />
        <FormInput v-if="isList" v-model="option.description" label="Descrição (até 72)" />
        <StyledSelect v-if="!isList" :model-value="option.kind" label="Tipo" :options="optionKinds" @update:model-value="setOptionKind(option, $event)" />
        <FormInput v-if="option.kind === 'url'" v-model="option.url" class="wide" label="Link (https://)" />
        <FormInput v-if="option.kind === 'call'" v-model="option.phone" class="wide" label="Telefone" />
        <template v-if="option.kind === 'reply'">
          <StyledSelect v-model="option.action.type" class="wide" label="Quando o paciente tocar" :options="actions" />
          <AppTextarea v-if="option.action.type === 'info'" v-model="option.action.text" class="wide" label="Texto enviado em resposta" :rows="2" :maxlength="1024" />
          <StyledSelect
            v-if="['confirm_appointment', 'cancel_appointment', 'reschedule_request'].includes(option.action.type)"
            v-model="option.action.appointmentId"
            class="wide"
            label="Consulta"
            :options="appointmentOptions"
            :placeholder="patientLinked ? 'Sem consulta futura' : 'Vincule um paciente à conversa'"
          />
        </template>
      </div>
    </PatientPanel>
    <AppButton v-if="form.options.length < maxOptions" variant="outline" @click="addOption"><AnimatedIcon name="add" :size="16" />Adicionar {{ isList ? 'opção' : 'botão' }}</AppButton>
  </StepDrawer>
</template>

<style scoped>
.preview { display: flex; flex-direction: column; padding: var(--ds-space-4); background: var(--ds-chat-bg); }
.preview :deep(.chat-msg__wrap) { max-width: 88%; }
.preview :deep(.chat-msg) { pointer-events: none; }
.preview :deep(.chat-msg__visual) { height: 130px; aspect-ratio: auto !important; }
.photo { display: flex; flex-wrap: wrap; align-items: center; gap: var(--ds-space-2); }
.photo img { width: 40px; height: 40px; border-radius: var(--ds-radius-sm); object-fit: cover; }
.photo p { flex-basis: 100%; margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.photo .error { color: var(--ds-text-danger); }
</style>

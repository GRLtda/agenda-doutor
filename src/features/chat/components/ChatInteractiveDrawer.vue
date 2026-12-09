<script setup>
// Enviar botões ou lista (StepDrawer de uma etapa). O que cada botão faz quando o paciente toca é decidido aqui
// e guardado no servidor; o WhatsApp só devolve qual opção foi escolhida. Contrato: api-clinic/docs/chat/BOTOES.md
import { computed, onMounted, ref } from 'vue'
import { useToast } from 'vue-toastification'
import { Plus, Send, Trash2 } from 'lucide-vue-next'
import StepDrawer from '@/components/global/StepDrawer.vue'
import FormInput from '@/components/global/FormInput.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import AppButton from '@/components/global/AppButton.vue'
import { getConversationAppointments } from '@/api/chat'
import { useChatStore } from '@/stores/chat'
import { chatErrorMessage, contactName } from '../chatFormat'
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
  label: new Date(a.startTime).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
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

async function finish() {
  error.value = interactiveError(form.value, { patientLinked: patientLinked.value, appointments: appointments.value })
  if (error.value) return
  sending.value = true
  chat.sendInteractive(props.conversation.id, buildInteractivePayload(form.value)).then(result => {
    if (!result.ok) toast.error(chatErrorMessage(result.error, 'Os botões não foram enviados.'))
  })
  sending.value = false
  emit('close')
}
</script>

<template>
  <StepDrawer
    size="md"
    title="Botões e listas"
    :subtitle="`Mensagem com opções para ${contactName(conversation.contact)}.`"
    finish-label="Enviar"
    :finish-icon="Send"
    :loading="sending"
    :error="error"
    error-title="Confira a mensagem."
    @finish="finish"
    @close="emit('close')"
  >
    <div class="ix">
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
.ix__presets { display: flex; flex-wrap: wrap; gap: var(--ds-space-2); }
.ix__preset { padding: 6px var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: 999px; background: var(--ds-surface); font: inherit; font-size: var(--ds-font-sm); color: var(--ds-text); cursor: pointer; }
.ix__preset:focus-visible { outline: none; box-shadow: var(--ds-ring); }
.ix__preset.is-selected { border-color: var(--ds-border-focus); background: var(--ds-surface-brand); }
.ix__preset:disabled { opacity: 0.5; cursor: not-allowed; }
.ix__option { display: flex; flex-direction: column; gap: var(--ds-space-3); min-width: 0; margin: 0; padding: var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); }
.ix__option legend { padding: 0 var(--ds-space-2); font-size: var(--ds-font-xs); font-weight: 700; color: var(--ds-text-muted); }
</style>

<script setup>
// Nova conversa em 2 etapas: 1) paciente (busca) ou celular; 2) primeira mensagem ou resposta rápida.
import { computed, onMounted, ref } from 'vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import AppTabs from '@/components/global/AppTabs.vue'
import FormInput from '@/components/global/FormInput.vue'
import PhoneInputWithDDI from '@/components/global/PhoneInputWithDDI.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'
import ChatPatientPicker from './ChatPatientPicker.vue'
import { useChatStore } from '@/stores/chat'
import { chatErrorCode, chatErrorMessage, chatFieldErrors } from '../chatFormat'

const emit = defineEmits(['close', 'created'])
const chat = useChatStore()

const step = ref(1)
const mode = ref('patient')
const patient = ref(null)
const phone = ref('')
const ddi = ref('55')
const name = ref('')
const message = ref('')
const replyId = ref('')
const errors = ref({})
const error = ref('')
const saving = ref(false)

onMounted(() => chat.loadQuickReplies().catch(() => {}))
const replyOptions = computed(() => [{ value: '', label: 'Escrever do zero' }, ...chat.quickReplies.map(r => ({ value: r.id, label: `/${r.shortcut} · ${r.title}` }))])
function applyReply(id) {
  replyId.value = id
  const reply = chat.quickReplies.find(r => r.id === id)
  if (reply) message.value = reply.text
}

const steps = computed(() => [
  { label: 'Para quem', description: mode.value === 'patient' ? (patient.value?.name || 'Paciente ou celular') : (phone.value ? `+${ddi.value} ${phone.value}` : 'Paciente ou celular') },
  { label: 'Mensagem', description: message.value.trim() ? 'Pronta para enviar' : 'Se quiser' },
])

function validateStep1() {
  errors.value = {}
  if (mode.value === 'patient') {
    if (!patient.value) errors.value.patient = 'Escolha o paciente.'
    else if (!patient.value.phone) errors.value.patient = 'Este paciente não tem celular cadastrado. Adicione no cadastro dele ou use a aba Celular.'
  } else {
    const digits = phone.value.replace(/\D/g, '')
    if (!digits) errors.value.phone = 'Digite o celular com DDD.'
    else if (digits.length < 8) errors.value.phone = 'Celular incompleto. Confira o número com DDD.'
  }
  return !Object.keys(errors.value).length
}
const beforeNext = current => (current === 1 ? validateStep1() : true)

async function finish() {
  error.value = ''
  saving.value = true
  try {
    const payload = mode.value === 'patient'
      ? { patientId: patient.value.id }
      : { phone: `${ddi.value}${phone.value.replace(/\D/g, '')}`, ...(name.value.trim() ? { name: name.value.trim() } : {}) }
    const conversation = await chat.startConversation(payload)
    if (message.value.trim()) chat.sendText(conversation.id, message.value.trim())
    emit('created', conversation.id)
    emit('close')
  } catch (err) {
    const code = chatErrorCode(err)
    const fields = chatFieldErrors(err)
    const msg = chatErrorMessage(err, 'Não conseguimos iniciar a conversa. Tente de novo.')
    if (['CHAT_INVALID_PHONE'].includes(code) || fields.phone) {
      errors.value = { phone: fields.phone || msg }
      step.value = 1
    } else if (['CHAT_PATIENT_WITHOUT_PHONE', 'CHAT_PATIENT_NOT_FOUND'].includes(code)) {
      errors.value = { patient: msg }
      step.value = 1
    } else error.value = msg
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <StepDrawer
    v-model:step="step"
    size="md"
    title="Nova conversa"
    subtitle="Mande a primeira mensagem pelo WhatsApp da clínica."
    :steps="steps"
    finish-label="Iniciar conversa"
    :finish-icon="stepIcon('send')"
    :loading="saving"
    :before-next="beforeNext"
    :error="error"
    error-title="Não foi possível iniciar a conversa."
    @finish="finish"
    @close="emit('close')"
  >
    <template #default="{ step: current }">
      <template v-if="current === 1">
        <AppTabs v-model="mode" :items="[{ value: 'patient', label: 'Paciente' }, { value: 'phone', label: 'Celular' }]" @update:model-value="errors = {}" />
        <PatientPanel v-if="mode === 'patient'" title="Paciente" flush>
          <ChatPatientPicker v-model="patient" :field-error="errors.patient" @update:model-value="errors = {}" />
        </PatientPanel>
        <PatientPanel v-else title="Contato">
          <div class="fields">
            <PhoneInputWithDDI v-model="phone" v-model:country-code="ddi" class="wide" label="Celular" required :error="errors.phone" @update:model-value="errors = {}" />
            <FormInput v-model="name" class="wide" label="Nome (opcional)" placeholder="Como vai aparecer no chat" />
          </div>
        </PatientPanel>
      </template>
      <PatientPanel v-else title="Primeira mensagem" hint="opcional">
        <div class="fields">
          <StyledSelect v-if="chat.quickReplies.length" class="wide" :model-value="replyId" :options="replyOptions" label="Resposta rápida" @update:model-value="applyReply" />
          <div class="wide">
            <AppTextarea v-model="message" label="Mensagem" placeholder="Olá! Aqui é da clínica…" :rows="5" :max-rows="10" :maxlength="4096" />
            <p class="help">Sem mensagem, a conversa só é aberta e você escreve depois.</p>
          </div>
        </div>
      </PatientPanel>
    </template>
  </StepDrawer>
</template>

<style scoped>
.help { margin: 6px 0 0; font-size: var(--ds-font-sm); line-height: 1.4; color: var(--ds-text-muted); }
</style>

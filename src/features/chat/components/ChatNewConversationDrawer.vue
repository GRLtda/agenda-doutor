<script setup>
// Nova conversa em 2 etapas: 1) paciente (busca) ou celular; 2) primeira mensagem ou resposta rápida.
import { computed, onMounted, ref } from 'vue'
import { Send } from 'lucide-vue-next'
import StepDrawer from '@/components/global/StepDrawer.vue'
import AppTabs from '@/components/global/AppTabs.vue'
import FormInput from '@/components/global/FormInput.vue'
import PhoneInputWithDDI from '@/components/global/PhoneInputWithDDI.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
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
  { label: 'Para quem', description: mode.value === 'patient' ? (patient.value?.name || '') : (phone.value ? `+${ddi.value} ${phone.value}` : '') },
  { label: 'Mensagem', description: '' },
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
    :finish-icon="Send"
    :loading="saving"
    :before-next="beforeNext"
    :error="error"
    error-title="Não foi possível iniciar a conversa."
    @finish="finish"
    @close="emit('close')"
  >
    <template #default="{ step: current }">
      <div v-if="current === 1" class="new-conv">
        <AppTabs v-model="mode" :items="[{ value: 'patient', label: 'Paciente' }, { value: 'phone', label: 'Celular' }]" @update:model-value="errors = {}" />
        <template v-if="mode === 'patient'">
          <ChatPatientPicker v-model="patient" @update:model-value="errors = {}" />
          <p v-if="errors.patient" class="new-conv__error" role="alert">{{ errors.patient }}</p>
        </template>
        <template v-else>
          <PhoneInputWithDDI v-model="phone" v-model:country-code="ddi" label="Celular" required :error="errors.phone" @update:model-value="errors = {}" />
          <FormInput v-model="name" label="Nome (opcional)" placeholder="Como o contato vai aparecer no chat" />
        </template>
      </div>
      <div v-else class="new-conv">
        <StyledSelect :model-value="replyId" :options="replyOptions" label="Resposta rápida" @update:model-value="applyReply" />
        <AppTextarea v-model="message" label="Mensagem" placeholder="Olá! Aqui é da clínica…" :rows="4" :max-rows="10" :maxlength="4096" />
        <p class="new-conv__hint">Sem mensagem, a conversa só é aberta e você escreve depois.</p>
      </div>
    </template>
  </StepDrawer>
</template>

<style scoped>
.new-conv { display: flex; flex-direction: column; gap: var(--ds-space-4); }
.new-conv__error { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-danger); }
.new-conv__hint { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
</style>

<script setup>
// Vincular o contato do WhatsApp a um paciente já cadastrado.
import { ref } from 'vue'
import { useToast } from 'vue-toastification'
import { Link2 } from 'lucide-vue-next'
import StepDrawer from '@/components/global/StepDrawer.vue'
import ChatPatientPicker from './ChatPatientPicker.vue'
import { useChatStore } from '@/stores/chat'
import { chatErrorMessage, contactName } from '../chatFormat'

const props = defineProps({ contact: { type: Object, required: true } })
const emit = defineEmits(['close'])
const chat = useChatStore()
const toast = useToast()
const patient = ref(null)
const saving = ref(false)
const error = ref('')

async function finish() {
  if (!patient.value) { error.value = 'Escolha o paciente que é este contato.'; return }
  saving.value = true
  error.value = ''
  try {
    await chat.linkPatient(props.contact.id, patient.value.id)
    toast.success(`${contactName(props.contact)} agora está ligado a ${patient.value.name}.`)
    emit('close')
  } catch (err) {
    error.value = chatErrorMessage(err, 'Não conseguimos vincular o paciente. Tente de novo.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <StepDrawer
    size="md"
    title="Vincular a um paciente"
    :subtitle="`Ligue ${contactName(contact)} ao cadastro do paciente para ver atendimentos no chat.`"
    finish-label="Vincular"
    :finish-icon="Link2"
    :loading="saving"
    :finish-disabled="!patient"
    :error="error"
    error-title="Não foi possível vincular."
    @finish="finish"
    @close="emit('close')"
  >
    <ChatPatientPicker v-model="patient" :initial-search="contact.name || ''" @update:model-value="error = ''" />
  </StepDrawer>
</template>

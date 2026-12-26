<script setup>
// Anamnese aberta na lista da clínica: quem é a pessoa e o que ela respondeu, ou o link que ainda espera resposta.
import { computed, onUnmounted, ref, watch } from 'vue'
import AnamnesisAnswers from './AnamnesisAnswers.vue'
import AnamnesisWaiting from './AnamnesisWaiting.vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import RecordPerson from '@/components/global/RecordPerson.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { getAnamnesisForPatient } from '@/api/anamnesis'
import { useAnamnesisStore } from '@/stores/anamnesis'
import { answerRows } from '@/utils/anamnesisAnswers'
import { apiMessage } from '@/utils/apiError'
import { formatDate } from '@/utils/format'

const props = defineProps({
  record: { type: Object, required: true }, // linha de GET /v2/anamneses
  name: { type: String, required: true },
  color: { type: String, default: undefined },
  canEdit: Boolean,
  isResending: Boolean,
})
defineEmits(['resend'])
const store = useAnamnesisStore()
const isAnswered = computed(() => props.record.status === 'Preenchido')
const template = computed(() => props.record.templateName || 'Anamnese')

// A lista da clínica não traz as respostas: elas vêm da ficha da pessoa ao abrir.
const answered = ref(null)
const isOpening = ref(false)
const error = ref('')
const isGone = ref(false) // paciente excluído: nada mais abre nem sai daqui
let request = 0
async function open() {
  const turn = ++request
  answered.value = null
  error.value = ''
  isOpening.value = false
  isGone.value = !props.record.patientId
  if (isGone.value || !isAnswered.value) return
  isOpening.value = true
  try {
    const { data } = await getAnamnesisForPatient(props.record.patientId)
    if (turn !== request) return
    answered.value = data.find(({ _id }) => _id === props.record._id) || null
    if (!answered.value) error.value = 'Esta anamnese não está mais na ficha do paciente.'
  } catch (reason) {
    if (turn !== request) return
    if (reason?.response?.status === 404) isGone.value = true
    else error.value = apiMessage(reason, 'As respostas não carregaram. Confira sua conexão e tente de novo.')
  }
  if (turn === request) isOpening.value = false
}
watch(() => [props.record._id, props.record.status], open, { immediate: true })
onUnmounted(() => { request += 1 })
const rows = computed(() => answerRows(answered.value?.template?.questions, answered.value?.answers))

const isDownloading = ref(false)
async function download() {
  isDownloading.value = true
  await store.downloadPdf(props.record.patientId, props.record._id, template.value)
  isDownloading.value = false
}
const notice = computed(() => ({ true: 'O link foi pelo WhatsApp.', false: `O link não foi pelo WhatsApp.${props.record.anamnesisLink ? ' Copie e mande para a pessoa.' : ''}` }[props.record.whatsappNotified]))
</script>

<template>
  <PatientPanel :title="template" :hint="answered ? `Respondida em ${formatDate(answered.updatedAt)}` : ''" flush>
    <template v-if="isAnswered && !isGone" #actions>
      <AppButton size="sm" variant="outline" :loading="isDownloading" @click="download"><AnimatedIcon name="download" :size="16" />PDF</AppButton>
    </template>
    <RecordPerson :name="name" :phone="record.patientPhone" :patient-id="isGone ? '' : record.patientId" :color="color" tab="anamnese" />
    <div v-if="isGone" class="failed" role="status"><p>Este paciente foi excluído. A anamnese dele não abre mais por aqui.</p></div>
    <div v-else-if="error" class="failed" role="alert">
      <p>{{ error }}</p>
      <AppButton size="sm" variant="outline" @click="open">Tentar de novo</AppButton>
    </div>
    <AnamnesisAnswers v-else-if="isAnswered" :rows="rows" :loading="isOpening" :label="`Respostas de ${name}`" />
    <AnamnesisWaiting v-else is-quiet :is-expired="record.status === 'Expirado'" :sent-at="record.resentAt || record.assignedDate" :expires-at="record.expirationDate" :link="record.anamnesisLink || ''" :can-resend="canEdit" :disabled="isResending" :loading="isResending" @resend="$emit('resend', record)">
      <p v-if="record.status === 'Pendente' && notice" class="notice">{{ notice }}</p>
    </AnamnesisWaiting>
  </PatientPanel>
</template>

<style scoped>
p { margin: 0; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
.notice, .failed p { max-width: 340px; }
.failed { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); padding: 32px var(--ds-space-4); text-align: center; }
</style>

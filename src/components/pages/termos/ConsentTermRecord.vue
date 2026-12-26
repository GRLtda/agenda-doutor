<script setup>
// Termo aberto na lista da clínica: quem é a pessoa e o termo, que vem inteiro da API só ao abrir.
import { computed, onUnmounted, ref, watch } from 'vue'
import ConsentTermReader from './ConsentTermReader.vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import RecordPerson from '@/components/global/RecordPerson.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { getConsentTermById } from '@/api/consent-terms'
import { apiMessage } from '@/utils/apiError'
import { termKind } from '@/utils/consentTerm'
import { formatDate } from '@/utils/format'

const props = defineProps({
  record: { type: Object, required: true }, // linha de GET /v2/consent-terms
  name: { type: String, required: true },
  color: { type: String, default: undefined },
  canEdit: Boolean,
  canSend: Boolean,
  busy: { type: String, default: '' },
})
defineEmits(['resend', 'send', 'download'])
const term = ref(null)
const error = ref('')
const isGone = ref(false) // paciente excluído: nada mais abre nem sai daqui
const title = computed(() => props.record.templateName || 'Termo')
const hint = computed(() => {
  const { status, assignedDate, whatsappNotified } = props.record
  const sent = `Enviado em ${formatDate(assignedDate)}`
  if (status !== 'Pendente' || isGone.value) return sent
  if (whatsappNotified) return `${sent} · foi pelo WhatsApp`
  // Com falha no envio, quem avisa é a faixa do termo: por isso espera ele abrir.
  return whatsappNotified === false && term.value && !term.value.notificationError ? `${sent} · não foi pelo WhatsApp` : sent
})
const link = computed(() => {
  const { termLink } = props.record
  return !termLink || /^https?:\/\//i.test(termLink) ? termLink || '' : `https://${termLink}`
})

let request = 0
async function open() {
  const turn = ++request
  term.value = null
  error.value = ''
  isGone.value = !props.record.patientId
  if (isGone.value) return
  try {
    const { data } = await getConsentTermById(props.record.patientId, props.record._id)
    if (turn === request) term.value = { ...data, kind: termKind(data) }
  } catch (reason) {
    if (turn !== request) return
    if (reason?.response?.status === 404) isGone.value = true
    else error.value = apiMessage(reason, 'O termo não carregou. Confira sua conexão e tente de novo.')
  }
}
watch(() => [props.record._id, props.record.status, props.record.termLink].join(), open, { immediate: true })
onUnmounted(() => { request += 1 })
</script>

<template>
  <PatientPanel :title="title" :hint="hint" flush>
    <template v-if="record.status === 'Assinado' && !isGone" #actions>
      <AppButton size="sm" variant="outline" :loading="busy === 'pdf'" :disabled="Boolean(busy)" @click="$emit('download', record)"><AnimatedIcon name="download" :size="16" />PDF</AppButton>
    </template>
    <RecordPerson :name="name" :phone="record.patientPhone" :patient-id="isGone ? '' : record.patientId" :color="color" tab="termos" />
    <div v-if="isGone" class="failed" role="status"><p>Este paciente foi excluído. O termo dele não abre mais por aqui.</p></div>
    <div v-else-if="error" class="failed" role="alert">
      <p>{{ error }}</p>
      <AppButton size="sm" variant="outline" @click="open">Tentar de novo</AppButton>
    </div>
    <div v-else-if="!term" class="opening" aria-hidden="true"><AppSkeleton v-for="n in 9" :key="n" :width="n % 4 === 0 ? '58%' : '100%'" height="13px" /></div>
    <ConsentTermReader v-else is-quiet :term="term" :label="title" :patient-name="name" :link="link" :can-edit="canEdit" :can-send="canSend" :busy="busy" @resend="$emit('resend', record)" @send="$emit('send', record)" />
  </PatientPanel>
</template>

<style scoped>
.opening { display: grid; gap: 12px; width: 100%; max-width: 720px; margin: 0 auto; padding: var(--ds-space-4); }
.failed { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); padding: 32px var(--ds-space-4); text-align: center; }
.failed p { max-width: 340px; margin: 0; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
</style>

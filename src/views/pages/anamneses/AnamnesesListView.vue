<script setup>
// Anamneses da clínica: quem respondeu, quem falta e o que cada um respondeu. Documentação: docs/termos-e-anamneses.md#listagens
import { ref } from 'vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import ClinicRecords from '@/components/global/ClinicRecords.vue'
import PatientPickButton from '@/components/global/PatientPickButton.vue'
import AnamnesisRecord from '@/components/pages/anamneses/AnamnesisRecord.vue'
import AssignAnamnesisModal from '@/components/pages/pacientes/modals/AssignAnamnesisModal.vue'
import { getAllAnamneses } from '@/api/anamnesis'
import { usePermissions } from '@/composables/usePermissions'
import { useToast } from '@/lib/toast'
import { useAnamnesisStore } from '@/stores/anamnesis'
import { useCrmStore } from '@/stores/crm'
import { apiMessage } from '@/utils/apiError'
import { deadline } from '@/utils/clinicRecords'

const SITUATIONS = [
  { key: 'Pendente', label: 'Esperando resposta', short: 'Esperando', color: 'var(--ds-amber-500)' },
  { key: 'Preenchido', label: 'Respondidas', short: 'Respondidas', color: 'var(--ds-emerald-500)' },
  { key: 'Expirado', label: 'Expiradas', short: 'Expiradas', color: 'var(--ds-red-500)' },
]
const WORDS = {
  nouns: ['anamnese', 'anamneses'], all: 'Todas as anamneses', expired: 'expiradas', searchHint: 'Confira o nome ou o telefone.', refresh: 'Ver se chegou resposta',
  failed: 'As anamneses não carregaram. Confira sua conexão e tente de novo.',
  empty: 'Nenhuma anamnese aplicada', emptyText: 'Quando você aplicar a primeira, o paciente responde pelo celular e as respostas aparecem aqui.',
}
const detailOf = ({ status, expirationDate, templateName }) => [status === 'Preenchido' ? 'Respondida' : deadline(expirationDate) || 'Esperando', templateName].filter(Boolean).join(' · ')

const { can } = usePermissions()
const toast = useToast()
const store = useAnamnesisStore()
const crm = useCrmStore()
const list = ref(null)
const applyingTo = ref(null) // paciente escolhido em Aplicar

// O aviso pelo WhatsApp sai logo depois de criar: até recarregar, a tela não diz se ele foi.
async function onApplied({ _id }) {
  await list.value?.reveal(_id)
  list.value?.update(_id, { whatsappNotified: null })
}

// Enviar de novo: o mesmo link volta a valer por 7 dias e, com o WhatsApp ligado, a mensagem sai de novo.
const asked = ref(null) // { record, notify }
const isAskOpen = ref(false)
const resendingId = ref('')
async function askResend(record) {
  if (resendingId.value) return
  resendingId.value = record._id
  try {
    if (can('marketing.enviar') && crm.status !== 'connected') await crm.getInitialStatus({ showToast: false })
  } finally { resendingId.value = '' }
  asked.value = { record, notify: can('marketing.enviar') && /\d/.test(record.patientPhone || '') && crm.status === 'connected' }
  isAskOpen.value = true
}
async function resend() {
  if (resendingId.value) return
  const { record, notify } = asked.value
  resendingId.value = record._id
  const { success, data, error } = await store.resendAnamnesis(record.patientId, record._id, { sendNotification: notify })
  resendingId.value = ''
  isAskOpen.value = false
  if (!success) { toast.error(apiMessage(error, 'A anamnese não foi enviada. Confira sua conexão e tente de novo.')); return }
  list.value?.update(record._id, { status: 'Pendente', expirationDate: data.patientAccessTokenExpires, resentAt: data.resentAt, whatsappNotified: null })
  toast.success(notify ? 'Pronto! O link vai pelo WhatsApp do paciente.' : 'Link renovado por 7 dias. Agora é só copiar e mandar.')
}
</script>

<template>
  <ClinicRecords ref="list" title="Anamneses" subtitle="Veja quem já respondeu." :fetch-page="getAllAnamneses" :situations="SITUATIONS" :detail-of="detailOf" :words="WORDS">
    <template v-if="can('anamneses.edit') && can('pacientes.view')" #actions><PatientPickButton label="Aplicar" @pick="applyingTo = $event" /></template>
    <template #default="{ record, person, color }">
      <AnamnesisRecord :record="record" :name="person" :color="color" :can-edit="can('anamneses.edit')" :is-resending="resendingId === record._id" @resend="askResend" />
    </template>
  </ClinicRecords>
  <AssignAnamnesisModal v-if="applyingTo" :patient-id="applyingTo._id" :patient-name="applyingTo.name" @close="applyingTo = null" @saved="onApplied" />
  <AppConfirmDialog
    v-model="isAskOpen"
    title="Deseja enviar de novo?"
    :description="asked?.notify ? `${asked.record.patientName.trim().split(' ')[0]} recebe o link pelo WhatsApp e tem mais 7 dias para responder.` : 'O link vale por mais 7 dias. A mensagem não sai sozinha agora: depois é só copiar o link e mandar.'"
    confirm-label="Sim" cancel-label="Não" variant="primary" :loading="Boolean(resendingId)" @confirm="resend"
  />
</template>

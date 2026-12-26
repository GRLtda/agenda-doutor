<script setup>
// Termos da clínica: quem assinou, quem falta e o termo de cada um. Documentação: docs/termos-e-anamneses.md#listagens
import { ref } from 'vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import ClinicRecords from '@/components/global/ClinicRecords.vue'
import PatientPickButton from '@/components/global/PatientPickButton.vue'
import AssignConsentTermModal from '@/components/pages/pacientes/modals/AssignConsentTermModal.vue'
import ConsentTermRecord from '@/components/pages/termos/ConsentTermRecord.vue'
import { getAllConsentTerms, renewConsentTermLink } from '@/api/consent-terms'
import { usePermissions } from '@/composables/usePermissions'
import { useToast } from '@/lib/toast'
import { useConsentTermsStore } from '@/stores/consent-terms'
import { useCrmStore } from '@/stores/crm'
import { apiMessage } from '@/utils/apiError'
import { deadline, shortDate } from '@/utils/clinicRecords'

const SITUATIONS = [
  { key: 'Pendente', label: 'Esperando assinatura', short: 'Esperando', color: 'var(--ds-amber-500)' },
  { key: 'Assinado', label: 'Assinados', short: 'Assinados', color: 'var(--ds-emerald-500)' },
  { key: 'Expirado', label: 'Expirados', short: 'Expirados', color: 'var(--ds-red-500)' },
]
const WORDS = {
  nouns: ['termo', 'termos'], all: 'Todos os termos', expired: 'expirados', refresh: 'Ver se já assinou',
  search: 'Paciente ou termo', searchLabel: 'Buscar paciente ou termo', searchHint: 'Confira o nome da pessoa ou do termo.',
  failed: 'Os termos não carregaram. Confira sua conexão e tente de novo.',
  empty: 'Nenhum termo enviado', emptyText: 'Quando você aplicar o primeiro, o paciente assina pelo celular ou na clínica e ele aparece aqui.',
}
const situationText = ({ status, signedDate, expirationDate }) => (status === 'Assinado' ? `Assinado${signedDate ? ` em ${shortDate(signedDate)}` : ''}` : deadline(expirationDate) || 'Esperando')
const detailOf = term => [situationText(term), term.templateName].filter(Boolean).join(' · ')

const { can } = usePermissions()
const toast = useToast()
const store = useConsentTermsStore()
const crm = useCrmStore()
const list = ref(null)

// ---- Aplicar ----
const applyingTo = ref(null) // paciente escolhido
let hasApplied = false
async function onApplied({ _id }) {
  hasApplied = true
  await list.value?.reveal(_id)
  list.value?.update(_id, { whatsappNotified: null }) // o aviso sai logo depois: até recarregar, a tela não diz se ele foi
}
// Quem assina neste aparelho já aparece assinado ao fechar.
function closeApply() {
  applyingTo.value = null
  if (hasApplied) list.value?.refresh()
  hasApplied = false
}

// ---- Enviar de novo, mandar o assinado e PDF ----
const busy = ref('') // resend | send | pdf
const busyId = ref('')
async function run(name, { _id }, action) {
  if (busy.value) return null
  busy.value = name
  busyId.value = _id
  try { return await action() } finally { busy.value = '' }
}
async function canNotify() {
  if (!can('marketing.enviar')) return false
  if (crm.status !== 'connected') await crm.getInitialStatus({ showToast: false })
  return crm.status === 'connected'
}
const ask = ref(null) // { title, description, run }
const isAskOpen = ref(false)
function openAsk(question) { ask.value = question; isAskOpen.value = true }
async function confirm() {
  if (busy.value) return
  try { await ask.value.run() } finally { isAskOpen.value = false }
}
const firstName = ({ patientName }) => patientName.trim().split(' ')[0]

async function askResend(term) {
  const connected = await run('resend', term, canNotify)
  if (connected === null) return
  const notify = connected && /\d/.test(term.patientPhone || '')
  openAsk({
    title: 'Deseja enviar de novo?',
    description: notify ? `${firstName(term)} recebe um link novo pelo WhatsApp e tem mais 30 dias para assinar.` : 'O link novo vale por 30 dias. A mensagem não sai sozinha agora: depois é só copiar o link e mandar.',
    run: () => resend(term, notify),
  })
}
const resend = (term, notify) => run('resend', term, async () => {
  try {
    const { data } = await renewConsentTermLink(term.patientId, term._id, notify ? { channel: 'whatsapp' } : {})
    list.value?.update(term._id, { status: 'Pendente', expirationDate: data.expiresAt, termLink: data.signLink, whatsappNotified: null })
  } catch (error) { toast.error(apiMessage(error, 'O termo não foi enviado. Confira sua conexão e tente de novo.')); return }
  toast.success(notify ? 'Pronto! O link vai pelo WhatsApp do paciente.' : 'Link novo pronto. Agora é só copiar e mandar.')
})
async function askSend(term) {
  const notify = await run('send', term, canNotify)
  if (notify === null) return
  if (!notify) { toast.warning('O WhatsApp da clínica não está conectado. Confira em Marketing > Conexão.'); return }
  openAsk({
    title: 'Deseja enviar o termo assinado?', description: `${firstName(term)} recebe o PDF pelo WhatsApp.`,
    run: () => run('send', term, () => store.sendPdfToPatient(term.patientId, term._id)),
  })
}
const download = term => run('pdf', term, () => store.downloadPdf(term.patientId, term._id, term.templateName || 'termo'))
</script>

<template>
  <ClinicRecords ref="list" title="Termos" subtitle="Veja quem já assinou." :fetch-page="getAllConsentTerms" :situations="SITUATIONS" :detail-of="detailOf" :words="WORDS">
    <template v-if="can('termos.edit') && can('pacientes.view')" #actions><PatientPickButton label="Aplicar" @pick="applyingTo = $event" /></template>
    <template #default="{ record, person, color }">
      <ConsentTermRecord :record="record" :name="person" :color="color" :can-edit="can('termos.edit')" :can-send="can('termos.edit') && can('marketing.enviar')" :busy="busyId === record._id ? busy : ''" @resend="askResend" @send="askSend" @download="download" />
    </template>
  </ClinicRecords>
  <AssignConsentTermModal v-if="applyingTo" :patient-id="applyingTo._id" @applied="onApplied" @close="closeApply" />
  <AppConfirmDialog v-model="isAskOpen" :title="ask?.title || ''" :description="ask?.description" confirm-label="Sim" cancel-label="Não" variant="primary" :loading="Boolean(busy)" @confirm="confirm" />
</template>

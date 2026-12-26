<script setup>
import { usePermissions } from '@/composables/usePermissions'
import { ref, reactive, onMounted, computed, watch } from 'vue'
import { useRoute, useRouter, onBeforeRouteUpdate } from 'vue-router'
import { usePatientsStore } from '@/stores/patients'
import { useAnamnesisStore } from '@/stores/anamnesis'
import { useCrmStore } from '@/stores/crm'
import { useAppointmentsStore } from '@/stores/appointments'
import { apiMessage } from '@/utils/apiError'
import { usePermissionsStore } from '@/stores/permissions'
import { allowedPatientTabs } from '@/permissions/routeAccess'
import { useToast } from '@/lib/toast'

import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import PatientHistoryTab from '@/components/pages/pacientes/PatientHistoryTab.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppButton from '@/components/global/AppButton.vue'
import PatientAnamnesesTab from '@/components/pages/pacientes/PatientAnamnesesTab.vue'
import AssignAnamnesisModal from '@/components/pages/pacientes/modals/AssignAnamnesisModal.vue'
import CreateAppointmentModal from '@/components/pages/dashboard/CreateAppointmentModal.vue'
import AppointmentDetailsModal from '@/components/pages/dashboard/AppointmentDetailsModal.vue'
import PdfPreviewModal from '@/components/pages/pacientes/modals/PdfPreviewModal.vue'
import AddProcedureModal from '@/components/modals/AddProcedureModal.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import PatientDetailsTab from '@/components/pages/pacientes/PatientDetailsTab.vue'
import PatientEditForm from '@/components/pages/pacientes/PatientEditForm.vue'
import PatientHeader from '@/components/pages/pacientes/PatientHeader.vue'
import PatientNextStep from '@/components/pages/pacientes/PatientNextStep.vue'
import PatientTabs from '@/components/pages/pacientes/PatientTabs.vue'
import { historyOf, visitsFrom } from '@/utils/patientSituation'
import { groupProcedures, procedureKey } from '@/utils/patientProcedures'
import PatientProceduresTab from '@/components/pages/pacientes/PatientProceduresTab.vue'
import PatientNotes from '@/components/pages/pacientes/PatientNotes.vue'
import PatientBudgetsTab from '@/components/pages/pacientes/PatientBudgetsTab.vue'
import PatientConsentTermsTab from '@/components/pages/pacientes/PatientConsentTermsTab.vue'
import PatientPlanningTab from '@/components/pages/pacientes/PatientPlanningTab.vue'
import PatientMediaGallery from '@/views/pages/pacientes/components/PatientMediaGallery.vue'

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()

const route = useRoute()
const router = useRouter()
const patientsStore = usePatientsStore()
const anamnesisStore = useAnamnesisStore()
const crmStore = useCrmStore()
const appointmentsStore = useAppointmentsStore()
const toast = useToast()

const isEditing = ref(false)
const isAssignModalOpen = ref(false)
const editField = ref('name') // campo por onde a edição começa
const activeTab = computed({
  get() {
    const tabMap = {
      'anamnese': 'anamneses',
      'historico': 'history',
      'procedimentos': 'procedures',
      'anotacoes': 'notes',
      'orcamentos': 'budgets',
      'planejamento-facial': 'facial-planning',
      'termos': 'termos',
      'galeria': 'media'
    }
    return tabMap[route.params.tab] || 'details'
  },
  set(newValue) {
    const reverseMap = {
      'anamneses': 'anamnese',
      'history': 'historico',
      'procedures': 'procedimentos',
      'notes': 'anotacoes',
      'budgets': 'orcamentos',
      'facial-planning': 'planejamento-facial',
      'termos': 'termos',
      'media': 'galeria',
      'details': undefined // Remove param for details
    }
    const tabParam = reverseMap[newValue]

    // Maintain current query params when switching tabs
    router.push({
      name: 'detalhes-paciente',
      params: {
        id: patient.value?._id || route.params.id,
        tab: tabParam
      },
      query: route.query
    })
  }
})

async function startEditing(field = 'name') {
  if (activeTab.value !== 'details') {
    await router.push({
      name: 'detalhes-paciente',
      params: { id: patient.value?._id || route.params.id },
      query: route.query,
    })
  }
  editField.value = field
  isEditing.value = true
}
const noteDrafts = reactive({}) // anotações ainda não salvas, enquanto a ficha estiver aberta
const selectedAnamnesis = ref(null) // a que está aberta na aba Anamneses
const isCreateAppointmentModalOpen = ref(false)
const pdfPreview = ref({ url: null, name: null })
const generatingPdfId = ref(null) // ID da anamnese que está gerando PDF

// Estado para o modal de detalhes do atendimento
const isAppointmentModalOpen = ref(false)
const selectedAppointment = ref(null)

// Estado para controlar loading de reabrir atendimento (apenas o card específico)
const reopeningAppointmentId = ref(null)

const patient = computed(() => patientsStore.selectedPatient)
const answeredAnamneses = computed(() => anamnesisStore.answeredAnamneses || [])
const pendingAnamneses = computed(() => anamnesisStore.pendingAnamneses || [])
const expiredAnamneses = computed(() => anamnesisStore.expiredAnamneses || [])
const selectedProcedure = ref(null) // o que está aberto na aba Procedimentos
// Quem não vê a agenda vê os procedimentos, só não abre a visita.
const procedureGroups = computed(() => groupProcedures(patient.value?.procedures, canSeeVisits.value ? appointmentsStore.patientAppointments : []))
const patientHistory = computed(() => historyOf(appointmentsStore.patientAppointments))

// Abas sem permissão nem aparecem (docs/permissoes.md). A URL também é validada no router.
const allPatientTabs = [
  { value: 'details', label: 'Detalhes', icon: 'user', group: 'Paciente' },
  { value: 'history', label: 'Histórico', icon: 'history', group: 'Paciente' },
  { value: 'notes', label: 'Anotações', icon: 'note', group: 'Paciente' },
  { value: 'anamneses', label: 'Anamneses', icon: 'anamnesis', group: 'Tratamento' },
  { value: 'procedures', label: 'Procedimentos', icon: 'injection', group: 'Tratamento' },
  { value: 'facial-planning', label: 'Planejamento', icon: 'face', group: 'Tratamento' },
  { value: 'media', label: 'Galeria', icon: 'gallery', group: 'Tratamento' },
  { value: 'budgets', label: 'Orçamentos', icon: 'budget', group: 'Documentos' },
  { value: 'termos', label: 'Termos', icon: 'signature', group: 'Documentos' },
]
// Só o Planejamento preenche uma altura fixa; as outras partes crescem com o conteúdo.
const canAssign = computed(() => can('anamneses.edit') && can('anamneses.view'))
const permissionsStore = usePermissionsStore()
const patientTabs = computed(() => allowedPatientTabs(allPatientTabs, permissionsStore))

// Última visita e próximo horário saem dos atendimentos do paciente.
const visitsLoading = ref(true)
const canSeeVisits = computed(() => can('agenda.view') || can('atendimentos.view'))
const summary = computed(() => patient.value && { ...patient.value, ...visitsFrom(appointmentsStore.patientAppointments) })
const templateOf = item => item.template?._id || item.templateId
// Expirada que já foi enviada de novo sai da lista: vale a mais nova do mesmo modelo.
const wasRenewed = item => Boolean(templateOf(item)) && anamnesisStore.patientAnamneses.some(other => templateOf(other) === templateOf(item) && new Date(other.createdAt) > new Date(item.createdAt))
// Pendentes, respondidas e expiradas, com o nome já resolvido. A aba Detalhes não mostra as expiradas.
const anamnesisRows = computed(() => [
  ...pendingAnamneses.value.map(item => ({ item, kind: 'pending' })),
  ...answeredAnamneses.value.map(item => ({ item, kind: 'answered' })),
  ...expiredAnamneses.value.filter(item => !wasRenewed(item)).map(item => ({ item, kind: 'expired' })),
].map(row => ({ ...row, _id: row.item._id, name: getAnamnesisTemplateName(row.item) })))
const recentAnamneses = computed(() => anamnesisRows.value.filter(({ kind }) => kind !== 'expired'))
function openAnamnesis({ _id }) {
  selectedAnamnesis.value = _id
  activeTab.value = 'anamneses'
}
watch(activeTab, (tab) => {
  if (tab !== 'anamneses') selectedAnamnesis.value = null
  if (tab !== 'procedures') selectedProcedure.value = null
})
const openAssign = () => { isAssignModalOpen.value = true }
// Perguntas antes de agir: enviar de novo, reabrir e excluir usam o mesmo aviso. ask: { title, description, confirmLabel, cancelLabel, variant, run }
const ask = ref(null)
const isAskOpen = ref(false)
const isRunning = ref(false)
function openAsk(question) { ask.value = question; isAskOpen.value = true }
async function confirmAsk() {
  if (isRunning.value) return
  isRunning.value = true
  try { await ask.value.run() } finally { isRunning.value = false; isAskOpen.value = false }
}
// Enviar de novo: o mesmo link volta a valer por 7 dias e, com o WhatsApp ligado, a mensagem sai de novo.
const resendingId = ref(null)
const canNotify = () => can('marketing.enviar') && Boolean(patient.value?.phone) && crmStore.status === 'connected'
async function askResend(item) {
  if (resendingId.value) return
  resendingId.value = item._id
  try {
    if (can('marketing.enviar') && crmStore.status !== 'connected') await crmStore.getInitialStatus({ showToast: false })
  } finally {
    resendingId.value = null
  }
  const sendNotification = canNotify()
  openAsk({
    title: 'Deseja enviar de novo?',
    description: sendNotification ? `${patient.value.name.trim().split(' ')[0]} recebe o link pelo WhatsApp e tem mais 7 dias para responder.` : 'O link vale por mais 7 dias. A mensagem não sai sozinha agora: depois é só copiar o link e mandar.',
    confirmLabel: 'Sim', cancelLabel: 'Não', variant: 'primary',
    run: () => resendAnamnesis(item, sendNotification),
  })
}
async function resendAnamnesis(item, sendNotification) {
  const patientId = patient.value._id
  const { success, error } = await anamnesisStore.resendAnamnesis(patientId, item._id, { sendNotification })
  if (!success) return toast.error(apiMessage(error, 'A anamnese não foi enviada. Confira sua conexão e tente de novo.'))
  await anamnesisStore.fetchAnamnesisForPatient(patientId, { keepList: true })
  if (patient.value?._id !== patientId) return
  selectedAnamnesis.value = item._id
  toast.success(sendNotification ? 'Pronto! O link vai pelo WhatsApp do paciente.' : 'Link renovado por 7 dias. Agora é só copiar e mandar.')
}
const tabCounts = computed(() => ({
  history: patientHistory.value.length,
  anamneses: recentAnamneses.value.length,
  procedures: procedureGroups.value.length,
}))

async function loadPatientData(patientId) {
    if (!patientId) return

    // 1. FORÇA O RESET VISUAL: Limpa o paciente atual *antes* de buscar o novo.
    // Isso garante que v-else-if="patient" falhe e v-if="patientsStore.isLoading && !patient" seja ativado.
    patientsStore.selectedPatient = null

    // Reseta estados visuais/de edição
    isEditing.value = false
    // activeTab is now computed, no need to reset manually
    // activeTab.value = 'details'

    // 2. Busca os dados do novo paciente
    visitsLoading.value = true
    await Promise.all([
      patientsStore.fetchPatientById(patientId),
      anamnesisStore.fetchAnamnesisForPatient(patientId),
      appointmentsStore.fetchAppointmentsByPatient(patientId).finally(() => { visitsLoading.value = false }),
    ])
}

async function handleAnamnesisAssigned() {
  await anamnesisStore.fetchAnamnesisForPatient(route.params.id, { keepList: true })
}

// Recarga manual da lista (quando o paciente responde, a tela não é avisada sozinha).
const isReloadingAnamneses = ref(false)
async function reloadAnamneses() {
  if (isReloadingAnamneses.value) return
  isReloadingAnamneses.value = true
  try {
    await anamnesisStore.fetchAnamnesisForPatient(route.params.id, { keepList: true })
  } finally {
    isReloadingAnamneses.value = false
  }
}

// HOOK: Chama a função de carregamento quando o componente é montado
onMounted(() => {
    loadPatientData(route.params.id)
    if (route.query.edit === 'true' && can('pacientes.edit')) {
        isEditing.value = true
    }
})

// HOOK CRÍTICO: Chama a função de carregamento quando a ROTA MUDA
onBeforeRouteUpdate(async (to, from) => {
    if (to.params.id !== from.params.id) {
        await loadPatientData(to.params.id)
    }
})


// Aberta por link direto, a ficha não tem para onde voltar: vai para a lista.
const goBack = () => (window.history.state?.back ? router.go(-1) : router.push('/pacientes'))


function getAnamnesisTemplateName(anamnesis) {
  return (
    anamnesis?.template?.name ||
    anamnesis?.templateName ||
    anamnesis?.template?.title ||
    'Modelo não encontrado'
  )
}

async function handleGeneratePdf(anamnesis) {
  // Bloqueia se já estiver gerando um PDF
  if (generatingPdfId.value) return

  if (!patient.value) {
    toast.error('Dados do paciente não carregados.')
    return
  }

  generatingPdfId.value = anamnesis._id

  try {
    const templateName = anamnesis.template?.name || anamnesis.templateName || 'anamnese'
    const result = await anamnesisStore.downloadPdf(patient.value._id, anamnesis._id, templateName)

    if (!result.success) {
      toast.error(result.error || 'Erro ao baixar PDF.')
    }
  } finally {
    generatingPdfId.value = null
  }
}

// --- PROCEDIMENTOS ---
const isAddProcedureModalOpen = ref(false)
const isAddingProcedure = ref(false)
const addProcedureError = ref(null)
const currentPatientId = computed(() => patient.value?._id || route.params.id)

async function handleAddProcedure(payload) {
  if (!currentPatientId.value || currentPatientId.value === 'undefined') {
    toast.error('Paciente não carregado. Reabra o perfil e tente novamente.')
    return
  }

  addProcedureError.value = null
  isAddingProcedure.value = true
  const { success } = await patientsStore.addProcedureToPatient(currentPatientId.value, payload)
  isAddingProcedure.value = false
  if (success) {
    toast.success('Procedimento adicionado.')
    selectedProcedure.value = procedureKey(payload)
    isAddProcedureModalOpen.value = false
    // Não precisamos recarregar tudo, pois o addProcedureToPatient atualiza o selectedPatient
  } else {
    // O painel mostra o motivo no rodapé, com os valores preenchidos.
    addProcedureError.value = { message: patientsStore.error || 'Não foi possível adicionar agora. Tente de novo em alguns segundos.' }
  }
}

// --- FUNÇÕES DO MODAL DE ATENDIMENTO ---
function openAppointmentModal(appointment) {
  // Injetar os dados do paciente que já temos disponível
  const appointmentWithPatient = {
    ...appointment,
    patient: patient.value
  }

  selectedAppointment.value = {
    originalEvent: appointmentWithPatient,
    start: appointment.startTime,
    end: appointment.endTime
  }
  isAppointmentModalOpen.value = true
}

function closeAppointmentModal() {
  isAppointmentModalOpen.value = false
  selectedAppointment.value = null
}

const askReopen = appointment => openAsk({
  title: 'Reabrir este atendimento?', description: 'Ele volta para "Iniciado" e o prontuário pode ser alterado.',
  confirmLabel: 'Sim, reabrir', cancelLabel: 'Não', variant: 'primary', run: () => reopenAppointment(appointment),
})
async function reopenAppointment(appointment) {
  const previousStatus = appointment.status
  appointment.status = 'Iniciado'
  reopeningAppointmentId.value = appointment._id

  try {
    const result = await appointmentsStore.updateAppointmentStatus(appointment._id, 'Iniciado')
    if (result.success) {
      toast.success('Atendimento reaberto!')
    } else {
      appointment.status = previousStatus
      toast.error(apiMessage(result.error, 'Não foi possível reabrir o atendimento. Tente novamente.'))
    }
  } catch (error) {
    appointment.status = previousStatus
    console.error('Erro ao reabrir atendimento:', error)
    toast.error('O atendimento não foi reaberto porque a conexão caiu. Tente de novo.')
  } finally {
    reopeningAppointmentId.value = null
  }
}

const deletedVersion = ref(0)

const askDelete = appointment => openAsk({
  title: 'Excluir este atendimento?', description: 'O prontuário e os pagamentos dele saem junto. Dá para restaurar depois.',
  confirmLabel: 'Excluir', cancelLabel: 'Cancelar', variant: 'dangerous', run: () => deleteAppointment(appointment),
})
async function deleteAppointment(appointment) {
  const result = await appointmentsStore.deleteAppointment(appointment._id)
  if (result.success) {
    toast.success('Atendimento excluído!')
    deletedVersion.value += 1
    await appointmentsStore.fetchAppointmentsByPatient(patient.value._id)
  } else {
    toast.error(apiMessage(result.error, 'Não foi possível excluir o atendimento. Tente novamente.'))
  }
}
</script>

<template>
  <div class="patient-detail-view">
    <CreateAppointmentModal
      v-if="isCreateAppointmentModalOpen"
      :initial-data="{ patient }"
      @close="isCreateAppointmentModalOpen = false"
      @saved="appointmentsStore.fetchAppointmentsByPatient(patient._id)"
    />
    <AssignAnamnesisModal
      v-if="isAssignModalOpen"
      :patient-id="patient?._id"
      @close="isAssignModalOpen = false"
      @saved="handleAnamnesisAssigned"
    />
    <AppConfirmDialog
      v-model="isAskOpen"
      :title="ask?.title || ''"
      :description="ask?.description"
      :confirm-label="ask?.confirmLabel"
      :cancel-label="ask?.cancelLabel"
      :variant="ask?.variant || 'primary'"
      :loading="isRunning"
      @confirm="confirmAsk"
    />
    <PdfPreviewModal
      v-if="pdfPreview.url"
      :pdf-url="pdfPreview.url"
      :file-name="pdfPreview.name"
      @close="pdfPreview = { url: null, name: null }"
    />
    <AddProcedureModal
      v-if="isAddProcedureModalOpen"
      :subtitle="patient?.name || ''"
      :is-loading="isAddingProcedure"
      :submit-error="addProcedureError"
      @close="isAddProcedureModalOpen = false; addProcedureError = null"
      @dismiss-error="addProcedureError = null"
      @save="handleAddProcedure"
    />
    <AppointmentDetailsModal
      v-if="isAppointmentModalOpen && selectedAppointment"
      :event="selectedAppointment"
      :has-previous="false"
      :has-next="false"
      :current-index="0"
      :total-count="1"
      @close="closeAppointmentModal"
    />

    <!-- Carregando, a ficha já tem a forma final: menu e títulos aparecem na hora e só os dados piscam. -->
    <div v-if="patient || patientsStore.isLoading" class="patient-layout" :aria-busy="!patient">
      <div class="side">
        <PatientHeader :compact="activeTab !== 'details'" :patient="summary" :show-visits="canSeeVisits" :visits-loading="visitsLoading" @back="goBack" @next="openAppointmentModal(summary.nextAppointment)">
          <template #primary>
            <PatientNextStep size="md" :patient="summary" @view="openAppointmentModal(summary.nextAppointment)" @schedule="isCreateAppointmentModalOpen = true" />
          </template>
          <template #menu>
            <AppDropdownActions v-if="can('pacientes.edit') || canAssign" menu-width="220px">
              <template #icon><AnimatedIcon name="more" :size="20" /></template>
              <template #default="{ close }">
                <button v-if="can('pacientes.edit')" type="button" class="dropdown-item" @click="close(); startEditing()"><AnimatedIcon name="edit" :size="16" />Editar cadastro</button>
                <button v-if="canAssign" type="button" class="dropdown-item" @click="close(); openAssign()"><AnimatedIcon name="anamnesis" :size="16" />Aplicar anamnese</button>
              </template>
            </AppDropdownActions>
          </template>
        </PatientHeader>
        <PatientTabs v-model="activeTab" :tabs="patientTabs" :counts="patient ? tabCounts : {}" :inert="!patient" />
      </div>
        <div v-if="!patient" class="tab-content unified-card is-bare" role="status" aria-label="Carregando paciente">
          <div class="unified-card-content"><PatientMediaGallery v-if="activeTab === 'media'" inert /><div v-else class="details-tab">
            <PatientDetailsTab v-if="activeTab === 'details'" inert :appointments="canSeeVisits ? [] : null" :anamneses="can('anamneses.view') ? [] : null" visits-loading anamneses-loading />
            <PatientAnamnesesTab v-else-if="activeTab === 'anamneses'" inert loading />
            <PatientHistoryTab v-else-if="activeTab === 'history'" inert loading />
            <PatientNotes v-else-if="activeTab === 'notes'" inert loading />
            <PatientProceduresTab v-else-if="activeTab === 'procedures'" inert loading />
            <PatientBudgetsTab v-else-if="activeTab === 'budgets'" inert loading />
            <PatientConsentTermsTab v-else-if="activeTab === 'termos'" inert loading />
            <PatientPlanningTab v-else-if="activeTab === 'facial-planning'" inert loading />
          </div></div>
        </div>
        <div v-else class="tab-content unified-card is-bare">
          <Transition name="fade" mode="out-in">
            <div :key="activeTab" class="unified-card-content">
            <PatientMediaGallery v-if="activeTab === 'media' && can('galeria.view')" :patient-id="patient._id" />
            <div v-if="activeTab === 'details' && can('pacientes.view')" class="details-tab">
              <PatientEditForm v-if="isEditing" :patient="patient" :field="editField" @close="isEditing = false" />
              <PatientDetailsTab
                v-else
                :patient="patient"
                :appointments="canSeeVisits ? appointmentsStore.patientAppointments : null"
                :anamneses="can('anamneses.view') ? recentAnamneses : null"
                :visits-loading="visitsLoading"
                :anamneses-loading="anamnesisStore.isLoading"
                :can-edit="can('pacientes.edit')"
                :can-assign="canAssign"
                :can-see-history="can('prontuarios.view')"
                :can-schedule="can('atendimentos.create')"
                @schedule="isCreateAppointmentModalOpen = true"
                @edit="startEditing"
                @visit="openAppointmentModal"
                @anamnesis="openAnamnesis"
                @assign="openAssign()"
                @go="activeTab = $event"
              />
            </div>

            <PatientAnamnesesTab
              v-if="activeTab === 'anamneses' && can('anamneses.view')"
              v-model:selected="selectedAnamnesis"
              :items="anamnesisRows"
              :loading="anamnesisStore.isLoading"
              :reloading="isReloadingAnamneses"
              :can-assign="canAssign"
              :generating-pdf-id="generatingPdfId"
              @assign="openAssign"
              @reload="reloadAnamneses"
              :resending-id="resendingId"
              @resend="askResend"
              @download-pdf="handleGeneratePdf"
            />

            <PatientHistoryTab
              v-if="activeTab === 'history' && can('prontuarios.view')"
              :patient-id="patient._id"
              :visits="patientHistory"
              :loading="visitsLoading"
              :can-open-record="can('atendimentos.iniciar')"
              :can-reopen="can('atendimentos.edit')"
              :can-delete="can('atendimentos.delete')"
              :can-schedule="can('atendimentos.create')"
              :busy-id="reopeningAppointmentId"
              :deleted-version="deletedVersion"
              @view="openAppointmentModal"
              @record="router.push(`/atendimentos/${$event._id}/patient/${patient._id}`)"
              @reopen="askReopen"
              @delete="askDelete"
              @schedule="isCreateAppointmentModalOpen = true"
              @restored="appointmentsStore.fetchAppointmentsByPatient(patient._id)"
            />

            <PatientProceduresTab
              v-if="activeTab === 'procedures' && can('pacientes.view')"
              v-model:selected="selectedProcedure"
              :groups="procedureGroups"
              :can-add="can('prontuarios.edit')"
              @add="isAddProcedureModalOpen = true"
              @view="openAppointmentModal"
            />
            <PatientNotes v-if="activeTab === 'notes' && can('pacientes.view')" :patient-id="patient._id" :can-edit="can('pacientes.edit')" :drafts="noteDrafts" @ask="openAsk" />
            <PatientBudgetsTab v-if="activeTab === 'budgets' && can('orcamentos.view')" :patient-id="patient._id" :patient-name="patient.name" @ask="openAsk" />
            <PatientPlanningTab v-if="activeTab === 'facial-planning' && can('planejamento_facial.view')" :patient-id="patient._id" :gender="patient.gender" />
            <PatientConsentTermsTab v-if="activeTab === 'termos' && can('termos.view')" :patient-id="patient._id" :patient-name="patient.name" @ask="openAsk" />
            </div>
          </Transition>
        </div>
    </div>
  </div>
</template>

<style scoped src="./PatientDetailView.css"></style>

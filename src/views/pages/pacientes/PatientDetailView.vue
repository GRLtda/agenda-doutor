<script setup>
import { usePermissions } from '@/composables/usePermissions'
import { useMoneyMask } from '@/composables/useMoneyMask'
import { ref, onMounted, computed, nextTick, watch } from 'vue'
import { useRoute, useRouter, onBeforeRouteUpdate } from 'vue-router'
import { usePatientsStore } from '@/stores/patients'
import { useAnamnesisStore } from '@/stores/anamnesis'
import { useAppointmentsStore } from '@/stores/appointments'
import { apiMessage } from '@/utils/apiError'
import { useAuthStore } from '@/stores/auth'
import { usePermissionsStore } from '@/stores/permissions'
import { allowedPatientTabs } from '@/permissions/routeAccess'
import { useToast } from '@/lib/toast'
import { formatPhone } from '@/directives/phone-mask.js'
import { formatCPF } from '@/directives/cpf-mask.js'

import VueDatePicker from '@vuepic/vue-datepicker'
import '@vuepic/vue-datepicker/dist/main.css'
import { useStatusBadge } from '@/composables/useStatusBadge'

import {
  ArrowLeft,
  Edit,
  X,
  Clipboard,
  FileText,
  History,
  Eye,
  ClipboardList,
  MapPin,
  ClipboardPlus,
  CalendarPlus,
  AlertTriangle,
  Stethoscope,
  Trash2,
  MessageSquare,
  Receipt,
  FileSignature,
  RotateCcw,
  Syringe,
  Calendar,
  Activity,
  Briefcase,
  Play,
  Folder,
  Plus,
  RefreshCw
} from 'lucide-vue-next'
import DeletedAppointments from '@/components/pages/pacientes/DeletedAppointments.vue'
import FormInput from '@/components/global/FormInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientAnamnesesTable from '@/components/pages/pacientes/PatientAnamnesesTable.vue'
import PatientPhoneDisplay from '@/components/global/PatientPhoneDisplay.vue'
import PhoneInputWithDDI from '@/components/global/PhoneInputWithDDI.vue'
import { fetchAddressByCEP } from '@/api/external'
import AssignAnamnesisModal from '@/components/pages/pacientes/modals/AssignAnamnesisModal.vue'
import AnamnesisAnswersModal from '@/components/pages/dashboard/AnamnesisAnswersModal.vue'
import CreateAppointmentModal from '@/components/pages/dashboard/CreateAppointmentModal.vue'
import AppointmentDetailsModal from '@/components/pages/dashboard/AppointmentDetailsModal.vue'
import PdfPreviewModal from '@/components/pages/pacientes/modals/PdfPreviewModal.vue'
import AddProcedureModal from '@/components/modals/AddProcedureModal.vue'
import PatientTabHeader from '@/components/pages/pacientes/PatientTabHeader.vue'
import { lazyComponent } from '@/utils/lazyComponent'
const PatientNotesTab = lazyComponent(() => import('@/components/pages/pacientes/PatientNotesTab.vue'))
import PatientBudgetsTab from '@/components/pages/pacientes/PatientBudgetsTab.vue'
import PatientConsentTermsTab from '@/components/pages/pacientes/PatientConsentTermsTab.vue'
import FacialPlanningHofTab from '@/components/pages/pacientes/FacialPlanningHofTab.vue'
import PatientMediaGallery from '@/views/pages/pacientes/components/PatientMediaGallery.vue'
import { formatCurrency } from '@/utils/format'

// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()
const { maskMoney, canSeeValues } = useMoneyMask()

const route = useRoute()
const router = useRouter()
const patientsStore = usePatientsStore()
const anamnesisStore = useAnamnesisStore()
const appointmentsStore = useAppointmentsStore()
const authStore = useAuthStore()
const toast = useToast()

const isEditing = ref(false)
const isAssignModalOpen = ref(false)
const editablePatient = ref(null)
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

// No celular a barra de abas rola de lado: traz a aba aberta para o centro.
const tabBarRef = ref(null)
watch([activeTab, tabBarRef], async () => {
  await nextTick()
  const bar = tabBarRef.value
  const tab = bar?.querySelector('.patient-tab-button.active')
  if (!tab || bar.scrollWidth <= bar.clientWidth) return
  bar.scrollLeft += tab.getBoundingClientRect().left - bar.getBoundingClientRect().left - (bar.clientWidth - tab.offsetWidth) / 2
}, { flush: 'post' })

async function startEditing() {
  if (activeTab.value !== 'details') {
    await router.push({
      name: 'detalhes-paciente',
      params: { id: patient.value?._id || route.params.id },
      query: route.query,
    })
  }

  editablePatient.value = JSON.parse(JSON.stringify({
    ...patient.value,
    address: patient.value.address || {},
  }))
  isEditing.value = true
}
const viewingAnamnesis = ref(null)
const isCreateAppointmentModalOpen = ref(false)
const pdfPreview = ref({ url: null, name: null })
const generatingPdfId = ref(null) // ID da anamnese que está gerando PDF

// Estado para o modal de detalhes do atendimento
const isAppointmentModalOpen = ref(false)
const selectedAppointment = ref(null)

// Estado para controlar loading de reabrir atendimento (apenas o card específico)
const reopeningAppointmentId = ref(null)

const patient = computed(() => patientsStore.selectedPatient)
const clinic = computed(() => authStore.user?.clinic)
const answeredAnamneses = computed(() => anamnesisStore.answeredAnamneses || [])
const pendingAnamneses = computed(() => anamnesisStore.pendingAnamneses || [])
const expiredAnamneses = computed(() => anamnesisStore.expiredAnamneses || [])
const showExpiredAnamneses = ref(false)
const patientHistory = computed(() =>
  (appointmentsStore.patientAppointments || []).filter(app => app.status !== 'Agendado')
)

const genderOptions = [
  { value: 'Masculino', label: 'Masculino' },
  { value: 'Feminino', label: 'Feminino' },
  { value: 'Outro', label: 'Outro' },
]

// Abas sem permissão nem aparecem (docs/permissoes.md). A URL também é validada no router.
const allPatientTabs = [
  { value: 'details', label: 'Detalhes', icon: ClipboardList },
  { value: 'anamneses', label: 'Anamneses', icon: FileText },
  { value: 'history', label: 'Histórico', icon: History },
  { value: 'procedures', label: 'Procedimentos', icon: Stethoscope },
  { value: 'notes', label: 'Anotações', icon: MessageSquare },
  { value: 'budgets', label: 'Orçamentos', icon: Receipt },
  { value: 'facial-planning', label: 'Planejamento Facial', icon: Syringe },
  { value: 'termos', label: 'Termos', icon: FileSignature },
  { value: 'media', label: 'Galeria', icon: Folder },
]
const permissionsStore = usePermissionsStore()
const patientTabs = computed(() => allowedPatientTabs(allPatientTabs, permissionsStore))

const referralSourceOptions = [
  { value: 'Facebook', label: 'Facebook' },
  { value: 'Instagram', label: 'Instagram' },
  { value: 'Indicação de amigo', label: 'Indicação de amigo' },
  { value: 'Google', label: 'Google' },
  { value: 'Outros', label: 'Outros' },
]

const lastAppointment = computed(() => {
  if (patientHistory.value && patientHistory.value.length > 0) {
    return [...patientHistory.value].sort(
      (a, b) => new Date(b.startTime) - new Date(a.startTime),
    )[0]
  }
  return null
})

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
    await patientsStore.fetchPatientById(patientId)
    await anamnesisStore.fetchAnamnesisForPatient(patientId)
    await appointmentsStore.fetchAppointmentsByPatient(patientId)
}

async function handleAnamnesisAssigned() {
  await anamnesisStore.fetchAnamnesisForPatient(route.params.id)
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


// CORREÇÃO: Formata a data para YYYY-MM-DD no modo edição
watch(patient, (newVal) => {
  if (newVal) {
    editablePatient.value = JSON.parse(JSON.stringify({
      ...newVal,
      address: newVal.address || {},
      birthDate: newVal.birthDate,
    }))
  }
})

watch(
  () => editablePatient.value?.address?.cep,
  async (newCep) => {
    if (newCep && editablePatient.value) {
      const numericCep = newCep.replace(/\D/g, '')
      if (numericCep.length === 8) {
        const address = await fetchAddressByCEP(numericCep)
        if (address) {
          editablePatient.value.address = {
            ...editablePatient.value.address,
            street: address.street,
            district: address.neighborhood,
            city: address.city,
            state: address.state,
            // Garante que o complemento existente seja mantido
            complement: editablePatient.value.address.complement || '',
          }
        }
      }
    }
  },
)

function cancelEditing() {
  isEditing.value = false
  // Reverte para o estado original
  editablePatient.value = JSON.parse(JSON.stringify(patient.value))
}

// Mensagens da API nos campos do formulário; somem quando a pessoa edita o campo.
const editableErrorFields = ['name', 'cpf', 'phone', 'email']
const editErrors = ref({})
editableErrorFields.forEach((field) => watch(() => editablePatient.value?.[field], () => { delete editErrors.value[field] }))

async function handleSaveChanges() {
  const payload = JSON.parse(JSON.stringify(editablePatient.value))

  editErrors.value = {}
  const { success, error, fieldErrors } = await patientsStore.updatePatient(patient.value._id, payload)
  if (success) {
    toast.success('Paciente atualizado com sucesso!')
    isEditing.value = false
    await patientsStore.fetchPatientById(patient.value._id)
  } else {
    // Erro de campo aparece no próprio input; o resto, em aviso.
    editErrors.value = Object.fromEntries(Object.entries(fieldErrors || {}).filter(([field]) => editableErrorFields.includes(field)))
    if (!Object.keys(editErrors.value).length) toast.error(error)
  }
}

const formattedBirthDate = computed(() => {
  if (patient.value?.birthDate) {
    return new Date(patient.value.birthDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
  }
  return ''
})

function formatSimpleDate(dateString) {
  if (!dateString) return ''

  // If it's a date string (YYYY-MM-DD)
  if (dateString.length === 10 && dateString.includes('-')) {
    const [year, month, day] = dateString.split('-').map(Number)
    return new Date(year, month - 1, day).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    })
  }

  // Fallback for full ISO strings with time
  return new Date(dateString).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
}

function getAnamnesisTemplateName(anamnesis) {
  return (
    anamnesis?.template?.name ||
    anamnesis?.templateName ||
    anamnesis?.template?.title ||
    'Modelo não encontrado'
  )
}

function handleCopyLink(token) {
  if (!token) {
    toast.error('Token inválido ou não encontrado.');
    return;
  }
  const link = `${window.location.origin}/anamnese/${token}`

  if (navigator.clipboard) {
    navigator.clipboard.writeText(link).then(() => {
      toast.info('Link de resposta copiado!')
    }).catch(err => {
      console.error('Falha ao copiar: ', err)
      toast.error('Erro ao copiar link.')
    })
  } else {
     // Fallback
      const textArea = document.createElement("textarea");
      textArea.value = link;
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      try {
        document.execCommand('copy');
        toast.info('Link de resposta copiado!')
      } catch (err) {
        console.error('Fallback: Oops, unable to copy', err);
        toast.error('Erro ao copiar link.')
      }
      document.body.removeChild(textArea);
  }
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

// FUNÇÃO AUXILIAR PARA TRATAR VALORES VAZIOS
function displayValue(value) {
  return value && String(value).trim() !== '' ? value : 'Não informado'
}

// COMPUTED PROPERTY: Verifica quais informações opcionais estão faltando
const missingInfo = computed(() => {
  if (!patient.value) return []

  const missing = []
  const p = patient.value
  const address = p.address || {}

  // Dados Pessoais Opcionais
  if (!p.cpf || p.cpf.replace(/\D/g, '').length < 11) {
    missing.push('CPF')
  }
  if (!p.email || p.email.trim() === '') {
    missing.push('E-mail')
  }

  // Endereço (Consideramos incompleto se não tiver rua)
  if (!address.street || address.street.trim() === '') {
    missing.push('Endereço (Rua, Número, CEP)')
  } else {
    // Se a rua existe, verificamos o complemento separadamente
    if (!address.complement || address.complement.trim() === '') {
      missing.push('Complemento do Endereço')
    }
  }

  return missing
})

// --- PROCEDIMENTOS ---
const isAddProcedureModalOpen = ref(false)
const isAddingProcedure = ref(false)
const addProcedureError = ref(null)
const currentPatientId = computed(() => patient.value?._id || route.params.id)

// Sem financeiro.valores a API remove os campos: mostra "*" (nunca "R$ 0,00"/"R$ NaN").
const money = (value) => maskMoney(value, (v) => (v == null || Number.isNaN(Number(v)) ? '—' : formatCurrency(Number(v))))
const historyTotal = (item) => (item.procedures || []).reduce((sum, p) => sum + (Number(p.finalValue) || 0), 0)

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
    toast.success('Procedimento adicionado com sucesso!')
    isAddProcedureModalOpen.value = false
    // Não precisamos recarregar tudo, pois o addProcedureToPatient atualiza o selectedPatient
  } else {
    // O painel mostra o motivo no rodapé, com os valores preenchidos.
    addProcedureError.value = { message: patientsStore.error || 'Não foi possível adicionar agora. Tente de novo em alguns segundos.' }
  }
}

async function handleDeleteProcedure(procedure) {
  if (!confirm('Tem certeza que deseja remover este procedimento?')) {
    return
  }

  const result = await patientsStore.removeProcedureFromPatient(patient.value._id, procedure._id)
  if (result.success) {
    toast.success('Procedimento removido com sucesso!')
    // Sucesso (store já atualizou o patient local)
  } else {
    toast.error(result.error || 'Erro ao remover procedimento.')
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

async function reopenAppointment(appointment) {
  if (!confirm('Deseja reabrir este atendimento? Isso permitirá alterá-lo novamente.')) {
    return
  }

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

async function deleteAppointment(appointment) {
  if (!confirm('Excluir este atendimento? O prontuário e os pagamentos dele saem junto e voltam se você restaurar.')) {
    return
  }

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
      @close="isCreateAppointmentModalOpen = false"
    />
    <AssignAnamnesisModal
      v-if="isAssignModalOpen"
      :patient-id="patient?._id"
      @close="isAssignModalOpen = false"
      @saved="handleAnamnesisAssigned"
    />
    <AnamnesisAnswersModal
      v-if="viewingAnamnesis"
      :anamnesis="viewingAnamnesis"
      :is-open="!!viewingAnamnesis"
      :is-editing="false"
      @close="viewingAnamnesis = null"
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

    <div v-if="patientsStore.isLoading && !patient" class="patient-loading" role="status" aria-label="Carregando paciente" aria-busy="true">
      <div aria-hidden="true">
        <div class="patient-header">
          <div class="patient-info patient-loading-info">
            <AppSkeleton width="64px" height="64px" border-radius="50%" class="patient-loading-avatar" />
            <div class="patient-title-wrapper patient-loading-lines">
              <AppSkeleton width="80%" height="2rem" />
              <AppSkeleton width="60%" height="1rem" />
            </div>
          </div>
          <div class="header-actions">
            <AppSkeleton height="38px" width="170px" />
            <AppSkeleton height="38px" width="100px" />
          </div>
        </div>
        <div class="patient-tab-layout">
          <div class="patient-tab-sidebar">
            <div v-for="tab in patientTabs" :key="tab.value" class="patient-tab-button">
              <AppSkeleton width="18px" height="18px" />
              <AppSkeleton width="100px" height="1rem" />
            </div>
          </div>
          <div class="tab-content unified-card">
            <div class="unified-card-content patient-details-readonly">
              <section v-for="section in 3" :key="section" class="card-section">
                <AppSkeleton width="45%" height="1.25rem" class="section-title" />
                <div class="section-content grid-2-cols">
                  <div v-for="field in 4" :key="field" class="patient-loading-lines">
                    <AppSkeleton width="35%" height="0.75rem" />
                    <AppSkeleton width="75%" height="1.125rem" />
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-else-if="patient">
      <header class="patient-header">
        <div class="patient-info-card">
          <div class="patient-info">
            <div class="patient-avatar">
              {{ patient.name.charAt(0) }}
            </div>
            <div class="patient-title-wrapper">
              <div class="name-and-status">
                <h1 class="patient-name">
                  {{ patient.name }}<template v-if="patient.nickname"> ({{ patient.nickname }})</template>
                </h1>
                <div v-if="missingInfo.length > 0" class="missing-info-badge" :title="`Faltam: ${missingInfo.join(', ')}`">
                    <AlertTriangle :size="20" />
                    <div class="missing-info-tooltip">
                        <span class="tooltip-title">Faltam informações:</span>
                        <ul class="tooltip-list">
                            <li v-for="item in missingInfo" :key="item">{{ item }}</li>
                        </ul>
                    </div>
                </div>
              </div>
              <div class="patient-meta">
                <PatientPhoneDisplay :phone="patient.phone" :country-code="patient.countryCode" />
              </div>
            </div>
          </div>
        </div>
        <div class="header-actions">
          <AppButton v-if="can('anamneses.edit') && can('anamneses.view')" @click="isAssignModalOpen = true" variant="secondary">
            <Clipboard :size="16" />
            Aplicar Anamnese
          </AppButton>
          <AppButton v-if="can('pacientes.edit')" @click="isEditing ? cancelEditing() : startEditing()" :variant="isEditing ? 'outline' : 'primary'">
            <X v-if="isEditing" :size="16" />
            <Edit v-else :size="16" />
            {{ isEditing ? 'Cancelar' : 'Editar' }}
          </AppButton>
        </div>
      </header>

      <div class="patient-tab-layout">
        <aside ref="tabBarRef" class="patient-tab-sidebar" aria-label="Navegação do paciente">
          <button
            v-for="tab in patientTabs"
            :key="tab.value"
            type="button"
            class="patient-tab-button"
            :class="{ active: activeTab === tab.value }"
            @click="activeTab = tab.value"
          >
            <component :is="tab.icon" :size="18" />
            <span>{{ tab.label }}</span>
          </button>
        </aside>

        <div class="tab-content unified-card">
          <Transition name="fade" mode="out-in">
            <div :key="activeTab" class="unified-card-content">
            <div v-if="activeTab === 'media' && can('galeria.view')">
                <PatientMediaGallery :patient-id="patient._id" />
            </div>
            <div v-if="activeTab === 'details' && can('pacientes.view')">
              <div class="tab-header-block">
                <PatientTabHeader
                  :icon="ClipboardList"
                  title="Detalhes do paciente"
                  subtitle="Dados pessoais, endereço e atendimentos recentes."
                />
              </div>
              <div v-if="isEditing && editablePatient">
                <form class="patient-edit-form" @submit.prevent="handleSaveChanges">
                  <section class="card-section">
                    <h3 class="section-title"><ClipboardList class="title-icon" :size="18" /> Dados Pessoais</h3>
                    <div class="section-content grid-2-cols">
                      <FormInput
                        v-model="editablePatient.name"
                        :error="editErrors.name"
                        label="Nome Completo"
                        placeholder="Nome do paciente"
                        required
                      />
                      <FormInput
                        v-model="editablePatient.nickname"
                        label="Apelido"
                        placeholder="Como prefere ser chamado"
                      />
                      <!-- Campo de Data com VueDatePicker -->
                      <div class="form-group">
                        <label class="form-label">Data de Nascimento</label>
                        <VueDatePicker
                          v-model="editablePatient.birthDate"
                          locale="pt-BR"
                          format="dd/MM/yyyy"
                          auto-apply
                          :enable-time-picker="false"
                          :teleport="true"
                          placeholder="dd/mm/aaaa"
                          model-type="yyyy-MM-dd"
                          :clearable="false"
                        >
                          <template #trigger>
                            <div class="custom-date-trigger">
                              <span v-if="editablePatient.birthDate">{{ formatSimpleDate(editablePatient.birthDate) }}</span>
                              <span v-else class="placeholder-text">dd/mm/aaaa</span>
                              <Calendar :size="16" class="icon-slate" />
                            </div>
                          </template>
                        </VueDatePicker>
                      </div>

                      <FormInput
                        v-model="editablePatient.cpf"
                        :error="editErrors.cpf"
                        label="CPF"
                        placeholder="000.000.000-00"
                        cpf-mask
                      />
                      <div class="phone-input-wrapper">
                        <PhoneInputWithDDI
                          v-model="editablePatient.phone"
                          v-model:countryCode="editablePatient.countryCode"
                          :error="editErrors.phone"
                          label="Telefone"
                          required
                        />
                      </div>
                      <FormInput
                        v-model="editablePatient.email"
                        :error="editErrors.email"
                        label="E-mail"
                        placeholder="email@exemplo.com"
                        type="email"
                      />
                      <StyledSelect
                        v-model="editablePatient.gender"
                        label="Gênero"
                        :options="genderOptions"
                      />
                      <StyledSelect
                        v-model="editablePatient.referralSource"
                        label="Origem do paciente"
                        :options="referralSourceOptions"
                        placeholder="Selecione a origem"
                      />
                    </div>
                  </section>

                  <div class="divider"></div>

                  <section class="card-section">
                    <h3 class="section-title"><MapPin class="title-icon" :size="18" /> Endereço</h3>
                    <div class="section-content grid-2-cols">
                      <FormInput v-model="editablePatient.address.cep" label="CEP" />
                      <FormInput
                        v-model="editablePatient.address.street"
                        label="Rua / Logradouro"
                      />
                      <FormInput v-model="editablePatient.address.number" label="Número" />
                      <FormInput
                        v-model="editablePatient.address.complement"
                        label="Complemento (Opcional)"
                      />
                      <FormInput v-model="editablePatient.address.district" label="Bairro" />
                      <FormInput v-model="editablePatient.address.city" label="Cidade" />
                      <FormInput v-model="editablePatient.address.state" label="Estado" />
                    </div>
                  </section>

                  <footer class="edit-form-footer">
                    <AppButton @click="cancelEditing" type="button" variant="secondary">
                      Cancelar
                    </AppButton>
                    <AppButton type="submit" variant="primary">Salvar Alterações</AppButton>
                  </footer>
                </form>
              </div>
              <div v-else class="patient-details-readonly">
                <section class="card-section">
                  <h3 class="section-title"><ClipboardList class="title-icon" :size="18" /> Dados Pessoais</h3>
                  <div class="section-content grid-2-cols">
                    <div class="detail-item">
                      <span class="label">Data de Nasc.</span>
                      <strong class="value">{{ formattedBirthDate || 'Não informado' }}</strong>
                    </div>
                    <div class="detail-item">
                      <span class="label">Apelido</span>
                      <strong class="value">{{ displayValue(patient.nickname) }}</strong>
                    </div>
                    <div class="detail-item">
                      <span class="label">Gênero</span>
                      <strong class="value">{{ patient.gender || 'Não informado' }}</strong>
                    </div>
                    <div class="detail-item">
                      <span class="label">Origem</span>
                      <strong class="value">{{ displayValue(patient.referralSource) }}</strong>
                    </div>
                    <div class="detail-item">
                      <span class="label">CPF</span>
                      <strong class="value">{{ displayValue(formatCPF(patient.cpf)) }}</strong
                      >
                    </div>
                    <div class="detail-item">
                      <span class="label">Telefone</span>
                      <strong class="value" :class="{ 'text-red-500 flex items-center gap-1': patient.isInvalidWhatsapp }">
                          <PatientPhoneDisplay :phone="patient.phone" :country-code="patient.countryCode" />
                          <div v-if="patient.isInvalidWhatsapp" class="invalid-whatsapp-badge" title="Este número não possui WhatsApp ou é inválido.">
                             <AlertTriangle class="title-icon" :size="14" />
                             <span class="text-xs">Inválido</span>
                          </div>
                      </strong>
                    </div>
                    <div class="detail-item">
                      <span class="label">E-mail</span>
                      <strong class="value">{{ displayValue(patient.email) }}</strong
                      >
                    </div>
                  </div>
                </section>

                <div class="divider"></div>

                <section class="card-section">
                  <h3 class="section-title"><MapPin class="title-icon" :size="18" /> Endereço</h3>
                  <div
                    v-if="patient.address && patient.address.street"
                    class="section-content grid-2-cols"
                  >
                    <div class="detail-item">
                      <span class="label">Logradouro</span>
                      <strong class="value"
                        >{{ patient.address.street || 'Não informado' }}, {{ patient.address.number || 'S/N' }}</strong
                      >
                    </div>
                    <div class="detail-item">
                      <span class="label">Complemento</span>
                      <strong class="value">{{ displayValue(patient.address.complement) }}</strong
                      >
                    </div>
                    <div class="detail-item">
                      <span class="label">Bairro</span>
                      <strong class="value">{{ displayValue(patient.address.district) }}</strong
                      >
                    </div>
                    <div class="detail-item">
                      <span class="label">Cidade / Estado</span>
                      <strong class="value"
                        >{{ patient.address.city || 'Não informado' }} - {{ patient.address.state || 'UF' }}</strong
                      >
                    </div>
                    <div class="detail-item">
                      <span class="label">CEP</span>
                      <strong class="value">{{ displayValue(patient.address.cep) }}</strong
                      >
                    </div>
                  </div>
                  <div v-else>
                    <p class="empty-list-message">Endereço não cadastrado.</p>
                  </div>
                </section>

                <div class="divider"></div>

                <section class="card-section">
                  <h3 class="section-title"><History class="title-icon" :size="18" /> Histórico Recente</h3>
                  <div class="section-content">
                    <div v-if="lastAppointment" class="last-appointment-item">
                      <span class="label">Último Atendimento</span>
                      <div class="value-with-badge">
                        <strong>{{ formatSimpleDate(lastAppointment.startTime) }}</strong>
                        <span
                          :class="useStatusBadge(lastAppointment.status).badgeClass"
                          :style="useStatusBadge(lastAppointment.status).badgeStyle"
                          >{{ useStatusBadge(lastAppointment.status).displayText }}</span
                        >
                      </div>
                    </div>
                    <p v-else class="empty-list-message">Nenhum atendimento anterior registrado.</p>
                  </div>
                </section>
              </div>
            </div>

            <div v-if="activeTab === 'anamneses' && can('anamneses.view')" class="card-section">
              <PatientTabHeader
                :icon="FileText"
                title="Anamneses"
                subtitle="Fichas respondidas, pendentes e expiradas do paciente."
              >
                <template #actions>
                  <AppButton
                    v-if="expiredAnamneses.length > 0"
                    variant="default"
                    size="sm"
                    :aria-pressed="showExpiredAnamneses"
                    @click="showExpiredAnamneses = !showExpiredAnamneses"
                  >
                    <AlertTriangle :size="16" />
                    {{ showExpiredAnamneses ? 'Ocultar' : 'Mostrar' }} expiradas ({{ expiredAnamneses.length }})
                  </AppButton>
                  <AppButton
                    variant="default"
                    size="sm"
                    :disabled="isReloadingAnamneses"
                    :aria-busy="isReloadingAnamneses"
                    title="Recarregar anamneses"
                    aria-label="Recarregar anamneses"
                    @click="reloadAnamneses"
                  >
                    <RefreshCw :size="16" :class="{ spinning: isReloadingAnamneses }" />
                  </AppButton>
                  <AppButton v-if="can('anamneses.edit')" variant="primary" size="sm" @click="isAssignModalOpen = true">
                    <Plus :size="16" />
                    Aplicar Anamnese
                  </AppButton>
                </template>
              </PatientTabHeader>
              <PatientAnamnesesTable
                :answered="answeredAnamneses"
                :pending="pendingAnamneses"
                :expired="expiredAnamneses"
                :show-expired="showExpiredAnamneses"
                :loading="anamnesisStore.isLoading"
                :generating-pdf-id="generatingPdfId"
                :get-name="getAnamnesisTemplateName"
                @view="viewingAnamnesis = $event"
                @download-pdf="handleGeneratePdf"
                @copy-link="handleCopyLink"
                @assign="isAssignModalOpen = true"
              />
            </div>

            <div v-if="activeTab === 'history' && can('prontuarios.view')" class="card-section">
              <div class="history-section">
                <PatientTabHeader
                  :icon="History"
                  title="Histórico de Atendimentos"
                  subtitle="Atendimentos anteriores deste paciente."
                />
                <div v-if="appointmentsStore.isLoading" class="loading-state">
                  Carregando histórico...
                </div>
                <div v-else-if="patientHistory.length > 0" class="history-grid">
                  <div
                    v-for="item in patientHistory"
                    :key="item._id"
                    class="history-card"
                    @click="openAppointmentModal(item)"
                  >
                    <!-- Card Header - Data + Valor + Procedimentos -->
                    <div class="card-header">
                      <div class="card-header-content">
                        <div class="card-header-date">
                          <Calendar :size="14" />
                          <span>{{ formatSimpleDate(item.startTime) }}</span>
                        </div>
                        <div class="card-header-stats">
                          <template v-if="canSeeValues()">
                            <span :class="['card-revenue-inline', { 'zero': historyTotal(item) === 0 }]">
                              {{ item.procedures && item.procedures.length > 0 ? formatCurrency(historyTotal(item)) : 'R$ 0,00' }}
                            </span>
                            <span class="card-divider">•</span>
                          </template>
                          <span class="card-procedures-inline">
                            <Syringe :size="12" />
                            {{ item.procedures?.length || 0 }} proc.
                          </span>
                        </div>
                      </div>
                    </div>

                    <!-- Card Body - Status, Tipo -->
                    <div class="card-body">
                      <div class="card-info-row">
                        <span class="card-label"><Activity :size="12" /> Status</span>
                        <span
                          :class="useStatusBadge(item.status).badgeClass"
                          :style="useStatusBadge(item.status).badgeStyle"
                        >
                          {{ useStatusBadge(item.status).displayText }}
                        </span>
                      </div>
                      <div class="card-info-row">
                        <span class="card-label"><Briefcase :size="12" /> Tipo</span>
                        <span class="card-type">{{ item.type || 'Consulta' }}</span>
                      </div>
                    </div>

                    <!-- Card Footer - Botões de Ação -->
                    <div class="card-footer">
                      <div class="card-footer-actions">
                        <!-- Botão Continuar para Iniciado -->
                        <router-link
                          v-if="item.status === 'Iniciado' && can('atendimentos.iniciar')"
                          :to="reopeningAppointmentId === item._id ? '' : `/atendimentos/${item._id}/patient/${patient._id}`"
                          :class="['btn-footer-action', 'primary', { 'disabled': reopeningAppointmentId === item._id }]"
                          @click.stop
                        >
                          <Play :size="14" />
                          <span>Continuar</span>
                        </router-link>
                        <!-- Botão Reabrir para Realizado -->
                        <button
                          v-if="item.status === 'Realizado' && can('atendimentos.edit')"
                          @click.stop="reopenAppointment(item)"
                          class="btn-footer-action"
                          title="Reabrir Atendimento"
                          :disabled="reopeningAppointmentId === item._id"
                        >
                          <RotateCcw :size="14" :class="{ 'spin': reopeningAppointmentId === item._id }" />
                          <span>{{ reopeningAppointmentId === item._id ? 'Reabrindo...' : 'Reabrir' }}</span>
                        </button>
                        <!-- Botão Ver Relatório para Realizado -->
                        <router-link
                          v-if="item.status === 'Realizado' && can('atendimentos.iniciar')"
                          :to="`/atendimentos/${item._id}/patient/${patient._id}`"
                          class="btn-footer-action primary"
                          @click.stop
                        >
                          <Eye :size="14" />
                          <span>Ver Relatório</span>
                        </router-link>
                      </div>
                      <button
                        v-if="can('atendimentos.delete')"
                        @click.stop="deleteAppointment(item)"
                        class="btn-icon-action delete"
                        title="Excluir Atendimento"
                        :disabled="reopeningAppointmentId === item._id"
                      >
                        <Trash2 :size="14" />
                      </button>
                    </div>
                  </div>
                </div>
                <div v-else class="empty-state-card">
                  <div class="empty-state-icon">
                    <History :size="40" />
                  </div>
                  <h4 class="empty-state-title">Nenhum histórico encontrado</h4>
                  <p class="empty-state-text">
                    Este paciente ainda não possui atendimentos registrados.{{ can('atendimentos.create') ? ' Que tal agendar o primeiro?' : '' }}
                  </p>
                  <AppButton v-if="can('atendimentos.create')" @click="isCreateAppointmentModalOpen = true" variant="secondary">
                    <CalendarPlus :size="16" />
                    Agendar Atendimento
                  </AppButton>
                </div>
                <DeletedAppointments
                  v-if="patient?._id && can('atendimentos.delete')"
                  :patient-id="patient._id"
                  :version="deletedVersion"
                  @restored="appointmentsStore.fetchAppointmentsByPatient(patient._id)"
                />
              </div>
            </div>

            <div v-if="activeTab === 'procedures' && can('pacientes.view')" class="card-section">
              <div class="procedures-section">
                <PatientTabHeader
                  :icon="Stethoscope"
                  title="Procedimentos Realizados"
                  subtitle="Procedimentos registrados para o paciente."
                >
                  <template #actions>
                    <AppButton v-if="can('prontuarios.edit')" variant="primary" @click="isAddProcedureModalOpen = true">
                      <ClipboardPlus :size="16" />
                      Adicionar Procedimento
                    </AppButton>
                  </template>
                </PatientTabHeader>

                <ul v-if="patient.procedures && patient.procedures.length > 0" class="procedures-list">
                  <li v-for="proc in patient.procedures" :key="proc._id" class="procedure-item">
                    <div class="procedure-info">
                      <div class="proc-main">
                        <span class="proc-name">{{ proc.name }}</span>
                      </div>
                      <span class="proc-date">{{ formatSimpleDate(proc.assignedAt) }}</span>
                    </div>
                    <div class="procedure-values">
                      <div v-if="canSeeValues() && proc.discountPercentage > 0" class="discount-tag">
                        -{{ proc.discountPercentage }}%
                      </div>
                      <div class="price-wrapper">
                        <span v-if="canSeeValues() && proc.discountPercentage > 0" class="original-price">
                          {{ money(proc.originalValue) }}
                        </span>
                        <span class="final-price">{{ money(proc.finalValue) }}</span>
                      </div>

                    </div>
                  </li>
                </ul>

                <div v-else class="empty-state-card">
                  <div class="empty-state-icon">
                    <Stethoscope :size="40" />
                  </div>
                  <h4 class="empty-state-title">Nenhum procedimento registrado</h4>
                  <p class="empty-state-text">
                    {{ can('prontuarios.edit') ? 'Adicione procedimentos ao paciente para manter o histórico clínico.' : 'Os procedimentos registrados aparecerão aqui.' }}
                  </p>
                </div>
              </div>
            </div>
            <div v-if="activeTab === 'notes' && can('pacientes.view')" class="card-section">
              <PatientNotesTab :patient-id="patient._id" />
            </div>
            <div v-if="activeTab === 'budgets' && can('orcamentos.view')" class="card-section">
              <PatientBudgetsTab :patient-id="patient._id" />
            </div>
            <div v-if="activeTab === 'facial-planning' && can('planejamento_facial.view')" class="card-section full-width-section facial-tab">
              <PatientTabHeader
                :icon="Syringe"
                title="Planejamento Facial"
                subtitle="Marque no rosto onde cada procedimento será aplicado."
              />
              <div class="facial-tab-body">
                <FacialPlanningHofTab :patient-id="patient._id" :patient-gender="patient.gender" />
              </div>
            </div>
            <div v-if="activeTab === 'termos' && can('termos.view')" class="card-section">
              <PatientConsentTermsTab :patient-id="patient._id" />
            </div>
            </div>
          </Transition>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped src="./PatientDetailView.css"></style>

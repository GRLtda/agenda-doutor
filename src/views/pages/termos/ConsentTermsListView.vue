<script setup>
import AppPagination from '@/components/global/AppPagination.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { useRouter, useRoute } from 'vue-router'
import { useToast } from 'vue-toastification'
import { useDebounceFn } from '@vueuse/core'
import { AlertCircle, CheckCircle, Download, Eye, FileSignature, Filter, Link as LinkIcon, LoaderCircle, Phone, Send, XCircle } from 'lucide-vue-next'
import { useConsentTermsStore } from '@/stores/consent-terms'
import PatientPhoneDisplay from '@/components/global/PatientPhoneDisplay.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import ViewConsentTermModal from '@/components/pages/pacientes/modals/ViewConsentTermModal.vue'

const router = useRouter()
const route = useRoute()
const toast = useToast()
const consentTermsStore = useConsentTermsStore()

const {
  allTermsList,
  allTotal,
  allPage,
  allPages,
  allLimit,
  isLoading,
} = storeToRefs(consentTermsStore)

const searchFilter = ref('')
const selectedStatus = ref('Ativos')
const viewingTerm = ref(null)
const sendingTermId = ref(null)
const downloadingTermId = ref(null)

const statusOptions = [
  { value: 'Ativos', label: 'Excluir Expirados' },
  { value: 'Todos', label: 'Todos os Status' },
  { value: 'Pendente', label: 'Pendente' },
  { value: 'Assinado', label: 'Assinado' },
  { value: 'Expirado', label: 'Expirado' },
]

const hasData = computed(() => allTermsList.value.length > 0)
const showPagination = computed(() => allPages.value > 1)

function loadData() {
  consentTermsStore.fetchAllTerms(
    allPage.value,
    allLimit.value,
    selectedStatus.value,
    searchFilter.value,
  )
}

const handleSearchInput = useDebounceFn(() => {
  allPage.value = 1
  loadData()
}, 500)

watch(selectedStatus, () => {
  allPage.value = 1
  loadData()
})

onMounted(() => {
  if (route.query.status) {
    const validStatuses = statusOptions.map((option) => option.value)
    if (validStatuses.includes(route.query.status)) {
      selectedStatus.value = route.query.status
    }
  }
  loadData()
})

function formatDate(dateString) {
  if (!dateString) return '--'
  try {
    return format(new Date(dateString), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })
  } catch (e) {
    return dateString
  }
}

function getPublicLink(term) {
  if (!term?.termLink) return ''
  return /^https?:\/\//i.test(term.termLink) ? term.termLink : `https://${term.termLink}`
}

async function copyLink(term) {
  const link = getPublicLink(term)
  if (!link) return

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(link)
    } else {
      const textArea = document.createElement('textarea')
      textArea.value = link
      textArea.style.position = 'fixed'
      textArea.style.left = '-999999px'
      textArea.style.top = '-999999px'
      document.body.appendChild(textArea)
      textArea.focus()
      textArea.select()
      const successful = document.execCommand('copy')
      textArea.remove()
      if (!successful) throw new Error('copy command failed')
    }
    toast.success('Link copiado!')
  } catch (err) {
    toast.error('Não foi possível copiar o link.')
  }
}

function goToPatient(patientId) {
  if (patientId) {
    router.push({ name: 'detalhes-paciente', params: { id: patientId } })
  }
}

function openTerm(term) {
  if (!term?.patientId || !term?._id) return
  viewingTerm.value = { patientId: term.patientId, termId: term._id }
}

async function handleDownloadPdf(term) {
  if (!term?.patientId || !term?._id || term.status !== 'Assinado') return
  downloadingTermId.value = term._id
  await consentTermsStore.downloadPdf(term.patientId, term._id, term.templateName || 'termo')
  downloadingTermId.value = null
}

async function handleSendPdf(term) {
  if (!term?.patientId || !term?._id || term.status !== 'Assinado') return
  sendingTermId.value = term._id
  await consentTermsStore.sendPdfToPatient(term.patientId, term._id)
  sendingTermId.value = null
}

function changePage(newPage) {
  if (newPage >= 1 && newPage <= allPages.value) {
    allPage.value = newPage
    loadData()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

</script>

<template>
  <div class="terms-list-container">
    <ViewConsentTermModal
      v-if="viewingTerm"
      :patient-id="viewingTerm.patientId"
      :term-id="viewingTerm.termId"
      @close="viewingTerm = null"
    />

    <header class="page-header">
      <div>
        <h1 class="page-title">Termos</h1>
        <p class="page-subtitle">
          Acompanhe todos os termos enviados, pendentes e assinados da clínica
        </p>
      </div>

      <div class="header-actions">
        <StyledSelect v-model="selectedStatus" :options="statusOptions" class="status-filter" prefix="Status:" :prefix-icon="Filter" />

        <AppSearchInput
          v-model="searchFilter"
          class="search-bar"
          placeholder="Buscar por paciente ou modelo..."
          @update:model-value="handleSearchInput"
        />
      </div>
    </header>

    <div class="list-wrapper">
      <div v-if="isLoading && !hasData" class="state-container">
        <LoaderCircle :size="40" class="animate-spin text-blue-500" />
        <p>Buscando termos...</p>
      </div>

      <div v-else-if="!isLoading && !hasData" class="state-container empty-state">
        <div class="empty-icon-wrapper">
          <AlertCircle :size="48" />
        </div>
        <h3 v-if="searchFilter">Nenhum resultado encontrado</h3>
        <h3 v-else>Nenhum termo registrado</h3>
        <p v-if="searchFilter">Tente buscar por outro paciente ou modelo.</p>
        <p v-else>Os termos enviados aos pacientes aparecerão aqui.</p>
      </div>

      <div v-else class="terms-grid">
        <div v-for="term in allTermsList" :key="term._id" class="term-card">
          <div class="card-header">
            <div class="patient-info clickable" @click="goToPatient(term.patientId)" title="Ver perfil do paciente">
              <div class="patient-avatar">
                {{ term.patientName?.charAt(0)?.toUpperCase() || 'P' }}
              </div>
              <div class="patient-details">
                <h3 class="patient-name">{{ term.patientName || 'Nome não disponível' }}</h3>
                <div class="patient-phone">
                  <Phone :size="14" />
                  <PatientPhoneDisplay :phone="term.patientPhone" />
                </div>
              </div>
            </div>

            <span
              class="status-badge"
              :class="{
                signed: term.status === 'Assinado',
                pending: term.status === 'Pendente',
                expired: term.status === 'Expirado',
              }"
            >
              {{ term.status }}
            </span>
          </div>

          <div class="card-body">
            <div class="info-row">
              <span class="info-label">Modelo:</span>
              <span class="info-value font-medium">{{ term.templateName || '--' }}</span>
            </div>
            <div class="info-row">
              <span class="info-label">Enviado em:</span>
              <span class="info-value">{{ formatDate(term.assignedDate) }}</span>
            </div>
            <div v-if="term.status === 'Assinado'" class="info-row">
              <span class="info-label">Assinado em:</span>
              <span class="info-value text-green-600">{{ formatDate(term.signedDate) }}</span>
            </div>
            <div v-if="term.status === 'Pendente'" class="info-row">
              <span class="info-label">Expira em:</span>
              <span class="info-value text-orange-600">{{ formatDate(term.expirationDate) }}</span>
            </div>
            <div v-if="term.status === 'Expirado'" class="info-row">
              <span class="info-label">Expirou em:</span>
              <span class="info-value text-red-500">{{ formatDate(term.expirationDate) }}</span>
            </div>
            <div class="info-row">
              <span class="info-label">WhatsApp notificado:</span>
              <div class="notification-value">
                <CheckCircle v-if="term.whatsappNotified" :size="14" class="text-green-500" />
                <XCircle v-else :size="14" class="text-red-500" />
                {{ term.whatsappNotified ? 'Sim' : 'Não' }}
              </div>
            </div>
          </div>

          <div class="card-action">
            <button
              v-if="term.status === 'Pendente' && term.termLink"
              class="action-btn copy-btn"
              @click="copyLink(term)"
            >
              <LinkIcon :size="16" /> Copiar Link
            </button>
            <button
              v-else-if="term.status === 'Expirado'"
              class="action-btn copy-btn disabled"
              disabled
              title="O link expirou."
            >
              <XCircle :size="16" /> Link Expirado
            </button>
            <div v-else-if="term.status === 'Assinado'" class="signed-actions">
              <button
                class="icon-action"
                title="Ver termo"
                @click="openTerm(term)"
              >
                <Eye :size="16" />
              </button>
              <button
                class="icon-action primary"
                title="Baixar PDF"
                :disabled="downloadingTermId === term._id"
                @click="handleDownloadPdf(term)"
              >
                <LoaderCircle v-if="downloadingTermId === term._id" :size="16" class="animate-spin" />
                <Download v-else :size="16" />
              </button>
              <button
                class="icon-action success"
                title="Enviar PDF ao paciente"
                :disabled="sendingTermId === term._id"
                @click="handleSendPdf(term)"
              >
                <LoaderCircle v-if="sendingTermId === term._id" :size="16" class="animate-spin" />
                <Send v-else :size="16" />
              </button>
            </div>
            <button v-else class="action-btn copy-btn" @click="openTerm(term)">
              <FileSignature :size="16" /> Ver Termo
            </button>
          </div>
        </div>
      </div>
    </div>

    <AppPagination
      v-if="showPagination && !isLoading"
      :current-page="allPage"
      :total-pages="allPages"
      :total-items="allTotal"
      :limit="allLimit"
      @page-change="changePage"
    />
  </div>
</template>

<style scoped>
.terms-list-container {
  min-width: 0;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
  gap: 1rem;
  flex-wrap: wrap;
}

.page-title {
  font-size: 2rem;
  font-weight: 700;
  color: var(--ds-slate-800);
  margin: 0;
  line-height: 1.2;
}

.page-subtitle {
  font-size: 0.95rem;
  color: var(--ds-slate-500);
  margin: 0.25rem 0 0;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
}

.status-filter {
  width: 180px;
}

.prefix-slot {
  display: flex;
  align-items: center;
  color: var(--ds-slate-500);
  margin-right: 0.25rem;
}

.search-bar {
  width: 320px;
}

.list-wrapper {
  min-height: 320px;
}

.state-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 4rem;
  color: var(--ds-slate-500);
  gap: 1rem;
}

.empty-icon-wrapper {
  color: var(--ds-slate-300);
  margin-bottom: 0.5rem;
}

.empty-state h3 {
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--ds-slate-700);
  margin: 0;
}

.terms-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
  gap: 1.5rem;
}

.term-card {
  background: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 1rem;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  transition: all 0.2s;
}

.term-card:hover {
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
  border-color: var(--ds-slate-300);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 1.25rem;
  border-bottom: 1px solid var(--ds-slate-100);
}

.patient-info.clickable {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 0.75rem;
  cursor: pointer;
  padding: 0.25rem;
  margin: -0.25rem;
  border-radius: 0.5rem;
  transition: background-color 0.2s;
}

.patient-info.clickable:hover {
  background-color: var(--ds-slate-50);
}

.patient-details {
  min-width: 0;
}

.patient-avatar {
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  background: var(--azul-principal);
  color: var(--branco);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 1.125rem;
}

.patient-name {
  font-size: 1rem;
  font-weight: 600;
  color: var(--ds-slate-800);
  margin: 0 0 0.125rem 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

.patient-phone,
.notification-value {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.8125rem;
  color: var(--ds-slate-500);
}

.status-badge {
  flex-shrink: 0;
  padding: 0.25rem 0.75rem;
  border-radius: 99px;
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
}

.status-badge.pending {
  background-color: var(--ds-orange-50);
  color: var(--ds-orange-700);
  border: 1px solid var(--ds-orange-100);
}

.status-badge.expired {
  background-color: var(--ds-red-50);
  color: var(--ds-red-700);
  border: 1px solid var(--ds-red-100);
}

.status-badge.signed {
  background-color: var(--ds-green-50);
  color: var(--ds-green-700);
  border: 1px solid var(--ds-green-100);
}

.card-body {
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  flex: 1;
}

.info-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  font-size: 0.875rem;
}

.info-label {
  color: var(--ds-slate-500);
  flex-shrink: 0;
}

.info-value {
  color: var(--ds-slate-800);
  text-align: right;
}

.font-medium {
  font-weight: 500;
}

.text-green-500 {
  color: var(--ds-green-500);
}

.text-green-600 {
  color: var(--ds-green-600);
}

.text-orange-600 {
  color: var(--ds-orange-600);
}

.text-red-500 {
  color: var(--ds-red-500);
}

.card-action {
  padding: 1rem 1.25rem;
  background-color: var(--ds-slate-50);
  border-top: 1px solid var(--ds-slate-100);
}

.action-btn,
.icon-action {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  border-radius: 0.5rem;
  font-size: 0.875rem;
  font-weight: 500;
  transition: all 0.2s;
}

.action-btn {
  width: 100%;
  padding: 0.625rem;
}

.copy-btn {
  background-color: var(--branco);
  border: 1px solid var(--ds-slate-200);
  color: var(--ds-slate-600);
}

.copy-btn:hover:not(:disabled) {
  background-color: var(--ds-slate-100);
  border-color: var(--ds-slate-300);
}

.disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.signed-actions {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
}

.icon-action {
  height: 38px;
  border: 1px solid var(--ds-slate-200);
  background: var(--branco);
  color: var(--ds-slate-600);
  cursor: pointer;
}

.icon-action:hover:not(:disabled) {
  background: var(--ds-slate-100);
  border-color: var(--ds-slate-300);
}

.icon-action.primary {
  background: var(--azul-principal);
  color: var(--branco);
  border-color: transparent;
}

.icon-action.success {
  background: var(--ds-green-600);
  color: var(--branco);
  border-color: transparent;
}

.icon-action:disabled {
  cursor: wait;
  opacity: 0.75;
}

.animate-spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 768px) {

  .page-header {
    flex-direction: column;
    align-items: stretch;
  }

  .header-actions {
    flex-direction: column;
    align-items: stretch;
  }

  .status-filter,
  .search-bar {
    width: 100%;
  }

  .terms-grid {
    grid-template-columns: 1fr;
  }
}
</style>

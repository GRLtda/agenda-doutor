<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useConsentTermsStore } from '@/stores/consent-terms'
import { useToast } from 'vue-toastification'
import { FileSignature, Plus, Copy, Eye, Clock, CheckCircle2, RefreshCw } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AssignConsentTermModal from './modals/AssignConsentTermModal.vue'
import ViewConsentTermModal from './modals/ViewConsentTermModal.vue'

const props = defineProps({
  patientId: { type: String, required: true },
})

const consentTermsStore = useConsentTermsStore()
const toast = useToast()

const isAssignModalOpen = ref(false)
const viewingTermId = ref(null)

const patientTerms = computed(() => consentTermsStore.patientTerms)
const isLoading = computed(() => consentTermsStore.isLoading)

onMounted(() => {
  consentTermsStore.fetchTermsForPatient(props.patientId)
})

watch(() => props.patientId, (newId) => {
  if (newId) {
    consentTermsStore.fetchTermsForPatient(newId)
  }
})

// Recarga manual: quando o paciente assina, a tela não é avisada sozinha.
const isReloading = ref(false)
async function reloadTerms() {
  if (isReloading.value) return
  isReloading.value = true
  try {
    await consentTermsStore.fetchTermsForPatient(props.patientId, { keepList: true })
  } finally {
    isReloading.value = false
  }
}

function openAssignModal() {
  isAssignModalOpen.value = true
}

function closeAssignModal() {
  isAssignModalOpen.value = false
}

function openViewModal(termId) {
  viewingTermId.value = termId
}

function closeViewModal() {
  viewingTermId.value = null
}

async function copyLink(token) {
  if (!token) return
  const link = `${window.location.origin}/termo/${token}`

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
    toast.info('Link copiado com sucesso!')
  } catch (err) {
    toast.error('Não foi possível copiar o link')
  }
}

function formatDate(date) {
  if (!date) return '-'
  return new Date(date).toLocaleDateString('pt-BR')
}
</script>

<template>
  <div class="consent-terms-tab">
    <AssignConsentTermModal
      v-if="isAssignModalOpen"
      :patient-id="patientId"
      @close="closeAssignModal"
    />

    <ViewConsentTermModal
      v-if="viewingTermId"
      :patient-id="patientId"
      :term-id="viewingTermId"
      @close="closeViewModal"
    />

    <!-- Header -->
    <div class="tab-header">
      <div class="header-info">
        <FileSignature :size="20" class="header-icon" />
        <h3>Termos de Consentimento</h3>
      </div>
      <div class="header-actions">
        <AppButton
          variant="default"
          size="sm"
          :disabled="isReloading"
          :aria-busy="isReloading"
          title="Recarregar termos"
          aria-label="Recarregar termos"
          @click="reloadTerms"
        >
          <RefreshCw :size="16" :class="{ spinning: isReloading }" />
        </AppButton>
        <AppButton @click="openAssignModal" variant="primary" size="sm">
          <Plus :size="16" />
          Enviar Termo
        </AppButton>
      </div>
    </div>

    <!-- Carregando (primeira carga e recarga manual): skeleton com a forma dos cards -->
    <div v-if="isLoading" class="terms-list" role="status" aria-label="Carregando termos" aria-busy="true">
      <div v-for="n in 3" :key="n" class="term-card">
        <div class="term-info">
          <AppSkeleton width="11rem" height="1rem" />
          <div class="term-meta">
            <AppSkeleton width="8rem" height="0.75rem" />
            <AppSkeleton width="5rem" height="1.25rem" border-radius="9999px" />
          </div>
        </div>
        <div class="term-actions">
          <AppSkeleton width="6.5rem" height="2rem" />
          <AppSkeleton width="4rem" height="2rem" />
        </div>
      </div>
    </div>

    <!-- Lista de Termos -->
    <div v-else-if="patientTerms.length > 0" class="terms-list">
      <div
        v-for="term in patientTerms"
        :key="term._id"
        class="term-card"
        :class="{ signed: term.status === 'Assinado' }"
      >
        <div class="term-info">
          <span class="term-name">{{ term.template?.name || 'Termo' }}</span>
          <div class="term-meta">
            <span class="term-date">Enviado em {{ formatDate(term.createdAt) }}</span>
            <span
              class="term-status"
              :class="{ pending: term.status === 'Pendente', signed: term.status === 'Assinado' }"
            >
              <Clock v-if="term.status === 'Pendente'" :size="12" />
              <CheckCircle2 v-else :size="12" />
              {{ term.status }}
            </span>
          </div>
        </div>

        <div class="term-actions">
          <AppButton
            v-if="term.status === 'Pendente' && term.patientAccessToken"
            @click="copyLink(term.patientAccessToken)"
            variant="default"
            size="sm"
            title="Copiar Link"
          >
            <Copy :size="14" />
            <span class="btn-text">Copiar Link</span>
          </AppButton>
          <AppButton
            @click="openViewModal(term._id)"
            variant="default"
            size="sm"
            title="Visualizar"
          >
            <Eye :size="14" />
            <span class="btn-text">Ver</span>
          </AppButton>
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div v-else class="empty-state">
      <FileSignature :size="40" class="empty-icon" />
      <p>Nenhum termo de consentimento atribuído</p>
      <AppButton @click="openAssignModal" variant="primary" size="sm">
        <Plus :size="16" />
        Enviar Termo
      </AppButton>
    </div>
  </div>
</template>

<style scoped>

.tab-header {
  display: flex;
  justify-content: space-between;
  align-items: start;
  margin-bottom: 1.5rem;
}

.header-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.header-icon {
  color: var(--azul-principal);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.spinning {
  animation: spin 1s linear infinite;
}

h3 {
  font-size: 1rem;
  font-weight: 600;
  color: var(--preto);
  margin: 0;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.terms-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.term-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem;
  background: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.75rem;
  transition: border-color 0.2s;
}

.term-card.signed {
  border-left: 3px solid var(--ds-emerald-500);
}

.term-info {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.term-name {
  font-weight: 500;
  color: var(--preto);
}

.term-meta {
  display: flex;
  align-items: center;
  gap: 1rem;
  font-size: 0.75rem;
}

.term-date {
  color: var(--cinza-texto);
}

.term-status {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.125rem 0.5rem;
  border-radius: 9999px;
  font-weight: 500;
}

.term-status.pending {
  color: var(--ds-amber-600);
  background: var(--ds-amber-100);
}

.term-status.signed {
  color: var(--ds-emerald-600);
  background: var(--ds-emerald-100);
}

.term-actions {
  display: flex;
  gap: 0.5rem;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem 1rem;
  text-align: center;
  color: var(--cinza-texto);
}

.empty-icon {
  opacity: 0.5;
}

.empty-state p {
  margin: 0;
  font-size: 0.875rem;
}

@media (max-width: 640px) {
  .term-card {
    flex-direction: column;
    align-items: flex-start;
    gap: 1rem;
  }

  .term-actions {
    width: 100%;
    justify-content: stretch;
  }

  .term-actions :deep(button) {
    flex: 1;
    justify-content: center;
  }
}
</style>

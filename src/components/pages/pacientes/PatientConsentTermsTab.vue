<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { usePermissions } from '@/composables/usePermissions'
import { useConsentTermsStore } from '@/stores/consent-terms'
import { useToast } from 'vue-toastification'
import { FileSignature, Plus, Copy, Eye, Clock, CheckCircle2, RefreshCw } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import PatientTabHeader from '@/components/pages/pacientes/PatientTabHeader.vue'
import PatientRecordsTable from '@/components/pages/pacientes/PatientRecordsTable.vue'
import PatientStatusBadge from '@/components/pages/pacientes/PatientStatusBadge.vue'
import AssignConsentTermModal from './modals/AssignConsentTermModal.vue'
import ViewConsentTermModal from './modals/ViewConsentTermModal.vue'

const props = defineProps({
  patientId: { type: String, required: true },
})

const { can } = usePermissions()
const consentTermsStore = useConsentTermsStore()
const toast = useToast()

const isAssignModalOpen = ref(false)
const viewingTermId = ref(null)

const patientTerms = computed(() => consentTermsStore.patientTerms)
const isLoading = computed(() => consentTermsStore.isLoading)

// Colunas da tabela; o conteúdo de cada uma vem dos slots cell-<key> no template.
const columns = [
  { key: 'name', label: 'Termo', skeletonWidth: '9rem' },
  { key: 'sentAt', label: 'Enviado em', hideOnMobile: true, skeletonWidth: '6rem' },
  { key: 'status', label: 'Situação', skeletonWidth: '5.5rem' },
]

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
    <PatientTabHeader
      :icon="FileSignature"
      title="Termos de Consentimento"
      subtitle="Termos enviados ao paciente e se já foram assinados."
    >
      <template #actions>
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
        <AppButton v-if="can('termos.edit')" @click="openAssignModal" variant="primary" size="sm">
          <Plus :size="16" />
          Enviar Termo
        </AppButton>
      </template>
    </PatientTabHeader>

    <!-- Tabela sem seleção em lote: a aba não tem ações em massa. Na recarga o esqueleto substitui a lista até terminar (a lista antiga é mantida se a busca falhar). -->
    <PatientRecordsTable
      :items="patientTerms"
      :loading="isLoading"
      loading-label="Carregando termos"
      :columns="columns"
      caption="Termos de consentimento do paciente"
      empty-title="Nenhum termo enviado"
      :empty-text="can('termos.edit') ? 'Envie um termo de consentimento para o paciente assinar pelo celular.' : 'Os termos enviados ao paciente aparecerão aqui.'"
      :empty-icon="FileSignature"
      :row-clickable="() => true"
      @row-click="(term) => openViewModal(term._id)"
    >
      <template #cell-name="{ item }">
        <span class="term-name">{{ item.template?.name || 'Termo' }}</span>
      </template>
      <template #cell-sentAt="{ item }">{{ formatDate(item.createdAt) }}</template>
      <template #cell-status="{ item }">
        <PatientStatusBadge
          :tone="item.status === 'Assinado' ? 'success' : 'warning'"
          :icon="item.status === 'Assinado' ? CheckCircle2 : Clock"
        >{{ item.status }}</PatientStatusBadge>
      </template>
      <template #row-actions="{ item, close }">
        <button type="button" class="dropdown-item" @click="close(); openViewModal(item._id)">
          <Eye :size="14" />Ver termo
        </button>
        <button
          v-if="can('termos.edit') && item.status === 'Pendente' && item.patientAccessToken"
          type="button"
          class="dropdown-item"
          @click="close(); copyLink(item.patientAccessToken)"
        >
          <Copy :size="14" />Copiar link
        </button>
      </template>
      <template v-if="can('termos.edit')" #empty-action>
        <AppButton variant="primary" @click="openAssignModal">
          <Plus :size="16" />
          Enviar Termo
        </AppButton>
      </template>
    </PatientRecordsTable>
  </div>
</template>

<style scoped>
.spinning {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.term-name {
  font-weight: 600;
  color: var(--preto);
}
</style>

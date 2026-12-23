<script setup>
import { ref, onMounted, computed } from 'vue'
import { useConsentTermsStore } from '@/stores/consent-terms'
import { FilePlus2 } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import TemplatesTable from '@/components/pages/configuracoes/TemplatesTable.vue'
import { useCreateFromQuery } from '@/composables/useCreateFromQuery'
import { lazyComponent } from '@/utils/lazyComponent'
const CreateConsentTermModal = lazyComponent(() => import('@/components/pages/configuracoes/modals/CreateConsentTermModal.vue'), { overlay: true })
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

const consentTermsStore = useConsentTermsStore()
const templates = computed(() => consentTermsStore.templates)
const isFetchingTemplates = computed(() => consentTermsStore.isFetchingTemplates)

const columns = [
  { key: 'status', label: 'Status' },
  { key: 'createdAt', label: 'Criado em', hideOnMobile: true },
  { key: 'updatedAt', label: 'Atualizado em', hideOnMobile: true },
]

const isModalOpen = ref(false)
const editingTemplateId = ref(null)
const templateToDuplicate = ref(null)

onMounted(() => {
  consentTermsStore.fetchTemplates()
})

function closeModal() {
  isModalOpen.value = false
  editingTemplateId.value = null
  templateToDuplicate.value = null
}

function openCreateModal() {
  editingTemplateId.value = null
  templateToDuplicate.value = null
  isModalOpen.value = true
}

useCreateFromQuery(() => { if (!isModalOpen.value) openCreateModal() })

function openEditModal(templateId) {
  editingTemplateId.value = templateId
  templateToDuplicate.value = null
  isModalOpen.value = true
}

async function openDuplicateModal(templateId) {
  const template = await consentTermsStore.fetchTemplateById(templateId)
  if (template) {
    templateToDuplicate.value = template
    editingTemplateId.value = null
    isModalOpen.value = true
  }
}

async function deleteTemplates(ids) {
  let deleted = 0
  let failed = 0
  for (const id of ids) {
    const { success } = await consentTermsStore.deleteTemplate(id)
    if (success) deleted++
    else failed++
  }
  return { deleted, failed }
}

function formatDate(dateString) {
  if (!dateString) return '-'
  try {
    return format(new Date(dateString), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })
  } catch (error) {
    return dateString
  }
}
</script>

<template>
  <div>
    <CreateConsentTermModal
      v-if="isModalOpen"
      :template-id-to-edit="editingTemplateId"
      :template-to-duplicate="templateToDuplicate"
      @close="closeModal"
    />

    <Teleport to="#tab-actions">
      <AppButton @click="openCreateModal" variant="primary">
        <FilePlus2 :size="16" />
        Criar Novo Modelo
      </AppButton>
    </Teleport>

    <TemplatesTable
      :items="templates"
      :loading="isFetchingTemplates"
      :columns="columns"
      caption="Modelos de termo de consentimento"
      empty-text="Comece criando seu primeiro modelo de termo de consentimento."
      :delete-templates="deleteTemplates"
      @create="openCreateModal"
      @edit="openEditModal"
      @duplicate="openDuplicateModal"
    >
      <template #cell-status="{ item }">
        <span class="template-status" :class="{ inactive: !item.isActive }">{{ item.isActive ? 'Ativo' : 'Inativo' }}</span>
      </template>
      <template #cell-createdAt="{ item }">{{ formatDate(item.createdAt) }}</template>
      <template #cell-updatedAt="{ item }">{{ formatDate(item.updatedAt) }}</template>
    </TemplatesTable>
  </div>
</template>

<style scoped>
.template-status {
  display: inline-block;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--ds-emerald-500);
  background: var(--ds-emerald-100);
  padding: 0.25rem 0.5rem;
  border-radius: 9999px;
}

.template-status.inactive {
  color: var(--ds-slate-500);
  background: var(--ds-slate-100);
}
</style>

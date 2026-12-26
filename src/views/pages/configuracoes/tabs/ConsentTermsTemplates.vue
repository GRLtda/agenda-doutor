<script setup>
import { ref, onMounted, computed } from 'vue'
import { useConsentTermsStore } from '@/stores/consent-terms'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import TemplatesList from '@/components/pages/configuracoes/TemplatesList.vue'
import { useCreateFromQuery } from '@/composables/useCreateFromQuery'
import { lazyComponent } from '@/utils/lazyComponent'
const CreateConsentTermModal = lazyComponent(() => import('@/components/pages/configuracoes/modals/CreateConsentTermModal.vue'), { overlay: true })
import { formatDate } from '@/utils/format'

const consentTermsStore = useConsentTermsStore()
const templates = computed(() => consentTermsStore.templates)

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
</script>

<template>
  <CreateConsentTermModal v-if="isModalOpen" :template-id-to-edit="editingTemplateId" :template-to-duplicate="templateToDuplicate" @close="closeModal" />
  <Teleport defer to="#tab-actions">
    <AppButton v-if="templates.length" size="sm" variant="primary" @click="openCreateModal"><AnimatedIcon name="add" :size="16" />Novo modelo</AppButton>
  </Teleport>
  <TemplatesList :items="templates" :loading="consentTermsStore.isFetchingTemplates" :failed="consentTermsStore.templatesFailed" empty-text="Escreva o texto que o paciente lê e assina." :delete-templates="deleteTemplates" @retry="consentTermsStore.fetchTemplates()" @create="openCreateModal" @edit="openEditModal" @duplicate="openDuplicateModal">
    <template #detail="{ item }"><template v-if="!item.isActive">Inativo, </template>{{ item.isActive ? 'Atualizado' : 'atualizado' }} em {{ formatDate(item.updatedAt || item.createdAt) }}</template>
  </TemplatesList>
</template>

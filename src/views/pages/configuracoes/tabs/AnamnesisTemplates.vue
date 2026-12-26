<script setup>
import { ref, onMounted, computed } from 'vue'
import { useAnamnesisStore } from '@/stores/anamnesis'
import { useToast } from '@/lib/toast'
import CreateAnamnesisModal from '@/components/pages/configuracoes/modals/CreateAnamnesisModal.vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import TemplatesList from '@/components/pages/configuracoes/TemplatesList.vue'
import { useCreateFromQuery } from '@/composables/useCreateFromQuery'

const anamnesisStore = useAnamnesisStore()
const toast = useToast()
const templates = computed(() => anamnesisStore.templates)

const isModalOpen = ref(false)
const editingTemplateId = ref(null)
const templateToDuplicate = ref(null)

onMounted(() => {
  anamnesisStore.fetchTemplates()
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
  const templateData = await anamnesisStore.fetchTemplateById(templateId)

  if (templateData) {
    editingTemplateId.value = null
    templateToDuplicate.value = templateData
    isModalOpen.value = true
  } else {
    toast.error('Não foi possível carregar o modelo para duplicar.')
  }
}

async function deleteTemplates(ids) {
  let deleted = 0
  let failed = 0
  for (const id of ids) {
    const { success } = await anamnesisStore.deleteTemplate(id)
    if (success) deleted++
    else failed++
  }
  return { deleted, failed }
}
</script>

<template>
  <CreateAnamnesisModal v-if="isModalOpen" :template-id-to-edit="editingTemplateId" :template-to-duplicate="templateToDuplicate" @close="closeModal" />
  <Teleport defer to="#tab-actions">
    <AppButton v-if="templates.length" size="sm" variant="primary" @click="openCreateModal"><AnimatedIcon name="add" :size="16" />Novo modelo</AppButton>
  </Teleport>
  <TemplatesList :items="templates" :loading="anamnesisStore.isFetchingTemplates" :failed="anamnesisStore.templatesFailed" empty-text="Monte as perguntas que o paciente responde antes da consulta." :delete-templates="deleteTemplates" @retry="anamnesisStore.fetchTemplates()" @create="openCreateModal" @edit="openEditModal" @duplicate="openDuplicateModal">
    <template #detail="{ item }">{{ item.questionCount === 1 ? '1 pergunta' : `${item.questionCount || 0} perguntas` }}</template>
  </TemplatesList>
</template>

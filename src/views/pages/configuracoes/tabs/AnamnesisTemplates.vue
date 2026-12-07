<script setup>
import { ref, onMounted, computed } from 'vue'
import { useAnamnesisStore } from '@/stores/anamnesis'
import { useToast } from 'vue-toastification'
import { FilePlus2 } from 'lucide-vue-next'
import CreateAnamnesisModal from '@/components/pages/configuracoes/modals/CreateAnamnesisModal.vue'
import AppButton from '@/components/global/AppButton.vue'
import TemplatesTable from '@/components/pages/configuracoes/TemplatesTable.vue'
import { useCreateFromQuery } from '@/composables/useCreateFromQuery'

const anamnesisStore = useAnamnesisStore()
const toast = useToast()
const templates = computed(() => anamnesisStore.templates)

const columns = [{ key: 'questions', label: 'Perguntas' }]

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
  <div>
    <CreateAnamnesisModal
      v-if="isModalOpen"
      :template-id-to-edit="editingTemplateId"
      :template-to-duplicate="templateToDuplicate"
      @close="closeModal"
    />

    <Teleport to="#tab-actions">
      <AppButton variant="primary" @click="openCreateModal">
        <FilePlus2 :size="16" />
        Criar Novo Modelo
      </AppButton>
    </Teleport>

    <TemplatesTable
      :items="templates"
      :loading="anamnesisStore.isFetchingTemplates"
      :columns="columns"
      caption="Modelos de anamnese"
      empty-text="Comece criando seu primeiro modelo de anamnese para agilizar seus atendimentos."
      :delete-templates="deleteTemplates"
      @create="openCreateModal"
      @edit="openEditModal"
      @duplicate="openDuplicateModal"
    >
      <template #cell-questions="{ item }">
        {{ item.questionCount }} {{ item.questionCount === 1 ? 'pergunta' : 'perguntas' }}
      </template>
    </TemplatesTable>
  </div>
</template>

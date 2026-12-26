<script setup>
// Trazer para o atendimento um planejamento facial em rascunho do paciente. Documentação: docs/atendimento.md
import { computed, onMounted, ref } from 'vue'
import { useToast } from '@/lib/toast'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import ChoiceList from '@/components/global/ChoiceList.vue'
import StepDrawer from '@/components/global/StepDrawer.vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'
import {
  importFacialPlanningToAppointment,
  listImportableFacialPlannings,
} from '@/api/facial-plannings'
import { apiMessage } from '@/utils/apiError'
import { formatDate } from '@/utils/format'

const props = defineProps({
  patientId: { type: String, required: true },
  appointmentId: { type: String, required: true },
  recordId: { type: String, default: null },
})

const emit = defineEmits(['close', 'imported'])
const toast = useToast()
const plannings = ref([])
const selectedId = ref(null)
const isLoading = ref(true)
const isImporting = ref(false)
const submitError = ref('')
const loadError = ref('')

const selectedPlanning = computed(
  () => plannings.value.find((planning) => planning._id === selectedId.value) || null,
)

const options = computed(() => plannings.value.map((planning) => {
  const points = planning.points?.length || 0
  return {
    value: planning._id,
    label: planning.title || 'Planejamento Facial',
    detail: [planning.author?.name, formatDate(planning.updatedAt), `${points} ${points === 1 ? 'ponto' : 'pontos'}`].filter(Boolean).join(', '),
    author: planning.author,
  }
}))

async function loadPlannings() {
  isLoading.value = true
  loadError.value = ''
  try {
    const response = await listImportableFacialPlannings(props.patientId)
    plannings.value = response.data || []
  } catch (error) {
    loadError.value = apiMessage(
      error,
      'Não foi possível carregar os planejamentos em rascunho. Tente de novo.',
    )
  } finally {
    isLoading.value = false
  }
}

async function importPlanning() {
  if (!selectedPlanning.value) return

  isImporting.value = true
  submitError.value = ''
  try {
    const response = await importFacialPlanningToAppointment(selectedPlanning.value._id, {
      appointmentId: props.appointmentId,
      recordId: props.recordId || undefined,
    })
    emit('imported', response.data)
    toast.success('Planejamento importado para o atendimento.')
  } catch (error) {
    submitError.value = apiMessage(
      error,
      'O planejamento não foi vinculado ao atendimento. Confira sua conexão e tente de novo.',
    )
  } finally {
    isImporting.value = false
  }
}

onMounted(loadPlannings)
</script>

<template>
  <StepDrawer
    size="md"
    title="Importar planejamento"
    subtitle="Selecione um rascunho para vincular a este atendimento."
    finish-label="Importar"
    :finish-icon="stepIcon('download')"
    error-title="Não foi possível importar."
    retry-label="Tentar importar de novo"
    :loading="isImporting"
    :finish-disabled="!selectedPlanning"
    :error="submitError"
    @finish="importPlanning"
    @close="emit('close')"
  >
    <PatientPanel title="Rascunhos do paciente" hint="data da última mudança" flush>
      <ChoiceList v-model="selectedId" class="plannings" :options="options" label="Planejamento" placeholder="Buscar planejamento" :loading="isLoading" :failure="loadError" empty="Nenhum rascunho deste paciente ainda." @retry="loadPlannings">
        <template #before="{ option }"><TeamAvatar :person="option.author || {}" :size="32" /></template>
        <template #waiting><AppSkeleton width="32px" height="32px" border-radius="50%" /></template>
      </ChoiceList>
    </PatientPanel>
  </StepDrawer>
</template>

<style scoped>
.plannings { --choice-height: none; }
</style>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { CalendarDays, FileDown, MapPin, Sparkles } from 'lucide-vue-next'
import { useToast } from 'vue-toastification'
import StepDrawer from '@/components/global/StepDrawer.vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import {
  importFacialPlanningToAppointment,
  listImportableFacialPlannings,
} from '@/api/facial-plannings'
import { apiMessage } from '@/utils/apiError'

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

function formatDate(value) {
  return value ? new Date(value).toLocaleDateString('pt-BR') : '-'
}

async function loadPlannings() {
  isLoading.value = true
  loadError.value = ''
  try {
    const response = await listImportableFacialPlannings(props.patientId)
    plannings.value = response.data || []
  } catch (error) {
    loadError.value = apiMessage(
      error,
      'Não foi possível carregar os planejamentos em rascunho. Feche o painel e abra de novo em instantes.',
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
    :finish-icon="FileDown"
    error-title="Não foi possível importar."
    retry-label="Tentar importar de novo"
    :loading="isImporting"
    :finish-disabled="!selectedPlanning"
    :error="submitError"
    @finish="importPlanning"
    @close="emit('close')"
  >

    <div v-if="isLoading" class="drawer-state">Carregando planejamentos...</div>
    <div v-else-if="loadError" class="drawer-state" role="alert">{{ loadError }}</div>
    <div v-else-if="!plannings.length" class="drawer-state empty">
      <Sparkles :size="28" />
      <strong>Nenhum rascunho disponível</strong>
      <span>Os planejamentos em rascunho deste paciente aparecerão aqui.</span>
    </div>
    <div v-else class="planning-list">
      <button
        v-for="planning in plannings"
        :key="planning._id"
        type="button"
        class="planning-option"
        :class="{ selected: selectedId === planning._id }"
        @click="selectedId = planning._id"
      >
        <span class="option-radio" :class="{ active: selectedId === planning._id }"></span>
        <span class="option-content">
          <strong>{{ planning.title || 'Planejamento Facial' }}</strong>
          <small
            ><CalendarDays :size="13" /> Atualizado em {{ formatDate(planning.updatedAt) }}</small
          >
          <small><MapPin :size="13" /> {{ planning.points?.length || 0 }} ponto(s) no mapa</small>
          <em><TeamAvatar v-if="planning.author" :person="planning.author" :size="20" />{{ planning.author?.name || 'Profissional não informado' }}</em>
        </span>
      </button>
    </div>

  </StepDrawer>
</template>

<style scoped>

.drawer-state {
  display: grid;
  min-height: 180px;
  place-content: center;
  gap: 8px;
  color: var(--ds-slate-500);
  font-size: 0.86rem;
  text-align: center;
}

.drawer-state.empty svg {
  justify-self: center;
  color: var(--ds-slate-400);
}

.drawer-state.empty strong {
  color: var(--ds-slate-700);
}

.planning-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.planning-option {
  display: flex;
  gap: 12px;
  width: 100%;
  padding: 13px;
  border: 1px solid var(--ds-slate-200);
  border-radius: 8px;
  background: var(--branco);
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.16s ease,
    background 0.16s ease;
}

.planning-option:hover,
.planning-option.selected {
  border-color: var(--ds-indigo-200);
  background: var(--ds-slate-50);
}

.option-radio {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  margin-top: 2px;
  border: 1px solid var(--ds-slate-300);
  border-radius: 50%;
}

.option-radio.active {
  border: 5px solid var(--azul-principal);
}

.option-content {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.option-content strong {
  color: var(--ds-slate-800);
  font-size: 0.86rem;
}

.option-content small {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--ds-slate-500);
  font-size: 0.76rem;
}

.option-content em {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 2px;
  color: var(--ds-slate-400);
  font-size: 0.73rem;
  font-style: normal;
}

</style>

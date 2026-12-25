<script setup>
// Confirmação de atendimento marcado para outro dia (docs/atendimento.md#atendimento-marcado-para-outro-dia).
import { computed } from 'vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import { formatDateTime } from '@/utils/format'

const props = defineProps({ early: { type: Object, required: true } })

const isOpen = computed(() => Boolean(props.early.appointment.value))
const description = computed(() => {
  const target = props.early.appointment.value
  if (!target) return ''
  const who = target.patient?.name ? ` de ${target.patient.name}` : ''
  return `O atendimento${who} está marcado para ${formatDateTime(target.startTime)}. Se atender agora, o horário marcado continua o mesmo na agenda.`
})
</script>

<template>
  <AppConfirmDialog
    :model-value="isOpen"
    title="Atender antes do dia marcado?"
    :description="description"
    confirm-label="Atender agora"
    cancel-label="Voltar"
    variant="primary"
    @update:model-value="early.answer(false)"
    @confirm="early.answer(true)"
  />
</template>

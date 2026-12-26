<script setup>
// Próximo passo do paciente: ver o horário que já tem ou marcar um.
import AppButton from '@/components/global/AppButton.vue'
import { usePermissions } from '@/composables/usePermissions'
defineProps({ patient: { type: Object, required: true }, loading: Boolean, size: { type: String, default: 'sm' } })
defineEmits(['view', 'schedule'])
const { can } = usePermissions()
</script>

<template>
  <AppButton v-if="patient.nextAppointment" :size="size" variant="outline" :disabled="loading" @click.stop="$emit('view', patient)">Ver horário</AppButton>
  <AppButton v-else-if="can('atendimentos.create')" :size="size" variant="primary" @click.stop="$emit('schedule', patient)">Agendar</AppButton>
</template>

<script setup>
// Próximo passo de um atendimento, com as cores do quadro de Atendimentos e a permissão de cada ação.
import { computed } from 'vue'
import { Check, Play } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import { usePermissions } from '@/composables/usePermissions'

const props = defineProps({ appointment: { type: Object, required: true }, pending: Boolean, plain: Boolean })
const emit = defineEmits(['confirm', 'attend'])
const { can } = usePermissions()

const action = computed(() => {
  const status = props.appointment.status
  if (status === 'Agendado' && can('atendimentos.edit')) return { label: 'Confirmar', icon: Check, variant: 'primary', event: 'confirm' }
  if (!can('atendimentos.iniciar')) return null
  if (status === 'Confirmado') return { label: 'Iniciar', icon: Play, variant: 'secondary', event: 'attend' }
  if (status === 'Iniciado') return { label: 'Continuar', icon: Play, variant: 'progress', event: 'attend' }
  return null
})
</script>

<template>
  <AppButton v-if="action" size="sm" :variant="action.variant" :disabled="pending" @click.stop="emit(action.event, appointment)">
    <component v-if="!plain" :is="action.icon" :size="14" /> {{ action.label }}
  </AppButton>
</template>

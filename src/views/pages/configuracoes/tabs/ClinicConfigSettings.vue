<script setup>
// Regras da agenda: motivo do cancelamento e o que fazer com quem não apareceu.
import StyledSelect from '@/components/global/StyledSelect.vue'
import SettingsRow from '@/components/pages/configuracoes/SettingsRow.vue'
import SettingsSaveBar from '@/components/pages/configuracoes/SettingsSaveBar.vue'
import SettingsWaiting from '@/components/pages/configuracoes/SettingsWaiting.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { useClinicForm } from '@/composables/useClinicForm'

const REASONS = [
  { value: 'obrigatorio', label: 'Obrigatório' },
  { value: 'opcional', label: 'Opcional' },
  { value: 'desativado', label: 'Não pedir' },
]
const ACTIONS = [
  { value: 'Não Compareceu', label: 'Marcar como Não compareceu' },
  { value: 'Cancelado', label: 'Marcar como Cancelado' },
  { value: 'Desativado', label: 'Deixar como está' },
]
const WAITS = [
  { value: 30, label: '30 minutos' },
  { value: 60, label: '1 hora' },
  { value: 120, label: '2 horas' },
  { value: 240, label: '4 horas' },
  { value: 720, label: '12 horas' },
  { value: 1440, label: '24 horas' },
]
const { form, isDirty, isSaving, save, discard } = useClinicForm({
  read: ({ config = {} }) => ({
    config: { ...config, cancellationReason: config?.cancellationReason || 'desativado', autoStatus: config?.autoStatus || { timeInMinutes: 120, targetStatus: 'Não Compareceu' } },
  }),
  saved: 'Regras da agenda salvas.',
  failed: 'As regras da agenda não foram salvas. Tente de novo.',
})
</script>

<template>
  <form v-if="form" class="rules" @submit.prevent="save">
    <PatientPanel title="Cancelamento" flush>
      <SettingsRow label="Motivo do cancelamento" hint="Se a equipe precisa dizer por que o horário foi cancelado." field>
        <StyledSelect v-model="form.config.cancellationReason" :options="REASONS" aria-label="Motivo do cancelamento" />
      </SettingsRow>
    </PatientPanel>
    <PatientPanel title="Quando o horário passa e ninguém atualiza" flush>
      <SettingsRow label="O que fazer" hint="Vale para quem continua como Agendado." field>
        <StyledSelect v-model="form.config.autoStatus.targetStatus" :options="ACTIONS" aria-label="O que fazer" />
      </SettingsRow>
      <SettingsRow v-if="form.config.autoStatus.targetStatus !== 'Desativado'" label="Esperar antes de mudar" field>
        <StyledSelect v-model="form.config.autoStatus.timeInMinutes" :options="WAITS" aria-label="Esperar antes de mudar" />
      </SettingsRow>
    </PatientPanel>
    <SettingsSaveBar :is-dirty="isDirty" :is-saving="isSaving" @cancel="discard" />
  </form>
  <SettingsWaiting v-else :rows="3" />
</template>

<style scoped>
.rules { flex: 1 0 auto; display: flex; flex-direction: column; gap: var(--ds-space-4); }
</style>

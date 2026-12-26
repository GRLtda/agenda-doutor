<script setup>
// Horário de funcionamento: dias abertos, abre e fecha, e se dá para agendar fora disso.
import { computed } from 'vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import Switch from '@/components/global/Switch.vue'
import SettingsRow from '@/components/pages/configuracoes/SettingsRow.vue'
import SettingsSaveBar from '@/components/pages/configuracoes/SettingsSaveBar.vue'
import SettingsWaiting from '@/components/pages/configuracoes/SettingsWaiting.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { useClinicForm } from '@/composables/useClinicForm'
import { getWeeklyHours, weekDays, workingTimeOptions } from '@/utils/workingHours'

const { form, isDirty, isSaving, save, discard } = useClinicForm({
  read: clinic => ({
    workingHours: weekDays.map(day => {
      const { startTime, endTime, isOpen } = clinic.workingHours?.find(item => item.day === day) || { startTime: '09:00', endTime: '18:00', isOpen: !['Sábado', 'Domingo'].includes(day) }
      return { day, startTime, endTime, isOpen }
    }),
    allowAppointmentsOutsideWorkingHours: clinic.allowAppointmentsOutsideWorkingHours || false,
  }),
  payload: ({ workingHours, ...rest }) => ({ workingHours: workingHours.filter(({ isOpen }) => isOpen), ...rest }),
  saved: 'Horários salvos.',
  failed: 'Os horários não foram salvos. Tente de novo.',
})
const summary = computed(() => {
  const open = form.value.workingHours.filter(({ isOpen }) => isOpen).length
  return `${open} ${open === 1 ? 'dia' : 'dias'}, ${getWeeklyHours(form.value.workingHours).toLocaleString('pt-BR')} h por semana`
})
</script>

<template>
  <form v-if="form" class="hours" @submit.prevent="save">
    <PatientPanel title="Dias da semana" :hint="summary" flush>
      <ul>
        <li v-for="day in form.workingHours" :key="day.day">
          <Switch v-model="day.isOpen" :aria-label="`Abre: ${day.day}`" /><strong>{{ day.day }}</strong>
          <div v-if="day.isOpen" class="times">
            <StyledSelect v-model="day.startTime" :options="workingTimeOptions" :aria-label="`${day.day}, abre às`" />
            <span>às</span>
            <StyledSelect v-model="day.endTime" :options="workingTimeOptions" :aria-label="`${day.day}, fecha às`" />
          </div>
          <span v-else class="closed">Fechado</span>
        </li>
      </ul>
    </PatientPanel>
    <PatientPanel title="Fora do horário" flush>
      <SettingsRow label="Permitir agendamentos fora do horário"><Switch v-model="form.allowAppointmentsOutsideWorkingHours" aria-label="Permitir agendamentos fora do horário" /></SettingsRow>
    </PatientPanel>
    <SettingsSaveBar :is-dirty="isDirty" :is-saving="isSaving" @cancel="discard" />
  </form>
  <SettingsWaiting v-else title="Dias da semana" :rows="7" />
</template>

<style scoped>
.hours { flex: 1 0 auto; display: flex; flex-direction: column; gap: var(--ds-space-4); }
ul { margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 60px; padding: 8px var(--ds-space-4); }
li + li { border-top: 1px solid var(--ds-border); }
strong { flex: 1; font-size: var(--ds-font-base); font-weight: 500; }
.times { display: flex; align-items: center; gap: var(--ds-space-2); font-size: var(--ds-font-base); color: var(--ds-text-muted); }
.times > div { width: 112px; margin: 0; }
.closed { font-size: var(--ds-font-base); color: var(--ds-text-muted); }
@container (max-width: 420px) {
  li { padding-inline: var(--ds-space-3); }
  .times { flex: 0 1 180px; gap: 6px; min-width: 0; }
  .times > div { flex: 1; width: auto; min-width: 0; }
  .times > span { display: none; }
}
</style>

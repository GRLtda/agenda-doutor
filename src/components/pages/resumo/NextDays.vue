<script setup>
// Próximos dias, com a mesma barra colorida do dia de hoje. Tocar num dia abre Atendimentos nele.
import { computed, onMounted, ref } from 'vue'
import { addDays, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import BarRow from './BarRow.vue'
import SidePanel from './SidePanel.vue'
import { getAppointments } from '@/api/appointments'
import { APPOINTMENT_STATUSES } from '@/utils/appointmentStatus'

const props = defineProps({ count: { type: Number, default: 3 } })
const iso = date => format(date, 'yyyy-MM-dd')
const dates = Array.from({ length: props.count }, (_, i) => addDays(new Date(), i + 1))
const appointments = ref([])
const state = ref('loading')
async function load() {
  try {
    appointments.value = (await getAppointments({ startDate: iso(dates[0]), endDate: iso(dates[dates.length - 1]) })).data
    state.value = 'ready'
  } catch {
    // Já tinha os dias na tela: uma falha ao atualizar não apaga.
    if (state.value !== 'ready') state.value = 'failed'
  }
}
onMounted(load)
defineExpose({ load })

const days = computed(() => dates.map((date, index) => {
  const key = iso(date)
  const items = appointments.value.filter(item => item.status !== 'Cancelado' && iso(new Date(item.startTime)) === key)
  const name = index ? format(date, 'EEEE', { locale: ptBR }).replace('-feira', '') : 'amanhã'
  return {
    key,
    name: name.charAt(0).toUpperCase() + name.slice(1),
    number: format(date, 'd'),
    total: items.length,
    parts: APPOINTMENT_STATUSES.map(({ key: status, color }) => ({ status, color, count: items.filter(item => item.status === status).length })).filter(({ count }) => count),
  }
}))
const busiest = computed(() => Math.max(1, ...days.value.map(({ total }) => total)))
</script>

<template>
  <SidePanel title="Próximos dias">
    <template #tools><slot name="tools" /></template>
    <p v-if="state === 'failed'">Não deu para carregar os próximos dias.</p>
    <template v-else>
      <BarRow
        v-for="day in days" :key="day.key" :to="{ name: 'atendimentos', query: { from: day.key, to: day.key } }" :value="day.number" :title="day.name" :loading="state === 'loading'"
        :detail="day.total ? `${day.total} ${day.total === 1 ? 'atendimento' : 'atendimentos'}` : 'Livre'" :parts="day.parts" :total="busiest"
      />
    </template>
  </SidePanel>
</template>

<style scoped>
p { padding: var(--ds-space-6); font-size: var(--ds-font-sm); text-align: center; color: var(--ds-text-muted); }
</style>

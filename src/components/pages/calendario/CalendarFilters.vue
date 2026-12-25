<script setup>
// Resumo e filtros do Calendário: total com a barra, situações e profissionais.
// Fica no painel ao lado da grade, no botão "Filtros" e na gaveta do celular.
import { computed } from 'vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import { barBackground } from '@/utils/calendarLayout'

const props = defineProps({
  statuses: { type: Array, required: true }, // { key, label, color, count, active }
  doctors: { type: Array, required: true }, // { value, label, person, count }
  doctorId: { type: String, default: '' },
  total: { type: Number, required: true },
  period: { type: String, required: true },
  loading: Boolean,
})
const emit = defineEmits(['toggle', 'update:doctorId'])
const parts = computed(() => props.statuses.filter(({ key, count }) => key !== 'Cancelado' && count))
const options = computed(() => [{ value: '', label: 'Todos os profissionais' }, ...props.doctors])
</script>

<template>
  <div class="filters">
    <section>
      <p class="total"><AppSkeleton v-if="loading" width="44px" height="32px" /><strong v-else>{{ total }}</strong><span>{{ total === 1 ? 'atendimento' : 'atendimentos' }}<br>{{ period }}</span></p>
      <span class="bar" aria-hidden="true" :style="{ background: loading ? undefined : barBackground(parts) }" />
      <div role="group" aria-label="Situações">
        <button v-for="item in statuses" :key="item.key" type="button" class="row" :aria-pressed="item.active" :title="item.active ? `Esconder ${item.label}` : `Mostrar ${item.label}`" @click="emit('toggle', item.key)">
          <i class="dot" :style="{ '--dot': item.color }" /><span class="name">{{ item.label }}</span><AppSkeleton v-if="loading" width="18px" height="12px" /><b v-else>{{ item.count }}</b>
        </button>
      </div>
    </section>
    <section v-if="doctors.length > 1">
      <h2>Profissionais</h2>
      <StyledSelect v-if="doctors.length > 5" :model-value="doctorId" aria-label="Profissional" :options="options" @update:model-value="emit('update:doctorId', $event || '')" />
      <div v-else role="group" aria-label="Profissionais">
        <button v-for="doctor in doctors" :key="doctor.value" type="button" class="row person" :aria-pressed="!doctorId || doctorId === doctor.value" :title="doctorId === doctor.value ? 'Mostrar todos' : `Ver só ${doctor.label}`" @click="emit('update:doctorId', doctorId === doctor.value ? '' : doctor.value)">
          <TeamAvatar :person="doctor.person" :size="28" /><span class="name">{{ doctor.label }}</span><AppSkeleton v-if="loading" width="18px" height="12px" /><b v-else>{{ doctor.count }}</b>
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.filters, section { display: grid; gap: var(--ds-space-3); }
.filters { gap: var(--ds-space-4); }
.total { display: flex; align-items: center; gap: 10px; margin: 0; font-size: var(--ds-font-sm); line-height: 1.3; color: var(--ds-text-muted); }
.total strong { font-size: 36px; font-weight: 600; letter-spacing: -0.03em; line-height: 1; font-variant-numeric: tabular-nums; color: var(--ds-text); }
.bar { height: 8px; border-radius: 99px; background: var(--ds-surface-muted); }
h2 { margin: 0; font-size: var(--ds-font-base); font-weight: 600; }
.row { display: flex; align-items: center; gap: 10px; width: calc(100% + 16px); height: 28px; margin: 0 -8px; padding: 0 8px; border: 0; border-radius: 8px; background: none; font: inherit; font-size: var(--ds-font-sm); text-align: left; color: var(--ds-text-secondary); cursor: pointer; }
.row:hover { background: var(--ds-surface-muted); }
.row:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row b { font-weight: 500; font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.dot { width: 10px; height: 10px; border: 2px solid var(--dot); border-radius: 50%; background: var(--dot); }
[aria-pressed='false'] { color: var(--ds-text-subtle); }
[aria-pressed='false'] .dot { background: none; }
[aria-pressed='false'].person { opacity: .5; }
.person { height: 38px; }
</style>

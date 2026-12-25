<script setup>
// Atendimentos de hoje numa lista só, na ordem do dia. Fechada, abre perto de quem é a vez.
import { computed } from 'vue'
import TodayAction from './TodayAction.vue'
import { statusOf } from '@/utils/appointmentStatus'
import { formatTime } from '@/utils/format'
import { dayWindow } from '@/utils/todaySummary'

const props = defineProps({ appointments: { type: Array, required: true }, pendingIds: { type: Set, required: true } })
defineEmits(['open', 'confirm', 'attend'])
const LIMIT = 6
const all = defineModel('expanded', { type: Boolean, default: false })
const shown = computed(() => (all.value ? props.appointments : dayWindow(props.appointments, LIMIT)))
const isDone = ({ status }) => ['Realizado', 'Não Compareceu'].includes(status)
</script>

<template>
  <div>
    <ul>
      <li
        v-for="item in shown" :key="item._id" class="row" :class="{ 'is-done': isDone(item), 'is-current': item.status === 'Iniciado' }"
        :style="{ '--status-color': statusOf(item.status).color }" @click="$emit('open', item)"
      >
        <span class="time"><strong>{{ formatTime(item.startTime) }}</strong><small>até {{ formatTime(item.endTime) }}</small></span>
        <i />
        <span class="person">
          <button type="button" :title="item.patient?.name" @click.stop="$emit('open', item)">{{ item.patient?.name || 'Sem nome' }}</button>
          <small v-if="item.doctor?.name">{{ item.doctor.name }}</small>
        </span>
        <span class="status">{{ statusOf(item.status).label }}</span>
        <TodayAction class="action" plain :appointment="item" :pending="pendingIds.has(item._id)" @confirm="$emit('confirm', $event)" @attend="$emit('attend', $event)" />
      </li>
    </ul>
    <button v-if="appointments.length > LIMIT" type="button" class="more" :aria-expanded="all" @click="all = !all">{{ all ? 'Mostrar menos' : `Ver o dia todo (${appointments.length})` }}</button>
  </div>
</template>

<style scoped>
ul { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; margin: 0; padding: 0; list-style: none; }
.row { display: grid; grid-template-columns: 68px 4px minmax(0, 1fr) 108px 104px; align-items: center; gap: var(--ds-space-3); min-height: 62px; padding: var(--ds-space-2) var(--ds-space-3) var(--ds-space-2) var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); cursor: pointer; transition: border-color var(--ds-duration-base) ease; }
.row:hover { border-color: var(--ds-border-control-hover); }
.row > i { height: 34px; border-radius: 4px; background: var(--status-color); }
.time { display: flex; flex-direction: column; font-variant-numeric: tabular-nums; white-space: nowrap; }
.time strong { font-size: var(--ds-font-lg); font-weight: 600; line-height: 1.2; color: var(--ds-text); }
small { max-width: 100%; overflow: hidden; font-size: var(--ds-font-xs); text-overflow: ellipsis; white-space: nowrap; color: var(--ds-text-muted); }
.person { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; }
.person button { max-width: 100%; overflow: hidden; padding: 0; border: 0; background: none; font: inherit; font-size: var(--ds-font-base); font-weight: 500; text-overflow: ellipsis; white-space: nowrap; color: var(--ds-text); cursor: pointer; }
.action { width: 100%; }
.status { font-size: var(--ds-font-sm); white-space: nowrap; color: var(--ds-text-muted); }
button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; border-radius: 4px; }
/* Encerrado continua sendo um cartão; só o texto recua. */
.is-done .time strong, .is-done .person button { color: var(--ds-text-muted); }
.is-done > i { opacity: .5; }
.is-current { border-color: color-mix(in srgb, var(--status-color) 45%, var(--ds-border)); background: color-mix(in srgb, var(--status-color) 5%, var(--ds-surface)); }
.more { display: block; width: 100%; padding: var(--ds-space-3) 0 var(--ds-space-1); border: 0; background: none; font: inherit; font-size: var(--ds-font-sm); font-weight: 500; color: var(--azul-principal); cursor: pointer; }

/* No celular, botão e situação dividem a mesma coluna, sempre da mesma largura. */
@media (max-width: 640px) {
  .row { grid-template-columns: 58px 4px minmax(0, 1fr) 96px; gap: var(--ds-space-2); padding-left: var(--ds-space-3); }
  .row:not(.is-done) .status { display: none; }
  .is-done .status { font-size: var(--ds-font-xs); text-align: center; }
  .action { padding-inline: 0; }
}
</style>

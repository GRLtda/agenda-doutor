<script setup>
// Histórico do paciente: as visitas de um lado e, do outro, o que aconteceu na visita aberta.
import { computed, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import DeletedAppointments from './DeletedAppointments.vue'
import PatientPanel from './PatientPanel.vue'
import PatientSplit from './PatientSplit.vue'
import PatientSplitRow from './PatientSplitRow.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import { useMoneyMask } from '@/composables/useMoneyMask'
import { formatCurrency } from '@/utils/format'
import { quantityLabel } from '@/utils/patientProcedures'
import { hourLabel, timeAgo, visitDay, VISIT_COLORS } from '@/utils/patientSituation'
const props = defineProps({
  patientId: { type: String, default: '' },
  visits: { type: Array, default: () => [] }, // da mais nova para a mais antiga
  loading: Boolean,
  canOpenRecord: Boolean,
  canReopen: Boolean,
  canDelete: Boolean,
  canSchedule: Boolean,
  busyId: { type: String, default: null }, // a que está sendo reaberta
  deletedVersion: { type: Number, default: 0 },
})
defineEmits(['view', 'record', 'reopen', 'delete', 'schedule', 'restored'])
const { canSeeValues } = useMoneyMask()
const selected = ref(null) // null: ninguém escolheu ainda
const split = ref(null)
const isWaiting = computed(() => props.loading && !props.visits.length)
const current = computed(() => props.visits.find(({ _id }) => _id === selected.value) || props.visits[0])
function pick(id) { selected.value = id; split.value?.toTop() }

const titleOf = visit => `${visitDay(visit.startTime)}, ${hourLabel(visit.startTime)}`
const colorOf = visit => VISIT_COLORS[visit.status] || 'var(--ds-slate-400)'
const amount = count => (count ? `${count} ${count === 1 ? 'procedimento' : 'procedimentos'}` : '')
const summaryOf = visit => [visit.status, amount(visit.procedures?.length)].filter(Boolean).join(' · ')
// Vale o tempo real do atendimento; sem ele, o tempo marcado na agenda.
function lengthOf({ startedAt, finishedAt, startTime, endTime }) {
  const minutes = Math.round((new Date(finishedAt && startedAt ? finishedAt : endTime) - new Date(finishedAt && startedAt ? startedAt : startTime)) / 60000)
  if (!(minutes > 0)) return ''
  return [minutes >= 60 && `${Math.floor(minutes / 60)}h`, minutes % 60 && `${minutes % 60}min`].filter(Boolean).join(' ')
}
const facts = computed(() => current.value && [
  ['Situação', current.value.status, colorOf(current.value)],
  ['Profissional', current.value.doctor?.name],
  ['Tipo', current.value.type],
  ['Duração', current.value.status === 'Realizado' ? lengthOf(current.value) : ''],
  ['Fotos', current.value.photoCount ? String(current.value.photoCount) : ''],
].filter(([, value]) => value))
const texts = computed(() => current.value && [['Motivo do cancelamento', current.value.cancellationReason], ['Observação', current.value.notes]].filter(([, value]) => value))
const total = computed(() => (current.value?.procedures || []).reduce((sum, item) => sum + (Number(item.finalValue) || 0), 0))
const hasRecord = computed(() => props.canOpenRecord && ['Iniciado', 'Realizado'].includes(current.value?.status))
</script>

<template>
  <PatientPanel v-if="!isWaiting && !visits.length" class="is-alone" title="Histórico" flush>
    <div class="note">
      <strong>Nenhuma visita ainda</strong>
      <p>Depois do primeiro atendimento, tudo o que foi feito aparece aqui.</p>
      <AppButton v-if="canSchedule" size="sm" variant="primary" @click="$emit('schedule')"><AnimatedIcon name="schedule" :size="16" />Agendar visita</AppButton>
    </div>
    <DeletedAppointments v-if="patientId && canDelete" :patient-id="patientId" :version="deletedVersion" @restored="$emit('restored')" />
  </PatientPanel>

  <PatientSplit v-else ref="split" :is-open="Boolean(selected && current)" back="Todas as visitas" :aria-busy="isWaiting" @back="selected = null">
    <template #list>
      <PatientPanel class="visits" title="Visitas" flush>
        <ul v-if="isWaiting" aria-hidden="true"><li v-for="n in 5" :key="n" class="waiting"><AppSkeleton width="12px" height="12px" border-radius="50%" /><span><AppSkeleton width="56%" height="14px" /><AppSkeleton width="72%" height="12px" /></span></li></ul>
        <ul v-else>
          <li v-for="visit in visits" :key="visit._id"><PatientSplitRow :title="titleOf(visit)" :detail="summaryOf(visit)" :dot="colorOf(visit)" :is-current="current?._id === visit._id" @click="pick(visit._id)" /></li>
        </ul>
        <DeletedAppointments v-if="patientId && canDelete" :patient-id="patientId" :version="deletedVersion" @restored="$emit('restored')" />
      </PatientPanel>
    </template>

    <PatientPanel v-if="isWaiting" title="Visita" flush>
      <ul aria-hidden="true"><li v-for="n in 6" :key="n" class="waiting is-line"><AppSkeleton :width="`${34 - (n % 3) * 6}%`" height="14px" /><AppSkeleton width="22%" height="14px" /></li></ul>
    </PatientPanel>
    <PatientPanel v-else :key="current._id" :title="titleOf(current)" :hint="timeAgo(current.startTime)" flush>
      <template #actions>
        <span class="tools">
          <AppButton v-if="hasRecord" size="sm" :variant="current.status === 'Iniciado' ? 'primary' : 'outline'" :disabled="busyId === current._id" @click="$emit('record', current)"><AnimatedIcon :name="current.status === 'Iniciado' ? 'play' : 'record'" :size="16" />{{ current.status === 'Iniciado' ? 'Continuar' : 'Abrir prontuário' }}</AppButton>
          <AppButton v-else size="sm" variant="outline" @click="$emit('view', current)"><AnimatedIcon name="view" :size="16" />Ver atendimento</AppButton>
          <AppDropdownActions v-if="hasRecord || canDelete || (canReopen && current.status === 'Realizado')" menu-width="200px" :disabled="busyId === current._id">
            <template #icon><AnimatedIcon name="more" :size="20" /></template>
            <template #default="{ close }">
              <button v-if="hasRecord" type="button" class="dropdown-item" @click="close(); $emit('view', current)"><AnimatedIcon name="view" :size="16" />Ver atendimento</button>
              <button v-if="canReopen && current.status === 'Realizado'" type="button" class="dropdown-item" @click="close(); $emit('reopen', current)"><AnimatedIcon name="undo" :size="16" />Reabrir</button>
              <button v-if="canDelete" type="button" class="dropdown-item danger" @click="close(); $emit('delete', current)"><AnimatedIcon name="trash" :size="16" />Excluir</button>
            </template>
          </AppDropdownActions>
        </span>
      </template>
      <div class="reader ds-enter" tabindex="0" role="region" :aria-label="`Visita de ${titleOf(current)}`">
        <dl class="facts">
          <div v-for="[label, value, color] in facts" :key="label"><dt>{{ label }}</dt><dd><i v-if="color" :style="{ background: color }" />{{ value }}</dd></div>
        </dl>
        <dl v-if="texts.length" class="texts"><div v-for="[label, value] in texts" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div></dl>
        <h3>Procedimentos</h3>
        <ul v-if="current.procedures?.length" class="done">
          <li v-for="(item, index) in current.procedures" :key="item._id || index"><span>{{ item.name }}<small v-if="quantityLabel(item)">{{ quantityLabel(item) }}</small></span><b v-if="canSeeValues()">{{ formatCurrency(Number(item.finalValue) || 0) }}</b></li>
          <li v-if="canSeeValues() && current.procedures.length > 1" class="total"><span>Total</span><b>{{ formatCurrency(total) }}</b></li>
        </ul>
        <p v-else class="none">Nenhum procedimento registrado nesta visita.</p>
      </div>
    </PatientPanel>
  </PatientSplit>
</template>

<style scoped>
.is-alone { flex: 1; }
ul, dl, dd, p { margin: 0; padding: 0; list-style: none; }
.tools { display: flex; align-items: center; gap: var(--ds-space-1); }
li + li { border-top: 1px solid var(--ds-border); }
.waiting { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 62px; padding: 10px var(--ds-space-4); }
.waiting span { flex: 1; display: grid; gap: 8px; }
.is-line { justify-content: space-between; min-height: 48px; }

.reader { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.reader:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: var(--ds-space-4); padding: var(--ds-space-4); }
.texts { display: grid; gap: var(--ds-space-3); padding: 0 var(--ds-space-4) var(--ds-space-4); }
dt { margin-bottom: 4px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
dd { display: flex; align-items: center; gap: 8px; overflow-wrap: anywhere; font-size: var(--ds-font-base); font-weight: 500; line-height: 1.45; color: var(--ds-text); }
.texts dd { font-weight: 400; white-space: pre-line; }
dd i { flex: none; width: 8px; height: 8px; border-radius: 50%; }
h3 { padding: var(--ds-space-3) var(--ds-space-4) 0; border-top: 1px solid var(--ds-border); font-size: var(--ds-font-sm); font-weight: 500; color: var(--ds-text-muted); }
.done li { display: flex; align-items: baseline; justify-content: space-between; gap: var(--ds-space-4); padding: 12px var(--ds-space-4); font-size: var(--ds-font-base); }
.done span { min-width: 0; overflow-wrap: anywhere; }
.done small { margin-left: 8px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.done b { flex: none; font-weight: 500; font-variant-numeric: tabular-nums; }
.total { font-weight: 600; }
.total b { font-weight: 600; }
.none { padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-4); font-size: var(--ds-font-base); color: var(--ds-text-muted); }

.note { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); padding: var(--ds-space-6, 32px) var(--ds-space-4); text-align: center; }
.note strong { font-size: var(--ds-font-base); font-weight: 600; }
.note p { max-width: 340px; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
@container (max-width: 620px) {
  .visits > :deep(header) { display: none; } /* a aba já diz Histórico */
  .reader { flex: none; overflow: visible; }
  .facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>

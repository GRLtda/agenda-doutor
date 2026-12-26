<script setup>
// Procedimentos do paciente, juntos por procedimento. De um lado, o que já fez; do outro, cada vez que fez o que está aberto.
import { computed, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientPanel from './PatientPanel.vue'
import PatientSplit from './PatientSplit.vue'
import PatientSplitRow from './PatientSplitRow.vue'
import { useMoneyMask } from '@/composables/useMoneyMask'
import { formatCurrency } from '@/utils/format'
import { quantityLabel } from '@/utils/patientProcedures'
import { timeAgo, visitDay } from '@/utils/patientSituation'
const props = defineProps({
  groups: { type: Array, default: () => [] }, // groupProcedures()
  loading: Boolean,
  canAdd: Boolean,
})
defineEmits(['add', 'view']) // view: abrir a visita em que foi feito
const selected = defineModel('selected', { type: String, default: null })
const { canSeeValues } = useMoneyMask()
const split = ref(null)
const current = computed(() => props.groups.find(({ key }) => key === selected.value) || props.groups[0])
function pick(key) { selected.value = key; split.value?.toTop() }

const money = value => formatCurrency(Number(value) || 0)
const timesLabel = count => `${count} ${count === 1 ? 'vez' : 'vezes'}`
const summaryOf = ({ times, last }) => [timesLabel(times.length), last.date && timeAgo(last.date)].filter(Boolean).join(' · ')
const facts = computed(() => current.value && [
  ['Última vez', current.value.last.date && timeAgo(current.value.last.date)],
  ['Usou na última', quantityLabel(current.value.last)],
  ['Já fez', timesLabel(current.value.times.length)],
  ['Total', canSeeValues() && money(current.value.total)],
].filter(([, value]) => value))
const hasDiscount = ({ originalValue, finalValue }) => canSeeValues() && Number(originalValue) > Number(finalValue)
</script>

<template>
  <PatientPanel v-if="!loading && !groups.length" class="is-alone" title="Procedimentos" flush>
    <div class="note">
      <strong>Nenhum procedimento ainda</strong>
      <p>O que for feito nos atendimentos aparece aqui sozinho.</p>
      <AppButton v-if="canAdd" size="sm" variant="primary" @click="$emit('add')"><AnimatedIcon name="add" :size="16" />Adicionar procedimento</AppButton>
    </div>
  </PatientPanel>

  <PatientSplit v-else ref="split" :is-open="Boolean(selected && current)" back="Todos os procedimentos" :aria-busy="loading" @back="selected = null">
    <template #list>
      <PatientPanel title="Procedimentos" flush>
        <template v-if="canAdd" #actions><AppButton size="sm" variant="outline" :disabled="loading" @click="$emit('add')"><AnimatedIcon name="add" :size="16" />Adicionar</AppButton></template>
        <ul v-if="loading" aria-hidden="true"><li v-for="n in 5" :key="n" class="waiting"><AppSkeleton :width="`${70 - (n % 3) * 12}%`" height="14px" /><AppSkeleton width="48%" height="12px" /></li></ul>
        <ul v-else>
          <li v-for="group in groups" :key="group.key"><PatientSplitRow :title="group.name" :detail="summaryOf(group)" :is-current="current.key === group.key" @click="pick(group.key)" /></li>
        </ul>
      </PatientPanel>
    </template>

    <PatientPanel v-if="loading" title="Procedimento" flush>
      <ul aria-hidden="true"><li v-for="n in 5" :key="n" class="waiting is-line"><AppSkeleton :width="`${34 - (n % 3) * 6}%`" height="14px" /><AppSkeleton width="22%" height="14px" /></li></ul>
    </PatientPanel>
    <PatientPanel v-else :key="current.key" :title="current.name" flush>
      <div class="reader ds-enter" tabindex="0" role="region" :aria-label="current.name">
        <dl class="facts"><div v-for="[label, value] in facts" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div></dl>
        <h3>Cada vez que fez</h3>
        <ol class="times">
          <li v-for="(time, index) in current.times" :key="time._id || index">
            <component :is="time.visit ? 'button' : 'div'" class="time" :type="time.visit && 'button'" @click="time.visit && $emit('view', time.visit)">
              <i />
              <span><strong>{{ time.date ? visitDay(time.date) : 'Sem data' }}</strong><small>{{ [quantityLabel(time), time.visit?.doctor?.name].filter(Boolean).join(' · ') || (time.visit ? 'Ver atendimento' : 'Adicionado na ficha') }}</small></span>
              <b v-if="canSeeValues()"><s v-if="hasDiscount(time)">{{ money(time.originalValue) }}</s>{{ money(time.finalValue) }}</b>
              <AnimatedIcon v-if="time.visit" class="go" name="next" :size="16" /><span v-else-if="current.times.some(({ visit }) => visit)" class="go" />
            </component>
          </li>
        </ol>
      </div>
    </PatientPanel>
  </PatientSplit>
</template>

<style scoped>
.is-alone { flex: 1; }
ul, ol, dl, dd { margin: 0; padding: 0; list-style: none; }
ul li + li { border-top: 1px solid var(--ds-border); }
.waiting { display: grid; align-content: center; gap: 8px; min-height: 62px; padding: 10px var(--ds-space-4); }
.is-line { display: flex; align-items: center; justify-content: space-between; min-height: 48px; }

.reader { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.reader:focus-visible, .time:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(88px, 1fr)); gap: var(--ds-space-3); padding: var(--ds-space-4); }
dt { margin-bottom: 4px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
dt, dd { white-space: nowrap; }
dd { font-size: var(--ds-font-base); font-weight: 500; font-variant-numeric: tabular-nums; color: var(--ds-text); }
h3 { padding: var(--ds-space-3) var(--ds-space-4) 6px; border-top: 1px solid var(--ds-border); font-size: var(--ds-font-sm); font-weight: 500; color: var(--ds-text-muted); }

/* As vezes ligadas por uma linha, igual às visitas do Detalhes. */
.times { padding-bottom: var(--ds-space-2); }
.time { position: relative; display: flex; align-items: center; gap: var(--ds-space-3); box-sizing: border-box; width: 100%; min-height: 58px; padding: 8px var(--ds-space-3) 8px var(--ds-space-4); border: 0; background: none; font: inherit; font-size: var(--ds-font-base); text-align: left; color: var(--ds-text); }
button.time { cursor: pointer; transition: background-color var(--ds-duration-base) ease; }
button.time:hover { background: var(--ds-surface-subtle); }
.time i { z-index: 1; flex: none; box-sizing: border-box; width: 12px; height: 12px; border: 3px solid var(--ds-emerald-500); border-radius: 50%; background: var(--ds-surface); }
li + li .time::before, li:not(:last-child) .time::after { content: ''; position: absolute; left: calc(var(--ds-space-4) + 5px); width: 2px; background: var(--ds-border); }
li + li .time::before { top: 0; bottom: calc(50% + 8px); }
li:not(:last-child) .time::after { top: calc(50% + 8px); bottom: 0; }
.time > span:not(.go) { flex: 1; min-width: 0; }
.time strong { display: block; font-weight: 500; }
.time small { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.time b { flex: none; display: grid; justify-items: end; font-weight: 500; font-variant-numeric: tabular-nums; }
.time s { font-size: var(--ds-font-xs); font-weight: 400; color: var(--ds-text-muted); }
.go { flex: none; width: 16px; color: var(--ds-text-muted); }

.note { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); padding: var(--ds-space-6, 32px) var(--ds-space-4); text-align: center; }
.note strong { font-size: var(--ds-font-base); font-weight: 600; }
.note p { max-width: 340px; margin: 0; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
@container (max-width: 620px) {
  .reader { flex: none; overflow: visible; }
  .facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>

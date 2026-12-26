<script setup>
// Primeira parte da ficha: o cadastro, as visitas e as anamneses num olhar. O que falta vira um atalho para preencher.
import { computed } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import PatientPanel from './PatientPanel.vue'
import PatientStatusBadge from './PatientStatusBadge.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import CopyContact from '@/components/global/CopyContact.vue'
import { formatCPF } from '@/directives/cpf-mask.js'
import { addressLines, ageOf, textDate } from '@/utils/patientForm'
import { hourLabel, phoneLabel, visitDay, VISIT_COLORS } from '@/utils/patientSituation'
const props = defineProps({
  patient: { type: Object, default: null }, // sem paciente, mostra o carregamento com a mesma forma
  appointments: { type: Array, default: null }, // null: sem permissão para ver
  anamneses: { type: Array, default: null }, // { _id, name, kind, item }
  visitsLoading: Boolean,
  anamnesesLoading: Boolean,
  canEdit: Boolean,
  canAssign: Boolean,
  canSeeHistory: Boolean,
  canSchedule: Boolean,
})
defineEmits(['edit', 'visit', 'anamnesis', 'assign', 'go', 'schedule'])
const rows = computed(() => {
  const patient = props.patient || {}
  const birth = textDate(patient.birthDate)
  return [
    { field: 'phone', label: 'Telefone', value: phoneLabel(patient), copy: 'Telefone copiado', warning: patient.isInvalidWhatsapp && 'Sem WhatsApp' },
    { field: 'email', label: 'E-mail', value: patient.email, copy: 'E-mail copiado' },
    { field: 'birthDate', label: 'Nascimento', value: birth && `${birth} (${ageOf(patient.birthDate.slice(0, 10))} anos)` },
    { field: 'cpf', label: 'CPF', value: patient.cpf && formatCPF(patient.cpf), copy: 'CPF copiado' },
    { field: 'gender', label: 'Gênero', value: patient.gender },
    { field: 'nickname', label: 'Apelido', value: patient.nickname },
    { field: 'referralSource', label: 'Como conheceu', value: patient.referralSource },
    { field: 'address', label: 'Endereço', value: addressLines(patient.address).join('\n') },
    { field: 'createdAt', label: 'Paciente desde', value: textDate(patient.createdAt), fixed: true },
  ].filter(row => row.value || !row.fixed || !props.patient)
})
const WIDTHS = ['62%', '74%', '52%', '46%', '34%', '40%', '38%', '80%', '36%'] // larguras variadas, como texto de verdade
const visits = computed(() => [...(props.appointments || [])].sort((a, b) => new Date(b.startTime) - new Date(a.startTime)).slice(0, 5))
const BADGES = { answered: ['success', 'Respondida'], pending: ['warning', 'Pendente'] }
</script>

<template>
  <div class="details">
    <PatientPanel title="Cadastro" flush>
      <template v-if="canEdit" #actions><AppButton size="sm" variant="outline" @click="$emit('edit', 'name')"><AnimatedIcon name="edit" :size="16" />Editar</AppButton></template>
      <dl>
        <div v-for="(row, index) in rows" :key="row.field" :class="{ blank: patient && !row.value }">
          <dt>{{ row.label }}</dt>
          <dd v-if="!patient"><AppSkeleton :width="WIDTHS[index]" height="14px" /></dd>
          <dd v-else-if="row.value"><CopyContact v-if="row.copy" :value="row.value" :label="`Copiar ${row.label}`" :message="row.copy">{{ row.value }}</CopyContact><template v-else>{{ row.value }}</template><em v-if="row.warning">{{ row.warning }}</em></dd>
          <dd v-else-if="canEdit"><button type="button" class="add" :aria-label="`Adicionar ${row.label}`" @click="$emit('edit', row.field)"><AnimatedIcon name="add" :size="16" />Adicionar</button></dd>
          <dd v-else class="is-empty">Não informado</dd>
        </div>
      </dl>
    </PatientPanel>

    <div class="stack">
      <PatientPanel v-if="appointments" title="Visitas" flush>
        <template v-if="canSeeHistory && visits.length" #actions><AppButton size="sm" variant="outline" @click="$emit('go', 'history')">Ver histórico</AppButton></template>
        <ul v-if="visitsLoading" class="timeline spread" aria-hidden="true"><li v-for="n in 4" :key="n" class="waiting"><AppSkeleton width="12px" height="12px" border-radius="50%" /><span><AppSkeleton width="48%" height="14px" /><AppSkeleton width="66%" height="12px" /></span></li></ul>
        <ul v-else-if="visits.length" class="timeline" :class="{ spread: visits.length > 2 }">
          <li v-for="visit in visits" :key="visit._id">
            <button type="button" :style="{ '--dot': VISIT_COLORS[visit.status] || 'var(--ds-slate-400)' }" @click="$emit('visit', visit)"><i /><span><strong>{{ visitDay(visit.startTime) }}, {{ hourLabel(visit.startTime) }}</strong><small>{{ [visit.status, visit.doctor?.name].filter(Boolean).join(' · ') }}</small></span><AnimatedIcon name="next" :size="16" /></button>
          </li>
        </ul>
        <div v-else class="none"><p>Ainda não veio e não tem horário marcado.</p><AppButton v-if="canSchedule" size="sm" variant="outline" @click="$emit('schedule')">Agendar primeira visita</AppButton></div>
      </PatientPanel>

      <PatientPanel v-if="anamneses" title="Anamneses" flush>
        <template #actions><AppButton v-if="canAssign" size="sm" variant="outline" @click="$emit('assign')">Aplicar nova</AppButton></template>
        <ul v-if="anamnesesLoading && !anamneses.length" aria-hidden="true"><li v-for="n in 2" :key="n" class="waiting"><span><AppSkeleton width="55%" height="14px" /></span><AppSkeleton width="72px" height="20px" border-radius="99px" /></li></ul>
        <ul v-else-if="anamneses.length">
          <li v-for="{ _id, name, kind } in anamneses.slice(0, 4)" :key="_id">
            <button type="button" @click="$emit('anamnesis', { _id })"><span><strong>{{ name }}</strong></span><PatientStatusBadge :tone="BADGES[kind][0]">{{ BADGES[kind][1] }}</PatientStatusBadge><AnimatedIcon name="next" :size="16" /></button>
          </li>
        </ul>
        <p v-else>Nenhuma anamnese aplicada.</p>
      </PatientPanel>
    </div>
  </div>
</template>

<style scoped>
.details { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); height: 100%; gap: var(--ds-space-4); }
.details > :only-child, .details > :first-child:has(+ .stack:empty) { grid-column: 1 / -1; }
/* As colunas terminam na mesma linha do menu: o cadastro e as visitas repartem a altura que sobra. */
.stack { display: grid; grid-template: 1fr / minmax(0, 1fr); grid-auto-rows: auto; gap: var(--ds-space-4); }
dl { flex: 1; display: grid; grid-auto-rows: minmax(auto, 1fr); }
.timeline.spread { flex: 1; display: grid; grid-auto-rows: 1fr; }
.none { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); padding: var(--ds-space-5) var(--ds-space-4); text-align: center; }
.none p { padding: 0; }
.timeline.spread li, .timeline.spread button { height: 100%; }
dl, ul, p { margin: 0; padding: 0; list-style: none; }
dl > div { display: grid; grid-template-columns: 120px minmax(0, 1fr); align-content: center; align-items: baseline; gap: var(--ds-space-3); padding: 11px var(--ds-space-4); }
dl > div + div, li + li { border-top: 1px solid var(--ds-border); }
dt { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
dd { margin: 0; overflow-wrap: anywhere; font-size: var(--ds-font-base); font-variant-numeric: tabular-nums; line-height: 1.45; white-space: pre-line; }
dd em { margin-left: 8px; font-size: var(--ds-font-xs); font-style: normal; color: var(--ds-red-600); }
.is-empty { color: var(--ds-text-subtle); }
.add { display: inline-flex; align-items: center; gap: 4px; padding: 0; border: 0; background: none; font: inherit; font-size: var(--ds-font-sm); font-weight: 500; color: var(--azul-principal); cursor: pointer; }
.add:hover { text-decoration: underline; }
li > button { display: flex; align-items: center; gap: var(--ds-space-3); width: 100%; min-height: 56px; padding: 10px var(--ds-space-3) 10px var(--ds-space-4); border: 0; background: none; font: inherit; text-align: left; color: var(--ds-text); cursor: pointer; transition: background-color var(--ds-duration-base) ease; }
li > button:hover { background: var(--ds-surface-subtle); }
li > button:focus-visible, .add:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
li span { flex: 1; min-width: 0; }
li :deep(.status-badge) { flex: none; }
li strong { display: block; overflow-wrap: anywhere; font-size: var(--ds-font-base); font-weight: 500; }
li small { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
li svg { flex-shrink: 0; color: var(--ds-text-subtle); }
/* As visitas são ligadas por uma linha, da mais nova para a mais antiga. */
.timeline li + li { border-top: 0; }
.timeline button { position: relative; }
.timeline i { z-index: 1; flex-shrink: 0; width: 12px; height: 12px; border: 3px solid var(--dot); border-radius: 50%; background: var(--ds-surface); }
.timeline li:not(:last-child) button::after { content: ''; position: absolute; top: calc(50% + 8px); left: calc(var(--ds-space-4) + 5px); width: 2px; height: calc(100% - 16px); background: var(--ds-border); }
.waiting { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 56px; padding: 10px var(--ds-space-4); }
.waiting span { display: grid; gap: 8px; }
.card p, p { padding: var(--ds-space-5) var(--ds-space-4); font-size: var(--ds-font-base); color: var(--ds-text-muted); }
/* No celular aparece só o que está preenchido; o resto entra pelo Editar. */
@media (max-width: 768px) { .blank { display: none !important; } dl > .blank:first-child + div { border-top: 0; } }
@media (max-width: 1180px) { .details { grid-template-columns: minmax(0, 1fr); height: auto; } }
@media (max-width: 400px) { dl > div { grid-template-columns: 104px minmax(0, 1fr); gap: var(--ds-space-2); padding-inline: var(--ds-space-3); } }
</style>

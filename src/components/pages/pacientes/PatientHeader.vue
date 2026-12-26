<script setup>
// Quem é o paciente, a última visita e o próximo horário. Um botão principal (slot "primary"); o resto fica nos três pontos (slot "menu").
import { computed, nextTick, ref, watch } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import PatientInitials from './PatientInitials.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import { ageOf } from '@/utils/patientForm'
import { phoneLabel, situationOf, visitsOf } from '@/utils/patientSituation'
const props = defineProps({
  patient: { type: Object, default: null }, // sem paciente, mostra o carregamento
  showVisits: { type: Boolean, default: true }, // quem não vê a agenda não vê esta linha
  visitsLoading: Boolean,
  compact: Boolean, // no celular, fora do Detalhes, vira uma linha só: foto pequena e nome
})
defineEmits(['back', 'next']) // next: abrir o próximo horário
const facts = computed(() => {
  const age = ageOf(props.patient?.birthDate?.slice(0, 10))
  return [{ key: 'phone', text: phoneLabel(props.patient) }, { key: 'age', text: age !== null && `${age} ${age === 1 ? 'ano' : 'anos'}` }].filter(fact => fact.text)
})
// O topo encolhe e cresce deslizando, para as abas não pularem de lugar.
const root = ref(null)
watch(() => props.compact, async () => {
  const before = root.value?.offsetHeight
  await nextTick()
  const after = root.value?.offsetHeight
  if (!before || before === after || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  root.value.animate?.([{ height: `${before}px`, overflow: 'hidden' }, { height: `${after}px`, overflow: 'hidden' }], { duration: 280, easing: 'cubic-bezier(.23, 1, .32, 1)' })
})
</script>

<template>
  <header ref="root" class="patient-top" :class="{ 'is-compact': compact, 'has-next': patient?.nextAppointment, 'is-loading': !patient }">
    <button type="button" class="back" aria-label="Voltar" @click="$emit('back')"><AnimatedIcon name="back" :size="18" /><span>Voltar</span></button>
    <div class="menu"><slot v-if="patient" name="menu" /></div>
    <PatientInitials v-if="patient" class="face" :name="patient.name" :size="64" :color="showVisits && !visitsLoading ? situationOf(patient).color : undefined" />
    <AppSkeleton v-else class="face" width="64px" height="64px" border-radius="50%" />
    <div class="who">
      <template v-if="patient"><h1>{{ patient.name }}</h1><p><span v-for="fact in facts" :key="fact.key" :class="fact.key">{{ fact.text }}</span></p></template>
      <template v-else><AppSkeleton width="160px" height="24px" /><AppSkeleton width="130px" height="16px" /></template>
    </div>
    <ol v-if="showVisits" class="visits" :aria-busy="visitsLoading">
      <li v-for="(visit, index) in visitsOf(patient || {})" :key="visit.label" :class="{ 'is-empty': !patient || visitsLoading || !visit.color }" :style="{ '--dot': visit.color }"><i /><small>{{ visit.label }}</small><AppSkeleton v-if="!patient || visitsLoading" width="76px" height="17px" /><strong v-else>{{ visit.value }}</strong><button v-if="index && patient?.nextAppointment && !visitsLoading" type="button" aria-label="Ver próximo horário" @click="$emit('next')" /></li>
    </ol>
    <div class="primary"><AppSkeleton v-if="!patient || visitsLoading" width="100%" height="40px" border-radius="var(--ds-radius-control)" /><slot v-else name="primary" /></div>
  </header>
</template>

<style scoped>
.patient-top { display: grid; grid-template: "back menu" "face face" "who who" "visits visits" "primary primary" / minmax(0, 1fr) auto; align-items: center; padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: 16px; background: var(--ds-surface); font-family: var(--fonte-principal); color: var(--ds-text); }
.back { grid-area: back; justify-self: start; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 0; border: 0; border-radius: 8px; background: none; font: inherit; font-size: var(--ds-font-sm); color: var(--ds-text-secondary); cursor: pointer; transition: color var(--ds-duration-base) ease; }
.back:hover { color: var(--azul-principal); }
.back:focus-visible, .visits button:focus-visible { outline: 2px solid var(--ds-border-focus); }
.menu { grid-area: menu; justify-self: end; }
.face { grid-area: face; margin-top: var(--ds-space-2); }
.who { grid-area: who; display: grid; gap: 2px; min-width: 0; margin-top: var(--ds-space-2); }
h1 { overflow-wrap: anywhere; font-size: var(--ds-font-xl); font-weight: 600; letter-spacing: -0.01em; line-height: 1.25; }
.is-loading .who { gap: 8px; }
.who p { display: flex; flex-wrap: wrap; margin: 0; font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.phone + .age::before { content: '·'; margin: 0 6px; }
/* Última visita e próximo horário ligados por uma linha, igual ao cartão da lista. */
.visits { grid-area: visits; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); margin: var(--ds-space-3) 0 0; padding: 0; list-style: none; }
.visits li { position: relative; display: flex; flex-direction: column; gap: 2px; min-width: 0; padding: 18px var(--ds-space-1) 0 0; }
.visits i { position: absolute; z-index: 1; top: 0; left: 0; box-sizing: border-box; width: 12px; height: 12px; border: 3px solid var(--dot); border-radius: 50%; background: var(--ds-surface); }
.visits li:first-child::before { content: ''; position: absolute; top: 5px; right: 4px; left: 16px; height: 2px; border-radius: 2px; background: var(--ds-border); }
.visits small { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.visits strong { font-size: var(--ds-font-sm); font-weight: 600; font-variant-numeric: tabular-nums; }
.visits .is-empty i { border: 2px dashed var(--ds-slate-300); }
.visits .is-empty strong { font-weight: 500; color: var(--ds-text-muted); }
.visits button { position: absolute; inset: -4px; border: 0; border-radius: 10px; background: none; cursor: pointer; }
.primary { grid-area: primary; display: grid; margin-top: var(--ds-space-3); }
.primary:empty { display: none; }

/* Tela baixa (notebook): a foto vai para o lado do nome e o menu inteiro cabe sem rolar. */
@media (min-width: 769px) and (max-height: 810px) {
  .patient-top { grid-template: "back back menu" "face who who" "visits visits visits" "primary primary primary" / auto minmax(0, 1fr) auto; column-gap: var(--ds-space-3); padding: var(--ds-space-2) var(--ds-space-3) var(--ds-space-3); }
  .face { width: 44px !important; height: 44px !important; margin-top: 4px; font-size: 16px !important; }
  .who { margin-top: 4px; }
  h1 { font-size: var(--ds-font-lg); }
  .phone { display: none; } /* já está no Cadastro, logo ao lado */
  .phone + .age::before { content: none; }
}
/* Celular: tudo no centro, com Voltar e os três pontos do mesmo tamanho, um de cada lado. Tocar no próximo horário abre; sem horário, aparece o Agendar. */
@media (max-width: 768px) {
  .patient-top { grid-template: "back face menu" "who who who" "visits visits visits" "primary primary primary" / 44px minmax(0, 1fr) 44px; padding: 0; border: 0; border-radius: 0; background: none; }
  .is-loading .primary, .has-next .primary { display: none; }
  .back, .menu { align-self: start; width: 44px; height: 44px; }
  .menu { display: grid; place-items: center end; }
  .back { justify-content: flex-start; }
  .back span, .phone { display: none; }
  .phone + .age::before { content: none; }
  .face { justify-self: center; margin-top: 0; }
  .who { justify-items: center; text-align: center; }
  .visits { margin-top: var(--ds-space-4); }
  .visits li { align-items: center; padding-right: 0; text-align: center; }
  .visits i { left: calc(50% - 6px); }
  .visits li:first-child::before { right: calc(-50% + 10px); left: calc(50% + 10px); }
  .is-compact { grid-template: "back face who menu" / 36px 32px minmax(0, 1fr) 44px; column-gap: 10px; }
  .is-compact :is(.visits, .primary, .who p) { display: none; }
  .is-compact .face { width: 32px !important; height: 32px !important; font-size: 12px !important; }
  .is-compact .who { justify-items: start; margin: 0; text-align: left; }
  .is-compact h1 { overflow: hidden; max-width: 100%; font-size: 16px; text-overflow: ellipsis; white-space: nowrap; }
}
</style>

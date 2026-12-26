<script setup>
// Cartão do paciente escolhido: ao lado da lista no computador, numa gaveta no celular. A linha liga a última visita ao próximo horário.
import { computed } from 'vue'
import { Mail, Phone, Stethoscope } from 'lucide-vue-next'
import PatientInitials from './PatientInitials.vue'
import PatientListActions from './PatientListActions.vue'
import PatientNextStep from './PatientNextStep.vue'
import AppButton from '@/components/global/AppButton.vue'
import CopyContact from '@/components/global/CopyContact.vue'
import { phoneLabel, situationOf, visitsOf } from '@/utils/patientSituation'
const props = defineProps({ patient: { type: Object, required: true }, loading: Boolean })
defineEmits(['view', 'schedule', 'delete'])
const situation = computed(() => situationOf(props.patient))
</script>

<template>
  <div class="peek">
    <PatientListActions class="menu" :patient="patient" @view-appointment="$emit('view', patient)" @create-attendance="$emit('schedule', patient)" @delete="$emit('delete', patient._id)" />
    <PatientInitials :name="patient.name" :size="56" :color="situation.color" />
    <h2>{{ patient.name }}</h2>
    <ol class="line">
      <li v-for="visit in visitsOf(patient)" :key="visit.label" :class="{ 'is-empty': !visit.color }" :style="{ '--dot': visit.color }"><i /><small>{{ visit.label }}</small><strong>{{ visit.value }}</strong></li>
    </ol>
    <div class="info">
      <p v-if="patient.phone"><Phone :size="16" /><CopyContact :value="phoneLabel(patient)" label="Copiar telefone" message="Telefone copiado">{{ phoneLabel(patient) }}</CopyContact></p>
      <p v-if="patient.email"><Mail :size="16" /><CopyContact :value="patient.email" label="Copiar e-mail" message="E-mail copiado"><span class="email">{{ patient.email }}</span></CopyContact></p>
      <p v-if="patient.professional"><Stethoscope :size="16" />{{ patient.professional.name }}</p>
    </div>
    <div class="actions">
      <PatientNextStep size="md" :patient="patient" :loading="loading" @view="$emit('view', patient)" @schedule="$emit('schedule', patient)" />
      <AppButton variant="outline" :to="`/pacientes/${patient._id}`">Ficha</AppButton>
    </div>
  </div>
</template>

<style scoped>
.peek { position: relative; font-family: var(--fonte-principal); color: var(--ds-text); animation: peek-in var(--ds-duration-base) var(--ds-ease-out); }
@keyframes peek-in { from { opacity: 0; transform: translateY(6px); } }
.menu { position: absolute; top: 0; right: 0; }
h2 { margin: var(--ds-space-3) 0 var(--ds-space-1); font-size: var(--ds-font-xl); font-weight: 600; letter-spacing: -0.01em; line-height: 1.25; }
/* Última visita e próximo horário ligados por uma linha. */
.line { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); margin: var(--ds-space-3) 0 0; padding: 0; list-style: none; }
.line li { position: relative; display: flex; flex-direction: column; gap: 2px; min-width: 0; padding: 20px var(--ds-space-2) 0 0; }
.line i { position: absolute; z-index: 1; top: 0; left: 0; width: 12px; height: 12px; border: 3px solid var(--dot); border-radius: 50%; background: var(--ds-surface); }
.line li:first-child::before { content: ''; position: absolute; top: 5px; left: 16px; right: 4px; height: 2px; border-radius: 2px; background: var(--ds-border); }
.line small { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.line strong { font-size: var(--ds-font-sm); font-weight: 600; font-variant-numeric: tabular-nums; }
.is-empty i { border-color: var(--ds-slate-300); border-style: dashed; border-width: 2px; }
.is-empty strong { font-weight: 500; color: var(--ds-text-muted); }
.info { display: grid; gap: var(--ds-space-3); margin: var(--ds-space-4) 0; padding: var(--ds-space-3); border-radius: 12px; background: var(--ds-surface-subtle); font-size: var(--ds-font-sm); }
.info:not(:has(p)) { display: none; }
.info p { display: flex; align-items: center; gap: var(--ds-space-2); min-width: 0; margin: 0; font-variant-numeric: tabular-nums; color: var(--ds-text-secondary); }
.info svg { flex-shrink: 0; color: var(--ds-text-muted); }
.email { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.actions { display: flex; gap: var(--ds-space-2); }
.actions > * { flex: 1; }
@media (prefers-reduced-motion: reduce) { .peek { animation: none; } }
</style>

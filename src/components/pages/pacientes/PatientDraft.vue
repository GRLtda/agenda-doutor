<script setup>
// O cartão do paciente se montando enquanto a pessoa digita, igual ao que vai aparecer na lista.
import { computed } from 'vue'
import { Cake, Mail, MapPin, Phone } from 'lucide-vue-next'
import PatientInitials from './PatientInitials.vue'
import { ageOf, toIsoDate } from '@/utils/patientForm'
import { phoneLabel } from '@/utils/patientSituation'
const props = defineProps({ patient: { type: Object, required: true } })
const lines = computed(() => {
  const { birthText, email, address } = props.patient
  const iso = toIsoDate(birthText)
  const age = ageOf(iso)
  return [
    { icon: Phone, empty: 'Telefone', text: phoneLabel(props.patient) },
    { icon: Cake, empty: 'Nascimento', text: iso && `${birthText}, ${age} ${age === 1 ? 'ano' : 'anos'}` },
    { icon: Mail, empty: 'E-mail', text: email },
    { icon: MapPin, empty: 'Endereço', text: [[address.street, address.number].filter(Boolean).join(', '), address.district, [address.city, address.state].filter(Boolean).join('/')].filter(Boolean).join(' · ') },
  ]
})
</script>

<template>
  <div class="draft" aria-hidden="true">
    <PatientInitials :name="patient.name" :size="56" :color="patient.name ? 'var(--ds-violet-500)' : 'var(--ds-slate-400)'" />
    <strong :class="{ 'is-empty': !patient.name.trim() }">{{ patient.name.trim() || 'Novo paciente' }}</strong>
    <small>{{ patient.nickname ? `Prefere ser chamado de ${patient.nickname}` : 'Assim ele vai aparecer na sua lista' }}</small>
    <ul>
      <li v-for="line in lines" :key="line.empty" :class="{ 'is-empty': !line.text }"><component :is="line.icon" :size="16" /><span>{{ line.text || line.empty }}</span></li>
    </ul>
  </div>
</template>

<style scoped>
.draft { display: flex; flex-direction: column; align-items: flex-start; }
strong { max-width: 100%; margin-top: var(--ds-space-3); overflow-wrap: anywhere; font-size: var(--ds-font-xl); font-weight: 600; letter-spacing: -0.01em; line-height: 1.25; color: var(--ds-text); }
small { margin-top: 4px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
ul { display: grid; gap: var(--ds-space-3); width: 100%; margin: var(--ds-space-4) 0 0; padding: var(--ds-space-3); border-radius: 12px; background: var(--ds-surface-subtle); list-style: none; }
li { display: flex; align-items: flex-start; gap: var(--ds-space-2); min-width: 0; font-size: var(--ds-font-sm); line-height: 1.35; color: var(--ds-text); }
li svg { flex-shrink: 0; margin-top: 1px; color: var(--ds-text-muted); }
li span { min-width: 0; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.is-empty, li.is-empty { color: var(--ds-text-subtle); }
li.is-empty svg { color: var(--ds-text-subtle); }
</style>

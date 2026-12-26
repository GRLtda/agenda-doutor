<script setup>
// Faixa com a pessoa do item aberto nas listas da clínica: iniciais, telefone que copia e o atalho para a ficha.
import AppButton from '@/components/global/AppButton.vue'
import CopyContact from '@/components/global/CopyContact.vue'
import PatientInitials from '@/components/pages/pacientes/PatientInitials.vue'
import { usePermissions } from '@/composables/usePermissions'
import { phoneLabel } from '@/utils/patientSituation'
const props = defineProps({ name: { type: String, required: true }, phone: { type: String, default: '' }, patientId: { type: String, default: '' }, color: { type: String, default: undefined }, tab: { type: String, default: undefined } }) // tab: parte da ficha que abre
const { can } = usePermissions()
const phoneText = () => phoneLabel({ phone: props.phone })
</script>

<template>
  <div class="person">
    <PatientInitials :name="name" :color="color" />
    <div class="who">
      <strong>{{ name }}</strong>
      <CopyContact v-if="phoneText()" :value="phoneText()" label="Copiar telefone" message="Telefone copiado">{{ phoneText() }}</CopyContact>
    </div>
    <AppButton v-if="patientId && can('pacientes.view')" size="sm" variant="outline" :to="{ name: 'detalhes-paciente', params: { id: patientId, tab } }">Ver ficha</AppButton>
  </div>
</template>

<style scoped>
.person { display: flex; flex: none; align-items: center; gap: var(--ds-space-3); padding: var(--ds-space-3) var(--ds-space-4); border-bottom: 1px solid var(--ds-border); }
.who { display: grid; flex: 1; justify-items: start; gap: 1px; min-width: 0; font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
strong { overflow-wrap: anywhere; font-size: var(--ds-font-md); font-weight: 600; line-height: 1.3; color: var(--ds-text); }
</style>

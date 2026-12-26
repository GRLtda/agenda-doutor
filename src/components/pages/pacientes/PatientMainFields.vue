<script setup>
// O que é preciso para cadastrar: nome, telefone e gênero. Avisa se o telefone já é de alguém.
import { ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppChoice from '@/components/global/AppChoice.vue'
import FormInput from '@/components/global/FormInput.vue'
import PhoneInputWithDDI from '@/components/global/PhoneInputWithDDI.vue'
import { GENDERS } from '@/utils/patientForm'
defineProps({ errors: { type: Object, required: true }, twins: { type: Array, default: () => [] } })
const patient = defineModel({ type: Object, required: true })
const name = ref(null)
defineExpose({ focus: () => name.value?.inputRef?.focus() })
</script>

<template>
  <div class="fields">
    <FormInput ref="name" v-model="patient.name" class="wide" data-field="name" label="Nome completo" placeholder="Nome do paciente" required :error="errors.name" :input-attrs="{ autocomplete: 'off', autocapitalize: 'words' }" />
    <PhoneInputWithDDI v-model="patient.phone" v-model:country-code="patient.countryCode" data-field="phone" label="Telefone" required :error="errors.phone" />
    <AppChoice v-model="patient.gender" data-field="gender" label="Gênero" :options="GENDERS" required :error="errors.gender" />
    <p v-if="twins.length" class="twin wide" role="status">
      <AnimatedIcon name="findPerson" :size="18" />
      <span>Já existe um cadastro com {{ twins[0].match }}: <router-link :to="`/pacientes/${twins[0]._id}`" target="_blank">{{ twins[0].name }}</router-link>{{ twins.length > 1 ? ` e mais ${twins.length - 1}` : '' }}. Pode continuar se for outra pessoa.</span>
    </p>
  </div>
</template>

<style scoped>
.twin { display: flex; align-items: flex-start; gap: 10px; margin: 0; padding: var(--ds-space-3); border-radius: 12px; background: var(--ds-amber-50); font-size: var(--ds-font-sm); line-height: 1.45; color: var(--ds-amber-900); }
.twin svg { flex-shrink: 0; color: var(--ds-amber-600); }
.twin a { font-weight: 600; color: inherit; text-decoration: underline; }
</style>

<script setup>
// Dados que ajudam, mas não impedem o cadastro. A data é digitada: achar 1980 num calendário demora.
import AppChoice from '@/components/global/AppChoice.vue'
import FormInput from '@/components/global/FormInput.vue'
import { SOURCES, maskDate } from '@/utils/patientForm'
defineProps({ errors: { type: Object, required: true } })
const patient = defineModel({ type: Object, required: true })
</script>

<template>
  <div class="fields">
    <FormInput :model-value="patient.birthText" data-field="birthDate" label="Data de nascimento" placeholder="dd/mm/aaaa" :error="errors.birthDate" :input-attrs="{ inputmode: 'numeric', maxlength: 10 }" @update:model-value="patient.birthText = maskDate($event)" />
    <FormInput v-model="patient.cpf" data-field="cpf" label="CPF" placeholder="000.000.000-00" cpf-mask :error="errors.cpf" :input-attrs="{ inputmode: 'numeric' }" />
    <FormInput v-model="patient.email" data-field="email" label="E-mail" type="email" placeholder="email@exemplo.com" :error="errors.email" :input-attrs="{ autocomplete: 'off' }" />
    <FormInput v-model="patient.nickname" label="Apelido" placeholder="Como prefere ser chamado" />
    <AppChoice v-model="patient.referralSource" class="wide" data-field="referralSource" label="Como conheceu a clínica" :options="SOURCES" clearable :error="errors.referralSource" />
  </div>
</template>

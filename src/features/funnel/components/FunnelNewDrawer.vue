<script setup lang="ts">
// Colocar alguém no funil à mão: paciente da clínica ou pessoa nova pelo celular.
import { ref } from 'vue'
import { useToast } from 'vue-toastification'
import StepDrawer from '@/components/global/StepDrawer.vue'
import AppTabs from '@/components/global/AppTabs.vue'
import CurrencyInput from '@/components/global/CurrencyInput.vue'
import FormInput from '@/components/global/FormInput.vue'
import PhoneInputWithDDI from '@/components/global/PhoneInputWithDDI.vue'
import ChatPatientPicker from '@/features/chat/components/ChatPatientPicker.vue'
import { usePermissions } from '@/composables/usePermissions'
import { createCard } from '@/api/funnel'
import { funnelErrorMessage, funnelFieldErrors } from '../funnel'

const emit = defineEmits<{ close: []; created: [id: string] }>()
const { can } = usePermissions()
const toast = useToast()
const tabs = [...(can('pacientes.view') ? [{ value: 'patient', label: 'Paciente' }] : []), { value: 'phone', label: 'Pessoa nova' }]
const mode = ref(tabs.length > 1 ? 'phone' : tabs[0].value)
const patient = ref<{ id: string; name: string } | undefined>()
const name = ref('')
const phone = ref('')
const ddi = ref('55')
const interest = ref('')
const value = ref(0)
const errors = ref<Record<string, string>>({})
const error = ref('')
const saving = ref(false)

function validate(): boolean {
  errors.value = {}
  const digits = phone.value.replace(/\D/g, '')
  if (mode.value === 'patient') {
    if (!patient.value) errors.value.patient = 'Escolha o paciente.'
  } else {
    if (name.value.trim().length < 2) errors.value.name = 'Digite o nome da pessoa.'
    if (digits && digits.length < 8) errors.value.phone = 'Celular incompleto. Confira o número com DDD.'
  }
  return !Object.keys(errors.value).length
}
async function save() {
  error.value = ''
  if (!validate()) return
  saving.value = true
  try {
    const digits = phone.value.replace(/\D/g, '')
    const who = mode.value === 'patient' ? { patientId: patient.value?.id } : { name: name.value.trim(), ...(digits ? { phone: `${ddi.value}${digits}` } : {}) }
    const card = await createCard({ ...who, interest: interest.value.trim() || null, ...(can('financeiro.valores') ? { valueCents: Math.round(value.value * 100) || null } : {}) })
    toast.success('Colocado no funil.')
    emit('created', card.id)
    emit('close')
  } catch (err) {
    errors.value = funnelFieldErrors(err)
    if (!Object.keys(errors.value).length) error.value = funnelErrorMessage(err, 'Não conseguimos colocar no funil. Tente de novo.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <StepDrawer size="md" title="Colocar no funil" subtitle="Para quem ligou, veio pelo Instagram ou já é paciente." finish-label="Colocar no funil" :loading="saving" :error="error" error-title="Não foi possível colocar no funil." @finish="save" @close="emit('close')">
    <div class="funnel-new">
      <AppTabs v-if="tabs.length > 1" v-model="mode" :items="tabs" @update:model-value="errors = {}" />
      <template v-if="mode === 'patient'">
        <ChatPatientPicker :model-value="patient" @update:model-value="patient = $event || undefined; errors = {}" />
        <p v-if="errors.patient" class="funnel-new__error" role="alert">{{ errors.patient }}</p>
      </template>
      <template v-else>
        <FormInput v-model="name" label="Nome" required placeholder="Nome da pessoa" :error="errors.name" />
        <PhoneInputWithDDI v-model="phone" v-model:country-code="ddi" label="Celular (opcional)" :error="errors.phone" />
      </template>
      <FormInput v-model="interest" label="Interesse (opcional)" placeholder="Ex.: botox, preenchimento" :input-attrs="{ maxlength: 120 }" :error="errors.interest" />
      <div v-if="can('financeiro.valores')" class="funnel-new__money"><span>Valor estimado (opcional)</span><CurrencyInput v-model="value" /><p v-if="errors.valueCents" class="funnel-new__error" role="alert">{{ errors.valueCents }}</p></div>
    </div>
  </StepDrawer>
</template>

<style scoped>
.funnel-new { display: flex; flex-direction: column; gap: var(--ds-space-4); }
.funnel-new__error { margin: 0; font-size: var(--ds-font-sm); color: var(--ds-text-danger); }
.funnel-new__money { display: flex; flex-direction: column; gap: 6px; font-size: var(--ds-font-sm); font-weight: 500; color: var(--ds-text-secondary); }
</style>

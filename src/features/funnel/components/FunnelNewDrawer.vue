<script setup lang="ts">
// Colocar alguém no funil à mão: paciente da clínica ou pessoa nova pelo celular.
import { ref } from 'vue'
import { useToast } from '@/lib/toast'
import StepDrawer from '@/components/global/StepDrawer.vue'
import AppTabs from '@/components/global/AppTabs.vue'
import FormInput from '@/components/global/FormInput.vue'
import MoneyField from '@/components/global/MoneyField.vue'
import PhoneInputWithDDI from '@/components/global/PhoneInputWithDDI.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { stepIcon } from '@/components/global/stepIcon'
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
  <StepDrawer size="md" title="Colocar no funil" subtitle="Para quem ligou, veio pelo Instagram ou já é paciente." finish-label="Colocar no funil" :finish-icon="stepIcon('funnel')" :loading="saving" :error="error" error-title="Não foi possível colocar no funil." @finish="save" @close="emit('close')">
    <AppTabs v-if="tabs.length > 1" v-model="mode" :items="tabs" @update:model-value="errors = {}" />
    <PatientPanel v-if="mode === 'patient'" title="Paciente" flush><ChatPatientPicker :model-value="patient" :field-error="errors.patient" @update:model-value="patient = $event || undefined; errors = {}" /></PatientPanel>
    <PatientPanel v-else title="Pessoa">
      <div class="fields">
        <FormInput v-model="name" class="wide" label="Nome" required placeholder="Nome da pessoa" :error="errors.name" />
        <PhoneInputWithDDI v-model="phone" v-model:country-code="ddi" class="wide" label="Celular (opcional)" :error="errors.phone" />
      </div>
    </PatientPanel>
    <PatientPanel title="O que procura" hint="opcional">
      <div class="fields">
        <FormInput v-model="interest" :class="{ wide: !can('financeiro.valores') }" label="Interesse" placeholder="Ex.: botox" :input-attrs="{ maxlength: 120 }" :error="errors.interest" />
        <MoneyField v-if="can('financeiro.valores')" v-model="value" label="Valor estimado" :error="errors.valueCents" />
      </div>
    </PatientPanel>
  </StepDrawer>
</template>

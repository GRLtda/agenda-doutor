<script setup>
// Edição da ficha com os mesmos campos do cadastro. Dado antigo incompleto não trava: só confere o que a pessoa mudou.
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import PatientAddressFields from './PatientAddressFields.vue'
import PatientExtraFields from './PatientExtraFields.vue'
import PatientMainFields from './PatientMainFields.vue'
import PatientPanel from './PatientPanel.vue'
import AppButton from '@/components/global/AppButton.vue'
import { useToast } from '@/lib/toast'
import { usePatientsStore } from '@/stores/patients'
import { patientErrors, patientFormFrom, patientPayload } from '@/utils/patientForm'
const props = defineProps({ patient: { type: Object, required: true }, field: { type: String, default: 'name' } }) // field: por onde começar
const emit = defineEmits(['close'])
const store = usePatientsStore()
const toast = useToast()
const original = patientFormFrom(props.patient)
const form = reactive(patientFormFrom(props.patient))
const valueOf = (source, field) => (field === 'birthDate' ? source.birthText : field === 'phone' ? source.countryCode + source.phone : source[field])
const wrong = () => Object.fromEntries(Object.entries(patientErrors(form)).filter(([field]) => valueOf(form, field) !== valueOf(original, field)))
const tried = ref(false)
const refused = ref({}) // o que a API recusou vale até o campo mudar
const errors = computed(() => ({ ...Object.fromEntries(Object.entries(refused.value).filter(([field, { value }]) => value === valueOf(form, field)).map(([field, { message }]) => [field, message])), ...(tried.value ? wrong() : {}) }))
const box = ref(null)
async function goTo(field) {
  await nextTick()
  const target = box.value?.querySelector(`[data-field="${field}"]`)
  target?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  target?.querySelector('.phone-input, input')?.focus({ preventScroll: true })
}
onMounted(() => goTo(props.field))
const isSaving = ref(false)
async function save() {
  if (isSaving.value) return
  tried.value = true
  const [first] = Object.keys(wrong())
  if (first) return goTo(first)
  isSaving.value = true
  const { success, error, fieldErrors } = await store.updatePatient(props.patient._id, patientPayload(form))
  isSaving.value = false
  if (success) { toast.success('Ficha atualizada!'); return emit('close') }
  refused.value = Object.fromEntries(Object.entries(fieldErrors || {}).filter(([, message]) => message).map(([field, message]) => [field, { message, value: valueOf(form, field) }]))
  toast.error(Object.values(fieldErrors || {}).filter(Boolean).join('\n') || error)
  goTo(Object.keys(refused.value)[0])
}
</script>

<template>
  <form ref="box" class="edit takes-bottom" novalidate @submit.prevent="save">
    <PatientPanel title="Quem é o paciente"><PatientMainFields :model-value="form" :errors="errors" /></PatientPanel>
    <PatientPanel title="Mais sobre ele"><PatientExtraFields :model-value="form" :errors="errors" /></PatientPanel>
    <PatientPanel title="Endereço" hint="Comece pelo CEP." data-field="address"><PatientAddressFields :model-value="form.address" /></PatientPanel>
    <footer>
      <AppButton type="button" variant="outline" :disabled="isSaving" @click="$emit('close')">Cancelar</AppButton>
      <AppButton type="submit" variant="primary" :disabled="isSaving" :loading="isSaving">Salvar</AppButton>
    </footer>
  </form>
</template>

<style scoped>
/* A margem tira o respiro do fim da página: os botões encostam embaixo também no fim da rolagem. */
.edit { margin-bottom: -1.5rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--ds-space-4); }
footer { position: sticky; z-index: 5; bottom: -1.5rem; display: flex; justify-content: flex-end; gap: var(--ds-space-2); padding: var(--ds-space-3) 0 1.5rem; background: linear-gradient(to top, var(--ds-surface) 80%, transparent); }
@media (max-width: 768px) {
  footer { padding-bottom: max(var(--ds-space-3), env(safe-area-inset-bottom, 0px)); }
  footer > * { flex: 1; }
}
</style>

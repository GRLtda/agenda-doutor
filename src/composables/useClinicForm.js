import { computed, ref, watch } from 'vue'
import { useToast } from '@/lib/toast'
import { useAuthStore } from '@/stores/auth'
import { useClinicStore } from '@/stores/clinic'
import { apiMessage } from '@/utils/apiError'
import { useUnsavedSettings } from './useSettingsWindow'

const copy = value => JSON.parse(JSON.stringify(value))

/**
 * Formulário de Configurações com dados da clínica: o que mudou, salvar e descartar.
 * `read(clinic)` monta o formulário; `payload(form)` diz o que vai para a API;
 * `alsoChanged()` conta mudança fora do formulário, como uma logo escolhida.
 */
export function useClinicForm({ read, payload = form => form, alsoChanged = () => false, saved, failed }) {
  const auth = useAuthStore()
  const clinics = useClinicStore()
  const toast = useToast()
  const form = ref(null)
  const original = ref(null)
  const isSaving = ref(false)
  const isTyped = computed(() => Boolean(form.value) && JSON.stringify(form.value) !== JSON.stringify(original.value))
  const isDirty = computed(() => isTyped.value || alsoChanged())
  function reset(value) { original.value = copy(value); form.value = copy(value) }
  // A conta se atualiza sozinha de vez em quando: o que a pessoa está digitando não pode sumir.
  watch(() => auth.user?.clinic, clinic => { if (clinic && !isTyped.value && !isSaving.value) reset(read(clinic)) }, { immediate: true, deep: true })
  useUnsavedSettings(isDirty)

  async function save() {
    if (isSaving.value) return false
    isSaving.value = true
    const sent = copy(form.value)
    const { success, error } = await clinics.updateClinicDetails(payload(sent))
    if (success) { reset(sent); toast.success(saved) } else toast.error(apiMessage(error, failed))
    isSaving.value = false
    return success
  }
  return { form, isDirty, isSaving, save, discard: () => reset(original.value) }
}

import { computed } from 'vue'
import { useToast } from 'vue-toastification'
import { useEmployeesStore } from '@/stores/employees'

/**
 * Profissionais que já atenderam e não estão mais na equipe, para os FILTROS de consulta.
 * Telas que criam ou atribuem algo usam só a equipe atual (docs/equipe.md#quem-já-saiu).
 */
export function useFormerProfessionals() {
  const store = useEmployeesStore()
  const toast = useToast()
  store.fetchFormerProfessionals().then((result) => {
    if (result.success) return
    toast.error(result.error)
  })
  return { formerProfessionals: computed(() => store.formerProfessionals) }
}

/** Junta a equipe atual com quem já saiu, sem repetir ninguém. */
export function withFormer(options, former) {
  const known = new Set(options.map((option) => String(option.value)))
  return [
    ...options,
    ...former
      .filter((person) => !known.has(String(person._id)))
      .map((person) => ({ value: person._id, label: person.name, person })),
  ]
}

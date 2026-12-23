import { computed } from 'vue'
import { useClinicStore } from '@/stores/clinic'
import { useFormerProfessionals, withFormer } from '@/composables/useFormerProfessionals'
import { isHealthProfessional } from '@/permissions/memberCategory'

export function useFinanceiroProfessionals() {
  const clinicStore = useClinicStore()
  const { formerProfessionals } = useFormerProfessionals()
  const professionals = computed(() => {
    const clinic = clinicStore.currentClinic
    const users = [clinic?.owner, ...(clinic?.staff || [])]
    return users.filter((user, index) =>
      user?._id && isHealthProfessional(user) &&
      users.findIndex((item) => item?._id === user._id) === index
    )
  })
  const people = computed(() => withFormer(
    professionals.value.map((user) => ({ value: user._id, label: user.name, person: user })),
    formerProfessionals.value,
  ))
  const professionalOptions = computed(() => [{ value: '', label: 'Todos os profissionais' }, ...people.value])
  const showProfessionalFilter = computed(() => people.value.length > 1)
  return { professionalOptions, showProfessionalFilter }
}

// Lista de pacientes para escolher um, separada da tela Pacientes: os filtros e a página de lá não chegam aqui.
import { computed, onScopeDispose, ref } from 'vue'
import { getAllPatients, searchPatients } from '@/api/patients'
import { usePermissionsStore } from '@/stores/permissions'
import { apiMessage } from '@/utils/apiError'

export function usePatientOptions() {
  const permissions = usePermissionsStore()
  const term = ref('')
  const people = ref([])
  const loading = ref(false)
  const failure = ref('')
  let turn = 0
  let timer

  async function load() {
    clearTimeout(timer)
    if (!permissions.mayRequest('pacientes.view')) return
    const mine = ++turn
    loading.value = true
    failure.value = ''
    try {
      const { data } = await (term.value ? searchPatients(term.value) : getAllPatients({ page: 1, limit: 100 }))
      if (mine === turn) people.value = data.data || []
    } catch (error) {
      if (mine === turn) { people.value = []; failure.value = apiMessage(error, 'Os pacientes não carregaram. Confira a internet e tente de novo.') }
    } finally {
      if (mine === turn) loading.value = false
    }
  }
  function search(text) {
    const next = String(text || '').trim()
    if (next === term.value) return
    term.value = next
    clearTimeout(timer)
    timer = setTimeout(load, next ? 250 : 0)
  }
  onScopeDispose(() => { clearTimeout(timer); turn += 1 })

  const empty = computed(() => (permissions.mayRequest('pacientes.view') ? 'Nenhum paciente cadastrado ainda.' : 'Seu acesso não mostra a lista de pacientes.'))
  return { people, loading, failure, empty, load, search }
}

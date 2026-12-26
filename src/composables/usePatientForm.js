// Cadastro de paciente: dados, erros por campo, aviso de cadastro repetido e envio.
import { computed, reactive, ref, watch } from 'vue'
import { searchPatients } from '@/api/patients'
import { usePatientsStore } from '@/stores/patients'
import { emptyPatient, isValidCpf, isValidPhone, onlyDigits, patientErrors, patientPayload } from '@/utils/patientForm'

export function usePatientForm() {
  const store = usePatientsStore()
  const patient = reactive(emptyPatient())

  // Vem do chat do WhatsApp (Cadastrar paciente) pelo history.state, não pela URL, para o celular não ficar no histórico.
  const prefill = window.history.state?.patientPrefill
  if (typeof prefill?.name === 'string') patient.name = prefill.name.slice(0, 120)
  if (typeof prefill?.phone === 'string') {
    const digits = onlyDigits(prefill.phone)
    patient.phone = digits.length >= 12 && digits.startsWith('55') ? digits.slice(2) : digits
  }

  // Campo só fica vermelho depois de tentar salvar, e limpa assim que a pessoa acerta.
  const shown = ref(new Set())
  const fromServer = ref({}) // { campo: { message, value } }: vale até o campo mudar
  const current = field => (field === 'birthDate' ? patient.birthText : patient[field])
  const errors = computed(() => {
    const all = patientErrors(patient)
    const visible = Object.fromEntries(Object.entries(all).filter(([field]) => shown.value.has(field)))
    for (const [field, { message, value }] of Object.entries(fromServer.value)) if (current(field) === value) visible[field] ??= message
    return visible
  })
  /** Mostra os erros dos campos pedidos (todos, sem a lista) e devolve o primeiro campo com problema. */
  function check(fields) {
    const found = Object.keys(patientErrors(patient)).filter(field => !fields || fields.includes(field))
    shown.value = new Set([...shown.value, ...found])
    return found[0] || ''
  }

  const twins = ref([])
  let search = 0
  let timer = null
  watch(() => [onlyDigits(patient.phone), onlyDigits(patient.cpf)], ([phone, cpf]) => {
    clearTimeout(timer)
    const request = ++search
    twins.value = []
    const terms = [isValidPhone(phone, patient.countryCode) && ['phone', phone, 'este telefone'], cpf && isValidCpf(cpf) && ['cpf', cpf, 'este CPF']].filter(Boolean)
    if (!terms.length) return
    timer = setTimeout(async () => {
      // É só um aviso: se a busca falhar, o cadastro segue normalmente.
      const results = await Promise.all(terms.map(async ([field, digits, match]) => {
        try { return (await searchPatients(digits)).data.data.filter(item => onlyDigits(item[field]) === digits).map(item => ({ ...item, match })) } catch { return [] }
      }))
      if (request === search) twins.value = [...new Map(results.flat().map(item => [item._id, item])).values()]
    }, 400)
  }, { immediate: true })

  const isSaving = ref(false)
  async function save() {
    if (isSaving.value) return { success: false }
    isSaving.value = true
    try {
      const result = await store.createPatient(patientPayload(patient))
      if (!result.success) fromServer.value = Object.fromEntries(Object.entries(result.fieldErrors || {}).filter(([, message]) => message).map(([field, message]) => [field, { message, value: current(field) }]))
      return result
    } finally { isSaving.value = false }
  }
  return { patient, errors, check, twins, isSaving, save }
}

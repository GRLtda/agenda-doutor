// src/stores/crmSettings.js
import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  listMessageSettings,
  upsertMessageSetting,
} from '@/api/crm'
import { useToast } from '@/lib/toast'
import { apiMessage } from '@/utils/apiError'
import { useCrmTemplatesStore } from './crmTemplates' // Importa a store de templates

// Nome de cada mensagem nas telas de Marketing.
const MESSAGE_NAMES = {
  APPOINTMENT_CONFIRMATION: 'Consulta marcada',
  APPOINTMENT_RESCHEDULE_CONFLICT: 'Mudança de horário',
  APPOINTMENT_1_DAY_BEFORE: 'Lembrete de um dia antes',
  APPOINTMENT_2_HOURS_BEFORE: 'Lembrete de duas horas antes',
  APPOINTMENT_3_MINS_BEFORE: 'Lembrete de teste',
  ANAMNESIS_ASSIGNMENT: 'Anamnese para responder',
  CONSENT_TERM_ASSIGNMENT: 'Termo para assinar',
  BUDGET_WHATSAPP: 'Orçamento',
  PATIENT_BIRTHDAY: 'Aniversário',
}
export const messageName = (type) => MESSAGE_NAMES[type] || 'Outra mensagem'

export const useCrmSettingsStore = defineStore('crmSettings', () => {
  const toast = useToast()
  const templatesStore = useCrmTemplatesStore() // Instancia a store de templates

  // --- STATE ---
  const availableTypes = ref([]) // Lista de strings (ex: ['APPOINTMENT_1_DAY_BEFORE', ...])
  const currentSettings = ref([]) // Lista de objetos de configuração salvos
  const isLoading = ref(false)
  const error = ref(null)

  // --- ACTIONS ---

  // Busca configurações e tipos disponíveis (unificado em uma única requisição)
  async function fetchSettings() {
    error.value = null
    try {
      const response = await listMessageSettings()
      // A API agora retorna { availableTypes, settings }
      availableTypes.value = response.data.availableTypes || []
      currentSettings.value = response.data.settings || []
      return { success: true }
    } catch (err) {
      error.value = apiMessage(err, 'Não foi possível carregar os envios automáticos agora. Tente de novo em instantes.')
      console.error(err)
      toast.error(error.value)
      return { success: false, error: error.value }
    }
  }

  // Action combinada para buscar configurações e templates em paralelo
  async function fetchAllSettingsData() {
    isLoading.value = true
    error.value = null

    try {
      // Executa as 2 requisições em paralelo para otimizar o tempo de loading
      await Promise.all([
        fetchSettings(),
        templatesStore.fetchTemplates()
      ])
    } catch (err) {
      console.error('Erro ao carregar dados de configurações:', err)
    } finally {
      isLoading.value = false
    }
  }

  async function saveSetting(type, templateId, isActive) {
    try {
      const { data: setting } = await upsertMessageSetting({ type, templateId, isActive })
      const before = currentSettings.value.find((s) => s.type === type)
      currentSettings.value = [...currentSettings.value.filter((s) => s.type !== type), setting]
      const change = before?.isActive === setting.isActive ? 'texto trocado' : `envio ${setting.isActive ? 'ligado' : 'desligado'}`
      toast.success(`${messageName(type)}: ${change}.`)
      return { success: true }
    } catch (err) {
      // Quem chamou mostra.
      return { success: false, error: apiMessage(err, 'Não foi possível salvar o envio automático. Tente de novo em instantes.') }
    }
  }

  // --- RETURN ---
  return {
    availableTypes,
    currentSettings,
    isLoading,
    error,
    messageName,
    fetchAllSettingsData, // Action combinada
    saveSetting,
  }
})

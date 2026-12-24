// src/stores/crmSettings.js
import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  listMessageSettings,
  upsertMessageSetting,
} from '@/api/crm'
import { useToast } from 'vue-toastification'
import { apiMessage } from '@/utils/apiError'
import { useCrmTemplatesStore } from './crmTemplates' // Importa a store de templates

// Mapeamento para nomes amigáveis (pode ser expandido)
const triggerTypeDescriptions = {
  APPOINTMENT_3_MINS_BEFORE: 'Lembrete 1 Minuto Antes', // Apenas para teste, geralmente não usado
  APPOINTMENT_1_DAY_BEFORE: 'Lembrete 1 Dia Antes',
  APPOINTMENT_2_HOURS_BEFORE: 'Lembrete 2 Horas Antes',
  APPOINTMENT_RESCHEDULE_CONFLICT: 'Mensagem de Reagendamento',
  PATIENT_BIRTHDAY: 'Mensagem de Aniversário',
  ANAMNESIS_ASSIGNMENT: 'Envio de Anamnese',
  CONSENT_TERM_ASSIGNMENT: 'Envio de Termo de Consentimento',
  BUDGET_WHATSAPP: 'Envio de Orçamento',
  APPOINTMENT_CONFIRMATION: 'Confirmação de Agendamento'
}

export const useCrmSettingsStore = defineStore('crmSettings', () => {
  const toast = useToast()
  const templatesStore = useCrmTemplatesStore() // Instancia a store de templates

  // --- STATE ---
  const availableTypes = ref([]) // Lista de strings (ex: ['APPOINTMENT_1_DAY_BEFORE', ...])
  const currentSettings = ref([]) // Lista de objetos de configuração salvos
  const isLoading = ref(false)
  const error = ref(null)

  const messageName = (type) => triggerTypeDescriptions[type] || type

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
      currentSettings.value = [...currentSettings.value.filter((s) => s.type !== type), setting]
      toast.success(`${messageName(type)}: envio ${setting.isActive ? 'ligado' : 'desligado'}.`)
      return { success: true }
    } catch (err) {
      // Quem chamou mostra: aviso na lista, faixa no painel.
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

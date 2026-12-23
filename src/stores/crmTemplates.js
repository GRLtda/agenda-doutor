// src/stores/crmTemplates.js
import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  listMessageTemplates,
  createMessageTemplate,
  getMessageTemplateById,
  updateMessageTemplate,
  deleteMessageTemplate,
  getTemplateVariables
} from '@/api/crm'
import { useToast } from 'vue-toastification'
import { apiMessage, parseApiError } from '@/utils/apiError'

export const useCrmTemplatesStore = defineStore('crmTemplates', () => {
  const toast = useToast()

  // --- STATE ---
  const templates = ref([])
  const availableVariables = ref([ // Fallback caso a API falhe ou não seja usada
    { variable: '{paciente}', description: 'Nome completo do paciente.' },
    { variable: '{apelido}', description: 'Apelido do paciente; usa o primeiro nome se estiver vazio.' },
    { variable: '{primeiro_nome}', description: 'Primeiro nome do paciente.' },
    { variable: '{nome_medico}', description: 'Nome do médico logado.' },
    { variable: '{clinica}', description: 'Nome da clínica.' },
    { variable: '{data_consulta}', description: 'Data do próximo agendamento.' },
    { variable: '{hora_consulta}', description: 'Hora do próximo agendamento.' },
    { variable: '{endereco_clinica}', description: 'Endereço completo da clínica.' },
    { variable: '{link_anamnese}', description: 'Link para preenchimento da anamnese.' },
    { variable: '{link_termos}', description: 'Link para assinatura do termo de consentimento.' },
    { variable: '{orcamento_nome}', description: 'Nome do orçamento enviado.' },
    { variable: '{orcamento_codigo}', description: 'Código curto do orçamento.' },
    { variable: '{orcamento_total}', description: 'Valor total do orçamento.' },
    { variable: '{orcamento_procedimentos}', description: 'Lista de procedimentos do orçamento.' },
    { variable: '{orcamento_validade}', description: 'Data de validade do orçamento.' },
    { variable: '{orcamento_observacoes}', description: 'Observações do orçamento.' },
  ])
  const isLoading = ref(false)
  const error = ref(null)

  // --- ACTIONS ---

  async function fetchTemplates() {
    isLoading.value = true
    error.value = null
    try {
      const response = await listMessageTemplates()
      templates.value = response.data
      return { success: true }
    } catch (err) {
      error.value = apiMessage(err, 'Não foi possível carregar os modelos agora. Tente de novo em instantes.')
      console.error(err)
      toast.error(error.value)
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  async function fetchVariables() {
    // Não bloqueia a interface se falhar, usa o fallback
    try {
      const response = await getTemplateVariables()
      if (response.data?.variables && Array.isArray(response.data.variables)) {
        // A API agora retorna objetos { value, description }
        // O componente espera { variable, description }, então fazemos o map
        availableVariables.value = response.data.variables.map(v => ({
          variable: v.value,
          description: v.description
        }))
      }
    } catch (err) {
      console.warn('Erro ao buscar variáveis da API, usando fallback:', err)
    }
  }

  async function createTemplate(templateData) {
    isLoading.value = true
    error.value = null
    try {
      await createMessageTemplate(templateData)
      await fetchTemplates() // Atualiza a lista
      toast.success('Modelo criado com sucesso!')
      return { success: true }
    } catch (err) {
      error.value = apiMessage(err, 'Não foi possível criar o modelo. Tente de novo em instantes.')
      console.error(err)
      toast.error(error.value)
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  async function getTemplateById(id) {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await getMessageTemplateById(id);
      return { success: true, data: response.data };
    } catch (err) {
      error.value = apiMessage(err, 'Não foi possível abrir o modelo. Tente de novo em instantes.');
      console.error(err);
      toast.error(error.value);
      return { success: false, error: error.value };
    } finally {
      isLoading.value = false;
    }
  }


  async function updateTemplate(id, templateData) {
    isLoading.value = true
    error.value = null
    try {
      await updateMessageTemplate(id, templateData)
      await fetchTemplates() // Atualiza a lista
      toast.success('Modelo atualizado com sucesso!')
      return { success: true }
    } catch (err) {
      error.value = apiMessage(err, 'Não foi possível salvar o modelo. Tente de novo em instantes.')
      console.error(err)
      toast.error(error.value)
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  async function deleteTemplate(id, { unlink } = {}) {
    isLoading.value = true
    error.value = null
    try {
      await deleteMessageTemplate(id, { unlink })
      await fetchTemplates() // Atualiza a lista
      toast.success('Modelo excluído com sucesso!')
      return { success: true }
    } catch (err) {
      // Em uso: a tela mostra onde e pede uma segunda confirmação.
      if (parseApiError(err).code === 'TEMPLATE_IN_USE') return { success: false, inUse: apiMessage(err) }
      error.value = apiMessage(err, 'Não foi possível excluir o modelo. Tente de novo em instantes.')
      console.error(err)
      toast.error(error.value)
      return { success: false, error: error.value }
    } finally {
      isLoading.value = false
    }
  }

  // --- RETURN ---
  return {
    templates,
    availableVariables,
    isLoading,
    error,
    fetchTemplates,
    fetchVariables, // Expor
    createTemplate,
    getTemplateById, // Expor
    updateTemplate,
    deleteTemplate,
  }
})

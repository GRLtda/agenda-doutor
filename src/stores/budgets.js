// stores/budgets.js
import { defineStore } from 'pinia'
import { ref } from 'vue'
import * as budgetsApi from '@/api/budgets'
import { apiMessage, parseApiError } from '@/utils/apiError'
import { readBlobError } from '@/utils/blobError'

export const useBudgetsStore = defineStore('budgets', () => {
    const budgets = ref([])
    const selectedBudget = ref(null)
    const isLoading = ref(false)
    const error = ref(null)
    // Só da listagem: as outras ações avisam pelo retorno.
    const loadError = ref('')

    // Fetch budgets by patient
    async function fetchBudgetsByPatient(patientId) {
        isLoading.value = true
        error.value = null
        loadError.value = ''
        // Não deixa os orçamentos de outro paciente na tela enquanto carrega ou se falhar.
        budgets.value = []
        try {
            budgets.value = (await budgetsApi.listBudgetsByPatient(patientId)).data
            return { success: true, data: budgets.value }
        } catch (err) {
            error.value = apiMessage(err, 'Não foi possível carregar os orçamentos agora. Tente de novo em instantes.')
            loadError.value = error.value
            console.error('[Budgets Store] fetchBudgetsByPatient error:', err)
            return { success: false, error: error.value }
        } finally {
            isLoading.value = false
        }
    }

    // Fetch single budget by ID
    async function fetchBudgetById(id) {
        isLoading.value = true
        error.value = null
        try {
            selectedBudget.value = (await budgetsApi.getBudget(id)).data
            return { success: true, data: selectedBudget.value }
        } catch (err) {
            error.value = apiMessage(err, 'Não foi possível abrir o orçamento. Tente de novo em instantes.')
            console.error('[Budgets Store] fetchBudgetById error:', err)
            return { success: false, error: error.value }
        } finally {
            isLoading.value = false
        }
    }

    // Create budget
    async function createBudget(budgetData) {
        isLoading.value = true
        error.value = null
        try {
            const newBudget = (await budgetsApi.createBudget(budgetData)).data
            budgets.value.unshift(newBudget)
            return { success: true, data: newBudget }
        } catch (err) {
            error.value = apiMessage(err, 'Não foi possível criar o orçamento. Tente de novo em instantes.')
            console.error('[Budgets Store] createBudget error:', err)
            return { success: false, error: error.value, fields: parseApiError(err).fields }
        } finally {
            isLoading.value = false
        }
    }

    // Update budget
    async function updateBudget(id, budgetData) {
        isLoading.value = true
        error.value = null
        try {
            const updatedBudget = (await budgetsApi.updateBudget(id, budgetData)).data
            const index = budgets.value.findIndex(b => b._id === id)
            if (index !== -1) {
                budgets.value[index] = updatedBudget
            }
            if (selectedBudget.value?._id === id) {
                selectedBudget.value = updatedBudget
            }
            return { success: true, data: updatedBudget }
        } catch (err) {
            error.value = apiMessage(err, 'Não foi possível salvar o orçamento. Tente de novo em instantes.')
            console.error('[Budgets Store] updateBudget error:', err)
            return { success: false, error: error.value, fields: parseApiError(err).fields }
        } finally {
            isLoading.value = false
        }
    }

    // Delete budget
    async function deleteBudget(id) {
        isLoading.value = true
        error.value = null
        try {
            await budgetsApi.deleteBudget(id)
            budgets.value = budgets.value.filter(b => b._id !== id)
            if (selectedBudget.value?._id === id) {
                selectedBudget.value = null
            }
            return { success: true }
        } catch (err) {
            error.value = apiMessage(err, 'Não foi possível excluir o orçamento. Tente de novo em instantes.')
            console.error('[Budgets Store] deleteBudget error:', err)
            return { success: false, error: error.value }
        } finally {
            isLoading.value = false
        }
    }

    // Send budget via WhatsApp
    async function sendBudgetWhatsApp(id) {
        isLoading.value = true
        error.value = null
        try {
            const { data } = await budgetsApi.sendBudgetWhatsApp(id)
            const budget = budgets.value.find(b => b._id === id)
            if (budget) {
                // Aprovado continua aprovado depois de reenviar.
                if (['DRAFT', 'REJECTED', 'SENT'].includes(budget.status)) budget.status = 'SENT'
                budget.sentAt = new Date().toISOString()
            }
            return { success: true, message: data.message, format: data.format }
        } catch (err) {
            error.value = apiMessage(err, 'Não foi possível enviar o orçamento. Confira a conexão do WhatsApp e tente de novo.')
            console.error('[Budgets Store] sendBudgetWhatsApp error:', err)
            return { success: false, error: error.value }
        } finally {
            isLoading.value = false
        }
    }

    // Download PDF with authentication
    async function downloadPdf(id, budgetName = 'orcamento') {
        isLoading.value = true
        error.value = null
        try {
            const response = await budgetsApi.downloadBudgetPdf(id)

            // Create blob URL and trigger download
            const blob = new Blob([response.data], { type: 'application/pdf' })
            const url = window.URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = url
            link.download = `${budgetName}.pdf`
            document.body.appendChild(link)
            link.click()
            document.body.removeChild(link)
            window.URL.revokeObjectURL(url)

            return { success: true }
        } catch (err) {
            error.value = apiMessage(await readBlobError(err), 'Não foi possível gerar o PDF agora. Tente de novo em instantes.')
            console.error('[Budgets Store] downloadPdf error:', err)
            return { success: false, error: error.value }
        } finally {
            isLoading.value = false
        }
    }

    // Import budget to appointment
    async function importBudgetToAppointment(budgetId, appointmentId, { confirmExpired = false } = {}) {
        isLoading.value = true
        error.value = null
        try {
            const { data } = await budgetsApi.importBudget(budgetId, appointmentId, confirmExpired)
            // Update local budget status
            const index = budgets.value.findIndex(b => b._id === budgetId)
            if (index !== -1) {
                budgets.value[index].status = 'IMPORTED'
                budgets.value[index].importedToAppointment = appointmentId
                budgets.value[index].importedAt = new Date().toISOString()
            }
            return { success: true, data }
        } catch (err) {
            error.value = apiMessage(err, 'Não foi possível importar o orçamento agora. Tente de novo em instantes.')
            console.error('[Budgets Store] importBudgetToAppointment error:', err)
            return { success: false, error: error.value }
        } finally {
            isLoading.value = false
        }
    }

    // Clear budgets (useful when changing patient)
    function clearBudgets() {
        budgets.value = []
        selectedBudget.value = null
        error.value = null
        loadError.value = ''
    }

    return {
        budgets,
        selectedBudget,
        isLoading,
        error,
        loadError,
        fetchBudgetsByPatient,
        fetchBudgetById,
        createBudget,
        updateBudget,
        deleteBudget,
        sendBudgetWhatsApp,
        downloadPdf,
        importBudgetToAppointment,
        clearBudgets,
    }
})

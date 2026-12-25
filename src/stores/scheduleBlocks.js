import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  getScheduleBlocks as apiGetScheduleBlocks,
  previewScheduleBlockConflicts as apiPreviewScheduleBlockConflicts,
  createScheduleBlock as apiCreateScheduleBlock,
  updateScheduleBlock as apiUpdateScheduleBlock,
  getScheduleBlockConflicts as apiGetScheduleBlockConflicts,
  deleteScheduleBlock as apiDeleteScheduleBlock,
} from '@/api/schedule-blocks'
import { createSharedRequest } from '@/utils/sharedRequest'

export const useScheduleBlocksStore = defineStore('scheduleBlocks', () => {
  const blocks = ref([])
  const isLoading = ref(false)
  const currentStartDate = ref(null)
  const currentEndDate = ref(null)
  const currentDoctorFilter = ref(null)

  const blocksRequest = createSharedRequest()

  function fetchBlocksByDate(startDate, endDate, doctor = null) {
    currentStartDate.value = startDate
    currentEndDate.value = endDate || startDate
    currentDoctorFilter.value = doctor || null
    return blocksRequest.run(`${startDate}|${endDate || startDate}|${doctor || ''}`, (isLatest) => loadBlocks(startDate, endDate, doctor, isLatest))
  }

  async function loadBlocks(startDate, endDate, doctor, isLatest) {
    isLoading.value = true
    try {
      const list = await apiGetScheduleBlocks({
        startDate,
        endDate: endDate || startDate,
        doctor: doctor || undefined,
      })
      if (isLatest()) blocks.value = list
    } catch (error) {
      console.error('Erro ao buscar bloqueios de agenda:', error)
      if (isLatest()) blocks.value = []
      return { success: false, error }
    } finally {
      if (isLatest()) isLoading.value = false
    }

    return { success: true, data: blocks.value }
  }

  /** O período aberto, sem mexer na tela (docs/tempo-real.md#agenda). */
  function peekBlocks() {
    const [startDate, endDate, doctor] = [currentStartDate.value, currentEndDate.value, currentDoctorFilter.value]
    if (!startDate) return null
    return blocksRequest.peek(
      () => apiGetScheduleBlocks({ startDate, endDate, doctor: doctor || undefined }),
      () => !isLoading.value && currentStartDate.value === startDate && currentEndDate.value === endDate && currentDoctorFilter.value === doctor,
    )
  }
  function showBlocks(list) { blocks.value = list }

  async function refreshCurrentWindow() {
    if (!currentStartDate.value) return
    await fetchBlocksByDate(currentStartDate.value, currentEndDate.value, currentDoctorFilter.value)
  }

  async function createBlock(payload) {
    isLoading.value = true
    try {
      const data = await apiCreateScheduleBlock(payload)
      blocksRequest.changed()
      await refreshCurrentWindow()
      return { success: true, data }
    } catch (error) {
      console.error('Erro ao criar bloqueio:', error)
      return { success: false, error }
    } finally {
      isLoading.value = false
    }
  }

  async function previewBlockConflicts(payload) {
    try {
      const data = await apiPreviewScheduleBlockConflicts(payload)
      return { success: true, data }
    } catch (error) {
      console.error('Erro ao prever conflitos do bloqueio:', error)
      return { success: false, error }
    }
  }

  async function updateBlock(blockId, payload) {
    isLoading.value = true
    try {
      const data = await apiUpdateScheduleBlock(blockId, payload)
      blocksRequest.changed()
      await refreshCurrentWindow()
      return { success: true, data }
    } catch (error) {
      console.error('Erro ao atualizar bloqueio:', error)
      return { success: false, error }
    } finally {
      isLoading.value = false
    }
  }

  async function deleteBlock(blockId) {
    isLoading.value = true
    try {
      await apiDeleteScheduleBlock(blockId)
      blocksRequest.changed()
      blocks.value = blocks.value.filter((block) => block._id !== blockId)
      return { success: true }
    } catch (error) {
      console.error('Erro ao excluir bloqueio:', error)
      return { success: false, error }
    } finally {
      isLoading.value = false
    }
  }

  async function fetchBlockConflicts(blockId) {
    try {
      const data = await apiGetScheduleBlockConflicts(blockId)
      return { success: true, data }
    } catch (error) {
      console.error('Erro ao buscar conflitos do bloqueio:', error)
      return { success: false, error }
    }
  }

  return {
    blocks,
    isLoading,
    fetchBlocksByDate,
    peekBlocks,
    showBlocks,
    createBlock,
    previewBlockConflicts,
    updateBlock,
    fetchBlockConflicts,
    deleteBlock,
  }
})

// Agenda ao vivo nas telas. Documentação: docs/tempo-real.md#agenda
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const listeners = {}
vi.mock('@/services/realtime', () => ({
  RECONNECTED: 'back',
  onRealtime: (event, fn) => { listeners[event] = fn; return () => { delete listeners[event] } },
}))
vi.mock('@/api/appointments', () => ({ getAppointments: vi.fn(), updateAppointment: vi.fn() }))
vi.mock('@/api/summary', () => ({ getDashboardSummary: vi.fn().mockResolvedValue({ data: {} }) }))
const { useAgendaLive } = await import('@/composables/useAgendaLive')
const { getAppointments, updateAppointment } = await import('@/api/appointments')
const { useAppointmentsStore } = await import('@/stores/appointments')

let hidden = false
let wrapper
Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
const show = value => { hidden = !value; document.dispatchEvent(new Event('visibilitychange')) }
function open(refresh, options) {
  wrapper = mount(defineComponent({ setup() { useAgendaLive(refresh, options); return () => null } }))
}
beforeEach(() => { vi.useFakeTimers(); hidden = false; setActivePinia(createPinia()) })
afterEach(() => { wrapper?.unmount(); wrapper = null; vi.useRealTimers() })

describe('useAgendaLive', () => {
  it('junta avisos seguidos numa busca e, com outro no meio dela, busca mais uma vez', async () => {
    let finish
    const refresh = vi.fn(() => new Promise(done => { finish = done }))
    open(refresh)
    for (let i = 0; i < 10; i++) listeners['agenda:changed']()
    await vi.advanceTimersByTimeAsync(1000)
    expect(refresh).toHaveBeenCalledTimes(1)
    listeners['agenda:changed']()
    await vi.advanceTimersByTimeAsync(5000)
    expect(refresh).toHaveBeenCalledTimes(1)
    finish()
    await vi.advanceTimersByTimeAsync(1000)
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('espera a pessoa terminar de arrastar', async () => {
    let dragging = true
    const refresh = vi.fn()
    open(refresh, { busy: () => dragging })
    listeners['agenda:changed']()
    await vi.advanceTimersByTimeAsync(5000)
    expect(refresh).not.toHaveBeenCalled()
    dragging = false
    await vi.advanceTimersByTimeAsync(700)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('tela escondida não busca; ao voltar, busca se mudou ou se ficou muito tempo fora', async () => {
    const refresh = vi.fn()
    open(refresh)
    show(false)
    listeners['agenda:changed']()
    await vi.advanceTimersByTimeAsync(5000)
    expect(refresh).not.toHaveBeenCalled()
    show(true)
    await vi.advanceTimersByTimeAsync(10)
    expect(refresh).toHaveBeenCalledTimes(1)
    show(false); await vi.advanceTimersByTimeAsync(5000); show(true)
    await vi.advanceTimersByTimeAsync(1000)
    expect(refresh).toHaveBeenCalledTimes(1)
    show(false); await vi.advanceTimersByTimeAsync(40000); show(true)
    await vi.advanceTimersByTimeAsync(10)
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('busca ao reconectar e para ao sair da tela', async () => {
    const refresh = vi.fn()
    open(refresh)
    const back = listeners.back
    back()
    await vi.advanceTimersByTimeAsync(1000)
    expect(refresh).toHaveBeenCalledTimes(1)
    back()
    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(5000)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(listeners['agenda:changed']).toBeUndefined()
  })
})

describe('busca sem mexer na tela', () => {
  async function loaded() {
    const store = useAppointmentsStore()
    getAppointments.mockResolvedValueOnce({ data: [{ _id: '1', status: 'Agendado' }] })
    await store.fetchAppointmentsByDate('2030-01-01', '2030-01-01')
    return store
  }
  it('não mostra carregamento nem troca a lista sozinha', async () => {
    const store = await loaded()
    getAppointments.mockResolvedValueOnce({ data: [{ _id: '1', status: 'Confirmado' }] })
    const peek = store.peekAppointments()
    expect(store.isLoading).toBe(false)
    const fresh = await peek
    expect(store.appointments[0].status).toBe('Agendado')
    expect(fresh.isCurrent()).toBe(true)
    store.showAppointments(fresh.list)
    expect(store.appointments[0].status).toBe('Confirmado')
  })
  it('descarta a resposta se a pessoa gravou ou trocou de dia no meio', async () => {
    const store = await loaded()
    let answer
    getAppointments.mockReturnValueOnce(new Promise(done => { answer = done }))
    const saved = store.peekAppointments()
    updateAppointment.mockResolvedValueOnce({})
    await store.updateAppointmentStatus('1', 'Confirmado', { refetch: false })
    answer({ data: [] })
    expect(await saved).toBe(false)
    getAppointments.mockReturnValueOnce(new Promise(done => { answer = done })).mockResolvedValueOnce({ data: [] })
    const moved = store.peekAppointments()
    await store.fetchAppointmentsByDate('2030-01-02', '2030-01-02')
    answer({ data: [] })
    expect(await moved).toBe(false)
  })
  it('falha de internet não apaga a agenda', async () => {
    const store = await loaded()
    getAppointments.mockRejectedValueOnce(new Error('sem internet'))
    expect(await store.peekAppointments()).toBeNull()
    expect(store.appointments).toHaveLength(1)
  })
})

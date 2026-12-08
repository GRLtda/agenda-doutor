import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { defineComponent, h } from 'vue'
import AttendanceMiniWidget from '@/components/pages/atendimentos/session/AttendanceMiniWidget.vue'
import AttendanceRouteView from '@/views/pages/atendimentos/AttendanceRouteView.vue'
import { useAttendanceSessionStore } from '@/stores/attendanceSession'

describe('widget do atendimento minimizado', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  function openSession() {
    const session = useAttendanceSessionStore()
    session.open({ appointmentId: 'a1', patientId: 'p1' })
    session.summary = { patientName: 'Mariana Couto', subtitle: 'Retorno · 14:00 – 14:30', scheduledMinutes: 30 }
    session.isMinimized = true
    return session
  }

  it('mostra paciente e tempo restante e volta ao atendimento', async () => {
    openSession()
    const wrapper = mount(AttendanceMiniWidget)
    expect(wrapper.text()).toContain('Mariana Couto')
    expect(wrapper.text()).toContain('Faltam 30 min dos 30 agendados')
    await wrapper.get('.widget-restore').trigger('click')
    await wrapper.get('[aria-label="Abrir prontuário"]').trigger('click')
    expect(wrapper.emitted('restore')).toEqual([[], ['record']])
  })

  it('avisa quando o prontuário não foi salvo', () => {
    const session = openSession()
    session.saveState = 'error'
    const wrapper = mount(AttendanceMiniWidget)
    expect(wrapper.text()).toContain('Prontuário não salvo')
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  })

  it('setas do teclado trocam o canto', async () => {
    const session = openSession()
    const wrapper = mount(AttendanceMiniWidget, { attachTo: document.body })
    await wrapper.get('.widget-handle').trigger('keydown', { key: 'ArrowLeft' })
    expect(session.corner).toBe('bottom-left')
    await flushPromises()
    await wrapper.get('.widget-handle').trigger('keydown', { key: 'ArrowUp' })
    await flushPromises()
    expect(session.corner).toBe('top-left')
    expect(localStorage.getItem('attendance-widget-corner')).toBe('top-left')
    wrapper.unmount()
  })
})

describe('widget compacto', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  function openSession() {
    const session = useAttendanceSessionStore()
    session.open({ appointmentId: 'a1', patientId: 'p1' })
    session.summary = { patientName: 'Mariana Couto', subtitle: 'Retorno · 14:00 – 14:30', scheduledMinutes: 30 }
    session.isMinimized = true
    return session
  }

  it('vira pílula depois de 8s parado e abre de novo ao passar o mouse', async () => {
    openSession()
    const wrapper = mount(AttendanceMiniWidget, { attachTo: document.body })
    vi.advanceTimersByTime(7900)
    await flushPromises()
    expect(wrapper.find('.widget-pill').exists()).toBe(false)
    vi.advanceTimersByTime(200)
    await flushPromises()
    expect(wrapper.find('.widget-pill').exists()).toBe(true)
    expect(wrapper.text()).toContain('Mariana')
    expect(wrapper.emitted('layout')).toBeTruthy()

    await wrapper.get('.attendance-widget').trigger('pointerenter', { pointerType: 'mouse' })
    vi.advanceTimersByTime(300)
    await flushPromises()
    expect(wrapper.find('.widget-pill').exists()).toBe(false)
    wrapper.unmount()
  })

  it('clicar fora compacta na hora; clicar dentro não', async () => {
    openSession()
    const wrapper = mount(AttendanceMiniWidget, { attachTo: document.body })
    await wrapper.get('.attendance-widget').trigger('pointerenter', { pointerType: 'mouse' })
    wrapper.get('.widget-handle').element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await flushPromises()
    expect(wrapper.find('.widget-pill').exists()).toBe(false)
    vi.advanceTimersByTime(20000)
    await flushPromises()
    expect(wrapper.find('.widget-pill').exists()).toBe(false) // mouse em cima mantém aberto

    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await flushPromises()
    expect(wrapper.find('.widget-pill').exists()).toBe(true)
    wrapper.unmount()
  })

  it('o botão da pílula volta ao atendimento', async () => {
    openSession()
    const wrapper = mount(AttendanceMiniWidget, { attachTo: document.body })
    vi.advanceTimersByTime(8100)
    await flushPromises()
    await wrapper.get('.pill-restore').trigger('click')
    expect(wrapper.emitted('restore')).toEqual([[]])
    wrapper.unmount()
  })

  it('erro de salvamento não compacta e abre a pílula', async () => {
    const session = openSession()
    const wrapper = mount(AttendanceMiniWidget, { attachTo: document.body })
    vi.advanceTimersByTime(8100)
    await flushPromises()
    expect(wrapper.find('.widget-pill').exists()).toBe(true)
    session.saveState = 'error'
    await flushPromises()
    vi.advanceTimersByTime(300)
    await flushPromises()
    expect(wrapper.find('.widget-pill').exists()).toBe(false)
    vi.advanceTimersByTime(20000)
    await flushPromises()
    expect(wrapper.find('.widget-pill').exists()).toBe(false)
    expect(wrapper.text()).toContain('Prontuário não salvo')
    wrapper.unmount()
  })
})

describe('rota do atendimento', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('sair da rota minimiza; fechar antes de sair não minimiza', async () => {
    const Other = defineComponent({ render: () => h('div', 'outra tela') })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/pacientes', name: 'pacientes', component: Other },
        {
          path: '/atendimentos/:appointmentId/patient/:patientId',
          name: 'atendimento-em-andamento',
          component: AttendanceRouteView,
          beforeEnter: (to, from) => { useAttendanceSessionStore().open(to.params, from) },
        },
      ],
    })
    const wrapper = mount(defineComponent({ render: () => h(RouterView) }), { global: { plugins: [router] } })
    await router.push('/pacientes')
    await router.push('/atendimentos/a1/patient/p1')
    await flushPromises()
    const session = useAttendanceSessionStore()
    expect(session.isOpen).toBe(true)
    expect(session.returnRoute).toBe('/pacientes')

    await router.push('/pacientes')
    expect(session.isMinimized).toBe(true)
    expect(session.isOpen).toBe(true)

    await router.push('/atendimentos/a1/patient/p1')
    expect(session.isMinimized).toBe(false)

    session.close()
    await router.push('/pacientes')
    expect(session.isOpen).toBe(false)
    expect(session.isMinimized).toBe(false)
    wrapper.unmount()
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAttendanceSessionStore, formatElapsed } from '@/stores/attendanceSession'

const route = (fullPath, name = 'pacientes') => ({ fullPath, name, matched: [{}] })

describe('sessão do atendimento', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })
  afterEach(() => vi.useRealTimers())

  it('abre, minimiza e restaura sem perder o atendimento', () => {
    const session = useAttendanceSessionStore()
    session.open({ appointmentId: 'a1', patientId: 'p1' }, route('/pacientes?page=2'))
    expect(session.isOpen).toBe(true)
    expect(session.returnRoute).toBe('/pacientes?page=2')

    session.minimize()
    expect(session.isMinimized).toBe(true)
    expect(session.appointmentId).toBe('a1')

    session.restore('record')
    expect(session.isMinimized).toBe(false)
    expect(session.requestedTab).toBe('record')
  })

  it('entrar direto pela URL volta para a lista de atendimentos', () => {
    const session = useAttendanceSessionStore()
    session.open({ appointmentId: 'a1', patientId: 'p1' }, { fullPath: '/', name: undefined, matched: [] })
    expect(session.returnRoute).toBe('/atendimentos')
  })

  it('voltar da própria rota não sobrescreve a origem', () => {
    const session = useAttendanceSessionStore()
    session.open({ appointmentId: 'a1', patientId: 'p1' }, route('/calendario', 'calendario'))
    session.open({ appointmentId: 'a1', patientId: 'p1' }, route('/atendimentos/a1/patient/p1', 'atendimento-em-andamento'))
    expect(session.returnRoute).toBe('/calendario')
  })

  it('trocar de atendimento zera o estado do anterior', () => {
    const session = useAttendanceSessionStore()
    session.open({ appointmentId: 'a1', patientId: 'p1' })
    session.saveState = 'error'
    session.summary = { patientName: 'Ana', subtitle: '', scheduledMinutes: 30 }
    session.open({ appointmentId: 'a2', patientId: 'p2' })
    expect(session.saveState).toBe('idle')
    expect(session.summary.patientName).toBe('')
  })

  it('fechar encerra a sessão e o cronômetro', () => {
    vi.useFakeTimers()
    const session = useAttendanceSessionStore()
    session.open({ appointmentId: 'a1', patientId: 'p1' })
    session.setTiming(new Date(Date.now() - 90_000).toISOString())
    vi.advanceTimersByTime(1000)
    expect(session.elapsedSeconds).toBeGreaterThanOrEqual(90)
    session.close()
    expect(session.isOpen).toBe(false)
    expect(session.isMinimized).toBe(false)
  })

  it('lembra o canto escolhido e ignora valores inválidos', () => {
    const session = useAttendanceSessionStore()
    session.setCorner('top-left')
    session.setCorner('meio')
    expect(session.corner).toBe('top-left')
    setActivePinia(createPinia())
    expect(useAttendanceSessionStore().corner).toBe('top-left')
  })

  it('formata o tempo com horas só quando precisa', () => {
    expect(formatElapsed(65)).toBe('01:05')
    expect(formatElapsed(3725)).toBe('01:02:05')
  })
})

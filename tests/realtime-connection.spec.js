// Conexão única de tempo real. Documentação: docs/tempo-real.md#conexão
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sockets = []
vi.mock('socket.io-client', () => ({
  io: vi.fn((url, options) => {
    const handlers = {}
    let any
    const socket = {
      options, connected: false, active: true, emit: vi.fn(), disconnect: vi.fn(), connect: vi.fn(),
      on: (name, fn) => { handlers[name] = fn }, onAny: fn => { any = fn }, offAny: vi.fn(), removeAllListeners: vi.fn(),
      fire(name, payload) {
        if (name === 'connect') this.connected = true
        if (name === 'disconnect') this.connected = false
        handlers[name]?.(payload)
      },
      receive(name, payload) { handlers[name]?.(payload); any(name, payload) },
    }
    sockets.push(socket)
    return socket
  }),
}))
const { onRealtime, startRealtime, stopRealtime, RECONNECTED, STATE } = await import('@/services/realtime')
const { connectChatRealtime, disconnectChatRealtime } = await import('@/features/chat/chatRealtime')

let refresh
const session = (token = 'abc') => ({ getToken: () => token, refresh })
const last = () => sockets[sockets.length - 1]
beforeEach(() => { vi.useFakeTimers(); sockets.length = 0; refresh = vi.fn().mockResolvedValue(true) })
afterEach(() => { disconnectChatRealtime(); stopRealtime(); vi.useRealTimers() })

describe('conexão', () => {
  it('é uma só, mesmo com o sistema e o Chat ligando, e o Chat não derruba a dos outros', async () => {
    await startRealtime(session())
    const agenda = vi.fn()
    const off = onRealtime('agenda:changed', agenda)
    const onEvent = vi.fn()
    await connectChatRealtime({ ...session(), onEvent, onState: vi.fn(), onReconnect: vi.fn() })
    expect(sockets).toHaveLength(1)
    last().fire('connect')
    last().receive('chat:typing', { a: 1 })
    expect(onEvent).toHaveBeenCalledWith('chat:typing', { a: 1 })
    disconnectChatRealtime()
    expect(last().disconnect).not.toHaveBeenCalled()
    last().receive('agenda:changed', {})
    last().receive('chat:typing', {})
    expect(agenda).toHaveBeenCalledTimes(1)
    expect(onEvent).toHaveBeenCalledTimes(1)
    off()
  })

  it('sem login não liga; cookie não manda token', async () => {
    await startRealtime(session(null))
    expect(sockets).toHaveLength(0)
    await startRealtime(session('cookie'))
    expect(last().options.withCredentials).toBe(true)
    const send = vi.fn()
    last().options.auth(send)
    expect(send).toHaveBeenCalledWith({ mode: 'cookie' })
  })

  it('avisa que voltou só depois de uma queda', async () => {
    const back = vi.fn()
    const off = onRealtime(RECONNECTED, back)
    await startRealtime(session())
    last().fire('connect')
    expect(back).not.toHaveBeenCalled()
    last().fire('disconnect', 'transport close')
    last().fire('connect')
    expect(back).toHaveBeenCalledTimes(1)
    off()
  })

  it('API reiniciou ou acesso mudou: volta sem renovar o login', async () => {
    await startRealtime(session())
    last().fire('connect')
    last().fire('disconnect', 'io server disconnect')
    await vi.advanceTimersByTimeAsync(1000)
    expect(last().connect).toHaveBeenCalledTimes(1)
    expect(refresh).not.toHaveBeenCalled()
  })

  it('login vencido: renova; sem internet na hora, continua tentando', async () => {
    refresh.mockRejectedValueOnce(new Error('sem internet'))
    await startRealtime(session())
    last().fire('connect')
    last().fire('session:expired')
    last().fire('disconnect', 'io server disconnect')
    await vi.advanceTimersByTimeAsync(5000)
    expect(refresh).toHaveBeenCalledTimes(2)
    expect(last().connect).toHaveBeenCalledTimes(1)
  })

  it('recusado pela API: renova uma vez e depois tenta cada vez mais devagar', async () => {
    await startRealtime(session())
    last().active = false
    last().connect.mockImplementation(() => last().fire('connect_error', new Error('sem clínica')))
    last().fire('connect_error', new Error('sem clínica'))
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(last().connect.mock.calls.length).toBeLessThan(12)
  })

  it('saiu da conta: fecha e não volta', async () => {
    const states = vi.fn()
    const off = onRealtime(STATE, states)
    await startRealtime(session())
    const socket = last()
    socket.fire('connect')
    socket.fire('disconnect', 'io server disconnect')
    stopRealtime()
    await vi.advanceTimersByTimeAsync(60000)
    expect(socket.disconnect).toHaveBeenCalled()
    expect(socket.connect).not.toHaveBeenCalled()
    expect(states).toHaveBeenLastCalledWith('offline')
    off()
  })
})

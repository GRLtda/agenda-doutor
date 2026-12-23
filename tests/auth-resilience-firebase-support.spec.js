import { beforeEach, describe, expect, it, vi } from 'vitest'

const isSupported = vi.fn()
const getMessaging = vi.fn(() => ({ fake: true }))
vi.mock('firebase/app', () => ({ initializeApp: vi.fn(() => ({})) }))
vi.mock('firebase/messaging', () => ({ getMessaging, isSupported, getToken: vi.fn(), onMessage: vi.fn() }))

const load = async () => {
  vi.resetModules()
  const firebase = await import('@/services/firebase')
  await firebase.messagingReady
  return firebase
}

describe('Suporte do navegador às notificações push', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sem suporte, não inicia o Firebase e não gera erro', async () => {
    isSupported.mockResolvedValue(false)
    expect((await load()).messaging).toBeNull()
    expect(getMessaging).not.toHaveBeenCalled()
  })

  it('com suporte, deixa as notificações prontas', async () => {
    isSupported.mockResolvedValue(true)
    expect((await load()).messaging).toEqual({ fake: true })
  })
})

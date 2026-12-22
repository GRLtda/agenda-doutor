import { beforeEach, describe, expect, it, vi } from 'vitest'

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }))
vi.mock('@/api/index', () => ({ default: http }))

import * as lia from '@/api/lia'

describe('cliente da Lia na v2', () => {
  beforeEach(() => vi.clearAllMocks())

  it('chama /v2/lia e devolve só o data', async () => {
    http.get.mockResolvedValue({ data: { success: true, data: { enabled: true }, meta: {} } })
    http.post.mockResolvedValue({ data: { success: true, data: { id: 'c1' }, meta: {} } })

    expect((await lia.getLiaAccess()).data).toEqual({ enabled: true })
    expect((await lia.createLiaConversation()).data).toEqual({ id: 'c1' })
    expect(http.get).toHaveBeenCalledWith('/v2/lia/access')
    expect(http.post).toHaveBeenCalledWith('/v2/lia/conversations')
  })

  it('exclusão sem corpo não quebra', async () => {
    http.delete.mockResolvedValue({ data: '', status: 204 })
    await expect(lia.deleteLiaConversation('c1')).resolves.toMatchObject({ status: 204, data: '' })
  })
})

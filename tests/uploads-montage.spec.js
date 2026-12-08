import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { MONTAGE_LAYOUTS, cellRects, cropRect, layoutFor, montageCaption, panOffset, previewImageStyle } from '@/utils/montage'

// Criar montagem. Documentação: docs/galeria-pacientes.md#criar-montagem

vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { clinic: { logoUrl: '' } } }) }))

describe('geometria da montagem', () => {
  it('espaços com e sem espaço branco cobrem a imagem inteira', () => {
    const grid = MONTAGE_LAYOUTS.find((l) => l.id === 'grid-2x2')
    expect(cellRects(grid, 1080, 1080, 12)).toEqual([
      { x: 0, y: 0, w: 534, h: 534 }, { x: 546, y: 0, w: 534, h: 534 },
      { x: 0, y: 546, w: 534, h: 534 }, { x: 546, y: 546, w: 534, h: 534 },
    ])
    const top = MONTAGE_LAYOUTS.find((l) => l.id === 'layout-1-2')
    expect(cellRects(top, 1080, 1440, 0)[0]).toEqual({ x: 0, y: 0, w: 1080, h: 720 })
  })

  it('recorte cobre o espaço, respeita o enquadramento e a prévia usa a mesma conta', () => {
    // Foto 2000×1000 num espaço quadrado: corta as laterais.
    expect(cropRect(2000, 1000, 500, 500)).toEqual({ sx: 500, sy: 0, sw: 1000, sh: 1000 })
    expect(cropRect(2000, 1000, 500, 500, -50).sx).toBe(0)
    expect(cropRect(2000, 1000, 500, 500, 50).sx).toBe(1000)
    const zoomed = cropRect(2000, 1000, 500, 500, 0, 0, 2)
    expect(zoomed).toEqual({ sx: 750, sy: 250, sw: 500, sh: 500 })
    expect(previewImageStyle(2000, 1000, zoomed)).toEqual({ width: '400%', height: '200%', left: '-150%', top: '-50%' })
  })

  it('arrastar para a direita mostra mais da esquerda, sem passar do limite', () => {
    const slot = { width: 2000, height: 1000, offsetX: 0, offsetY: 0, scale: 1 }
    expect(panOffset(slot, 500, 500, 250, 100, 0).offsetX).toBe(-40)
    expect(panOffset(slot, 500, 500, 250, 10000, 0).offsetX).toBe(-50)
    expect(panOffset(slot, 500, 500, 250, 0, 80).offsetY).toBe(0)
  })

  it('layout inicial pela quantidade e legenda com momento e data', () => {
    expect(layoutFor(3).cells).toHaveLength(3)
    expect(layoutFor(4).id).toBe('grid-2x2')
    expect(montageCaption({ createdAt: '2026-11-06T12:00:00Z', tags: ['frontal', 'antes'] })).toBe('Antes · 06/11/2026')
    expect(montageCaption({ tags: [] })).toBe('')
  })
})

describe('tela de criar montagem', () => {
  const wrappers = []
  const sources = [
    { id: 'a', src: '/a.jpg', createdAt: '2026-10-01T12:00:00Z', tags: ['antes'] },
    { id: 'b', src: '/b.jpg', createdAt: '2026-11-01T12:00:00Z', tags: ['depois'] },
    { id: 'c', src: '/c.jpg', createdAt: '2026-11-20T12:00:00Z', tags: [] },
  ]
  beforeEach(() => {
    window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  })
  afterEach(() => wrappers.splice(0).forEach((w) => w.unmount()))

  async function mountEditor(props = {}) {
    const { default: MontageEditor } = await import('@/components/pages/appointments/MontageEditor.vue')
    const wrapper = mount(MontageEditor, { props: { visible: true, sources, ...props }, global: { stubs: { teleport: true, transition: false } }, attachTo: document.body })
    wrappers.push(wrapper)
    await flushPromises()
    return wrapper
  }

  it('fotos do atendimento entram em ordem; tocar de novo tira; salvar só com 2', async () => {
    const w = await mountEditor()
    const save = () => w.find('.me-btn-primary')
    expect(save().attributes('disabled')).toBeDefined()
    expect(w.find('.me-summary').text()).toContain('Escolha pelo menos 2 fotos')
    const tiles = w.findAll('.me-source:not(.is-device)')
    await tiles[0].trigger('click')
    await tiles[1].trigger('click')
    expect(w.findAll('.me-source-num').map((n) => n.text())).toEqual(['1', '2'])
    expect(save().attributes('disabled')).toBeUndefined()
    await tiles[0].trigger('click')
    expect(w.findAll('.me-source-num').map((n) => n.text())).toEqual(['2'])
    expect(save().attributes('disabled')).toBeDefined()
  })

  it('seleção da grade já entra; trocar layout mantém a ordem; fechar pede confirmação na tela', async () => {
    const w = await mountEditor({ initialImages: sources })
    expect(w.findAll('.me-slot')).toHaveLength(3)
    await w.findAll('.me-layout')[0].trigger('click')
    expect(w.findAll('.me-slot')).toHaveLength(2)
    expect(w.findAll('.me-source-num').map((n) => n.text())).toEqual(['1', '2'])
    await w.find('.me-close').trigger('click')
    expect(w.find('.me-discard').text()).toContain('Descartar a montagem?')
    expect(w.emitted('close')).toBeUndefined()
    await w.find('.me-btn-danger').trigger('click')
    expect(w.emitted('close')).toHaveLength(1)
  })

  it('trocar de lugar leva a foto para o espaço ao lado', async () => {
    const w = await mountEditor({ initialImages: sources.slice(0, 2) })
    await w.findAll('.me-frame')[0].trigger('pointerdown', { pointerId: 1, clientX: 0, clientY: 0 })
    await w.find('[aria-label="Trocar com o próximo espaço"]').trigger('click')
    expect(w.findAll('.me-frame img').map((img) => img.attributes('src'))).toEqual(['/b.jpg', '/a.jpg'])
  })
})

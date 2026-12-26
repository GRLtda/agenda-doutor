import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import { ICONS, MOVES } from '@/components/global/animatedIcons.js'
import { buildSidebarSections } from '@/components/layout/sidebarSections'

const setup = reduced => {
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }))
  const animate = vi.fn(() => ({ playState: 'running' }))
  const button = mount({ components: { AnimatedIcon }, template: '<button><AnimatedIcon name="history" /></button>' })
  const wrapper = button.getComponent(AnimatedIcon)
  wrapper.findAll('path').forEach(path => { path.element.animate = animate })
  return { button, wrapper, animate }
}
afterEach(() => vi.unstubAllGlobals())

describe('ícone animado', () => {
  it('só usa movimentos que existem', () => {
    const moves = Object.values(ICONS).flat().map(stroke => stroke.move).filter(Boolean)
    expect(moves.filter(move => !MOVES[move])).toEqual([])
  })
  it('tem o desenho de todos os itens do menu', () => {
    const links = buildSidebarSections({ can: () => true, canAny: () => true }).flatMap(section => section.links).flatMap(link => [link, ...(link.children ?? [])])
    expect(links.filter(link => !ICONS[link.icon]).map(link => link.text)).toEqual([])
  })
  it('mexe só os traços com movimento e não recomeça no meio', () => {
    const { wrapper, animate } = setup(false)
    wrapper.vm.play()
    wrapper.vm.play()
    expect(animate).toHaveBeenCalledTimes(ICONS.history.filter(stroke => stroke.move).length)
  })
  it('mexe quando o mouse entra no botão em volta', async () => {
    const { button, animate } = setup(false)
    await button.trigger('mouseenter')
    expect(animate).toHaveBeenCalled()
  })
  it('fica parado para quem desligou as animações', () => {
    const { wrapper, animate } = setup(true)
    wrapper.vm.play()
    expect(animate).not.toHaveBeenCalled()
  })
})

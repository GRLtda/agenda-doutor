// Voo do cartão entre colunas. Documentação: docs/atendimento.md#quadro-de-atendimentos
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useCardFlight } from '@/composables/useCardFlight'

let wrapper
let fly
const column = ref('a')
function build({ reduced = false, animate = () => ({ finished: Promise.resolve() }) } = {}) {
  column.value = 'a'
  window.matchMedia = vi.fn().mockReturnValue({ matches: reduced })
  if (animate) Element.prototype.animate = vi.fn(animate)
  wrapper = mount(defineComponent({
    setup() {
      fly = useCardFlight(id => document.querySelector(`#board [data-id="${id}"]`))
      return () => h('div', { id: 'board' }, ['a', 'b'].map(key => h('section', { key }, column.value === key
        ? [h('div', { key: 1, class: 'appointment-card', 'data-id': '1' }, [h('div', { class: 'card-footer' }, 'Confirmar')])] : [])))
    },
  }), { attachTo: document.body })
}
const change = () => { column.value = 'b' }
const ghosts = () => document.querySelectorAll('.is-flying')
afterEach(() => { wrapper?.unmount(); delete Element.prototype.animate; vi.useRealTimers(); document.body.innerHTML = '' })

describe('useCardFlight', () => {
  it('mostra o resultado antes de sair, troca e não deixa nada para trás', async () => {
    build()
    vi.useFakeTimers()
    const flight = fly('1', change, { stamp: { label: 'Confirmado', color: 'green' } })
    expect(ghosts()).toHaveLength(1)
    expect(ghosts()[0].textContent).toBe('Confirmado')
    expect(ghosts()[0].inert).toBe(true)
    expect(column.value).toBe('a')
    await vi.runAllTimersAsync()
    await flight
    await nextTick()
    expect(column.value).toBe('b')
    expect(ghosts()).toHaveLength(0)
    expect(document.querySelector('[data-flight]')).toBeNull()
  })
  it('com menos movimento, ou sem o cartão na tela, só troca', async () => {
    build({ reduced: true })
    await fly('1', change)
    expect(column.value).toBe('b')
    const spy = vi.fn()
    await fly('outro', spy)
    expect(spy).toHaveBeenCalledOnce()
    expect(ghosts()).toHaveLength(0)
  })
  it('animação que nunca termina não segura a tela', async () => {
    build({ animate: () => ({ finished: new Promise(() => {}) }) })
    vi.useFakeTimers()
    const flight = fly('1', change)
    await vi.runAllTimersAsync()
    await flight
    await vi.runAllTimersAsync()
    expect(ghosts()).toHaveLength(0)
    expect(document.querySelector('[data-flight]')).toBeNull()
  })
  it('animação interrompida não prende o cartão escondido', async () => {
    build({ animate: () => ({ finished: Promise.reject(new Error('cancelada')) }) })
    await fly('1', change)
    await new Promise(done => setTimeout(done))
    expect(column.value).toBe('b')
    expect(ghosts()).toHaveLength(0)
    expect(document.querySelector('[data-flight]')).toBeNull()
  })
})

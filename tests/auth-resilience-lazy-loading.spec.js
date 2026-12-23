// Telas sob demanda: aviso quando não baixam e gravação de erros sem dado de saúde.
// Documentação: docs/carregamento-telas.md
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { lazyComponent } from '@/utils/lazyComponent'

// O componente assíncrono fica dentro de uma tela, como no uso real.
const mountInside = (Lazy, props = {}) => mount({ render: () => h('div', [h(Lazy, props)]) }, { global: { config: { errorHandler: () => {} } } })
const read = (path) => readFileSync(path, 'utf8')
afterEach(() => vi.useRealTimers())

describe('lazyComponent', () => {
  it('tenta de novo e mostra a tela quando a conexão volta', async () => {
    vi.useFakeTimers()
    const loader = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue({ template: '<p>Pronto</p>' })
    const wrapper = mountInside(lazyComponent(loader))
    await flushPromises()
    await vi.advanceTimersByTimeAsync(400)
    expect(loader).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toBe('Pronto')
  })

  it('avisa em português e permite fechar quando não baixa', async () => {
    vi.useFakeTimers()
    const onClose = vi.fn()
    const loader = vi.fn().mockRejectedValue(new Error('Failed to fetch'))
    const wrapper = mountInside(lazyComponent(loader, { overlay: true }), { onClose })
    await flushPromises()
    await vi.advanceTimersByTimeAsync(1300)
    expect(loader).toHaveBeenCalledTimes(3)
    expect(wrapper.get('[role="alert"]').text()).toContain('porque a conexão falhou')
    expect(wrapper.text()).not.toContain('Failed to fetch')
    await wrapper.findAll('button').find((b) => b.text() === 'Fechar').trigger('click')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('contratos', () => {
  it('nenhuma tela é importada de forma fixa no roteador', () => {
    for (const path of ['src/router/index.js', 'src/router/dashboard.js']) {
      expect(read(path)).not.toMatch(/^import .*\.vue'/m)
    }
  })
  it('a gravação do Sentry esconde textos e imagens e só roda com erro', () => {
    const main = read('src/main.ts')
    expect(main).toMatch(/maskAllText: true/)
    expect(main).toMatch(/blockAllMedia: true/)
    expect(main).toMatch(/attachProps: false/) // senão a senha digitada vai junto do erro
    expect(main).toMatch(/replaysSessionSampleRate: 0,/)
    expect(main).not.toMatch(/networkDetailAllowUrls:/)
  })
})

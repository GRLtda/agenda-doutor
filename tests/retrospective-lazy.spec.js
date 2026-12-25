// O convite da retrospectiva é opcional: se o arquivo dele não baixar, o painel segue sem erro (Sentry AGENDA-FRONTEND-D9).
import { expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { h } from 'vue'

vi.mock('@/features/retrospective/designs/2026-v1/Banner.vue', () => { throw new TypeError('Failed to fetch dynamically imported module') })
import design from '@/features/retrospective/designs/2026-v1'

it('banner que não baixa some sem derrubar o painel', async () => {
  const errorHandler = vi.fn()
  const wrapper = mount({ render: () => h('div', [h('p', 'Painel'), h(design.Banner, { retrospective: {} })]) }, { global: { config: { errorHandler } } })
  await flushPromises()
  await vi.dynamicImportSettled()
  expect(wrapper.text()).toBe('Painel')
  expect(errorHandler).not.toHaveBeenCalled()
})

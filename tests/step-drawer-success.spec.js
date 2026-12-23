// Celebração de conclusão dos StepDrawers: cabeçalho com degradê (StepDrawer success), check
// animado (StepSuccess) e cartão de link (StepLinkCard), usados em anamnese, termo e convite.
// Documentação: docs/sidebar-etapas.md#celebração-de-conclusão
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import StepSuccess from '@/components/global/StepSuccess.vue'
import StepLinkCard from '@/components/global/StepLinkCard.vue'

vi.mock('@/components/global/LottieAnimation.vue', () => ({
  __esModule: true, // a tela carrega a animação sob demanda
  default: { props: ['name'], template: '<div class="lottie-stub" :data-name="name" />' },
}))

const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')

describe('StepSuccess', () => {
  it('mostra o check da anamnese, "Tudo pronto", título e texto', async () => {
    const wrapper = mount(StepSuccess, { props: { title: 'Link gerado', text: 'Copie o link.' } })
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.get('.lottie-stub').attributes('data-name')).toBe('check.json')
    expect(wrapper.get('.eyebrow').text()).toBe('Tudo pronto')
    expect(wrapper.get('h3').text()).toBe('Link gerado')
    expect(wrapper.get('p').text()).toBe('Copie o link.')
    expect(wrapper.get('.success-visual').attributes('aria-hidden')).toBe('true')
  })
})

describe('StepLinkCard', () => {
  const mountCard = (props = {}) => mount(StepLinkCard, {
    props: { label: 'Link público', link: 'https://x.test/anamnese/abc', hint: 'Só com o paciente.', ...props },
  })

  it('mostra o link somente leitura e emite copy pelo AppButton', async () => {
    const wrapper = mountCard()
    const input = wrapper.get('input')
    expect(input.element.value).toBe('https://x.test/anamnese/abc')
    expect(input.attributes('readonly')).toBeDefined()
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('copy')).toHaveLength(1)
    expect(wrapper.get('button').classes().join(' ')).toMatch(/btn|app-button|button/i)
  })

  it('troca o botão e o texto de apoio quando copiado', () => {
    const wrapper = mountCard({ copied: true })
    expect(wrapper.get('button').text()).toBe('Copiado')
    expect(wrapper.get('.info').text()).toBe('Link copiado para a área de transferência.')
  })
})

describe('Telas de sucesso dos drawers', () => {
  const modals = {
    anamnese: 'src/components/pages/pacientes/modals/AssignAnamnesisModal.vue',
    termo: 'src/components/pages/pacientes/modals/AssignConsentTermModal.vue',
    convite: 'src/components/pages/configuracoes/modals/InviteEmployeeModal.vue',
  }

  it.each(Object.entries(modals))('%s usa StepSuccess e liga o degradê do cabeçalho (success)', (_, path) => {
    const source = read(path)
    expect(source).toContain('<StepSuccess')
    expect(source).toMatch(/<StepDrawer[^>]*\n(?:[^\n]*\n)*?\s*:success="!!(generatedLink|term)"/)
    expect(source).not.toContain('at-done-check')
  })

  it('anamnese e termo usam o mesmo cartão de link, com AppButton importado', () => {
    for (const path of [modals.anamnese, modals.termo]) {
      expect(read(path)).toContain('<StepLinkCard')
    }
    // O botão quebrado era um <AppButton> usado sem importar.
    const link = read('src/components/global/StepLinkCard.vue')
    expect(link).toContain("import AppButton from '@/components/global/AppButton.vue'")
  })

  it('o termo não depende de classes sem CSS (at-linkbox/at-linkrow/at-linkfield)', () => {
    const termo = read(modals.termo)
    for (const name of ['at-linkbox', 'at-linkrow', 'at-linkfield']) expect(termo).not.toContain(name)
  })

  it('o StepDrawer usa a celebração do Design System (.ds-celebrate) só com success', () => {
    const drawer = read('src/components/global/StepDrawer.vue')
    expect(drawer).toContain("'ds-celebrate': success")
    // O movimento reduzido já é tratado em motion.css para .ds-celebrate.
    const motion = read('src/assets/css/motion.css')
    expect(motion).toMatch(/prefers-reduced-motion[\s\S]*\.ds-celebrate::after/)
  })
})

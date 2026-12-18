import { afterEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { nextTick } from 'vue'
import TutorialLibrary from '@/features/tutorials/components/TutorialLibrary.vue'
import TutorialVideoPlayer from '@/features/tutorials/components/TutorialVideoPlayer.vue'
import AjudaView from '@/views/pages/ajuda/AjudaView.vue'

vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { _id: 'synthetic-user' } }) }))
vi.mock('@/api/tutorials', () => ({
  getTutorialCatalog: vi.fn(async () => ({ lessons: [] })),
  getTutorialPlayback: vi.fn(),
}))
const wrappers = []
const stubs = {
  FormInput: {
    props: ['modelValue', 'inputAttrs'],
    emits: ['update:modelValue'],
    template:
      '<input v-bind="inputAttrs" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  },
  StyledSelect: true,
}
async function library(query = {}, props = {}, component = TutorialLibrary) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/ajuda', name: 'ajuda', component: { template: '<div />' } }],
  })
  await router.push({ name: 'ajuda', query })
  await router.isReady()
  const wrapper = mount(component, {
    props: { userId: 'test-user', videos: {}, ...props },
    global: { plugins: [router], stubs },
  })
  wrappers.push(wrapper)
  return { wrapper, router }
}
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  localStorage.clear()
  vi.useRealTimers()
})

it('apresenta nove módulos e a disponibilidade real, sem iframe nem conclusões fictícias', async () => {
  const { wrapper, router } = await library()
  expect(wrapper.findAll('.module-card')).toHaveLength(9)
  expect(wrapper.find('iframe').exists()).toBe(false)
  expect(wrapper.text()).toContain('33 aulas')
  await wrapper.find('.module-card').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query.aula).toBe('01')
  expect(wrapper.text()).toContain('Esta aula está chegando')
  expect(wrapper.find('.lesson-actions button').attributes('disabled')).toBeDefined()
})
it('busca, abre resultado, restaura a URL e trata busca vazia/URL desconhecida', async () => {
  const { wrapper, router } = await library({ aula: '99' })
  expect(wrapper.text()).toContain('Essa aula não está no catálogo')
  await wrapper.find('input[aria-label="Buscar tutoriais"]').setValue('orcamento')
  expect(wrapper.findAll('.search-result')).toHaveLength(1)
  await wrapper.find('.search-result').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query.aula).toBe('14')
  expect(wrapper.find('.lesson-information h3').text()).toBe('Orçamentos')
  await router.back()
  await flushPromises()
  expect(wrapper.findAll('.module-card')).toHaveLength(9)
  await wrapper.find('input').setValue('sem-correspondencia')
  expect(wrapper.text()).toContain('Não encontramos essa aula')
})
it('mantém a aula aberta durante a busca e permite escolher pelo teclado', async () => {
  const { wrapper, router } = await library({ aula: '03' }, { videos: { '03': 'AbCdEfGhI12' } })
  const player = wrapper.findComponent(TutorialVideoPlayer).element
  const input = wrapper.find('input[aria-label="Buscar tutoriais"]')
  await input.setValue('orçamento')
  expect(wrapper.findComponent(TutorialVideoPlayer).element).toBe(player)
  expect(wrapper.find('.lesson-information h3').text()).toBe('Calendário')
  expect(input.attributes('aria-expanded')).toBe('true')
  await input.trigger('keydown', { key: 'ArrowDown' })
  expect(input.attributes('aria-activedescendant')).toBe(wrapper.find('.search-result').attributes('id'))
  await input.trigger('keydown', { key: 'Escape' })
  expect(input.attributes('aria-expanded')).toBe('false')
  expect(wrapper.find('.lesson-information h3').text()).toBe('Calendário')
  await input.trigger('keydown', { key: 'ArrowDown' })
  await input.trigger('keydown', { key: 'Enter' })
  await flushPromises()
  expect(router.currentRoute.value.query.aula).toBe('14')
  expect(wrapper.find('.search-popover').exists()).toBe(false)
})
it('URL direta abre módulo correto e aula seguinte preserva a ausência do número 24', async () => {
  const { wrapper, router } = await library({ aula: '23' })
  expect(wrapper.find('.module-lessons').text()).toContain('Automação e marketing')
  await wrapper.findAll('.adjacent-lessons button')[1].trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query.aula).toBe('25')
  expect(wrapper.find('.module-lessons').text()).toContain('Estoque')
})
it('abrir uma aula não a conclui; marcar/remover assistida exige vídeo disponível', async () => {
  const { wrapper } = await library({ aula: '01' }, { videos: { '01': 'AbCdEfGhI12' } })
  const action = () => wrapper.find('.lesson-actions button')
  expect(action().attributes('aria-pressed')).toBe('false')
  await action().trigger('click')
  expect(action().attributes('aria-pressed')).toBe('true')
  await action().trigger('click')
  expect(action().attributes('aria-pressed')).toBe('false')
})
it('marca a aula como assistida quando o vídeo termina e permite desfazer', async () => {
  const { wrapper } = await library({ aula: '01' }, { videos: { '01': 'AbCdEfGhI12' } })
  const action = () => wrapper.find('.lesson-actions button')
  expect(action().attributes('aria-pressed')).toBe('false')
  wrapper.findComponent(TutorialVideoPlayer).vm.$emit('ended')
  await nextTick()
  expect(action().attributes('aria-pressed')).toBe('true')
  expect(wrapper.find('.auto-notice').text()).toContain('Aula marcada como assistida')
  wrapper.findComponent(TutorialVideoPlayer).vm.$emit('ended')
  await nextTick()
  expect(action().attributes('aria-pressed')).toBe('true')
  await wrapper.find('.auto-notice button').trigger('click')
  expect(action().attributes('aria-pressed')).toBe('false')
})
it('abre a biblioteca em links antigos e oferece suporte pelo WhatsApp', async () => {
  const open = vi.spyOn(window, 'open').mockImplementation(() => null)
  const { wrapper } = await library({ aba: 'perguntas' }, {}, AjudaView)
  expect(wrapper.findAll('.module-card')).toHaveLength(9)
  expect(wrapper.find('.tab-button').exists()).toBe(false)
  expect(wrapper.find('details').exists()).toBe(false)
  await wrapper.find('.learning-header button').trigger('click')
  expect(open).toHaveBeenCalledWith('https://wa.me/5511921923978', '_blank', 'noopener,noreferrer')
  open.mockRestore()
})

it('player só carrega domínio de privacidade após clique e limpa iframe ao trocar aula', async () => {
  const wrapper = mount(TutorialVideoPlayer, {
    props: { video: 'https://youtu.be/AbCdEfGhI12', title: 'Agenda' },
  })
  wrappers.push(wrapper)
  expect(wrapper.find('iframe').exists()).toBe(false)
  await wrapper.find('button').trigger('click')
  expect(wrapper.find('iframe').attributes('src')).toMatch(
    /^https:\/\/www\.youtube-nocookie\.com\//,
  )
  expect(wrapper.find('iframe').attributes('referrerpolicy')).toBe(
    'strict-origin-when-cross-origin',
  )
  expect(wrapper.find('.video-skeleton').exists()).toBe(true)
  await wrapper.find('iframe').trigger('load')
  expect(wrapper.find('.video-skeleton').exists()).toBe(false)
  await wrapper.setProps({ video: '', title: 'Aula futura' })
  expect(wrapper.find('iframe').exists()).toBe(false)
  expect(wrapper.text()).toContain('Esta aula está chegando')
})
it('conexão lenta e erro têm saída para tentar novamente ou abrir no YouTube', async () => {
  vi.useFakeTimers()
  const wrapper = mount(TutorialVideoPlayer, { props: { video: 'AbCdEfGhI12', title: 'Agenda' } })
  wrappers.push(wrapper)
  await wrapper.find('button').trigger('click')
  await vi.advanceTimersByTimeAsync(15000)
  await nextTick()
  expect(wrapper.text()).toContain('demorando para abrir')
  expect(wrapper.find('a').attributes('href')).toBe('https://www.youtube.com/watch?v=AbCdEfGhI12')
  await wrapper.find('iframe').trigger('error')
  expect(wrapper.text()).toContain('Não foi possível abrir o vídeo')
  await wrapper.find('button').trigger('click')
  expect(wrapper.find('iframe').exists()).toBe(true)
})

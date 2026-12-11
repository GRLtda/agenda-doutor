import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { SliderRoot } from 'reka-ui'
import StyledSelect from '@/components/global/StyledSelect.vue'
import Player from '@/features/tutorials/components/TutorialVideoPlayer.vue'
import Library from '@/features/tutorials/components/TutorialLibrary.vue'
import { catalogVideos, lessonVideoSource, safePlaybackUrl } from '@/features/tutorials/videos'
import { getTutorialCatalog, getTutorialPlayback } from '@/api/tutorials'
vi.mock('@/api/tutorials', () => ({ getTutorialCatalog: vi.fn(), getTutorialPlayback: vi.fn() }))
const native = { provider: 'native', lessonId: '01' }
const wrappers = []
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.resetAllMocks()
  getTutorialCatalog.mockResolvedValue({ lessons: [] })
})
afterEach(() => {
  wrappers.splice(0).forEach((w) => w.unmount())
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
function player() {
  const w = mount(Player, { props: { video: native, title: 'Primeiros passos' } })
  wrappers.push(w)
  return w
}
async function library() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/ajuda', name: 'ajuda', component: { template: '<div />' } }],
  })
  await router.push('/ajuda?aula=01')
  const w = mount(Library, {
    props: { userId: 'synthetic' },
    global: { plugins: [router], stubs: { FormInput: true, StyledSelect: true } },
  })
  wrappers.push(w)
  return w
}
it('only maps known lesson IDs, rejects injected storage references and unsafe playback URLs', () => {
  expect(
    catalogVideos({
      lessons: [
        { id: '01', provider: 'native', url: 'javascript:bad' },
        { id: '../secret', provider: 'native' },
      ],
    }),
  ).toEqual({ '01': native })
  expect(lessonVideoSource('02', { '02': native })).toBeNull()
  expect(lessonVideoSource('24', { 24: { provider: 'native', lessonId: '24' } })).toBeNull()
  for (const url of [
    'javascript:alert(1)',
    'http://cdn.example/x',
    'https://user:pass@cdn.example/x',
    'https://cdn.example:9000/x',
  ])
    expect(safePlaybackUrl(url)).toBeNull()
  expect(safePlaybackUrl('https://cdn.example/01.mp4?Signature=fake')).toContain('Signature=fake')
})
it('requests a fresh authorized URL only on click, renders custom controls inline, and clears loading', async () => {
  getTutorialPlayback.mockResolvedValue({ url: 'https://cdn.example/01.mp4?Signature=fake' })
  const w = player()
  expect(w.find('video').exists()).toBe(false)
  expect(getTutorialPlayback).not.toHaveBeenCalled()
  await w.find('button').trigger('click')
  await flushPromises()
  expect(getTutorialPlayback).toHaveBeenCalledWith('01', expect.any(AbortSignal))
  const video = w.find('video')
  expect(video.attributes()).toMatchObject({ playsinline: '', preload: 'none' })
  expect(video.attributes('controls')).toBeUndefined()
  expect(w.find('[aria-label="Reproduzir"]').exists()).toBe(true)
  expect(w.find('[aria-label="Velocidade de reprodução"]').exists()).toBe(true)
  expect(w.find('iframe').exists()).toBe(false)
  expect(w.find('[aria-label="Carregando vídeo"]').exists()).toBe(true)
  await video.trigger('loadedmetadata')
  expect(w.find('[aria-label="Carregando vídeo"]').exists()).toBe(false)
  expect(w.text()).not.toContain('YouTube')
})
it('controls playback, seeking, volume and speed on the native video', async () => {
  getTutorialPlayback.mockResolvedValue({ url: 'https://cdn.example/01.mp4' })
  const w = player()
  await w.find('button').trigger('click')
  await flushPromises()
  const video = w.find('video').element
  const play = vi.spyOn(video, 'play').mockResolvedValue()
  Object.defineProperty(video, 'duration', { configurable: true, value: 120 })
  await w.find('video').trigger('loadedmetadata')
  await w.find('[aria-label="Reproduzir"]').trigger('click')
  expect(play).toHaveBeenCalled()
  const sliders = w.findAllComponents(SliderRoot)
  sliders[0].vm.$emit('update:modelValue', [42])
  sliders[1].vm.$emit('update:modelValue', [0.5])
  expect(video.currentTime).toBe(42)
  expect(video.volume).toBe(0.5)
  const speed = w.find('[role="combobox"][aria-label="Velocidade de reprodução"]')
  expect(speed.element.closest('.is-overlay')).not.toBeNull()
  await speed.trigger('click')
  await flushPromises()
  const menu = document.querySelector('[role="listbox"][aria-label="Velocidade de reprodução"]')
  expect(menu.classList.contains('is-dark')).toBe(false)
  const option = [...menu.querySelectorAll('[role="option"]')].find(el => el.textContent.trim() === '1.5x')
  option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  expect(video.playbackRate).toBe(1.5)
  await w.find('[aria-label="Silenciar"]').trigger('click')
  expect(video.muted).toBe(true)
})
it('hides controls during playback and restores them for interaction and pause', async () => {
  getTutorialPlayback.mockResolvedValue({ url: 'https://cdn.example/01.mp4' })
  const w = player()
  await w.find('button').trigger('click')
  await flushPromises()
  const video = w.find('video')
  Object.defineProperty(video.element, 'paused', { configurable: true, value: false })
  vi.useFakeTimers()
  await video.trigger('play')
  await vi.advanceTimersByTimeAsync(1800)
  expect(w.find('.player-controls').classes()).toContain('is-hidden')
  await w.find('.video-stage').trigger('pointermove')
  expect(w.find('.player-controls').classes()).not.toContain('is-hidden')
  w.findComponent(StyledSelect).vm.$emit('update:open', true)
  await vi.advanceTimersByTimeAsync(2000)
  expect(w.find('.player-controls').classes()).not.toContain('is-hidden')
  w.findComponent(StyledSelect).vm.$emit('update:open', false)
  Object.defineProperty(video.element, 'paused', { configurable: true, value: true })
  await video.trigger('pause')
  await vi.advanceTimersByTimeAsync(2000)
  expect(w.find('.player-controls').classes()).not.toContain('is-hidden')
})
it('shows retry for media or authorization failures, obtains a new URL, and rejects unsafe responses', async () => {
  getTutorialPlayback
    .mockRejectedValueOnce(new Error('expired'))
    .mockResolvedValueOnce({ url: 'https://cdn.example/fresh.mp4' })
    .mockResolvedValueOnce({ url: 'javascript:bad' })
  const w = player()
  await w.find('button').trigger('click')
  await flushPromises()
  expect(w.text()).toContain('Tentar novamente')
  await w.find('button').trigger('click')
  await flushPromises()
  expect(w.find('video').attributes('src')).toBe('https://cdn.example/fresh.mp4')
  await w.find('video').trigger('error')
  expect(w.find('video').exists()).toBe(false)
  await w.find('button').trigger('click')
  await flushPromises()
  expect(w.text()).toContain('Tentar novamente')
  expect(w.find('video').exists()).toBe(false)
})
it('cancels requests on lesson changes/unmount and ignores late playback URLs', async () => {
  let resolve
  getTutorialPlayback.mockImplementation(
    () =>
      new Promise((r) => {
        resolve = r
      }),
  )
  const w = player()
  await w.find('button').trigger('click')
  const signal = getTutorialPlayback.mock.calls[0][1]
  await w.setProps({ video: '', title: 'Outra aula' })
  expect(signal.aborted).toBe(true)
  resolve({ url: 'https://cdn.example/stale.mp4' })
  await flushPromises()
  expect(w.find('video').exists()).toBe(false)
  expect(w.text()).toContain('Esta aula está chegando')
})
it('catalog skeleton becomes a playable published lesson without marking it complete', async () => {
  let resolve
  getTutorialCatalog.mockImplementation(
    () =>
      new Promise((r) => {
        resolve = r
      }),
  )
  const w = await library()
  expect(w.find('[aria-label="Carregando aulas"]').exists()).toBe(true)
  resolve({ lessons: [{ id: '01', provider: 'native' }] })
  await flushPromises()
  expect(w.find('.lesson-actions button').attributes('disabled')).toBeUndefined()
  expect(w.find('.lesson-actions button').attributes('aria-pressed')).toBe('false')
  expect(getTutorialPlayback).not.toHaveBeenCalled()
})
it('catalog failure remains visible and can be retried, with old-user requests cancelled', async () => {
  getTutorialCatalog.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ lessons: [] })
  const w = await library()
  await flushPromises()
  expect(w.find('[role="alert"]').text()).toContain('Não conseguimos atualizar')
  await w.find('[role="alert"] button').trigger('click')
  await flushPromises()
  expect(w.find('[role="alert"]').exists()).toBe(false)
  const signal = getTutorialCatalog.mock.calls.at(-1)[0]
  await w.setProps({ userId: 'different-synthetic' })
  await flushPromises()
  expect(signal.aborted).toBe(true)
})

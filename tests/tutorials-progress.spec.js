import { effectScope, nextTick, ref } from 'vue'
import { afterEach, expect, it } from 'vitest'
import { useTutorialProgress } from '@/features/tutorials/useTutorialProgress'

const scopes = []
function create(userId, storage) {
  const scope = effectScope()
  scopes.push(scope)
  return scope.run(() => useTutorialProgress(userId, storage))
}
afterEach(() => {
  scopes.splice(0).forEach((scope) => scope.stop())
  localStorage.clear()
})
it('progresso é manual, persiste por usuário e limpar a identidade limpa a sessão', async () => {
  const user = ref('one'),
    state = create(user)
  state.remember('01')
  expect(state.watched.value).toEqual([])
  state.toggleWatched('01')
  expect(create('one').watched.value).toEqual(['01'])
  user.value = 'two'
  await nextTick()
  expect(state.watched.value).toEqual([])
  expect(state.lastLesson.value).toBe(null)
  user.value = ''
  await nextTick()
  expect(state.sessionOnly.value).toBe(true)
})
it('ignora IDs estranhos e aceita armazenamento indisponível sem quebrar a navegação', () => {
  const state = create('one', () => {
    throw new Error('blocked')
  })
  state.remember('01')
  state.toggleWatched('01')
  state.toggleWatched('evil')
  expect(state.sessionOnly.value).toBe(true)
  expect(state.lastLesson.value).toBe('01')
  expect(state.watched.value).toEqual(['01'])
})
it('JSON corrompido e estruturas inválidas não carregam progresso indevido', () => {
  localStorage.setItem('agenda:tutorials:v1:one', '{broken')
  expect(create('one').watched.value).toEqual([])
  localStorage.setItem(
    'agenda:tutorials:v1:two',
    JSON.stringify({ watched: ['01', '01', '99'], lastLesson: '<script>' }),
  )
  const state = create('two')
  expect(state.watched.value).toEqual(['01'])
  expect(state.lastLesson.value).toBe(null)
})

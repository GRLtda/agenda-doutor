import { expect, it } from 'vitest'
import { TUTORIAL_MODULES, TUTORIAL_LESSONS, searchTutorials } from '@/features/tutorials/catalog'
import {
  TUTORIAL_VIDEOS,
  getYouTubeId,
  youtubeEmbedUrl,
  youtubeWatchUrl,
} from '@/features/tutorials/videos'

it('preserva os nove módulos, 33 títulos e a numeração fornecida, sem inventar a aula 24', () => {
  expect(TUTORIAL_MODULES).toHaveLength(9)
  expect(TUTORIAL_LESSONS).toHaveLength(33)
  expect(new Set(TUTORIAL_LESSONS.map((lesson) => lesson.id)).size).toBe(33)
  expect(TUTORIAL_LESSONS.find((lesson) => lesson.id === '24')).toBeUndefined()
  expect(TUTORIAL_LESSONS.at(-1)).toMatchObject({ id: '34', title: 'Usando a Lia na rotina' })
  expect(Object.keys(TUTORIAL_VIDEOS).sort()).toEqual(
    TUTORIAL_LESSONS.map((lesson) => lesson.id).sort(),
  )
  expect(Object.values(TUTORIAL_VIDEOS).every((video) => video === '' || getYouTubeId(video))).toBe(true)
})
it('busca ignora acentos/caixa, combina termos e encontra todas as aulas de um módulo', () => {
  expect(searchTutorials('ORCAMENTOS').map((lesson) => lesson.id)).toEqual(['14'])
  expect(searchTutorials('fluxo automacao').map((lesson) => lesson.id)).toEqual(['23'])
  expect(searchTutorials('estoque')).toHaveLength(3)
  expect(searchTutorials('inexistente')).toHaveLength(0)
})
it.each([
  'AbCdEfGhI12',
  'https://youtu.be/AbCdEfGhI12?si=share',
  'https://www.youtube.com/watch?v=AbCdEfGhI12&t=2s',
  'https://m.youtube.com/watch?v=AbCdEfGhI12',
  'https://www.youtube-nocookie.com/embed/AbCdEfGhI12',
  'https://youtube.com/shorts/AbCdEfGhI12',
])('aceita ID/link do YouTube e gera só destinos fixos: %s', (source) => {
  expect(getYouTubeId(source)).toBe('AbCdEfGhI12')
  expect(youtubeEmbedUrl(source)).toMatch(
    /^https:\/\/www\.youtube-nocookie\.com\/embed\/AbCdEfGhI12\?/,
  )
  expect(youtubeWatchUrl(source)).toBe('https://www.youtube.com/watch?v=AbCdEfGhI12')
})
it.each([
  '',
  null,
  {},
  'https://evil.example/embed/AbCdEfGhI12',
  'https://youtube.com.evil.example/watch?v=AbCdEfGhI12',
  'javascript:alert(1)',
  '<iframe src="https://youtube.com"></iframe>',
  'http://youtu.be/AbCdEfGhI12',
  'https://user:pass@youtube.com/watch?v=AbCdEfGhI12',
  'https://youtube.com:444/watch?v=AbCdEfGhI12',
  'https://youtube.com/watch?v=invalid',
])('recusa iframe arbitrário, credenciais, HTTP e hosts indevidos: %s', (source) => {
  expect(getYouTubeId(source)).toBe(null)
  expect(youtubeEmbedUrl(source)).toBe(null)
})

// Zoom travado no app instalado. Documentação: docs/barra-celular.md#tela-presa
import { beforeEach, expect, it, vi } from 'vitest'

const viewport = () => document.querySelector('meta[name="viewport"]').content
let lockAppZoom
async function open(installed) {
  vi.resetModules()
  window.matchMedia = query => ({ matches: query.includes('coarse') || installed })
  document.head.innerHTML = '<meta name="viewport" content="width=device-width">'
  document.body.innerHTML = '<p>texto</p><button>ok</button>'
  ;({ lockAppZoom } = await import('@/services/appZoom'))
  lockAppZoom()
}
function tap(target) {
  const event = new Event('touchend', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'changedTouches', { value: [{ clientX: 10, clientY: 10 }] })
  target.dispatchEvent(event)
  return event.defaultPrevented
}
beforeEach(() => vi.restoreAllMocks())

it('no navegador não mexe em nada', async () => {
  await open(false)
  expect(viewport()).toBe('width=device-width')
  tap(document.querySelector('p'))
  expect(tap(document.querySelector('p'))).toBe(false)
})
it('no app: trava escala, pinça e toque duplo, sem engolir clique em botão', async () => {
  await open(true)
  expect(viewport()).toContain('user-scalable=no')
  const pinch = new Event('gesturestart', { bubbles: true, cancelable: true })
  document.body.dispatchEvent(pinch)
  expect(pinch.defaultPrevented).toBe(true)
  expect(tap(document.querySelector('p'))).toBe(false)
  expect(tap(document.querySelector('p'))).toBe(true)
  expect(tap(document.querySelector('button'))).toBe(false)
})

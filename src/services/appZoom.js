// App instalado não dá zoom, como um aplicativo. No navegador nada muda.
// Documentação: docs/barra-celular.md#tela-presa
const INTERACTIVE = 'button, a, input, textarea, select, label, [role="button"], [contenteditable="true"]'

export const isInstalledApp = () => window.navigator.standalone === true || Boolean(window.matchMedia?.('(display-mode: standalone)').matches)

export function lockAppZoom() {
  if (!isInstalledApp() || !window.matchMedia?.('(pointer: coarse)').matches) return
  const viewport = document.querySelector('meta[name="viewport"]')
  if (viewport && !viewport.content.includes('user-scalable')) viewport.content += ', maximum-scale=1, user-scalable=no'

  // O iPhone pode ignorar a configuração acima; estes avisos vêm antes do zoom dele.
  // Fotos e montagens têm zoom próprio, por eventos de toque, e continuam funcionando.
  document.addEventListener('gesturestart', event => event.preventDefault(), { passive: false })
  let last = { time: 0, x: 0, y: 0 }
  document.addEventListener('touchend', event => {
    const touch = event.changedTouches[0]
    if (!touch) return
    const again = event.timeStamp - last.time < 350 && Math.hypot(touch.clientX - last.x, touch.clientY - last.y) < 40
    last = { time: event.timeStamp, x: touch.clientX, y: touch.clientY }
    // Em botão o segundo toque também é um clique: ali quem segura o zoom é o touch-action.
    if (again && event.cancelable && !event.target?.closest?.(INTERACTIVE)) event.preventDefault()
  }, { passive: false })
}

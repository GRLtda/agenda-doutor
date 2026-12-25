// Registro do service worker do app instalável. É opcional: se o navegador não conseguir baixá-lo
// (rede instável, modo privado), o app funciona igual e a próxima visita tenta de novo.
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((error) => {
      console.warn('Service worker não registrado nesta visita:', error)
    })
  })
}

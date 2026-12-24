// Arquivo do app que não baixou: em geral, versão nova publicada com a tela aberta. Ver docs/carregamento-telas.md.

// Chrome, Firefox, Safari e folha de estilo da tela, nesta ordem.
const LOAD_ERROR = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/
const RECENT_MS = 15000
const MAX_WAIT_MS = 3000

let recovering = false

export const isAssetLoadError = (error) => LOAD_ERROR.test(error?.message || '')

/** A página já vai recarregar sozinha: a falha não chega à pessoa nem precisa ir ao Sentry. */
export const isRecoveringAssets = () => recovering

function suspectUrls(error) {
  const named = error?.message?.match(/https?:\/\/\S+|\/assets\/\S+/)?.[0]
  // O Safari não diz qual arquivo falhou: confere os que a tela acabou de pedir.
  const recent = named ? [] : performance.getEntriesByType('resource')
    .filter((entry) => entry.startTime > performance.now() - RECENT_MS)
    .map((entry) => entry.name)
  return [named, ...recent]
    .filter(Boolean)
    .map((url) => new URL(url, window.location.origin))
    .filter((url) => url.origin === window.location.origin && url.pathname.startsWith('/assets/'))
    .map((url) => url.href)
}

/**
 * Prepara a recarga da página: troca no navegador a cópia guardada dos arquivos que falharam.
 * Sem isto, um "não encontrado" em cache faria a tela falhar de novo depois de recarregar.
 */
export async function refreshFailedAssets(error) {
  recovering = true
  const refresh = suspectUrls(error).map((url) => fetch(url, { cache: 'reload' }).catch(() => {}))
  await Promise.race([Promise.all(refresh), new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS))])
}

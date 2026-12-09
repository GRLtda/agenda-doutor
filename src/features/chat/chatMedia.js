// URLs assinadas de mídia do chat. Ficam só em memória, com validade curta, e são pedidas
// de novo quando vencem (a API devolve URLs de ~15 min). Nunca salvar em localStorage/estado persistido.
import { getMessageMediaUrl } from '@/api/chat'
import { chatErrorMessage } from './chatFormat'

const cache = new Map() // key -> { url, expiresAt, promise }
const MARGIN_MS = 60 * 1000
const MAX_ENTRIES = 300

function key(messageId, variant) {
  return `${messageId}:${variant}`
}

/** Devolve { url, mimeType } ou lança erro com mensagem amigável em `friendly`. */
export async function mediaUrl(messageId, variant = 'original') {
  const k = key(messageId, variant)
  const hit = cache.get(k)
  if (hit?.url && new Date(hit.expiresAt).getTime() - MARGIN_MS > Date.now()) return hit
  if (hit?.promise) return hit.promise
  const promise = getMessageMediaUrl(messageId, variant)
    .then(({ data }) => {
      const entry = { url: data.url, expiresAt: data.expiresAt, mimeType: data.mimeType }
      cache.set(k, entry)
      if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value)
      return entry
    })
    .catch(error => {
      cache.delete(k)
      const friendly = chatErrorMessage(error, 'Não conseguimos abrir este arquivo agora. Tente de novo em instantes.')
      throw Object.assign(new Error(friendly), { friendly, cause: error })
    })
  cache.set(k, { promise })
  return promise
}

/** Baixa o arquivo original com o nome certo, sem abrir outra aba. */
export async function downloadMedia(message) {
  const { url } = await mediaUrl(message.id, 'original')
  const a = document.createElement('a')
  a.href = url
  a.download = message.media?.fileName || ''
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export function clearMediaCache() {
  cache.clear()
}

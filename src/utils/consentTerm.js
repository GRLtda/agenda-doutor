// Termo de consentimento na tela: texto pronto para exibir, situação e aparelho de quem assinou.
import { marked } from 'marked'
import { sanitizeRecordHtml } from '@/utils/recordHtml'

/** Os termos novos são HTML; os antigos, markdown. A assinatura aparece no fim, então a marca dela sai do texto. */
export function termHtml(content) {
  const text = String(content || '').replace(/\{ ?assinatura ?\}/gi, '').trim()
  return sanitizeRecordHtml(/<[a-z][\s\S]*>/i.test(text) ? text : marked.parse(text, { breaks: true, gfm: true }))
}

export function termKind(term, now = new Date()) {
  if (term.status === 'Assinado') return 'signed'
  return term.patientAccessTokenExpires && new Date(term.patientAccessTokenExpires) < now ? 'expired' : 'pending'
}

/** "Chrome no Android", para não mostrar o texto técnico do navegador. */
export function deviceName(userAgent) {
  const find = names => names.find(([pattern]) => pattern.test(userAgent || ''))?.[1]
  const system = find([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Macintosh/, 'Mac'], [/Linux/, 'Linux']])
  const browser = find([[/Edg/, 'Edge'], [/OPR|Opera/, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']])
  return [browser, system].filter(Boolean).join(' no ')
}

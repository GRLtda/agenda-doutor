// O que vai ou não para o Sentry. Regras e motivos em docs/observabilidade.md.
import { isAssetLoadError, isRecoveringAssets } from './assetRecovery'

/** Cópias de prévia da Vercel não acessam a API: só o robô de captura de tela as abre. */
export const isMonitoredHost = (hostname) => !hostname.endsWith('.vercel.app')

/** 409 é resposta prevista (termo já assinado, arquivo a caminho) e sem internet não há o que corrigir. */
export function shouldReportApiError(error) {
  if (error?.response) return error.response.status !== 409
  return navigator.onLine !== false
}

/** Descarta a falha de arquivo que a própria recarga da página resolve. */
export function beforeSend(event, hint) {
  return isRecoveringAssets() && isAssetLoadError(hint?.originalException) ? null : event
}

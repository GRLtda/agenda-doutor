// Contrato de erros da tela de atendimento no app. Traduz as respostas da API
// (api-agendadoutor/docs/ATENDIMENTO_CONTRATO.md) em avisos com título, motivo
// e próximo passo, sem termos técnicos. Documentação: docs/atendimento.md#contrato-de-erros
import { parseApiError } from '@/utils/apiError'

const notice = (kind, title, message, actions = [], extra = {}) => ({ kind, title, message, actions, retryable: false, ...extra })

/** Abertura do atendimento (GET /appointments/:id/attendance). */
export function describeAttendanceLoadError(error) {
  if (error?.code === 'ATTENDANCE_PATIENT_MISMATCH') {
    return notice('error', 'Este link não corresponde ao paciente', 'O atendimento aberto pertence a outro paciente. Volte para a lista de atendimentos e abra o atendimento de novo.', ['back'])
  }
  const e = parseApiError(error)
  if (e.offline) {
    return notice('warning', 'Sem conexão com a internet', 'Não conseguimos abrir o atendimento porque a conexão caiu. Nada foi alterado. Confira a internet e tente de novo.', ['retry', 'back'], { retryable: true })
  }
  if (e.status === 401) {
    return notice('info', 'Sua sessão terminou por segurança', 'Entre novamente para abrir o atendimento.', ['back'])
  }
  if (e.action === 'back' || e.status === 404 || e.status === 400) {
    return notice('error', 'Não foi possível abrir este atendimento', e.message || 'Não encontramos este atendimento nesta clínica. Volte para a lista e abra de novo.', ['back'])
  }
  return notice('error', 'Não foi possível abrir o atendimento', e.message || 'O servidor demorou para responder e os dados do paciente não chegaram. Nada foi alterado. Tente novamente em alguns segundos.', ['retry', 'back'], { retryable: true })
}

/**
 * Salvamento automático do prontuário. Diz se vale tentar de novo sozinho.
 * @returns {{ state: 'offline'|'error', retryable: boolean, title: string, message: string }}
 */
export function describeRecordSaveError(error, { at } = {}) {
  const e = parseApiError(error)
  const when = at ? ` às ${at}` : ''
  if (e.offline) {
    return { state: 'offline', retryable: true, title: 'Você está sem internet', message: 'Pode continuar escrevendo: o prontuário fica guardado neste navegador e é enviado assim que a conexão voltar.' }
  }
  if (e.status === 401) {
    return { state: 'error', retryable: false, title: 'Sua sessão terminou por segurança', message: 'O texto continua guardado neste navegador. Entre novamente em outra aba e volte para salvar.' }
  }
  if (e.code === 'RECORD_LOCKED' || e.code === 'RECORD_NOT_FOUND' || e.code === 'RECORD_CONTENT_REQUIRED') {
    return { state: 'error', retryable: false, title: 'O prontuário não pôde ser salvo', message: e.message }
  }
  if (e.code === 'OPERATION_BUSY') {
    return { state: 'error', retryable: true, title: 'As últimas alterações do prontuário não foram salvas', message: `${e.message} Vamos tentar de novo sozinhos.` }
  }
  if (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) {
    const reason = Object.values(e.fields || {})[0] || e.message
    return { state: 'error', retryable: false, title: 'O prontuário não pôde ser salvo', message: reason || 'O servidor recusou as alterações. O texto continua guardado neste navegador; recarregue o atendimento e tente de novo.' }
  }
  return { state: 'error', retryable: true, title: 'As últimas alterações do prontuário não foram salvas', message: `A conexão com o servidor falhou${when}. O texto continua guardado neste navegador e vamos tentar salvar de novo sozinhos. Não feche esta aba até aparecer “Salvo”.` }
}

/** Finalização (checkout): o motivo, exibido após “Não foi possível finalizar.”. */
export function describeCheckoutError(error) {
  const e = parseApiError(error)
  if (e.offline) {
    return 'A conexão caiu antes de registrar o pagamento, então nada foi cobrado e o atendimento continua aberto. Seus dados continuam preenchidos: tente finalizar de novo.'
  }
  if (e.status >= 500 || !e.status) {
    return 'O servidor não respondeu, então nada foi cobrado e o atendimento continua aberto. Seus dados continuam preenchidos: tente finalizar de novo.'
  }
  return e.message || 'Confira os valores e tente de novo.'
}

/**
 * Aplicar termo: o motivo exibido após “Não foi possível gerar o link.”.
 * `field` aponta onde mostrar no painel: 'template' | 'channel' | null (rodapé).
 */
export function describeConsentApplyError(error) {
  const e = parseApiError(error)
  if (e.offline) {
    return { field: null, code: 'offline', message: 'A conexão caiu, então nada foi enviado ao paciente. A escolha continua marcada: tente de novo.' }
  }
  if (e.code === 'CONSENT_TEMPLATE_REQUIRED' || e.code === 'CONSENT_TEMPLATE_NOT_FOUND') {
    return { field: 'template', code: e.code, message: e.message }
  }
  if (e.code === 'CONSENT_WHATSAPP_OFF' || e.code === 'CONSENT_PATIENT_NO_PHONE' || e.code === 'CONSENT_INVALID_CHANNEL') {
    return { field: 'channel', code: e.code, message: e.message }
  }
  if (e.status >= 500 || !e.status) {
    return { field: null, code: e.code || 'server', message: 'O servidor não respondeu, então nada foi enviado ao paciente. A escolha continua marcada: tente de novo.' }
  }
  return { field: null, code: e.code || 'unknown', message: e.message || 'Confira a escolha e tente de novo.' }
}

/**
 * Adicionar procedimento: o motivo exibido após “Não foi possível adicionar.”.
 * O envio leva um clientRequestId, então repetir depois de perder a conexão é seguro.
 */
export function describeProcedureAddError(error) {
  const e = parseApiError(error)
  if (e.offline) {
    return { code: 'offline', refreshStock: false, message: 'A conexão caiu antes da confirmação. Os valores continuam preenchidos: tente de novo, que não duplica o procedimento nem baixa o estoque duas vezes.' }
  }
  if (e.code === 'PROCEDURE_STOCK_CONFLICT') return { code: e.code, refreshStock: true, message: e.message }
  if (e.status >= 500 || !e.status) {
    return { code: e.code || 'server', refreshStock: false, message: e.message && e.code ? e.message : 'O servidor não respondeu. Nada saiu do estoque; tente de novo em alguns segundos.' }
  }
  return { code: e.code || 'unknown', refreshStock: false, message: e.message || 'Confira os valores e tente de novo.' }
}

/**
 * Remover procedimento: `gone` quando já tinha sido removido (a lista é atualizada e
 * não há o que repetir). Sem conexão ou 5xx, nada mudou e dá para tentar de novo.
 */
export function describeProcedureRemoveError(error) {
  const e = parseApiError(error)
  if (e.code === 'PROCEDURE_ENTRY_NOT_FOUND') return { code: e.code, gone: true, message: e.message }
  if (e.offline) return { code: 'offline', gone: false, message: 'A conexão caiu antes da confirmação. Nada mudou no atendimento nem no estoque; tente de novo.' }
  if (e.status >= 500 || !e.status) return { code: e.code || 'server', gone: false, message: e.message && e.code ? e.message : 'O servidor não respondeu. Nada mudou no atendimento nem no estoque; tente de novo.' }
  return { code: e.code || 'unknown', gone: false, message: e.message || 'Não foi possível remover. Tente de novo.' }
}

// Backoff do salvamento automático: 5s, 10s, 20s e depois a cada 30s.
export function nextRetryDelay(attempt) {
  return Math.min(30000, 5000 * 2 ** Math.max(0, attempt))
}

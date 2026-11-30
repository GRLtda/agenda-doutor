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
  if (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) {
    return { state: 'error', retryable: false, title: 'O prontuário não pôde ser salvo', message: e.message || 'O servidor recusou as alterações. O texto continua guardado neste navegador; recarregue o atendimento e tente de novo.' }
  }
  return { state: 'error', retryable: true, title: 'As últimas alterações do prontuário não foram salvas', message: `A conexão com o servidor falhou${when}. O texto continua guardado neste navegador e vamos tentar salvar de novo sozinhos. Não feche esta aba até aparecer “Salvo”.` }
}

/** Finalização (checkout). O formulário continua preenchido. */
export function describeCheckoutError(error) {
  const e = parseApiError(error)
  if (e.offline) {
    return 'Não foi possível finalizar porque a conexão caiu antes de registrar o pagamento. Nada foi cobrado e o atendimento continua aberto. Confira a internet e tente finalizar de novo.'
  }
  if (e.status >= 500 || !e.status) {
    return 'Não foi possível finalizar porque o servidor não respondeu. Nada foi cobrado e o atendimento continua aberto. Seus dados continuam preenchidos: tente finalizar de novo.'
  }
  return e.message || 'Não foi possível finalizar o atendimento. Confira os valores e tente de novo.'
}

// Backoff do salvamento automático: 5s, 10s, 20s e depois a cada 30s.
export function nextRetryDelay(attempt) {
  return Math.min(30000, 5000 * 2 ** Math.max(0, attempt))
}

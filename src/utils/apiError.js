// Lê qualquer formato de erro da API em um objeto único para as telas.
// A API usa dois formatos: plano { code, message } (erros de uso) e o envelope
// { success:false, error:{ code, message, details:{ action, retryable, retryAfterSeconds, fields } } }.
// Documentação: docs/onboarding-visual.md#erros-tipados-da-api
// `fields` sempre sai como { campo: mensagem }; a v2 manda [{ field, message }].
function readFields(fields) {
  if (Array.isArray(fields)) {
    const entries = fields.filter((f) => f?.field && f.message).map((f) => [f.field, f.message])
    return entries.length ? Object.fromEntries(entries) : null
  }
  return fields && typeof fields === 'object' ? fields : null
}

export function parseApiError(error) {
  const response = error?.response
  if (!response) {
    return { offline: true, status: 0, code: 'OFFLINE', message: '', action: 'retry', retryable: true, retryAfterSeconds: 0, fields: null }
  }
  const body = response.data || {}
  const envelope = body.error && typeof body.error === 'object' ? body.error : body
  const details = envelope.details || {}
  const status = response.status || 0
  return {
    offline: false,
    status,
    code: envelope.code || '',
    message: typeof envelope.message === 'string' ? envelope.message : '',
    action: details.action || envelope.action || (status >= 500 ? 'retry' : ''),
    retryable: details.retryable ?? (status >= 500 ? true : undefined),
    retryAfterSeconds: Number(details.retryAfterSeconds) || 0,
    fields: readFields(envelope.fields || details.fields),
  }
}

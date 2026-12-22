/**
 * Os módulos v2 respondem `{ error: { code, message } }`; muitas telas ainda leem
 * `data.message` e `data.code`. Copia para a raiz para a mensagem chegar ao usuário.
 */
export function exposeErrorMessage(error) {
  const data = error?.response?.data
  const inner = data?.error
  if (!inner || typeof inner !== 'object') return error
  if (data.message === undefined && typeof inner.message === 'string') data.message = inner.message
  if (data.code === undefined && typeof inner.code === 'string') data.code = inner.code
  return error
}

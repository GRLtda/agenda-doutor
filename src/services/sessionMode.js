/**
 * Sessão em cookie seguro (API: docs/SESSAO_EM_COOKIE.md), ligada por VITE_AUTH_COOKIES=true.
 * Os tokens ficam em cookies HttpOnly: o app guarda só uma marca e a validade.
 */
export const isCookieAuth = () => import.meta.env.VITE_AUTH_COOKIES === 'true'

/** Ocupa o lugar do token quando a sessão está no cookie. */
export const COOKIE_SESSION = 'cookie'

export function applyAuthHeader(headers, token) {
  if (token && token !== COOKIE_SESSION) headers.Authorization = `Bearer ${token}`
  else delete headers.Authorization
}

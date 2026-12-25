/**
 * Sessão em cookie seguro (API: docs/SESSAO_EM_COOKIE.md), padrão do app; VITE_AUTH_COOKIES=false desliga.
 * Os tokens ficam em cookies HttpOnly: o app guarda só uma marca e a validade.
 */
export const isCookieAuth = () => import.meta.env.VITE_AUTH_COOKIES !== 'false' && browserKeepsCookie()

/**
 * Só no `npm run dev`: com a API em http por IP da rede (ou em outro site), o navegador descarta o
 * cookie Secure sem avisar, e o login dava certo mas a chamada seguinte já saía sem sessão.
 * Nesses endereços a sessão usa token. A versão publicada nunca passa por aqui.
 */
function browserKeepsCookie() {
  if (!import.meta.env.DEV) return true
  const page = window.location
  const api = new URL(import.meta.env.VITE_API_BASE_URL || '/', page.href)
  const secure = api.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(api.hostname)
  return secure && api.hostname === page.hostname
}

/** Ocupa o lugar do token quando a sessão está no cookie. */
export const COOKIE_SESSION = 'cookie'

export function applyAuthHeader(headers, token) {
  if (token && token !== COOKIE_SESSION) headers.Authorization = `Bearer ${token}`
  else delete headers.Authorization
}

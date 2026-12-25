/** Data e hora em que este app foi gerado (ver `appVersion` em vite.config.ts). Em desenvolvimento, `dev`. */
export const APP_VERSION: string =
  (typeof document !== 'undefined' && document.querySelector<HTMLMetaElement>('meta[name="app-version"]')?.content) || 'dev'

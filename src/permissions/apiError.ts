/**
 * Lê erros da API de permissões. A API já manda a mensagem pronta em
 * português (o que não foi feito, por quê e o próximo passo); aqui só
 * escolhemos onde mostrar: no campo (`field`) ou em toast. Sem mensagem da API
 * (rede), usamos um texto útil, nunca termos técnicos. Ver AGENTS.md.
 */
export interface PermissionApiError {
  code: string | null
  message: string
  field: string | null
  fields: Record<string, string>
  details: Record<string, unknown>
  status: number | null
}

interface AxiosLike {
  response?: { status?: number; data?: { code?: string; message?: string; field?: string; fields?: Record<string, string>; error?: { code?: string; message?: string; field?: string; details?: Record<string, unknown> } } }
}

export const NETWORK_MESSAGE = 'Não conseguimos falar com o servidor agora. Verifique sua internet e tente de novo; o que você preencheu continua na tela.'

export function readPermissionError(error: unknown, fallback = NETWORK_MESSAGE): PermissionApiError {
  const res = (error as AxiosLike)?.response
  const data = res?.data
  const details = (data?.error?.details ?? {}) as Record<string, unknown>
  const fields = (data?.fields ?? (details.fields as Record<string, string> | undefined) ?? {})
  return {
    code: data?.code ?? data?.error?.code ?? null,
    message: data?.message ?? data?.error?.message ?? fallback,
    field: data?.field ?? data?.error?.field ?? null,
    fields,
    details,
    status: res?.status ?? null,
  }
}

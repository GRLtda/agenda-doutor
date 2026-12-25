/** Guarda, no perfil, a versão das novidades que a pessoa abriu. Ver docs/avisos-funcionalidades.md. */
import apiClient from './index'

/** Vem no `/v2/auth/me`, em `novidades`. */
export interface VersaoAtual { versao: string | null; data: string | null; nova: boolean }

export const saveVersaoVista = async (versao: string): Promise<void> => {
  await apiClient.put('/v2/auth/me', { novidadesVistas: versao })
}

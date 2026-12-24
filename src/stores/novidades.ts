/**
 * Versão mostrada no menu e bolinha de versão nova (docs/avisos-funcionalidades.md).
 * Os dados vêm no perfil (`/v2/auth/me`), que o app já consulta: nenhuma chamada só para isso.
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { version as versaoDoPacote } from '../../package.json'
import { saveVersaoVista } from '@/api/novidades'
import type { VersaoAtual } from '@/api/novidades'
import { useAuthStore } from '@/stores/auth'

const SITE = (import.meta.env.VITE_LANDING_URL || 'https://www.agendadoutor.com').replace(/\/$/, '')
export const NOVIDADES_URL = `${SITE}/atualizacao`

export const useNovidadesStore = defineStore('novidades', () => {
  const auth = useAuthStore()
  const conta = computed(() => auth.user as { _id?: string; novidades?: VersaoAtual } | null)
  const atual = computed(() => conta.value?.novidades)
  // Pessoa + versão: trocar de conta ou sair uma versão nova volta a avisar.
  const chave = computed(() => `${conta.value?._id}:${atual.value?.versao}`)
  const aberta = ref('')

  const versao = computed(() => atual.value?.versao ?? versaoDoPacote)
  const temNova = computed(() => atual.value?.nova === true && aberta.value !== chave.value)

  /** A pessoa abriu as novidades: a bolinha some na hora. Se a gravação falhar, volta ao reabrir o sistema. */
  async function abrir(): Promise<void> {
    if (!temNova.value || !atual.value?.versao) return
    aberta.value = chave.value
    try {
      await saveVersaoVista(atual.value.versao)
    } catch (error) {
      console.error('[novidades] não foi possível guardar a versão vista', error)
    }
  }

  return { versao, temNova, abrir }
})

/**
 * Avisos de novidades: quem vê, o que já foi visto e o que falta (docs/avisos-funcionalidades.md).
 * Enquanto a API não responde, nada aparece: melhor atrasar um aviso do que repetir um já fechado.
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { fetchFeatureNotices, saveFeatureNotice } from '@/api/featureNotices'
import type { NoticeState, NoticeStatus } from '@/api/featureNotices'
import { FEATURE_NOTICES } from '@/features/feature-notices/catalog'
import type { FeatureNotice } from '@/features/feature-notices/catalog'
import { usePermissionsStore } from '@/stores/permissions'

const isCurrent = (notice: FeatureNotice) => new Date() <= new Date(`${notice.until}T23:59:59`)

export const useFeatureNoticesStore = defineStore('featureNotices', () => {
  const permissions = usePermissionsStore()
  const seen = ref<Record<string, Partial<NoticeState>>>({})
  const isLoaded = ref(false)
  let session = 0
  let pending: Promise<void> | null = null

  /** Avisos no prazo e permitidos para esta pessoa. */
  const eligible = computed(() => FEATURE_NOTICES.filter((notice) => isCurrent(notice) && permissions.can(notice.permission)))

  /** Um balão por vez, na ordem do catálogo. */
  const balloon = computed(() => (isLoaded.value
    ? eligible.value.find(({ key }) => !seen.value[key]?.dismissedAt && !seen.value[key]?.openedAt) ?? null
    : null))

  /** A tag "Novo" fica até a pessoa abrir a novidade. */
  const isNew = (key: string): boolean =>
    isLoaded.value && eligible.value.some((notice) => notice.key === key) && !seen.value[key]?.openedAt

  function load(): Promise<void> {
    if (isLoaded.value) return Promise.resolve()
    if (pending) return pending
    const current = session
    pending = fetchFeatureNotices()
      .then((notices) => {
        if (current !== session) return
        seen.value = { ...notices, ...seen.value }
        isLoaded.value = true
      })
      .catch((error: unknown) => { console.error('[avisos] não foi possível consultar os avisos vistos', error) })
      .finally(() => { if (current === session) pending = null })
    return pending
  }

  /** Some na hora. Se a gravação falhar, o aviso volta na próxima vez que o sistema abrir. */
  async function mark(key: string, status: NoticeStatus): Promise<void> {
    const at = new Date().toISOString()
    const state = seen.value[key]
    seen.value = {
      ...seen.value,
      [key]: { dismissedAt: state?.dismissedAt ?? at, openedAt: state?.openedAt ?? (status === 'opened' ? at : null) },
    }
    try {
      await saveFeatureNotice(key, status)
    } catch (error) {
      console.error('[avisos] não foi possível guardar o aviso visto', error)
    }
  }

  const dismiss = (key: string) => mark(key, 'dismissed')
  const open = (key: string) => mark(key, 'opened')

  /** Saiu da conta: o próximo login começa do zero. */
  function reset(): void {
    session += 1
    pending = null
    seen.value = {}
    isLoaded.value = false
  }

  return { seen, isLoaded, eligible, balloon, isNew, load, dismiss, open, reset }
})

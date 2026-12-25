/** Itens do menu por área, já filtrados pelas permissões, e o alerta de WhatsApp com problema. */
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useCrmStore } from '@/stores/crm'
import { usePermissionsStore } from '@/stores/permissions'
import { buildSidebarSections } from './sidebarSections'

export function useSidebarSections() {
  const auth = useAuthStore() as { user: { telemetry?: { whatsapp?: { requiresAttention?: boolean } } } | null }
  const crm = useCrmStore()
  const permissions = usePermissionsStore()

  const hasWhatsappAlert = computed(() => crm.status !== 'connected' && (
    crm.status === 'api_error' ||
    Boolean(crm.connectionError) ||
    Boolean(auth.user?.telemetry?.whatsapp?.requiresAttention)
  ))
  const sections = computed(() => buildSidebarSections({
    can: key => permissions.can(key),
    canAny: keys => permissions.canAny(keys),
    hasWhatsappAlert: hasWhatsappAlert.value,
  }))
  return { sections, hasWhatsappAlert }
}

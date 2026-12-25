import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'

/**
 * Plano atual da clínica. Todos os planos têm as mesmas telas; o que muda é o limite de médicos,
 * conferido pela API. O que cada pessoa vê depende do cargo (docs/permissoes.md).
 */
export function usePlanAccess() {
  const authStore = useAuthStore()
  return { currentPlan: computed(() => authStore.user?.clinic?.plan || 'basic') }
}

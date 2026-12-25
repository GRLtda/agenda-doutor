import { defineStore } from 'pinia';
import { ref } from 'vue';
import { getDashboardSummary } from '@/api/summary';
import { apiMessage } from '@/utils/apiError';

export const useDashboardStore = defineStore('dashboard', () => {
  const summary = ref({
    stats: {
      pendingAnamnesis: 0,
      appointmentsToday: 0,
      totalPatients: 0,
      birthdaysMonth: 0
    },
    alerts: [],
    feed: []
  });

  const isLoading = ref(false);
  const error = ref(null);

  async function fetchDashboardStats() {
    isLoading.value = true;
    error.value = null;
    try {
      const response = await getDashboardSummary();
      // Assume que a resposta da API já vem no formato { stats:..., alerts:..., feed:... }
      // Se vier dentro de 'data', ajuste para response.data
      summary.value = response.data || response;

    } catch (err) {
      console.error("Erro ao buscar estatísticas do dashboard:", err);
      error.value = apiMessage(err, "Não foi possível carregar o painel. Verifique sua conexão e tente de novo.");
    } finally {
      isLoading.value = false;
    }
  }

  /** Atualiza os números sem carregamento nem aviso de erro (docs/tempo-real.md#agenda). */
  async function refreshDashboardStats() {
    try {
      const response = await getDashboardSummary();
      summary.value = response.data || response;
    } catch { /* fica o que já estava na tela */ }
  }

  return { summary, isLoading, error, fetchDashboardStats, refreshDashboardStats };
});

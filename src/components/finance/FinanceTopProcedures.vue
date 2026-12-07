<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useFinanceStore } from '@/stores/finance'
import AppPagination from '@/components/global/AppPagination.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import {
  Activity,
  DollarSign,
  Hash,
  CheckCircle
} from 'lucide-vue-next'

const props = defineProps({
  selectedPeriod: {
    type: String,
    required: true
  },
  selectedProfessional: {
    type: String,
    default: ''
  },
  getCustomPeriodDates: {
    type: Function,
    required: true
  }
})

const financeStore = useFinanceStore()
const router = useRouter()
const procedureSearch = ref('')
let procedureSearchTimeout = null

const formatCurrency = (value) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value || 0)
}

const navigateToProcedures = () => {
    router.push({ name: 'procedimentos' })
}

const handleProcedureSearch = (query) => {
    procedureSearch.value = query

    clearTimeout(procedureSearchTimeout)
    procedureSearchTimeout = setTimeout(async () => {
        const { startDate, endDate } = props.selectedPeriod === 'custom'
          ? props.getCustomPeriodDates()
          : { startDate: null, endDate: null }

        await financeStore.fetchTopProcedures({
            period: props.selectedPeriod,
            startDate,
            endDate,
            page: 1,
            search: query,
            professionalId: props.selectedProfessional || null
        })
    }, 500)
}

const handleProcedurePageChange = async (page) => {
    const { startDate, endDate } = props.selectedPeriod === 'custom'
      ? props.getCustomPeriodDates()
      : { startDate: null, endDate: null }

    await financeStore.fetchTopProcedures({
        period: props.selectedPeriod,
        startDate,
        endDate,
        page,
        search: procedureSearch.value,
        professionalId: props.selectedProfessional || null
    })
}
</script>

<template>
      <div class="table-card">
        <div class="card-header">
          <div class="header-text-group">
            <h3 class="card-title">Principais Procedimentos</h3>
            <p class="card-subtitle">Serviços mais realizados no período.</p>
          </div>
          <div class="ubc-icon-wrapper">
            <CheckCircle :size="20" class="text-blue-600" />
          </div>
        </div>
        
        <AppSearchInput
          v-model="procedureSearch"
          class="table-search-container"
          placeholder="Buscar..."
          @update:model-value="handleProcedureSearch"
        />

        <!-- Mobile Cards View -->
        <div class="mobile-cards-list">
          <template v-if="financeStore.topProceduresPaginated.isLoading">
            <div v-for="i in 3" :key="i" class="mobile-card">
              <div class="mobile-card-header">
                <div class="mobile-card-info">
                  <AppSkeleton width="120px" height="14px" class="mb-1" />
                  <AppSkeleton width="50px" height="12px" />
                </div>
              </div>
              <AppSkeleton width="80px" height="18px" />
            </div>
          </template>
          <template v-else>
            <div v-for="proc in financeStore.topProceduresPaginated.data" :key="proc._id" class="mobile-card w-full max-w-full">
              <div class="mobile-card-header min-w-0">
                <div class="mobile-card-info min-w-0">
                  <span class="mobile-card-name block truncate" :title="proc._id">{{ proc._id }}</span>
                  <span class="mobile-card-sub">{{ proc.count }} realizados</span>
                </div>
              </div>
              <span class="mobile-card-value font-semibold text-emerald-600 shrink-0">{{ formatCurrency(proc.totalRevenue) }}</span>
            </div>
            <div v-if="financeStore.topProceduresPaginated.data.length === 0">
               <AppEmptyState title="Nenhum procedimento" text="Nenhum procedimento encontrado." :icon="Activity" />
            </div>
          </template>
        </div>

        <!-- Desktop Table View -->
        <div class="table-responsive desktop-only">
          <table class="premium-table fixed-table">
            <thead>
              <tr>
                <th style="width: 50%;"><div class="th-content"><Activity :size="14" /> Procedimento</div></th>
                <th style="width: 20%;" class="text-right"><div class="th-content right"><Hash :size="14" /> Qtd.</div></th>
                <th style="width: 30%;" class="text-right"><div class="th-content right"><DollarSign :size="14" /> Receita</div></th>
              </tr>
            </thead>
            <tbody>
              <template v-if="financeStore.topProceduresPaginated.isLoading">
                  <tr v-for="i in 5" :key="i">
                      <td><AppSkeleton width="150px" height="16px" /></td>
                      <td class="text-right"><AppSkeleton width="40px" height="16px" class="ml-auto" /></td>
                      <td class="text-right"><AppSkeleton width="80px" height="16px" class="ml-auto" /></td>
                  </tr>
              </template>
              <template v-else>
                <tr v-for="proc in financeStore.topProceduresPaginated.data" :key="proc._id" @click="navigateToProcedures()" class="clickable-row modern-row" title="Ver lista de procedimentos">
                    <td>
                    <span class="font-medium text-slate-700 block truncate" :title="proc._id">{{ proc._id }}</span>
                    </td>
                    <td class="text-right">
                      <span class="inline-flex items-center justify-center min-w-[28px] h-7 px-2 rounded-md bg-slate-100 text-slate-600 font-medium text-sm border border-slate-200">
                        {{ proc.count }}
                      </span>
                    </td>
                    <td class="text-right font-semibold text-emerald-600">{{ formatCurrency(proc.totalRevenue) }}</td>
                </tr>
                <tr v-if="financeStore.topProceduresPaginated.data.length === 0" class="empty-row">
                    <td colspan="3" style="padding: 0; border: 0;">
                        <AppEmptyState title="Nenhum procedimento" text="Nenhum procedimento encontrado." :icon="Activity" />
                    </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
        <div class="card-footer" v-if="financeStore.topProceduresPaginated.pagination.total > 0">
            <AppPagination
                :current-page="financeStore.topProceduresPaginated.pagination.page"
                :total-pages="financeStore.topProceduresPaginated.pagination.pages"
                :total-items="financeStore.topProceduresPaginated.pagination.total"
                :limit="financeStore.topProceduresPaginated.pagination.limit"
                @page-change="handleProcedurePageChange"
            ></AppPagination>
        </div>
      </div>
</template>

<style scoped>
.table-card {
  background-color: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 1rem;
  padding: 1.5rem;
  height: 550px;
  display: flex;
  flex-direction: column;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 1.5rem;
}

.card-title {
  font-size: 1.125rem;
  font-weight: 700;
  color: var(--preto);
}

.card-subtitle {
  font-size: 0.875rem;
  color: var(--cinza-texto);
  margin-top: 0.25rem;
  font-weight: 400;
}

.ubc-icon-wrapper {
  background-color: var(--ds-brand-75);
  padding: 0.6rem;
  border-radius: 0.75rem;
  display: flex;
  align-items: center;
  justify-content: center;
}

.table-search-container {
  width: 100%;
  margin-bottom: 1rem;
  margin-top: -0.5rem;
}

.table-responsive {
  overflow-x: auto;
  flex: 1;
  overflow-y: auto;
}

.fixed-table {
  table-layout: fixed;
}

.premium-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0 0.5rem;
}

.premium-table th {
  position: sticky;
  top: 0;
  z-index: 10;
  text-align: left;
  padding: 0.75rem 1rem;
  background: var(--branco);
  color: var(--ds-slate-500);
  font-weight: 600;
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  border-bottom: 2px solid var(--ds-slate-100);
}

.premium-table td {
  padding: 1rem;
  background-color: transparent;
  font-size: 0.9rem;
  transition: background-color 0.2s ease, border-color 0.2s ease;
  border-top: 1px solid transparent;
  border-bottom: 1px solid transparent;
}

.modern-row td:first-child {
  border-top-left-radius: 0.6rem;
  border-bottom-left-radius: 0.6rem;
  border-left: 1px solid transparent;
}

.modern-row td:last-child {
  border-top-right-radius: 0.6rem;
  border-bottom-right-radius: 0.6rem;
  border-right: 1px solid transparent;
}

.premium-table tr.modern-row:hover td {
    background-color: var(--ds-slate-50);
    border-color: var(--ds-slate-100);
}

.clickable-row {
  cursor: pointer;
  transition: background-color 0.2s;
}

.clickable-row:hover td {
  background-color: var(--ds-slate-50) !important;
}

.text-right { text-align: right; }
.font-medium { font-weight: 500; }
.font-semibold { font-weight: 600; }
.text-emerald-600 { color: var(--ds-emerald-600); }
.text-slate-700 { color: var(--ds-slate-700); }

.card-footer {
  border-top: 1px solid var(--ds-slate-100);
}

.mobile-cards-list {
  display: none;
  flex-direction: column;
  gap: 0.5rem;
  flex: 1;
  overflow-y: auto;
}

.mobile-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.875rem;
  background-color: var(--ds-slate-50);
  border-radius: 0.75rem;
  transition: background-color 0.15s ease;
}

.mobile-card:hover {
  background-color: var(--ds-slate-100);
}

.mobile-card-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: 1;
  min-width: 0;
}

.mobile-card-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.mobile-card-name {
  font-weight: 600;
  color: var(--preto);
  font-size: 0.9rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 160px;
}

.mobile-card-sub {
  font-size: 0.75rem;
  color: var(--cinza-texto);
  margin-top: 0.125rem;
}

.mobile-card-value {
  font-weight: 700;
  font-size: 0.95rem;
  color: var(--preto);
  white-space: nowrap;
  margin-left: 0.5rem;
}

.th-content {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.th-content.right {
    justify-content: flex-end;
}

@media (max-width: 768px) {
  .mobile-cards-list {
    display: flex;
  }
  .desktop-only {
    display: none !important;
  }
  .table-card {
    padding: 1rem;
    height: auto;
    min-height: auto;
    max-height: none;
  }
  .card-header {
    flex-direction: row;
    gap: 0.75rem;
    margin-bottom: 1rem;
    align-items: flex-start;
  }
  .card-title {
    font-size: 1rem;
  }
  .card-footer {
    padding: 0.875rem;
  }
}
@media (max-width: 480px) {
  .mobile-card {
    padding: 0.75rem;
  }
  .mobile-card-name {
    font-size: 0.85rem;
    max-width: 120px;
  }
  .mobile-card-value {
    font-size: 0.875rem;
  }
}
</style>

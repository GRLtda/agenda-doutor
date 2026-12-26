<script setup>
// Resumo do estoque: o que precisa de atenção, quanto tempo dura o que mais sai e as últimas saídas. Documentação: docs/estoque.md
import { computed, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import SituationOverview from '@/components/global/SituationOverview.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import StockAttention from '@/components/estoque/StockAttention.vue'
import StockCoverage from '@/components/estoque/StockCoverage.vue'
import StockForms from '@/components/estoque/StockForms.vue'
import StockMoveRow from '@/components/estoque/StockMoveRow.vue'
import StockNote from '@/components/estoque/StockNote.vue'
import StockPage from '@/components/estoque/StockPage.vue'
import { usePermissions } from '@/composables/usePermissions'
import { useStockCatalog } from '@/composables/useStockCatalog'
import { useStockRecent } from '@/composables/useStockRecent'
import { shortDate } from '@/utils/clinicRecords'
import { attention, isEntry } from '@/utils/stock'

const { can } = usePermissions()
const { products, lots, isLoading, failed, load } = useStockCatalog()
const recent = useStockRecent()
const { moves, days: paceDays, failed: recentFailed } = recent
async function refresh() { return (await Promise.all([load(), recent.load()])).every(Boolean) }

const days = ref(30)
const situation = ref('')
const groups = computed(() => attention({ products: products.value, lots: lots.value }, days.value))
const counts = computed(() => (isLoading.value ? null : Object.fromEntries(groups.value.map(({ key, items }) => [key, items.length]))))
const lastOut = computed(() => (moves.value || []).filter(move => !isEntry(move)).slice(0, 5))
const forms = ref(null)
</script>

<template>
  <StockPage class="stock-summary" title="Estoque" subtitle="O que precisa de atenção e quanto ainda dura." :refresh="refresh">
    <template v-if="can('estoque.edit') && products.length" #actions>
      <AppButton size="sm" variant="primary" @click="forms.entry()"><AnimatedIcon name="add" :size="16" />Entrada</AppButton>
    </template>

    <StockNote v-if="failed" framed title="Não carregou" :text="failed" role="alert"><AppButton size="sm" variant="outline" @click="refresh">Tentar de novo</AppButton></StockNote>
    <StockNote v-else-if="!isLoading && !products.length" framed title="Nenhum produto ainda" :text="can('estoque.edit') ? 'Cadastre o que a clínica usa e registre as entradas. Aqui aparece o que está acabando e o que vai vencer.' : 'Quando a clínica cadastrar os produtos, o resumo aparece aqui.'">
      <AppButton v-if="can('estoque.edit')" size="sm" variant="primary" :to="{ name: 'estoque-produtos', query: { create: '1' } }">Cadastrar produto</AppButton>
    </StockNote>
    <template v-else>
      <SituationOverview v-model="situation" :items="groups" :counts="counts" :nouns="['para resolver', 'para resolver']" label="O que precisa de atenção" />
      <div class="columns">
        <StockAttention v-model:days="days" :groups="groups" :only="situation" :loading="isLoading" />
        <div class="side">
          <StockCoverage :products="products" :moves="moves" :days="paceDays" :loading="isLoading || (!moves && !recentFailed)" :failed="recentFailed" @retry="recent.load" />
          <PatientPanel title="Últimas saídas" flush>
            <template #actions><AppButton size="sm" variant="outline" :to="{ name: 'estoque-movimentacoes' }">Ver todas</AppButton></template>
            <div v-if="!moves && !recentFailed" aria-hidden="true"><div v-for="n in 3" :key="n" class="waiting"><AppSkeleton :width="n % 2 ? '56%' : '42%'" height="14px" /><AppSkeleton width="32px" height="14px" /></div></div>
            <StockNote v-else-if="!lastOut.length" :title="recentFailed ? 'Não carregou' : 'Nenhuma saída no último mês'" />
            <StockMoveRow v-for="move in lastOut" :key="move._id" short :move="move" :when="shortDate(move.createdAt)" />
          </PatientPanel>
        </div>
      </div>
    </template>
    <StockForms ref="forms" :products="products" @changed="refresh" />
  </StockPage>
</template>

<style scoped>
.columns { display: grid; flex: 1; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: var(--ds-space-4); align-items: start; }
.side { display: grid; gap: var(--ds-space-4); min-width: 0; }
/* A lista comprida rola por dentro; as partes ao lado acompanham a página. */
.columns > :first-child { position: sticky; top: 0; max-height: calc(100dvh - 130px); }
.side .move + .move, .waiting + .waiting { border-top: 1px solid var(--ds-border); }
.waiting { display: flex; align-items: center; justify-content: space-between; min-height: 60px; padding: 0 var(--ds-space-4); }
@container (max-width: 760px) {
  .columns { grid-template-columns: minmax(0, 1fr); }
  .columns > :first-child { position: static; max-height: none; }
}
</style>

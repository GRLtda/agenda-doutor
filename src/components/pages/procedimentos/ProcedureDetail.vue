<script setup>
// Procedimento aberto: preço, para onde ele vai (custo, comissão e o que sobra), produtos usados e descrição.
import { computed } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import ProcedureSplit from './ProcedureSplit.vue'
import { formatCatalogPrice, priceUnit, procedureMoney } from '@/utils/procedureCatalog'

const props = defineProps({
  procedure: { type: Object, required: true },
  kit: { type: Object, default: null },
  kitState: { type: String, default: 'ready' }, // waiting, ready ou failed
  showKit: Boolean, // kits são do Estoque
  showMoney: Boolean, // custo e lucro pedem `financeiro.valores`; o preço aparece para todos
  canEdit: Boolean,
  canDelete: Boolean,
})
defineEmits(['edit', 'edit-price', 'delete', 'kits', 'retry-kits'])

const price = computed(() => formatCatalogPrice(procedureMoney(props.procedure).price / 100))
const MEASURES = { UNIDADE: ['unidade', 'unidades'], ML: ['mL', 'mL'], SERINGA: ['seringa', 'seringas'] }
const amountOf = ({ quantidadePadrao, quantidade, unidadeMedida }) => {
  const amount = Number(quantidadePadrao || quantidade) || 0
  return `${amount.toLocaleString('pt-BR')} ${(MEASURES[unidadeMedida] || ['', ''])[amount > 1 ? 1 : 0]}`.trim()
}
</script>

<template>
  <PatientPanel class="procedure-detail" :title="procedure.name" flush>
    <template v-if="canEdit || canDelete" #actions>
      <span class="tools">
        <AppButton v-if="canEdit" size="sm" variant="outline" @click="$emit('edit')"><AnimatedIcon name="edit" :size="16" />Editar</AppButton>
        <AppDropdownActions v-if="canDelete" menu-width="180px">
          <template #icon><AnimatedIcon name="more" :size="20" /></template>
          <template #default="{ close }">
            <button type="button" class="dropdown-item delete" @click="close(); $emit('delete')"><AnimatedIcon name="trash" :size="16" />Excluir</button>
          </template>
        </AppDropdownActions>
      </span>
    </template>

    <div class="reader ds-enter" tabindex="0" role="region" :aria-label="procedure.name">
      <p class="price"><strong>{{ price }}</strong>{{ priceUnit(procedure) }}<span v-if="procedure.category">{{ procedure.category }}</span></p>

      <ProcedureSplit v-if="showMoney" class="split" :procedure="procedure"><AppButton v-if="canEdit" size="sm" variant="outline" @click="$emit('edit-price')">Informar custo</AppButton></ProcedureSplit>

      <section v-if="showKit">
        <header>
          <h3>Produtos usados</h3>
          <AppButton v-if="kitState === 'ready'" size="sm" variant="outline" @click="$emit('kits')">{{ kit ? 'Ver kits' : 'Vincular kit' }}</AppButton>
          <AppButton v-else-if="kitState === 'failed'" size="sm" variant="outline" @click="$emit('retry-kits')">Tentar de novo</AppButton>
        </header>
        <p v-if="kitState === 'failed'" class="quiet" role="alert">Os produtos não carregaram.</p>
        <ul v-else-if="kitState === 'waiting'" aria-hidden="true"><li v-for="n in 2" :key="n"><AppSkeleton width="42%" height="14px" /><AppSkeleton width="18%" height="14px" /></li></ul>
        <template v-else-if="kit">
          <p class="quiet">{{ kit.nome }}</p>
          <ul><li v-for="(item, index) in kit.itens" :key="index"><span>{{ item.nomeProduto }}</span><b>{{ amountOf(item) }}</b></li></ul>
        </template>
        <p v-else class="quiet">Com um kit, o estoque já sabe quais produtos descontar.</p>
      </section>

      <section v-if="procedure.description">
        <header><h3>Descrição</h3></header>
        <p class="text">{{ procedure.description }}</p>
      </section>
    </div>
  </PatientPanel>
</template>

<style scoped>
ul, dl, dd, p { margin: 0; padding: 0; list-style: none; }
.tools { display: flex; flex: none; align-items: center; gap: var(--ds-space-1); }
.tools :deep(.actions-wrapper) { display: flex; }
.tools :deep(.btn-icon) { width: var(--ds-control-height-sm); height: var(--ds-control-height-sm); padding: 0; }
/* Nome de duas linhas cabe na altura do título: os dois cartões começam juntos. */
.procedure-detail :deep(h2) { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-height: 1.2; }
.reader { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; font-size: var(--ds-font-base); }
.reader:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.price { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px var(--ds-space-2); padding: var(--ds-space-5, 20px) var(--ds-space-4) var(--ds-space-4); color: var(--ds-text-muted); }
.price strong { font-size: 2.25rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1.1; font-variant-numeric: tabular-nums; color: var(--ds-text); }
.price span { margin-left: auto; font-size: var(--ds-font-sm); }

.reader > section:not(.split) { padding: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
.split { padding: 0 var(--ds-space-4) var(--ds-space-4); }

section > header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); }
section > header { min-height: 32px; }
h3 { font-size: var(--ds-font-base); font-weight: 600; }
.quiet { line-height: 1.5; color: var(--ds-text-muted); }
.text { overflow-wrap: anywhere; white-space: pre-line; line-height: 1.5; }
ul { margin-top: var(--ds-space-1); }
li { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-4); min-height: 44px; }
li + li { border-top: 1px solid var(--ds-border); }
li span { min-width: 0; overflow-wrap: anywhere; }
li b { flex: none; font-weight: 500; font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
@media (max-width: 768px) { .tools :deep(.btn-icon) { width: var(--ds-control-height-md); height: var(--ds-control-height-md); } }
@container (max-width: 620px) {
  .reader { flex: none; overflow: visible; }
}
</style>

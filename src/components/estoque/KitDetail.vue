<script setup>
// Kit aberto: quantas vezes dá para usar com o que tem em casa, o que vai dentro e em qual procedimento ele é usado.
import { computed } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { amountLabel } from '@/utils/stock'

const props = defineProps({ kit: { type: Object, required: true }, canEdit: Boolean })
defineEmits(['edit', 'deactivate'])

const nameOf = item => item.product?.nome || item.nomeProduto || 'Produto excluído'
const unitOf = item => item.unidadeMedida || item.product?.unidadeMedida
const status = computed(() => {
  const { first, times, isOff, items } = props.kit
  if (isOff) return 'Kit inativo. Não aparece em novos atendimentos.'
  if (!first) return 'Este kit ainda não tem produtos.'
  const missing = items.filter(item => !item.times)
  if (missing.length) return missing.length === 1 ? `Falta ${nameOf(missing[0])}.` : `Faltam ${missing.length} produtos.`
  return `${nameOf(first)} ${times === 1 ? 'só dá para mais um' : 'acaba primeiro'}.`
})
</script>

<template>
  <PatientPanel class="kit-detail" :title="kit.nome" flush>
    <template v-if="canEdit" #actions>
      <span class="tools">
        <AppButton size="sm" variant="outline" @click="$emit('edit')">Editar</AppButton>
        <AppDropdownActions v-if="!kit.isOff" boxed menu-width="170px">
          <template #icon><AnimatedIcon name="more" :size="18" /></template>
          <template #default="{ close }"><button type="button" class="dropdown-item delete" @click="close(); $emit('deactivate')"><AnimatedIcon name="trash" :size="16" />Desativar</button></template>
        </AppDropdownActions>
      </span>
    </template>

    <div class="reader ds-enter" tabindex="0" role="region" :aria-label="kit.nome">
      <div class="capacity">
        <p v-if="!kit.isOff" class="total"><span>Dá para</span><strong>{{ kit.times }}</strong>{{ kit.times === 1 ? 'uso' : 'usos' }}</p>
        <p class="quiet">{{ status }}</p>
      </div>
      <p v-if="kit.descricao" class="text">{{ kit.descricao }}</p>

      <section>
        <h3>O que vai dentro</h3>
        <ul>
          <li v-for="(item, index) in kit.items" :key="index" :class="{ 'is-missing': !item.times && !kit.isOff }">
            <span class="what"><router-link v-if="item.product" :to="{ name: 'estoque-produto-detalhe', params: { id: item.product._id } }">{{ nameOf(item) }}</router-link><b v-else>{{ nameOf(item) }}</b><small>{{ item.product ? (item.balance ? `Tem ${amountLabel(item.balance, unitOf(item))}` : 'Acabou') : 'Não está mais no estoque' }}</small></span>
            <span class="use"><b>{{ amountLabel(item.quantidadePadrao, unitOf(item)) }}</b><small>por uso</small></span>
          </li>
        </ul>
      </section>
      <section>
        <h3>Usado em</h3>
        <p class="used">{{ kit.procedure || 'Procedimento não encontrado' }}</p>
        <p class="quiet">Ao adicionar o procedimento no atendimento, estes produtos saem do estoque.</p>
      </section>
    </div>
  </PatientPanel>
</template>

<style scoped>
ul, p { margin: 0; padding: 0; list-style: none; }
.tools { display: flex; flex: none; align-items: center; gap: var(--ds-space-2); }
.reader { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; font-size: var(--ds-font-base); }
.reader:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.capacity { display: grid; gap: var(--ds-space-2); padding: var(--ds-space-5, 20px) var(--ds-space-4) var(--ds-space-4); }
.total { display: flex; align-items: baseline; gap: var(--ds-space-2); color: var(--ds-text-muted); }
.total strong { font-size: 2.25rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1.1; font-variant-numeric: tabular-nums; color: var(--ds-text); }
.quiet { line-height: 1.5; color: var(--ds-text-muted); }
.text { padding: 0 var(--ds-space-4) var(--ds-space-4); overflow-wrap: anywhere; white-space: pre-line; line-height: 1.5; }
section { padding: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
h3 { margin-bottom: var(--ds-space-1); font-size: var(--ds-font-base); font-weight: 600; }
li { position: relative; display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); min-height: 54px; }
li + li { border-top: 1px solid var(--ds-border); }
li > span { display: grid; min-width: 0; }
.what a { overflow-wrap: anywhere; font-weight: 500; text-decoration: none; color: var(--ds-text); }
.what a::after { position: absolute; inset: 0; content: ''; } /* a linha toda abre o produto */
.what a:hover { text-decoration: underline; }
.what a:focus-visible { outline: none; }
.what a:focus-visible::after { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
b { font-weight: 500; }
small { font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.is-missing .what small { font-weight: 500; color: var(--ds-red-600); }
.use { flex: none; justify-items: end; font-variant-numeric: tabular-nums; }
.used { margin-bottom: var(--ds-space-1); font-weight: 500; }
@container (max-width: 620px) { .reader { flex: none; overflow: visible; } }
</style>

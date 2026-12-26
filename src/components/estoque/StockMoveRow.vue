<script setup>
// Uma entrada ou saída: quanto, de quê, por quê e quem fez. "hideProduct" é para a lista de um produto só; "short", para o espaço estreito do Resumo.
import { computed } from 'vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import { usePermissions } from '@/composables/usePermissions'
import { formatAmount, isEntry, measureOf, moveReason, productIdOf } from '@/utils/stock'

const props = defineProps({ move: { type: Object, required: true }, hideProduct: Boolean, short: Boolean, when: { type: String, required: true } })
const { can } = usePermissions()
const entry = computed(() => isEntry(props.move))
const productName = computed(() => props.move.produto?.nome || props.move.snapshotLote?.nomeProduto || 'Produto excluído')
const lot = computed(() => props.move.lote?.numeroLote || props.move.snapshotLote?.numeroLote)
const patientId = computed(() => (can('pacientes.view') && (props.move.paciente?._id || props.move.pacienteId)) || '')
// Sem o cadastro de quem fez, foi o próprio sistema.
const person = computed(() => (props.move.usuario ? { ...props.move.usuario, photoUrl: props.move.fotoUrl || undefined } : null))
</script>

<template>
  <div class="move" :class="{ short, 'no-product': hideProduct }">
    <div class="what">
      <router-link v-if="!hideProduct && move.produto" class="name" :to="{ name: 'estoque-produto-detalhe', params: { id: productIdOf(move) } }">{{ productName }}</router-link>
      <strong v-else-if="!hideProduct" class="name">{{ productName }}</strong>
      <p>
        {{ moveReason(move) }}<template v-if="move.paciente">: <router-link v-if="patientId" :to="{ name: 'detalhes-paciente', params: { id: patientId } }">{{ move.paciente.name }}</router-link><template v-else>{{ move.paciente.name }}</template></template><template v-if="lot && !short"> · <span class="lot">Lote {{ lot }}</span></template>
      </p>
      <p v-if="move.observacao && !short" class="note">{{ move.observacao }}</p>
    </div>
    <div class="who"><TeamAvatar v-if="person && !short" :person="person" :size="24" /><span>{{ person?.name || 'Sistema' }}</span><time :datetime="move.createdAt">{{ when }}</time></div>
    <div class="amount" :class="entry ? 'is-in' : 'is-out'">
      <strong>{{ entry ? '+' : '−' }}{{ formatAmount(move.quantidade) }}</strong>
      <small>{{ measureOf(move.produto?.unidadeMedida, move.quantidade) }}</small>
    </div>
  </div>
</template>

<style scoped>
.move { display: grid; grid-template-columns: minmax(0, 1fr) minmax(150px, 230px) 76px; align-items: center; gap: 2px var(--ds-space-4); min-height: 60px; padding: 9px var(--ds-space-4); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
p { margin: 0; overflow-wrap: anywhere; }
.lot { white-space: nowrap; }
.name { font-size: var(--ds-font-base); font-weight: 500; overflow-wrap: anywhere; color: var(--ds-text); }
a { text-decoration: none; color: var(--ds-text-secondary); }
a:hover { text-decoration: underline; }
a:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; border-radius: 2px; }
.who { display: flex; align-items: center; gap: var(--ds-space-2); min-width: 0; }
.who span:last-of-type { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
time { flex: none; font-variant-numeric: tabular-nums; }
.amount { display: grid; justify-items: end; font-variant-numeric: tabular-nums; }
.amount strong { font-size: var(--ds-font-md); font-weight: 600; line-height: 1.2; }
.amount small { font-size: var(--ds-font-xs); }
.is-in strong { color: var(--ds-emerald-600); }
.is-out strong { color: var(--ds-red-600); }
/* Estreito: quem fez desce para a linha de baixo, junto do horário. */
.short { grid-template-columns: minmax(0, 1fr) 76px; }
.short .who { grid-row: 2; }
.short .who span:last-of-type { flex: 0 1 auto; }
.short .amount { grid-area: 1 / 2 / 3; }
.no-product { grid-template-columns: minmax(0, 1fr) 76px; }
.no-product .who { grid-row: 2; }
.no-product .amount { grid-area: 1 / 2 / 3; }
.no-product .who span:last-of-type { flex: 0 1 auto; }
@container (max-width: 620px) {
  .move { grid-template-columns: minmax(0, 1fr) 76px; }
  .who { grid-row: 2; }
  .who span:last-of-type { flex: 0 1 auto; }
  .amount { grid-area: 1 / 2 / 3; }
}
</style>

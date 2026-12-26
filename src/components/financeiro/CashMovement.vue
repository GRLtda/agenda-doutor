<script setup>
// Movimento do caixa aberto ao lado da lista, com a conta de onde ele veio.
import { computed } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AccountSettlements from '@/components/financeiro/AccountSettlements.vue'
import MoneyValue from '@/components/financeiro/MoneyValue.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { useAccount } from '@/composables/useAccount'
import { accountState, COLORS, dayOf, isOwed, shortDay } from '@/utils/accounts'
import { flowOf, sideOf } from '@/utils/cashMovements'
import { formatCents } from '@/utils/cents'
import { METHOD_LABELS } from '@/utils/financeOverview'
import { isoDay, monthPeriod } from '@/utils/financePeriod'

const props = defineProps({ movement: { type: Object, required: true } })
const emit = defineEmits(['changed'])
const accountId = computed(() => props.movement.accountId?._id || '')
const { account, settlements, state, load } = useAccount(accountId)

const flow = computed(() => flowOf(props.movement))
const isPayable = computed(() => sideOf(props.movement) === 'PAYABLE')
const label = computed(() => (props.movement.type !== 'REVERSAL' ? (flow.value === 'in' ? 'Entrou' : 'Saiu') : !flow.value ? 'Estorno' : isPayable.value ? 'Estorno de um pagamento' : 'Estorno de um recebimento'))
const facts = computed(() => [
  ['Dia', shortDay(props.movement.settledAt)],
  ['Forma', METHOD_LABELS[props.movement.method] || METHOD_LABELS.OUTRO],
  [isPayable.value ? 'Para' : 'De', props.movement.accountId?.party?.name],
  ['Categoria', account.value?.categoryId?.name],
].filter(([, value]) => value))
const situation = computed(() => account.value && accountState(account.value))
const link = computed(() => {
  const [start, end] = monthPeriod(dayOf(account.value.dueDate) || new Date())
  return { name: isPayable.value ? 'financeiro-a-pagar' : 'financeiro-a-receber', query: { dueStart: isoDay(start), dueEnd: isoDay(end), conta: account.value._id } }
})
const accountText = computed(() => (isOwed(account.value) ? `Falta ${isPayable.value ? 'pagar' : 'receber'} ${formatCents(account.value.remainingAmountCents)} de ${formatCents(account.value.amountCents)}` : `Conta de ${formatCents(account.value.amountCents)}`))
async function onChanged() { await load(); emit('changed') }
</script>

<template>
  <PatientPanel :title="movement.accountId?.title || 'Movimento'" flush>
    <div class="reader ds-enter" tabindex="0" role="region" :aria-label="movement.accountId?.title || 'Movimento'">
      <div class="hero">
        <span>{{ label }}</span>
        <strong :class="flow ? `is-${flow}` : 'is-unknown'"><MoneyValue :cents="movement.amountCents" /></strong>
        <p v-if="movement.notes">{{ movement.notes }}</p>
      </div>
      <dl class="facts"><div v-for="[title, value] in facts" :key="title"><dt>{{ title }}</dt><dd>{{ value }}</dd></div></dl>
      <router-link v-if="account" class="account" :to="link">
        <i :style="{ background: COLORS[situation.key] }" /><span><strong>{{ situation.text }}</strong><small>{{ accountText }}</small></span>Ver conta<AnimatedIcon name="next" :size="16" />
      </router-link>
      <p v-else-if="!accountId || state === 'failed'" class="account is-gone">A conta deste movimento não está mais disponível.</p>
      <AccountSettlements v-if="account || (accountId && state === 'waiting')" class="history" :settlements="settlements" :is-payable="isPayable" :state="state" @changed="onChanged" @retry="load" />
    </div>
  </PatientPanel>
</template>

<style scoped>
.reader { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.reader:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.hero { display: grid; gap: 4px; padding: var(--ds-space-4); }
.hero > span { font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
.hero > strong { font-size: 2.25rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1.1; }
.is-in { color: var(--ds-emerald-600); }
.is-out { color: var(--ds-red-600); }
.is-unknown { color: var(--ds-text-muted); }
p { margin: 0; overflow-wrap: anywhere; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-secondary); }
.facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); gap: var(--ds-space-3); margin: 0; padding: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
dt { margin-bottom: 4px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
dd { margin: 0; overflow-wrap: anywhere; font-size: var(--ds-font-base); font-weight: 500; font-variant-numeric: tabular-nums; }
.account { display: flex; align-items: center; gap: var(--ds-space-2); min-height: 60px; padding: 10px var(--ds-space-4); border-top: 1px solid var(--ds-border); font-size: var(--ds-font-base); font-weight: 500; text-decoration: none; color: var(--azul-principal); transition: background-color var(--ds-duration-base) ease; }
a.account:hover { background: var(--ds-surface-subtle); }
a.account:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.account.is-gone { font-weight: 400; color: var(--ds-text-muted); }
.account i { flex: none; width: 8px; height: 8px; border-radius: 50%; }
.account span { flex: 1; min-width: 0; color: var(--ds-text); }
.account span strong { display: block; font-weight: 500; }
.account small { font-size: var(--ds-font-sm); font-weight: 400; font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.history { border-top: 1px solid var(--ds-border); }
@container (max-width: 620px) {
  .reader { flex: none; overflow: visible; }
  .facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>

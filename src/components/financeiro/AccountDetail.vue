<script setup>
// Conta aberta ao lado da lista: quanto falta, os dados e o que já foi recebido ou pago. Regras: docs/financeiro-contas.md
import { computed, toRef } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AccountSettlements from '@/components/financeiro/AccountSettlements.vue'
import MoneyValue from '@/components/financeiro/MoneyValue.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { useAccount } from '@/composables/useAccount'
import { usePermissions } from '@/composables/usePermissions'
import { accountState, COLORS, isOwed, shortDay } from '@/utils/accounts'
import { formatCents } from '@/utils/cents'
import { METHOD_LABELS } from '@/utils/financeOverview'

const props = defineProps({
  id: { type: String, required: true },
  preview: { type: Object, default: null }, // a linha da lista, enquanto a conta inteira não chega
  busy: Boolean, // uma operação está em andamento
})
const emit = defineEmits(['settle', 'edit', 'cancel', 'reopen', 'delete', 'changed'])
// Ações aparecem só com a permissão do cargo (docs/permissoes.md).
const { can } = usePermissions()
const { account: loaded, settlements, state, load } = useAccount(toRef(props, 'id'))
defineExpose({ load })

const account = computed(() => loaded.value || props.preview)
const isPayable = computed(() => account.value.type === 'PAYABLE')
const situation = computed(() => accountState(account.value))
const owed = computed(() => isOwed(account.value))
const paid = computed(() => account.value.paidAmountCents || 0)
const canSettle = computed(() => can('financeiro.baixar') && owed.value)
// Cancelada: só reabre ou exclui. Com baixa, o cancelamento pede estorno antes (a API também barra).
const canEdit = computed(() => can('financeiro.edit') && account.value.status !== 'CANCELED')
const canReopen = computed(() => can('financeiro.edit') && account.value.status === 'CANCELED')

const name = computed(() => account.value.party?.name || '')
const role = computed(() => ({ PATIENT: 'Paciente', PROFESSIONAL: 'Profissional' })[account.value.party?.type] || (isPayable.value ? 'Fornecedor' : 'De quem'))
const label = computed(() => {
  if (owed.value) return isPayable.value ? 'Falta pagar' : 'Falta receber'
  if (situation.value.key === 'canceled') return 'Valor da conta'
  return isPayable.value ? 'Pago' : 'Recebido'
})
const patientId = computed(() => { const patient = account.value.party?.patientId; return patient?._id || patient })
const facts = computed(() => {
  const { dueDate, competenceDate, categoryId, expectedPaymentMethod, installments, recurrence, party } = account.value
  return [
    ['Vencimento', shortDay(dueDate)],
    ['Competência', competenceDate && shortDay(competenceDate) !== shortDay(dueDate) && shortDay(competenceDate)],
    ['Categoria', categoryId?.name],
    ['Forma prevista', METHOD_LABELS[expectedPaymentMethod]],
    ['Parcela', installments?.total && `${installments.current} de ${installments.total}`],
    ['Repete', recurrence?.active && 'Todo mês'],
    ['Documento', party?.document],
    ['Telefone', party?.phone || party?.patientId?.phone],
  ].filter(([, value]) => value)
})
</script>

<template>
  <PatientPanel v-if="!account" title="Conta" flush>
    <div v-if="state === 'failed'" class="note" role="alert">
      <strong>Esta conta não carregou</strong>
      <p>Confira sua conexão. Ela também pode ter sido excluída.</p>
      <AppButton size="sm" variant="outline" @click="load">Tentar de novo</AppButton>
    </div>
    <div v-else class="hero" aria-hidden="true"><AppSkeleton width="180px" height="40px" /></div>
  </PatientPanel>
  <PatientPanel v-else :title="account.title || 'Conta'" flush>
    <template #actions>
      <AppDropdownActions v-if="can('financeiro.edit') || can('financeiro.delete')" menu-width="200px" :disabled="busy">
        <template #icon><span class="more"><AnimatedIcon name="more" :size="20" /></span></template>
        <template #default="{ close }">
          <button v-if="canEdit" type="button" class="dropdown-item" @click="close(); emit('edit', account)"><AnimatedIcon name="edit" :size="16" />Editar</button>
          <button v-if="canEdit && !paid" type="button" class="dropdown-item" @click="close(); emit('cancel', account)"><AnimatedIcon name="cancel" :size="16" />Cancelar conta</button>
          <button v-if="canReopen" type="button" class="dropdown-item" @click="close(); emit('reopen', account)"><AnimatedIcon name="undo" :size="16" />Reabrir</button>
          <button v-if="can('financeiro.delete')" type="button" class="dropdown-item delete" :disabled="busy" @click="close(); emit('delete', account)"><AnimatedIcon name="trash" :size="16" />Excluir</button>
        </template>
      </AppDropdownActions>
    </template>

    <div class="reader ds-enter" tabindex="0" role="region" :aria-label="account.title || 'Conta'">
      <div class="hero">
        <div>
          <span>{{ label }}</span>
          <strong><MoneyValue :cents="owed ? account.remainingAmountCents : account.amountCents" /></strong>
          <small :class="`is-${situation.key}`"><i :style="{ background: COLORS[situation.key] }" />{{ situation.text }}</small>
        </div>
        <AppButton v-if="canSettle" class="settle" size="sm" variant="secondary" :disabled="busy" @click="emit('settle', account)"><AnimatedIcon name="tick" :size="16" />{{ isPayable ? 'Registrar pagamento' : 'Registrar recebimento' }}</AppButton>
        <div v-if="owed && paid" class="progress">
          <div aria-hidden="true"><i :style="{ width: `${Math.min(100, (paid / account.amountCents) * 100)}%` }" /></div>
          <span>{{ formatCents(paid) }} de {{ formatCents(account.amountCents) }} já {{ isPayable ? 'pagos' : 'recebidos' }}</span>
        </div>
      </div>

      <component :is="patientId && can('pacientes.view') ? 'router-link' : 'div'" v-if="name" class="person" :to="patientId && can('pacientes.view') ? { name: 'detalhes-paciente', params: { id: patientId } } : undefined">
        <span>{{ role }}</span><strong>{{ name }}</strong><AnimatedIcon v-if="patientId && can('pacientes.view')" name="next" :size="16" />
      </component>
      <dl class="facts"><div v-for="[title, value] in facts" :key="title"><dt>{{ title }}</dt><dd>{{ value }}</dd></div></dl>
      <div v-if="account.notes" class="notes"><h3>Observações</h3><p>{{ account.notes }}</p></div>
      <AccountSettlements class="history" :settlements="settlements" :is-payable="isPayable" :state="state" @changed="emit('changed', account)" @retry="load" />
    </div>
  </PatientPanel>
</template>

<style scoped>
.more { display: grid; }
.reader { flex: 1 1 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.reader:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.hero { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--ds-space-3) var(--ds-space-4); padding: var(--ds-space-4); }
.hero > div:first-child { display: grid; gap: 4px; }
.hero > div > span { font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
.hero > div > strong { font-size: 2.25rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1.1; }
.hero small { display: flex; align-items: center; gap: 6px; font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
.hero small.is-late { font-weight: 500; color: var(--ds-red-600); }
.hero small.is-today { font-weight: 500; color: var(--ds-amber-700); }
.hero small i { width: 8px; height: 8px; border-radius: 50%; }
.progress { display: grid; flex: 1 0 100%; gap: 6px; }
.progress > div { overflow: hidden; height: 8px; border-radius: 99px; background: var(--ds-surface-muted); }
.progress i { display: block; height: 100%; border-radius: 99px; background: var(--ds-emerald-500); }
.person { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 48px; padding: var(--ds-space-2) var(--ds-space-4); border-top: 1px solid var(--ds-border); font-size: var(--ds-font-base); text-decoration: none; color: var(--ds-text); transition: background-color var(--ds-duration-base) ease; }
a.person:hover { background: var(--ds-surface-subtle); }
a.person:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.person span { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.person strong { flex: 1; min-width: 0; overflow-wrap: anywhere; font-weight: 500; text-align: right; }
.person .animated-icon { color: var(--ds-text-subtle); }
.facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); gap: var(--ds-space-3); margin: 0; padding: var(--ds-space-4); border-top: 1px solid var(--ds-border); }
dt { margin-bottom: 4px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
dd { margin: 0; overflow-wrap: anywhere; font-size: var(--ds-font-base); font-weight: 500; font-variant-numeric: tabular-nums; }
.notes, .history { border-top: 1px solid var(--ds-border); }
.notes { padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-4); }
h3 { margin-bottom: 4px; font-size: var(--ds-font-sm); font-weight: 500; color: var(--ds-text-muted); }
p { margin: 0; overflow-wrap: anywhere; white-space: pre-line; font-size: var(--ds-font-base); line-height: 1.5; }
.note { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); min-height: 260px; padding: var(--ds-space-4); text-align: center; }
.note p { max-width: 340px; color: var(--ds-text-muted); }
@media (max-width: 768px) { .more { padding: 2px; } } /* 40px com o respiro do botão: alvo do dedo */
@container (max-width: 620px) {
  .reader { flex: none; overflow: visible; }
  .settle { flex: 1 0 100%; }
  .facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>

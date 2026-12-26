<script setup>
// O que já foi recebido ou pago numa conta: forma, dia, comprovante e estorno. Usado na conta aberta e no caixa.
import { computed, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import ReceiptPicker from '@/components/financeiro/ReceiptPicker.vue'
import { usePermissions } from '@/composables/usePermissions'
import { useToast } from '@/lib/toast'
import { useFinanceiroStore } from '@/stores/financeiro'
import { shortDay } from '@/utils/accounts'
import { formatCents } from '@/utils/cents'
import { METHOD_LABELS } from '@/utils/financeOverview'

const props = defineProps({
  settlements: { type: Array, required: true },
  isPayable: Boolean,
  state: { type: String, default: 'ready' }, // waiting | ready | failed
})
const emit = defineEmits(['changed', 'retry'])
const { can } = usePermissions()
const store = useFinanceiroStore()
const toast = useToast()

const madeAt = ({ createdAt, settledAt }) => new Date(createdAt || settledAt || 0).getTime()
const rows = computed(() => [...props.settlements].sort((a, b) => madeAt(b) - madeAt(a)))
// Cada baixa só pode ser estornada uma vez.
const reversed = computed(() => new Set(props.settlements.map(({ reversalOf }) => reversalOf).filter(Boolean).map(String)))
const isReversal = ({ type }) => type === 'REVERSAL'
const isReversed = ({ _id }) => reversed.value.has(String(_id))
const receiptOf = ({ attachments }) => attachments?.[0]?.name || ''
const comesIn = row => isReversal(row) === props.isPayable
const signed = row => `${comesIn(row) ? '+' : '−'} ${formatCents(row.amountCents)}`
const methodOf = ({ method }) => METHOD_LABELS[method] || METHOD_LABELS.OUTRO

const sendingId = ref('')
async function attach(row, file) {
  sendingId.value = row._id
  const { success, error } = await store.enviarComprovante(row._id, file)
  sendingId.value = ''
  if (!success) return toast.error(error)
  toast.success('Comprovante anexado.')
  emit('changed')
}
async function openReceipt(row) {
  // A aba abre no clique: depois da resposta o navegador bloquearia.
  const tab = window.open('', '_blank')
  if (tab) tab.opener = null
  const { success, data, error } = await store.abrirComprovante(row._id)
  if (success && tab) { tab.location.href = data.signedUrl; return }
  tab?.close()
  toast.error(error || 'O navegador bloqueou a nova aba. Libere pop-ups para ver o comprovante.')
}

const leaving = ref(null) // baixa que se pediu para estornar
const isAskOpen = ref(false)
function askReversal(row) { leaving.value = row; isAskOpen.value = true }
async function reverse() {
  if (store.loadingAcao) return
  const { success, error } = await store.estornarBaixa(leaving.value._id, { notes: 'Estorno registrado pelo resumo da conta.' })
  isAskOpen.value = false
  if (!success) return toast.error(error)
  toast.success('Estorno registrado.')
  emit('changed')
}
</script>

<template>
  <section class="settlements">
    <h3>{{ isPayable ? 'Pagamentos' : 'Recebimentos' }}</h3>
    <div v-if="state === 'waiting'" class="row" aria-hidden="true"><AppSkeleton width="32px" height="32px" border-radius="50%" /><div class="text"><AppSkeleton width="42%" height="14px" /></div><AppSkeleton width="72px" height="14px" /></div>
    <p v-else-if="state === 'failed'" class="quiet" role="alert">Não carregou. <button type="button" @click="emit('retry')">Tentar de novo</button></p>
    <p v-else-if="!rows.length" class="quiet">{{ isPayable ? 'Nenhum pagamento registrado ainda.' : 'Nenhum recebimento registrado ainda.' }}</p>
    <ul v-else>
      <li v-for="row in rows" :key="row._id" class="row">
        <i :class="isReversal(row) ? 'is-back' : comesIn(row) ? 'is-in' : 'is-out'"><AnimatedIcon :name="isReversal(row) ? 'undo' : 'back'" :size="16" /></i>
        <div class="text">
          <strong>{{ isReversal(row) ? 'Estorno' : methodOf(row) }}</strong>
          <small>{{ [shortDay(row.settledAt), isReversal(row) && methodOf(row), isReversed(row) && 'estornado'].filter(Boolean).join(' · ') }}</small>
          <p v-if="row.notes">{{ row.notes }}</p>
          <div v-if="!isReversal(row)" class="actions">
            <AppButton v-if="receiptOf(row)" class="receipt" size="sm" variant="outline" :title="receiptOf(row)" @click="openReceipt(row)"><AnimatedIcon name="file" :size="16" />Ver comprovante</AppButton>
            <ReceiptPicker v-if="can('financeiro.baixar')" :label="receiptOf(row) ? 'Trocar' : 'Anexar comprovante'" :loading="sendingId === row._id" @select="attach(row, $event)" />
            <AppButton v-if="can('financeiro.estornar') && !isReversed(row)" class="reverse" size="sm" variant="outline" :disabled="store.loadingAcao" @click="askReversal(row)"><AnimatedIcon name="undo" :size="16" />Estornar</AppButton>
          </div>
        </div>
        <b :class="{ 'is-in': comesIn(row), 'is-out': !comesIn(row), 'is-off': isReversed(row) }">{{ signed(row) }}</b>
      </li>
    </ul>
    <AppConfirmDialog v-model="isAskOpen" :title="`Estornar ${formatCents(leaving?.amountCents)}?`" description="O valor volta a ficar em aberto na conta e sai do saldo do caixa. O dinheiro não é devolvido pelo sistema." confirm-label="Estornar" cancel-label="Voltar" :loading="store.loadingAcao" @confirm="reverse" />
  </section>
</template>

<style scoped>
ul, p { margin: 0; padding: 0; list-style: none; }
h3 { padding: var(--ds-space-3) var(--ds-space-4) 0; font-size: var(--ds-font-sm); font-weight: 500; color: var(--ds-text-muted); }
.row { display: flex; align-items: flex-start; gap: var(--ds-space-3); padding: 12px var(--ds-space-4); font-size: var(--ds-font-base); }
li + li { border-top: 1px solid var(--ds-border); }
i { display: grid; flex: none; place-items: center; width: 32px; height: 32px; border-radius: 50%; }
i.is-in { background: var(--ds-emerald-50); color: var(--ds-emerald-600); }
i.is-in .animated-icon { transform: rotate(-45deg); }
i.is-out { background: var(--ds-red-50); color: var(--ds-red-600); }
i.is-out .animated-icon { transform: rotate(135deg); }
i.is-back { background: var(--ds-slate-100); color: var(--ds-slate-600); }
.text { flex: 1; min-width: 0; min-height: 32px; align-content: center; }
strong { display: block; font-weight: 500; }
small, .text p { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.text p { margin-top: 2px; overflow-wrap: anywhere; line-height: 1.45; }
b { flex: none; line-height: 32px; font-weight: 600; font-variant-numeric: tabular-nums; }
b.is-in { color: var(--ds-emerald-600); }
b.is-out { color: var(--ds-red-600); }
b.is-off { font-weight: 400; color: var(--ds-text-muted); }
.actions { display: flex; flex-wrap: wrap; gap: var(--ds-space-2); margin-top: var(--ds-space-2); }
.quiet { padding: 6px var(--ds-space-4) var(--ds-space-4); font-size: var(--ds-font-base); color: var(--ds-text-muted); }
.quiet button { min-height: 32px; padding: 0; border: 0; background: none; font: inherit; font-weight: 500; color: var(--azul-principal); cursor: pointer; }
.quiet button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
</style>

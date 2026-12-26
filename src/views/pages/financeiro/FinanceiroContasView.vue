<script setup>
// Contas a receber e a pagar: quanto há em cada situação, a lista por vencimento e a conta aberta ao lado. Regras: docs/financeiro-contas.md
import { computed, onMounted, ref, toRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useElementSize } from '@vueuse/core'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import FormInput from '@/components/global/FormInput.vue'
import SituationOverview from '@/components/global/SituationOverview.vue'
import AccountDetail from '@/components/financeiro/AccountDetail.vue'
import FinanceiroBaixaDrawer from '@/components/financeiro/FinanceiroBaixaDrawer.vue'
import FinanceiroContaDrawer from '@/components/financeiro/FinanceiroContaDrawer.vue'
import FinanceList from '@/components/financeiro/FinanceList.vue'
import FinancePeriod from '@/components/financeiro/FinancePeriod.vue'
import MoneyValue from '@/components/financeiro/MoneyValue.vue'
import PatientInitials from '@/components/pages/pacientes/PatientInitials.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import PatientSplit from '@/components/pages/pacientes/PatientSplit.vue'
import PatientSplitRow from '@/components/pages/pacientes/PatientSplitRow.vue'
import { useFinanceAccounts } from '@/composables/useFinanceAccounts'
import { useFinanceFilters } from '@/composables/useFinanceFilters'
import { useFinanceiroProfessionals } from '@/composables/useFinanceiroProfessionals'
import { usePermissions } from '@/composables/usePermissions'
import { useToast } from '@/lib/toast'
import { useFinanceiroStore } from '@/stores/financeiro'
import { accountState, COLORS, dueGroup, isOwed, shortDay, situationCents } from '@/utils/accounts'
import { formatCents } from '@/utils/cents'
import { inPeriod } from '@/utils/financePeriod'

const props = defineProps({ tipo: { type: String, required: true } }) // RECEIVABLE | PAYABLE
const { can } = usePermissions()
const toast = useToast()
const store = useFinanceiroStore()
const route = useRoute()
const { professionalOptions, showProfessionalFilter } = useFinanceiroProfessionals()

const isReceivable = computed(() => props.tipo === 'RECEIVABLE')
const words = computed(() => (isReceivable.value
  ? { title: 'Contas a receber', text: 'Veja quem ainda precisa pagar e o que já entrou.', all: 'Tudo a receber', paid: 'Recebido', search: 'Paciente ou título', total: 'previstos para receber' }
  : { title: 'Contas a pagar', text: 'Veja o que vence e o que já foi pago.', all: 'Tudo a pagar', paid: 'Pago', search: 'Fornecedor ou título', total: 'previstos para pagar' }))

// ---- Filtros e lista ----
const wantedId = String(route.query.conta || '') // link do caixa: já abre esta conta
const { period, professionalId, status, typed, search } = useFinanceFilters({ start: 'dueStart', end: 'dueEnd', names: ['financeiro-a-receber', 'financeiro-a-pagar'] })
const { records, totals, mode, error, isLoading, hasMore, load } = useFinanceAccounts({ type: toRef(props, 'tipo'), period, professionalId, status, search })

const situations = computed(() => [
  { key: 'OVERDUE', label: 'Vencidas', short: 'Vencidas', color: COLORS.late },
  { key: 'TODAY', label: 'Vence hoje', short: 'Hoje', color: COLORS.today },
  { key: 'NEXT', label: 'A vencer', short: 'A vencer', color: COLORS.next },
  { key: 'PAID', label: words.value.paid, short: words.value.paid, color: COLORS.paid },
])
const OTHER_SITUATIONS = [{ value: 'PARTIAL', label: 'Pagas em parte' }, { value: 'CANCELED', label: 'Canceladas' }]
const situation = computed({ get: () => (situations.value.some(({ key }) => key === status.value) ? status.value : ''), set: key => { status.value = key } })
const cents = computed(() => (totals.value && !Object.keys(totals.value).length ? {} : totals.value && situationCents(totals.value)))
const professionals = computed(() => (showProfessionalFilter.value ? professionalOptions.value : []))
const personName = computed(() => (professionalId.value ? professionals.value.find(({ value }) => value === professionalId.value)?.label || '' : ''))
const heading = computed(() => {
  if (status.value === 'OPEN') return 'Em aberto'
  return situations.value.find(({ key }) => key === status.value)?.label || OTHER_SITUATIONS.find(({ value }) => value === status.value)?.label || words.value.all
})
const isFiltered = computed(() => Boolean(status.value || professionalId.value || search.value))
function clear() { status.value = ''; professionalId.value = ''; typed.value = ''; search.value = '' }
const empty = computed(() => {
  if (search.value) return { title: 'Nada encontrado', text: `Nada com “${search.value}” neste período.` }
  if (isFiltered.value) return { title: 'Nenhuma conta por aqui', text: 'Nada nessa situação neste período.' }
  return { title: `Nenhuma conta ${inPeriod(period.value)}`, text: 'Mude o período ou lance uma conta nova.' }
})

/** No filtro do que já foi pago, a paga em parte conta pelo que entrou, não pelo atraso. */
const isPartlyPaid = account => status.value === 'PAID' && isOwed(account)
const toneOf = account => (isPartlyPaid(account) ? 'paid' : accountState(account).key)
const groups = computed(() => {
  const found = new Map()
  for (const account of records.value) {
    const name = isPartlyPaid(account) ? 'Pagas em parte' : dueGroup(account)
    if (!found.has(name)) found.set(name, [])
    found.get(name).push(account)
  }
  // No mesmo grupo, o que ainda falta vem antes do que já foi resolvido.
  return [...found].map(([name, items]) => [name, [...items].sort((a, b) => isOwed(b) - isOwed(a))])
})
const colorOf = account => COLORS[toneOf(account)]
const nameOf = account => account.party?.name || account.title || 'Sem nome'
/** Em cada linha, o valor que importa agora: o que falta ou, no filtro do que já foi pago, o que entrou. */
const amountOf = account => (status.value === 'PAID' ? account.paidAmountCents : isOwed(account) ? account.remainingAmountCents : account.amountCents)
function noteOf(account) {
  if (isPartlyPaid(account)) return `de ${formatCents(account.amountCents)}`
  if (isOwed(account) && account.paidAmountCents) return 'Paga em parte'
  const { key, text } = accountState(account)
  return ['paid', 'canceled'].includes(key) ? text : shortDay(account.dueDate)
}

// ---- Aberta ---- No espaço largo a primeira já vem aberta; no estreito, só no toque.
const root = ref(null)
const detail = ref(null)
const { width } = useElementSize(root)
const isNarrow = computed(() => width.value > 0 && width.value <= 620)
const selected = ref(wantedId ? { _id: wantedId } : null)
const current = computed(() => records.value.find(({ _id }) => _id === selected.value?._id) || selected.value || (isNarrow.value ? null : records.value[0]))
const preview = computed(() => (current.value?.amountCents === undefined ? null : current.value))
watch([() => props.tipo, period, professionalId, status, search], () => { // lista nova começa do alto
  selected.value = null
  const box = root.value?.querySelector('.finance-list > .card')
  if (box) box.scrollTop = 0
})
function refresh() { load('quiet'); detail.value?.load() }
/** Depois de mexer numa conta ela continua aberta, mesmo que tenha saído do filtro. */
function keep(account) { selected.value = account; refresh() }

// ---- Criar e editar ----
const form = ref(null) // { account, key }
const fieldErrors = ref({})
const formError = ref('')
onMounted(() => store.fetchCategorias({ active: 'true' }))
watch(() => props.tipo, () => { form.value = null; settling.value = null })
function openForm(account = null) {
  fieldErrors.value = {}
  formError.value = ''
  // A chave identifica o formulário aberto: um envio repetido não cria a segunda conta.
  form.value = { account, key: `conta-${Date.now()}-${Math.random().toString(36).slice(2, 12)}` }
}
async function save(payload) {
  const { account, key } = form.value
  fieldErrors.value = {}
  formError.value = ''
  const result = account ? await store.updateConta(account._id, payload) : await store.createConta(payload, key)
  if (!result.success) {
    if (result.fields) fieldErrors.value = result.fields
    else formError.value = result.error
    return
  }
  if (payload.recurrence?.enabled) toast.success('Despesa recorrente criada.')
  else if (payload.scope === 'FUTURE') toast.success('Esta conta e as próximas foram atualizadas.')
  else toast.success(account ? 'Conta atualizada.' : 'Conta criada.')
  form.value = null
  if (account) keep(account)
  else if (result.data?._id && !isNarrow.value) keep({ _id: result.data._id })
  else refresh()
}

// ---- Receber e pagar ----
const settling = ref(null)
const settleError = ref('')
function openSettle(account) { settleError.value = ''; settling.value = account }
async function settle(payload, receipt) {
  const account = settling.value
  settleError.value = ''
  const result = await store.registrarBaixa(account._id, payload)
  if (!result.success) { settleError.value = result.error; return }
  const label = isReceivable.value ? 'Recebimento registrado' : 'Pagamento registrado'
  // A baixa já valeu: se só o arquivo falhar, ela não é refeita.
  const sent = receipt ? await store.enviarComprovante(result.data.settlement._id, receipt) : { success: true }
  if (sent.success) toast.success(`${label}.`)
  else toast.error(`${label}, mas o comprovante não foi anexado. ${sent.error} Você pode anexar nos detalhes da conta.`)
  settling.value = null
  keep(account)
}

// ---- Cancelar, reabrir e excluir ----
const asking = ref(null) // { account, action }
const isAskOpen = ref(false)
const alsoNext = ref(false)
const ask = computed(() => (asking.value?.action === 'cancel'
  ? { title: 'Cancelar esta conta?', description: 'Ela sai dos totais e continua na lista, em Canceladas. Você pode reabrir depois.', confirm: 'Cancelar conta' }
  : { title: 'Excluir esta conta?', description: 'O que já foi baixado nela é estornado automaticamente, ajustando o saldo. Isso não devolve dinheiro ao paciente ou fornecedor e não pode ser desfeito.', confirm: 'Excluir conta' }))
function openAsk(account, action) {
  if (store.loadingAcao) return
  alsoNext.value = false
  asking.value = { account, action }
  isAskOpen.value = true
}
async function confirm() {
  if (!isAskOpen.value || store.loadingAcao) return
  const { account, action } = asking.value
  const all = action === 'delete' && alsoNext.value
  const { success, data, error: reason } = action === 'cancel'
    ? await store.updateConta(account._id, { status: 'CANCELED' })
    : await store.deleteConta(account._id, all ? 'FUTURE' : 'ONE')
  isAskOpen.value = false
  if (!success) { toast.error(reason); return }
  if (action === 'cancel') { toast.success('Conta cancelada.'); keep(account); return }
  const kept = data?.keptPaidCount || 0
  toast.success(all ? `Repetição encerrada e contas excluídas.${kept ? ` ${kept === 1 ? '1 conta já paga foi mantida' : `${kept} contas já pagas foram mantidas`}.` : ''}` : 'Conta excluída.')
  selected.value = null
  records.value = records.value.filter(({ _id }) => _id !== account._id)
  load('quiet')
}
async function reopen(account) {
  const { success, error: reason } = await store.updateConta(account._id, { status: 'OPEN' })
  if (!success) { toast.error(reason); return }
  toast.success('Conta reaberta.')
  keep(account)
}
</script>

<template>
  <div ref="root" class="finance-accounts" :class="{ 'has-open': selected }">
    <header class="page-header">
      <div class="title">
        <h1>{{ words.title }}</h1>
        <p>{{ words.text }}</p>
      </div>
      <div class="tools">
        <FinancePeriod v-model="period" v-model:professional="professionalId" v-model:situation="status" :professionals="professionals" :situations="OTHER_SITUATIONS" />
        <AppButton v-if="can('financeiro.create')" class="create" size="sm" variant="primary" @click="openForm()"><AnimatedIcon name="add" :size="16" />Nova conta</AppButton>
      </div>
    </header>

    <SituationOverview v-model="situation" class="overview" :items="situations" :counts="cents" :nouns="[words.total, words.total]" :label="`${words.title} por situação`">
      <template #value="{ value }"><MoneyValue :cents="value" /></template>
    </SituationOverview>

    <PatientSplit class="split" :is-open="Boolean(selected)" :is-single="!isLoading && !records.length && !selected" back="Todas as contas" @back="selected = null">
      <template #list>
        <FinanceList :title="heading" :hint="personName" :groups="groups" :mode="mode" :has-more="hasMore" :error="error" :empty="empty" :nouns="['conta', 'contas']" @more="load('more')" @retry="load()">
          <template #actions>
            <span class="list-tools">
              <AppButton v-if="status || professionalId" class="extra" size="sm" variant="outline" @click="clear">Limpar</AppButton>
              <PatientSearch v-model="typed" title="Buscar conta" :label="`Buscar por ${words.search.toLowerCase()}`" :placeholder="words.search" />
            </span>
          </template>
          <template #row="{ item }">
            <PatientSplitRow is-one-line :title="nameOf(item)" :detail="item.party?.name ? item.title : ''" :is-current="current?._id === item._id" @click="selected = item">
              <template #before><PatientInitials :name="nameOf(item)" :color="colorOf(item)" /></template>
              <span class="amount" :class="[`is-${toneOf(item)}`, { 'is-partly': isPartlyPaid(item) }]"><b>{{ formatCents(amountOf(item)) }}</b><small>{{ noteOf(item) }}</small></span>
            </PatientSplitRow>
          </template>
          <template v-if="isFiltered" #empty><AppButton size="sm" variant="outline" @click="clear">Limpar filtros</AppButton></template>
        </FinanceList>
      </template>

      <AccountDetail
        v-if="current" :id="current._id" ref="detail" :key="current._id" :preview="preview" :busy="Boolean(store.loadingAcao)"
        @settle="openSettle" @edit="openForm" @cancel="openAsk($event, 'cancel')" @reopen="reopen" @delete="openAsk($event, 'delete')" @changed="keep"
      />
    </PatientSplit>

    <FinanceiroContaDrawer
      v-if="form" :tipo="tipo" :conta="form.account" :categorias="isReceivable ? store.categoriasReceita : store.categoriasDespesa"
      :loading="store.loadingAcao" :errors="fieldErrors" :error="formError" @close="form = null" @save="save"
    />
    <FinanceiroBaixaDrawer v-if="settling" :conta="settling" :loading="store.loadingAcao" :error="settleError" @close="settling = null" @save="settle" />
    <AppConfirmDialog v-model="isAskOpen" :title="ask.title" :description="ask.description" :confirm-label="ask.confirm" cancel-label="Voltar" :loading="store.loadingAcao" @confirm="confirm">
      <FormInput v-if="asking?.action === 'delete' && asking.account.recurrence?.active" v-model="alsoNext" type="checkbox" name="also-next" label="Excluir também as próximas e encerrar a repetição" />
    </AppConfirmDialog>
  </div>
</template>

<style scoped>
:global(.app-layout .main-content:has(.finance-accounts)) { background-color: var(--ds-surface); }
.finance-accounts { --split-list: max(400px, 44cqi); container-type: inline-size; display: flex; flex-direction: column; gap: var(--ds-space-4); height: 100%; font-family: var(--fonte-principal); color: var(--ds-text); }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-4); }
h1 { margin-bottom: 2px; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
.title p { margin: 0; font-size: var(--ds-font-base); color: var(--ds-text-muted); }
.tools, .list-tools { display: flex; flex-shrink: 0; align-items: center; gap: var(--ds-space-2); min-width: 0; }
.amount { display: grid; justify-items: end; gap: 2px; font-size: var(--ds-font-base); font-variant-numeric: tabular-nums; }
.amount b { font-weight: 600; }
.amount small { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.is-late b, .is-late small { color: var(--ds-red-600); }
.is-today small { font-weight: 500; color: var(--ds-amber-700); }
.is-paid small { color: var(--ds-emerald-600); }
.is-partly b { color: var(--ds-emerald-600); }
.is-partly small { color: var(--ds-text-muted); }
.is-canceled b { font-weight: 400; color: var(--ds-text-muted); }

/* A busca aberta fica com a linha toda. */
.list-tools:has(.search) { flex: 1; }
.list-tools > .search { flex: 1; width: auto; max-width: 364px; }
.list-tools:has(.search) .extra { display: none; }

@container (max-width: 860px) { .split { --split-list: clamp(320px, 46cqi, 400px); } }
@container (max-width: 620px) {
  .page-header { flex-wrap: wrap; }
  .tools { display: contents; }
  .title p { display: none; }
  .create { order: 1; }
  .finance-period { order: 2; width: 100%; }
  /* Uma coisa por vez: com uma conta aberta, o topo da tela sai. */
  .has-open > :is(.page-header, .overview) { display: none; }
}
@media (max-width: 768px) {
  .finance-accounts { height: auto; }
  .create { height: var(--ds-control-height-md); }
}
</style>

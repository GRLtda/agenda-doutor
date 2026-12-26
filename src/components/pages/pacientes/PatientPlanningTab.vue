<script setup>
// Planejamento da ficha: a lista e os produtos de um lado e o rosto do outro. Salva sozinho. Regras: docs/detalhes-paciente.md#planejamento
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import FacialMap from './FacialMap.vue'
import FacialPlanningNameDrawer from './FacialPlanningNameDrawer.vue'
import PatientPanel from './PatientPanel.vue'
import PatientSplit from './PatientSplit.vue'
import PatientSplitRow from './PatientSplitRow.vue'
import { usePermissions } from '@/composables/usePermissions'
import { useFacialPlanningsStore } from '@/stores/facialPlannings'
import { useToast } from '@/lib/toast'
import { formatDate } from '@/utils/format'
import { visitDay } from '@/utils/patientSituation'
import { faceVariantFromGender, formatQuantity, PRODUCTS, planningProfessional, productTotals } from './facialPlanning'

const props = defineProps({ patientId: { type: String, default: '' }, gender: { type: String, default: '' }, loading: Boolean })
const { can } = usePermissions()
const store = useFacialPlanningsStore()
const toast = useToast()

// ---- Lista ----
const state = ref('waiting') // waiting | ready | failed
async function load() {
  const { patientId } = props
  if (!patientId) return
  state.value = 'waiting'
  const { success } = await store.fetchByPatient(patientId)
  if (patientId === props.patientId) state.value = success ? 'ready' : 'failed'
}
const plannings = computed(() => (state.value === 'ready' ? store.plannings : []))
const selected = ref(null) // null: ninguém escolheu ainda
const split = ref(null)
const current = computed(() => plannings.value.find(({ _id }) => _id === selected.value) || plannings.value[0])
const isDone = planning => planning.status === 'FINALIZED'
const pointsText = count => (count ? `${count} ${count === 1 ? 'ponto' : 'pontos'}` : 'Sem pontos')
const summaryOf = planning => [pointsText((draft.value?.id === planning._id ? draft.value : planning).points?.length || 0), visitDay(planning.finalizedAt || planning.updatedAt || planning.createdAt)].join(' · ')
function pick(id) { flush(); selected.value = id; split.value?.toTop() }

// ---- Aberto: uma cópia que a pessoa mexe, salva pouco depois de cada mudança ----
const draft = ref(null) // { id, points, notes }
const unsaved = new Map() // o que não salvou fica guardado até dar certo, mesmo abrindo outro planejamento
const saving = ref('') // '' | saving | saved | failed
let count = 0
const copyOf = ({ _id, points = [], notes }) => ({ id: _id, notes: notes || '', points: points.map(point => ({ ...point, localId: point.localId || point._id || `p${count++}` })) })
function open(planning) {
  draft.value = planning ? unsaved.get(planning._id) || copyOf(planning) : null
  saving.value = planning && unsaved.has(planning._id) ? 'failed' : ''
}
watch(() => current.value?._id, () => open(current.value), { immediate: true })

const appointmentId = computed(() => current.value?.appointment?._id || current.value?.appointment)
const canEdit = computed(() => can('planejamento_facial.edit') && Boolean(current.value) && !isDone(current.value))
const faceVariant = computed(() => faceVariantFromGender(props.gender))
const type = ref(PRODUCTS[0].type)
const totals = computed(() => productTotals(draft.value?.points || []))
const amountOf = ({ type: key }) => { const item = totals.value.find(total => total.type === key); return item ? `${formatQuantity(item.quantity)} ${item.unit}` : '' }
const hint = computed(() => ({ saving: 'Salvando…', saved: 'Salvo' })[saving.value] || (isDone(current.value) ? `Finalizado em ${formatDate(current.value.finalizedAt || current.value.updatedAt)}` : canEdit.value && !draft.value?.points.length ? 'Escolha o produto e toque no rosto' : ''))

const payloadOf = ({ points, notes }) => ({ title: current.value.title, faceVariant: faceVariant.value, notes, points: points.map(({ localId, _id, createdAt, updatedAt, ...point }) => point) })
let timer = null
let queue = Promise.resolve()
function touch() { saving.value = 'saving'; clearTimeout(timer); timer = setTimeout(flush, 900) }
/** Manda agora o que ainda estava esperando. Um pedido por vez, na ordem em que a pessoa mexeu. */
function flush() {
  if (!timer) return queue
  clearTimeout(timer)
  timer = null
  const mine = draft.value
  const payload = payloadOf(mine)
  queue = queue.then(async () => {
    const { success, error } = await store.save(payload, mine.id)
    if (success) unsaved.delete(mine.id)
    else { unsaved.set(mine.id, mine); toast.error(`As últimas mudanças não foram salvas. ${error}`, { id: 'facial-planning-save' }) }
    if (draft.value?.id === mine.id && !timer) saving.value = success ? 'saved' : 'failed'
    return success
  })
  return queue
}
function retry() { touch(); flush() }
const onHide = () => { if (document.visibilityState === 'hidden') flush() } // guardou o celular logo depois de marcar
onMounted(() => document.addEventListener('visibilitychange', onHide))
onBeforeUnmount(() => { document.removeEventListener('visibilitychange', onHide); flush() })
watch(() => props.patientId, () => { flush(); selected.value = null; load() }, { immediate: true })

function add(point) { draft.value.points.push(point); touch() }
function change(id, values) { Object.assign(draft.value.points.find(({ localId }) => localId === id), values); touch() }
function remove(id) { draft.value.points = draft.value.points.filter(({ localId }) => localId !== id); touch() }
function write(notes) { draft.value.notes = notes; touch() }

// ---- Ações ----
const busy = ref('') // create | finalize | reopen | pdf
async function run(name, action) {
  if (busy.value) return null
  busy.value = name
  try { return await action() } finally { busy.value = '' }
}
const isNaming = ref(false)
const nameError = ref('')
function startNew() { flush(); nameError.value = ''; isNaming.value = true }
async function create(title) {
  const result = await run('create', () => store.save({ patientId: props.patientId, title, faceVariant: faceVariant.value, notes: '', points: [] }))
  if (!result) return
  if (!result.success) { nameError.value = result.error; return }
  isNaming.value = false
  selected.value = result.data._id
}
async function finalize() {
  const result = await run('finalize', async () => {
    if (saving.value === 'failed') touch()
    await flush()
    return saving.value === 'failed' ? null : store.finalize(current.value._id, payloadOf(draft.value)) // sem salvar, o aviso já apareceu
  })
  if (!result) return
  if (!result.success) return toast.error(result.error)
  open(current.value)
  toast.success('Planejamento finalizado.')
}
async function reopen() {
  const result = await run('reopen', () => store.reopen(current.value._id))
  if (!result) return
  if (!result.success) return toast.error(result.error)
  open(current.value)
}
async function download() {
  const result = await run('pdf', async () => { await flush(); return store.downloadPdf(current.value._id) })
  if (result && !result.success) toast.error(result.error)
}
</script>

<template>
  <FacialPlanningNameDrawer v-if="isNaming" :loading="busy === 'create'" :error="nameError" @close="isNaming = false" @confirm="create" />

  <PatientPanel v-if="state === 'failed' || (state === 'ready' && !plannings.length)" class="is-alone" title="Planejamento" flush>
    <div class="note">
      <template v-if="state === 'failed'">
        <strong>Os planejamentos não carregaram</strong>
        <p>{{ store.error || 'Confira sua conexão e tente de novo.' }}</p>
        <AppButton size="sm" variant="outline" @click="load"><AnimatedIcon name="refresh" :size="16" />Tentar de novo</AppButton>
      </template>
      <template v-else>
        <strong>Nenhum planejamento ainda</strong>
        <p>Marque no rosto onde vai cada produto e a quantidade.</p>
        <AppButton v-if="can('planejamento_facial.edit')" size="sm" variant="primary" @click="startNew"><AnimatedIcon name="add" :size="16" />Criar planejamento</AppButton>
      </template>
    </div>
  </PatientPanel>

  <PatientSplit v-else ref="split" :is-open="Boolean(selected && current)" back="Todos os planejamentos" :aria-busy="state === 'waiting'" @back="flush(); selected = null">
    <template #list>
      <PatientPanel title="Planejamentos" flush>
        <template v-if="can('planejamento_facial.edit')" #actions><AppButton size="sm" variant="outline" :disabled="state === 'waiting'" @click="startNew"><AnimatedIcon name="add" :size="16" />Novo</AppButton></template>
        <ul v-if="state === 'waiting'" aria-hidden="true"><li v-for="n in 3" :key="n" class="waiting"><AppSkeleton :width="`${72 - (n % 3) * 12}%`" height="14px" /><AppSkeleton width="52%" height="12px" /></li></ul>
        <ul v-else>
          <li v-for="item in plannings" :key="item._id"><PatientSplitRow :title="item.title || 'Planejamento facial'" :detail="summaryOf(item)" :is-current="current._id === item._id" @click="pick(item._id)"><span class="badge" :class="{ 'is-done': isDone(item) }">{{ isDone(item) ? 'Finalizado' : 'Rascunho' }}</span></PatientSplitRow></li>
        </ul>
      </PatientPanel>
      <PatientPanel v-if="state === 'waiting' || canEdit || totals.length" class="products" :title="state === 'waiting' || canEdit ? 'Produtos' : 'Total usado'" flush>
        <ul v-if="state === 'waiting'" aria-hidden="true"><li v-for="n in 5" :key="n" class="product"><AppSkeleton :width="`${62 - (n % 3) * 10}%`" height="14px" /></li></ul>
        <ul v-else-if="canEdit"><li v-for="item in PRODUCTS" :key="item.type"><button type="button" class="product" :class="{ 'is-current': item.type === type }" :aria-pressed="item.type === type" @click="type = item.type"><i :style="{ background: item.color }" /><span>{{ item.label }}</span><b>{{ amountOf(item) }}</b></button></li></ul>
        <ul v-else><li v-for="item in totals" :key="item.type" class="product"><i :style="{ background: item.color }" /><span>{{ item.label }}</span><b>{{ amountOf(item) }}</b></li></ul>
      </PatientPanel>
    </template>

    <PatientPanel v-if="state === 'waiting'" title="Planejamento" flush><div class="face-waiting" aria-hidden="true"><AppSkeleton width="230px" height="320px" border-radius="50%" /></div></PatientPanel>
    <PatientPanel v-else-if="draft" :key="current._id" :title="current.title || 'Planejamento facial'" :hint="hint" flush>
      <template #actions>
        <span class="tools">
          <AppButton v-if="canEdit && !appointmentId && draft.points.length" size="sm" variant="secondary" :loading="busy === 'finalize'" :disabled="Boolean(busy)" @click="finalize"><AnimatedIcon name="tick" :size="16" />Finalizar</AppButton>
          <AppButton v-else-if="isDone(current)" size="sm" variant="outline" :loading="busy === 'pdf'" :disabled="Boolean(busy)" @click="download"><AnimatedIcon name="download" :size="16" />PDF</AppButton>
          <AppDropdownActions v-if="canEdit || (can('planejamento_facial.edit') && isDone(current) && !appointmentId)" menu-width="200px" :disabled="Boolean(busy)">
            <template #icon><AnimatedIcon name="more" :size="20" /></template>
            <template #default="{ close }">
              <button v-if="canEdit" type="button" class="dropdown-item" @click="close(); download()"><AnimatedIcon name="download" :size="16" />Baixar PDF</button>
              <button v-else type="button" class="dropdown-item" @click="close(); reopen()"><AnimatedIcon name="undo" :size="16" />Reabrir para editar</button>
            </template>
          </AppDropdownActions>
        </span>
      </template>

      <div v-if="saving === 'failed'" class="answer is-bad"><p>As últimas mudanças não foram salvas.</p><AppButton size="sm" variant="outline" @click="retry"><AnimatedIcon name="refresh" :size="16" />Tentar de novo</AppButton></div>
      <div v-else-if="appointmentId" class="answer"><p>Faz parte de um atendimento.</p><RouterLink v-if="can('atendimentos.view')" :to="`/atendimentos/${appointmentId}/patient/${patientId}`">Ver atendimento</RouterLink></div>
      <FacialMap v-model:type="type" :points="draft.points" :face-variant="faceVariant" :can-edit="canEdit" @add="add" @change="change" @remove="remove">
        <AppTextarea v-if="canEdit" :model-value="draft.notes" :rows="2" :max-rows="4" :maxlength="2000" placeholder="Observações" @update:model-value="write" />
        <div v-else class="notes"><p v-if="draft.notes">{{ draft.notes }}</p><small>Feito por {{ planningProfessional(current) }}</small></div>
      </FacialMap>
    </PatientPanel>
  </PatientSplit>
</template>

<style scoped>
.is-alone { flex: 1; }
ul, p { margin: 0; padding: 0; list-style: none; }
li + li { border-top: 1px solid var(--ds-border); }
.tools { display: flex; flex: none; align-items: center; gap: var(--ds-space-1); }
.waiting { display: grid; align-content: center; gap: 8px; min-height: 62px; padding: 10px var(--ds-space-4); }
.badge { padding: 3px 8px; border-radius: 999px; background: var(--ds-slate-100); font-size: 12px; font-weight: 500; color: var(--ds-slate-600); }
.badge.is-done { background: var(--ds-emerald-100); color: var(--ds-emerald-700); }

.products.panel { flex: none; margin-top: var(--ds-space-4); }
.product { display: flex; align-items: center; gap: 10px; box-sizing: border-box; width: 100%; min-height: 42px; padding: 0 var(--ds-space-4); border: 0; background: none; font: inherit; font-size: var(--ds-font-base); text-align: left; color: var(--ds-text); }
button.product { cursor: pointer; transition: background-color var(--ds-duration-base) ease; }
button.product:hover { background: var(--ds-surface-subtle); }
button.product:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
button.product.is-current { background: var(--ds-surface-brand); font-weight: 600; color: var(--azul-principal); }
.product i { flex: none; width: 10px; height: 10px; border-radius: 50%; }
.product span { flex: 1; min-width: 0; }
.product b { font-weight: 600; font-variant-numeric: tabular-nums; }

.face-waiting { flex: 1; display: grid; place-items: center; min-height: 380px; }
.answer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--ds-space-2) var(--ds-space-3); min-height: 48px; padding: 8px var(--ds-space-4); border-bottom: 1px solid var(--ds-border); background: var(--ds-surface-subtle); font-size: var(--ds-font-base); }
.answer a { font-weight: 500; color: var(--azul-principal); }
.answer.is-bad { background: var(--ds-red-50); color: var(--ds-red-700); }
.notes { display: grid; gap: 4px; padding: 0 var(--ds-space-1); }
.notes small { font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.notes p { overflow-wrap: anywhere; white-space: pre-line; font-size: var(--ds-font-base); line-height: 1.5; }

.note { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); padding: var(--ds-space-6, 32px) var(--ds-space-4); text-align: center; }
.note strong { font-size: var(--ds-font-base); font-weight: 600; }
.note p { max-width: 340px; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
@container (max-width: 620px) { .products { display: none; } } /* no celular os produtos ficam em cima do rosto */
</style>

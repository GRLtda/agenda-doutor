<script setup>
// Anamneses do paciente: a lista de um lado e o que a pessoa respondeu do outro. Em espaço estreito, abre uma por vez.
import { computed, ref, watch } from 'vue'
import PatientPanel from './PatientPanel.vue'
import PatientSplit from './PatientSplit.vue'
import PatientSplitRow from './PatientSplitRow.vue'
import PatientStatusBadge from './PatientStatusBadge.vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import AnamnesisAnswers from '@/components/pages/anamneses/AnamnesisAnswers.vue'
import AnamnesisWaiting from '@/components/pages/anamneses/AnamnesisWaiting.vue'
import { useAnamnesisStore } from '@/stores/anamnesis'
import { answerRows } from '@/utils/anamnesisAnswers'
import { formatDate } from '@/utils/format'
const props = defineProps({
  items: { type: Array, default: () => [] }, // { _id, name, kind, item }, kind: answered, pending ou expired
  loading: Boolean,
  reloading: Boolean,
  canAssign: Boolean,
  generatingPdfId: { type: String, default: null },
  resendingId: { type: String, default: null }, // a que está sendo enviada de novo
})
const selected = defineModel('selected', { type: String, default: null }) // null: ninguém escolheu ainda
defineEmits(['assign', 'reload', 'resend', 'download-pdf'])
const store = useAnamnesisStore()
const KINDS = {
  answered: { tone: 'success', label: 'Respondida', date: item => formatDate(item.updatedAt) },
  pending: { tone: 'warning', label: 'Pendente', date: item => `Vence em ${formatDate(item.patientAccessTokenExpires)}` },
  expired: { tone: 'neutral', label: 'Expirada', date: item => `Venceu em ${formatDate(item.patientAccessTokenExpires)}` },
}
const isWaiting = computed(() => props.loading && !props.items.length)
// Expiradas ficam recolhidas no fim, para não encher a lista.
const showExpired = ref(false)
const expired = computed(() => props.items.filter(({ kind }) => kind === 'expired'))
const live = computed(() => props.items.filter(({ kind }) => kind !== 'expired'))
const isExpanded = computed(() => showExpired.value || !live.value.length)
const shown = computed(() => (isExpanded.value ? [...live.value, ...expired.value] : live.value))
const current = computed(() => props.items.find(({ _id }) => _id === selected.value) || live.value.find(({ kind }) => kind === 'answered') || shown.value[0])

const split = ref(null)
function pick(id) { selected.value = id; split.value?.toTop() }
// As setas correm até a lista chegar.
const arrows = ref(null)
watch(() => props.reloading, async () => {
  while (props.reloading) { arrows.value?.play(); await new Promise(resolve => setTimeout(resolve, 100)) }
})

// A lista pode vir sem as perguntas do modelo. Se o modelo não abrir, vale o que ficou gravado em cada resposta.
const questions = ref([])
const isOpening = ref(false)
watch(() => current.value?.kind === 'answered' && current.value._id, async (id) => {
  questions.value = []
  if (!id) return
  const { template, templateId } = current.value.item
  const wanted = template?._id || templateId
  const known = template?.questions || store.templates.find(({ _id }) => _id === wanted)?.questions
  if (known || !wanted) { questions.value = known || []; isOpening.value = false; return }
  isOpening.value = true
  const loaded = await store.fetchTemplateById(wanted)
  if (current.value?._id !== id) return
  questions.value = loaded?.questions || []
  isOpening.value = false
}, { immediate: true })
const rows = computed(() => answerRows(questions.value, current.value?.item.answers))
const link = computed(() => (current.value?.item.patientAccessToken ? `${window.location.origin}/anamnese/${current.value.item.patientAccessToken}` : ''))
</script>

<template>
  <PatientPanel v-if="!isWaiting && !items.length" class="is-alone" title="Anamneses" flush>
    <div class="note">
      <strong>Nenhuma anamnese aplicada</strong>
      <p>{{ canAssign ? 'Escolha um modelo e o paciente responde pelo celular, antes de chegar.' : 'As anamneses do paciente aparecem aqui.' }}</p>
      <AppButton v-if="canAssign" size="sm" variant="primary" @click="$emit('assign')"><AnimatedIcon name="add" :size="16" />Aplicar anamnese</AppButton>
    </div>
  </PatientPanel>

  <PatientSplit v-else ref="split" :is-open="Boolean(selected && current)" back="Todas as anamneses" :aria-busy="isWaiting" @back="selected = null">
    <template #list>
      <PatientPanel title="Anamneses" flush>
        <template v-if="!isWaiting" #actions>
          <span class="tools">
            <AppButton class="reload" size="sm" variant="outline" :disabled="reloading" title="Ver se chegou resposta" aria-label="Ver se chegou resposta" @click="$emit('reload')"><AnimatedIcon ref="arrows" click-only name="refresh" :size="16" /></AppButton>
            <AppButton v-if="canAssign" size="sm" variant="outline" @click="$emit('assign')"><AnimatedIcon name="add" :size="16" />Aplicar</AppButton>
          </span>
        </template>
        <ul v-if="isWaiting" aria-hidden="true"><li v-for="n in 3" :key="n" class="waiting"><AppSkeleton width="56%" height="14px" /><AppSkeleton width="38%" height="12px" /></li></ul>
        <ul v-else>
          <li v-for="{ _id, name, kind, item } in shown" :key="_id">
            <PatientSplitRow :title="name" :detail="KINDS[kind].date(item)" :is-current="current?._id === _id" @click="pick(_id)"><PatientStatusBadge :tone="KINDS[kind].tone">{{ KINDS[kind].label }}</PatientStatusBadge></PatientSplitRow>
          </li>
          <li v-if="expired.length && live.length"><button type="button" class="more" :aria-expanded="isExpanded" @click="showExpired = !showExpired">{{ showExpired ? 'Esconder' : 'Ver' }} {{ expired.length }} {{ expired.length === 1 ? 'expirada' : 'expiradas' }}</button></li>
        </ul>
      </PatientPanel>
    </template>

    <PatientPanel v-if="isWaiting || !current" title="Respostas" flush>
      <ul aria-hidden="true"><li v-for="n in 7" :key="n" class="waiting"><AppSkeleton :width="`${70 - (n % 3) * 14}%`" height="14px" /><AppSkeleton width="24%" height="12px" /></li></ul>
    </PatientPanel>
    <PatientPanel v-else :key="current._id" :title="current.name" :hint="current.kind === 'answered' ? `Respondida em ${KINDS.answered.date(current.item)}` : ''" flush>
      <template v-if="current.kind === 'answered'" #actions>
        <AppButton size="sm" variant="outline" :disabled="generatingPdfId !== null" :loading="generatingPdfId === current._id" @click="$emit('download-pdf', current.item)"><AnimatedIcon name="download" :size="16" />{{ generatingPdfId === current._id ? 'Gerando...' : 'PDF' }}</AppButton>
      </template>
      <AnamnesisAnswers v-if="current.kind === 'answered'" :rows="rows" :loading="isOpening" :label="`Respostas de ${current.name}`" />
      <AnamnesisWaiting v-else :is-expired="current.kind === 'expired'" :sent-at="current.item.resentAt || current.item.createdAt" :expires-at="current.item.patientAccessTokenExpires" :link="canAssign ? link : ''" :can-resend="canAssign" :disabled="resendingId !== null" :loading="resendingId === current._id" @resend="$emit('resend', current.item)" />
    </PatientPanel>
  </PatientSplit>
</template>

<style scoped>
.is-alone { flex: 1; }
ul, p { margin: 0; padding: 0; list-style: none; }
button { font: inherit; cursor: pointer; }
button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.tools { display: flex; align-items: center; gap: 6px; }
.tools .reload { width: var(--ds-control-height-sm); padding: 0; }
.tools .reload:disabled { opacity: 1; }

li + li { border-top: 1px solid var(--ds-border); }
.more { width: 100%; min-height: 44px; padding: 0 var(--ds-space-4); border: 0; background: none; font-size: var(--ds-font-sm); font-weight: 500; text-align: left; color: var(--ds-text-muted); }
.more:hover { color: var(--azul-principal); }
.waiting { display: grid; align-content: center; gap: 8px; min-height: 62px; padding: 10px var(--ds-space-4); }

.note { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); padding: var(--ds-space-6, 32px) var(--ds-space-4); text-align: center; }
.note strong { font-size: var(--ds-font-base); font-weight: 600; }
.note p { max-width: 340px; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }
</style>

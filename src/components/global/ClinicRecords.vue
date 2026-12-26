<script setup>
// Tela das listas da clínica (Anamneses, Termos): números que filtram, pessoas por data e o item aberto ao lado.
// Espaços: "actions" (botão do topo) e o padrão, que recebe { record, person, color }. Como usar: docs/termos-e-anamneses.md#listagens
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useElementSize, useElementVisibility } from '@vueuse/core'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import SituationOverview from '@/components/global/SituationOverview.vue'
import PatientInitials from '@/components/pages/pacientes/PatientInitials.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import PatientSplit from '@/components/pages/pacientes/PatientSplit.vue'
import PatientSplitRow from '@/components/pages/pacientes/PatientSplitRow.vue'
import { useClinicRecords } from '@/composables/useClinicRecords'
import { dateGroup } from '@/utils/clinicRecords'
import peopleEmpty from '@/assets/illustrations/patients-empty.svg?raw'

const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, required: true },
  fetchPage: { type: Function, required: true },
  situations: { type: Array, required: true }, // { key, label, short, color }; key é a situação na API e a última é a dos vencidos
  detailOf: { type: Function, required: true }, // linha menor de cada pessoa
  words: { type: Object, required: true }, // nouns, all, expired, failed, empty, emptyText, refresh, searchHint; search e searchLabel são opcionais
})
const route = useRoute()
const wanted = route.query.status
const list = useClinicRecords({
  fetchPage: props.fetchPage, situations: props.situations, failText: props.words.failed,
  status: ['Ativos', ...props.situations.map(({ key }) => key)].includes(wanted) ? wanted : 'Todos',
})
const { status, search, records, mode, error, counts, isLoading, hasMore } = list

// ---- Situação ----
const situation = computed({
  get: () => (props.situations.some(({ key }) => key === status.value) ? status.value : ''),
  set: key => { status.value = key || 'Todos' },
})
const situationOf = record => props.situations.find(({ key }) => key === record.status) || {}
const heading = computed(() => situationOf({ status: situation.value }).label || (status.value === 'Ativos' ? `Sem ${props.words.expired}` : props.words.all))
const expiredCount = computed(() => counts.value?.[props.situations.at(-1).key] || 0)
const isFiltered = computed(() => Boolean(search.value.trim()) || status.value !== 'Todos')
const isBlank = computed(() => !isLoading.value && !error.value && !records.value.length && !isFiltered.value)

// ---- Lista ----
const groups = computed(() => {
  const found = new Map()
  for (const record of records.value) {
    const name = dateGroup(record.assignedDate)
    if (!found.has(name)) found.set(name, [])
    found.get(name).push(record)
  }
  return [...found]
})
const nameOf = ({ patientId, patientName }) => (patientId && patientName) || 'Paciente excluído'
const end = ref(null)
const endVisible = useElementVisibility(end)
watch([endVisible, mode], ([visible, busy]) => { if (visible && !busy && hasMore.value && !error.value) list.load('more') })

// Ver se chegou resposta: as setas correm até a lista chegar.
const arrows = ref(null)
const isRefreshing = ref(false)
async function refresh() {
  if (isRefreshing.value) return
  isRefreshing.value = true
  const spin = setInterval(() => arrows.value?.play(), 100)
  try { await list.refresh() } finally { clearInterval(spin); isRefreshing.value = false }
}

// ---- Aberto ---- No espaço largo o primeiro já vem aberto; no estreito, só no toque.
const root = ref(null)
const { width } = useElementSize(root)
const isNarrow = computed(() => width.value > 0 && width.value <= 620)
const selectedId = ref('')
const chosen = computed(() => records.value.find(({ _id }) => _id === selectedId.value))
const current = computed(() => chosen.value || (isNarrow.value ? null : records.value[0]))
watch(isLoading, busy => { // lista nova começa do alto
  if (!busy) return
  selectedId.value = ''
  const box = root.value?.querySelector('.people > .card')
  if (box) box.scrollTop = 0
})

/** Muda uma linha no lugar, sem tirar da tela, e refaz os números. */
function update(id, changes) {
  records.value = records.value.map(record => (record._id === id ? { ...record, ...changes } : record))
  list.loadCounts()
}
/** Mostra a que acabou de ser criada: sem filtro nenhum e, com espaço, já aberta. */
async function reveal(id) {
  search.value = ''
  status.value = 'Todos'
  await Promise.all([list.load(), list.loadCounts()])
  if (!isNarrow.value) selectedId.value = id
}
defineExpose({ update, reveal, refresh })
</script>

<template>
  <div ref="root" class="clinic-records" :class="{ 'has-open': chosen }">
    <header class="page-header">
      <div>
        <h1>{{ title }}</h1>
        <p>{{ subtitle }}</p>
      </div>
      <div class="header-actions">
        <AppButton class="refresh" size="sm" variant="outline" :disabled="isRefreshing" :title="words.refresh" :aria-label="words.refresh" @click="refresh"><AnimatedIcon ref="arrows" click-only name="refresh" :size="16" /></AppButton>
        <slot name="actions" />
      </div>
    </header>

    <SituationOverview v-if="!isBlank" v-model="situation" class="overview" :items="situations" :counts="counts" :nouns="words.nouns" :label="`${title} por situação`" />

    <div v-if="isBlank" class="blank">
      <div class="note">
        <!-- eslint-disable-next-line vue/no-v-html -- desenho do próprio sistema -->
        <div class="drawing" aria-hidden="true" v-html="peopleEmpty" />
        <strong>{{ words.empty }}</strong>
        <p>{{ words.emptyText }}</p>
      </div>
    </div>
    <PatientSplit v-else class="split" :is-open="Boolean(chosen)" :is-single="!isLoading && !records.length" :back="words.all" @back="selectedId = ''">
      <template #list>
        <PatientPanel class="people" :title="heading" flush :aria-busy="isLoading">
          <template #actions>
            <span class="tools">
              <AppButton v-if="situation" class="extra" size="sm" variant="outline" @click="situation = ''">Limpar</AppButton>
              <AppButton v-else-if="expiredCount" class="extra" size="sm" variant="outline" @click="status = status === 'Ativos' ? 'Todos' : 'Ativos'">{{ status === 'Ativos' ? 'Mostrar' : 'Esconder' }} {{ words.expired }}</AppButton>
              <PatientSearch v-model="search" :title="words.searchLabel" :label="words.searchLabel" :placeholder="words.search" />
            </span>
          </template>

          <ul v-if="isLoading" aria-hidden="true"><li v-for="n in 8" :key="n" class="waiting"><AppSkeleton width="40px" height="40px" border-radius="50%" /><span><AppSkeleton :width="n % 2 ? '62%' : '48%'" height="14px" /><AppSkeleton width="76%" height="12px" /></span></li></ul>
          <div v-else-if="error && !records.length" class="note" role="alert">
            <strong>Não carregou</strong>
            <p>{{ error }}</p>
            <AppButton size="sm" variant="outline" @click="refresh">Tentar de novo</AppButton>
          </div>
          <div v-else-if="!records.length" class="note">
            <strong>Ninguém por aqui</strong>
            <p>{{ search.trim() ? `Nada com “${search.trim()}”. ${words.searchHint}` : 'Não há ninguém nessa situação agora.' }}</p>
          </div>
          <template v-else>
            <section v-for="[name, people] in groups" :key="name" :aria-label="name">
              <h3>{{ name }}</h3>
              <ul>
                <li v-for="record in people" :key="record._id">
                  <PatientSplitRow is-one-line :title="nameOf(record)" :detail="detailOf(record)" :is-current="current?._id === record._id" @click="selectedId = record._id">
                    <template #before><PatientInitials :name="nameOf(record)" :color="situationOf(record).color" /></template>
                  </PatientSplitRow>
                </li>
              </ul>
            </section>
            <div ref="end" class="end">
              <AppButton v-if="error" size="sm" variant="outline" @click="list.load('more')">Não carregou. Tentar de novo</AppButton>
              <AppSkeleton v-else-if="hasMore" width="140px" height="14px" />
              <template v-else>{{ records.length }} {{ records.length === 1 ? words.nouns[0] : words.nouns[1] }}</template>
            </div>
          </template>
        </PatientPanel>
      </template>

      <slot v-if="current && !isLoading" :key="current._id" :record="current" :person="nameOf(current)" :color="situationOf(current).color" />
      <PatientPanel v-else title="" flush aria-hidden="true">
        <div class="waiting"><AppSkeleton width="40px" height="40px" border-radius="50%" /><span><AppSkeleton width="38%" height="14px" /><AppSkeleton width="24%" height="12px" /></span></div>
        <div v-for="n in 6" :key="n" class="waiting"><AppSkeleton :width="`${70 - (n % 3) * 14}%`" height="14px" /></div>
      </PatientPanel>
    </PatientSplit>
  </div>
</template>

<style scoped>
:global(.app-layout .main-content:has(.clinic-records)) { background-color: var(--ds-surface); }
.clinic-records { --split-list: 380px; container-type: inline-size; display: flex; flex-direction: column; gap: var(--ds-space-4); height: 100%; font-family: var(--fonte-principal); color: var(--ds-text); }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-4); }
h1 { margin-bottom: 2px; font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
.page-header p { margin: 0; font-size: var(--ds-font-base); color: var(--ds-text-muted); }
.header-actions, .tools { display: flex; flex-shrink: 0; align-items: center; gap: var(--ds-space-2); }
.refresh { width: var(--ds-control-height-sm); padding: 0; }
.refresh:disabled { opacity: 1; }

/* A busca aberta fica com a linha toda. */
.tools:has(.search) { flex: 1; }
.tools > .search { flex: 1; width: auto; max-width: 364px; }
.tools:has(.search) .extra, .people:has(.search) :deep(header > div) { display: none; }

ul, .note p { margin: 0; padding: 0; list-style: none; }
h3 { position: sticky; z-index: 1; top: 0; padding: 6px var(--ds-space-4); background: var(--ds-surface-subtle); font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-muted); }
li + li, .waiting + .waiting { border-top: 1px solid var(--ds-border); }
.waiting { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 62px; padding: 10px var(--ds-space-4); }
.waiting span { display: grid; flex: 1; gap: 8px; }
.end { display: grid; flex: none; place-items: center; min-height: 48px; border-top: 1px solid var(--ds-border); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.note { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); padding: var(--ds-space-8, 2rem) var(--ds-space-4); text-align: center; }
.blank { padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.blank .note { border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
.drawing { width: 180px; }
.drawing :deep(svg) { width: 100%; height: auto; }
.note strong { font-size: var(--ds-font-base); font-weight: 600; }
.note p { max-width: 340px; text-wrap: balance; font-size: var(--ds-font-base); line-height: 1.5; color: var(--ds-text-muted); }

@container (max-width: 860px) { .split { --split-list: clamp(320px, 45cqi, 380px); } }
/* Uma coisa por vez: com alguém aberto, o topo da tela sai. */
@container (max-width: 620px) { .has-open > :is(.page-header, .overview) { display: none; } }
@container (max-width: 420px) { .extra { padding-inline: 10px; } }
@media (max-width: 768px) {
  .clinic-records { height: auto; }
  .header-actions :deep(.app-button) { height: var(--ds-control-height-md); }
  .refresh { width: var(--ds-control-height-md); }
}
</style>

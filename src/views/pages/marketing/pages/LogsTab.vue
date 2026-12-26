<script setup lang="ts">
// Marketing → Histórico de envios: o que saiu em cada dia, até onde chegou e por que não saiu. Docs: docs/historico-de-envios.md
import { computed, onUnmounted, ref, watch } from 'vue'
import { useElementVisibility } from '@vueuse/core'
import { searchPatients } from '@/api/patients'
import AppButton from '@/components/global/AppButton.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import SituationOverview from '@/components/global/SituationOverview.vue'
import PatientInitials from '@/components/pages/pacientes/PatientInitials.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import PatientSearch from '@/components/pages/pacientes/PatientSearch.vue'
import PatientSplit from '@/components/pages/pacientes/PatientSplit.vue'
import PatientSplitRow from '@/components/pages/pacientes/PatientSplitRow.vue'
import { usePermissions } from '@/composables/usePermissions'
import { dayLabel, timeHM } from '@/features/chat/chatFormat'
import MarketingPage from '@/features/marketing/components/MarketingPage.vue'
import MessageLogDetail from '@/features/marketing/components/MessageLogDetail.vue'
import RefreshButton from '@/features/marketing/components/RefreshButton.vue'
import StateNote from '@/features/marketing/components/StateNote.vue'
import { LOG_GROUPS, logOrigin, logSituation, type MessageLog } from '@/features/marketing/messageLog'
import { useMessageLogs } from '@/features/marketing/useMessageLogs'
import { useClinicStore } from '@/stores/clinic'
import { phoneLabel } from '@/utils/patientSituation'
import { apiMessage } from '@/utils/apiError'

const { can } = usePermissions()
const clinic = computed(() => useClinicStore().currentClinic || { name: 'Sua clínica' })
const { group, patient, logs, counts, mode, error, hasMore, isLoading, load, refresh } = useMessageLogs()
const heading = computed(() => patient.value?.name || LOG_GROUPS.find(({ key }) => key === group.value)?.label || 'Todas as mensagens')
const isBlank = computed(() => !mode.value && !error.value && !logs.value.length && !group.value && !patient.value)
const days = computed(() => {
  const found = new Map<string, MessageLog[]>()
  for (const log of logs.value) found.set(dayLabel(log.createdAt), [...(found.get(dayLabel(log.createdAt)) || []), log])
  return [...found]
})
const end = ref(null)
const endVisible = useElementVisibility(end)
watch([endVisible, mode], ([visible, busy]) => { if (visible && !busy && hasMore.value && !error.value) load('more') })

// ---- Busca ---- Acha a pessoa; ao tocar nela, a lista fica só com as mensagens dela.
interface Person { _id: string; name: string; phone?: string; countryCode?: string }
const search = ref('')
const people = ref<Person[] | null>(null) // null: buscando
const searchError = ref('')
const isSearching = computed(() => search.value.trim().length > 1)
let timer: ReturnType<typeof setTimeout>
let turn = 0
watch(search, text => {
  clearTimeout(timer)
  const mine = ++turn
  people.value = null
  searchError.value = ''
  if (!isSearching.value) return
  timer = setTimeout(async () => {
    try {
      const { data } = await searchPatients(text.trim())
      if (mine === turn) people.value = data.data || []
    } catch (reason) { if (mine === turn) { people.value = []; searchError.value = apiMessage(reason, 'Não foi possível buscar os pacientes.') } }
  }, 300)
})
onUnmounted(() => clearTimeout(timer))
function choose(person: Person) { patient.value = person; search.value = '' }
function clear() { if (patient.value) patient.value = null; else group.value = '' }

// ---- Aberta ---- No espaço largo a primeira já vem aberta; no estreito, só no toque.
const narrow = ref(false)
const selectedId = ref('')
const chosen = computed(() => logs.value.find(({ _id }) => _id === selectedId.value))
const current = computed(() => chosen.value || (narrow.value ? undefined : logs.value[0]))
const list = ref<{ $el: HTMLElement } | null>(null)
watch(isLoading, busy => { // lista nova começa do alto
  if (!busy) return
  selectedId.value = ''
  const box = list.value?.$el.querySelector('.card')
  if (box) box.scrollTop = 0
})
</script>

<template>
  <MarketingPage v-model:narrow="narrow" class="logs-page" title="Histórico de envios" subtitle="O que saiu, o que chegou e o que falhou." :is-open="Boolean(chosen)">
    <template #actions><RefreshButton label="Atualizar histórico" :run="refresh" /></template>

    <SituationOverview v-if="!isBlank" v-model="group" class="overview" :items="LOG_GROUPS" :counts="counts || undefined" :nouns="['mensagem', 'mensagens']" label="Mensagens por situação" />

    <div v-if="isBlank" class="blank"><StateNote title="Nenhuma mensagem ainda" text="Quando a clínica mandar a primeira mensagem pelo sistema, ela aparece aqui." /></div>
    <PatientSplit v-else class="split" :is-open="Boolean(chosen)" :is-single="!isLoading && !logs.length" back="Todas as mensagens" @back="selectedId = ''">
      <template #list>
        <PatientPanel ref="list" class="messages" :title="heading" flush :aria-busy="isLoading">
          <template #actions>
            <span class="tools">
              <AppButton v-if="group || patient" class="extra" size="sm" variant="outline" @click="clear">Limpar</AppButton>
              <PatientSearch v-if="can('pacientes.view')" :key="patient?._id" v-model="search" label="Buscar as mensagens de um paciente" />
            </span>
          </template>

          <template v-if="isSearching">
            <ul v-if="!people" aria-label="Buscando pacientes"><li v-for="n in 4" :key="n" class="waiting"><AppSkeleton width="40px" height="40px" border-radius="50%" /><span><AppSkeleton width="52%" height="14px" /><AppSkeleton width="34%" height="12px" /></span></li></ul>
            <StateNote v-else-if="!people.length" :title="searchError ? 'Não carregou' : 'Ninguém encontrado'" :text="searchError || `Nenhum paciente com “${search.trim()}”.`" />
            <ul v-else aria-label="Pacientes encontrados"><li v-for="person in people" :key="person._id"><PatientSplitRow is-one-line :title="person.name" :detail="phoneLabel({ phone: person.phone, countryCode: person.countryCode })" @click="choose(person)"><template #before><PatientInitials :name="person.name" /></template></PatientSplitRow></li></ul>
          </template>
          <ul v-else-if="isLoading" aria-label="Carregando mensagens"><li v-for="n in 8" :key="n" class="waiting"><AppSkeleton width="36px" height="14px" /><span><AppSkeleton :width="n % 2 ? '58%' : '44%'" height="14px" /><AppSkeleton width="70%" height="12px" /></span></li></ul>
          <StateNote v-else-if="error && !logs.length" role="alert" title="Não carregou" :text="error"><AppButton size="sm" variant="outline" @click="refresh">Tentar de novo</AppButton></StateNote>
          <StateNote v-else-if="!logs.length" title="Nada por aqui" :text="patient ? `A clínica ainda não mandou mensagem para ${patient.name}.` : 'Nenhuma mensagem está nessa situação.'" />
          <template v-else>
            <section v-for="[day, messages] in days" :key="day" :aria-label="day">
              <h3>{{ day }}</h3>
              <ul>
                <li v-for="log in messages" :key="log._id">
                  <PatientSplitRow is-one-line :title="log.patient?.name || 'Paciente excluído'" :detail="logOrigin(log)" :is-current="log._id === current?._id" @click="selectedId = log._id">
                    <template #before><time :datetime="log.createdAt">{{ timeHM(log.createdAt) }}</time></template>
                    <span class="situation"><i :style="{ background: logSituation(log).color }" />{{ logSituation(log).word }}</span>
                  </PatientSplitRow>
                </li>
              </ul>
            </section>
            <div ref="end" class="end">
              <AppButton v-if="error" size="sm" variant="outline" @click="load('more')">Não carregou. Tentar de novo</AppButton>
              <AppSkeleton v-else-if="hasMore" width="140px" height="14px" />
              <template v-else>{{ logs.length }} {{ logs.length === 1 ? 'mensagem' : 'mensagens' }}</template>
            </div>
          </template>
        </PatientPanel>
      </template>

      <MessageLogDetail v-if="current && !isLoading" :key="current._id" :log="current" :clinic="clinic" />
      <PatientPanel v-else title="" flush aria-hidden="true"><div class="ghost"><AppSkeleton width="120px" height="24px" /><AppSkeleton height="10px" border-radius="99px" /><AppSkeleton width="72%" height="150px" border-radius="12px" /></div></PatientPanel>
    </PatientSplit>
  </MarketingPage>
</template>

<style scoped>
.split { --split-list: max(400px, 44cqi); }
/* A busca aberta fica com a linha toda. */
.tools { display: flex; flex-shrink: 0; align-items: center; gap: var(--ds-space-2); }
.tools:has(.search) { flex: 1; }
.tools > .search { flex: 1; width: auto; }
.tools:has(.search) .extra, .messages:has(.search) :deep(header > div) { display: none; }
ul { margin: 0; padding: 0; list-style: none; }
h3 { position: sticky; z-index: 1; top: 0; margin: 0; padding: 6px var(--ds-space-4); background: var(--ds-surface-subtle); font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-muted); }
li + li { border-top: 1px solid var(--ds-border); }
time { flex: none; width: 44px; font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
/* Mesma largura em todas: as bolinhas ficam numa coluna só. */
.situation { display: flex; align-items: center; gap: 6px; width: 82px; font-size: var(--ds-font-sm); color: var(--ds-text-secondary); }
.situation i { flex: none; width: 8px; height: 8px; border-radius: 50%; }
.waiting { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 62px; padding: 10px var(--ds-space-4); }
.waiting span { display: grid; flex: 1; gap: 8px; }
/* Seis situações não cabem lado a lado no celular. */
@media (max-width: 768px) { .overview :deep(.groups) { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.end { display: grid; flex: none; place-items: center; min-height: 48px; border-top: 1px solid var(--ds-border); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.blank { padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.blank > * { border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
.ghost { display: grid; align-content: start; gap: var(--ds-space-4); padding: var(--ds-space-5); }
@container (max-width: 940px) { .split { --split-list: clamp(320px, 45cqi, 400px); } }
</style>

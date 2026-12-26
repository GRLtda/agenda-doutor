<script setup>
// Histórico de atividades: quem fez o quê, dia a dia. Tocar no registro mostra o que mudou.
import { computed, onMounted, ref, watch } from 'vue'
import { format, isToday, isYesterday } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppPagination from '@/components/global/AppPagination.vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import SettingsNote from '@/components/pages/configuracoes/SettingsNote.vue'
import SettingsWaiting from '@/components/pages/configuracoes/SettingsWaiting.vue'
import GalleryFilter from '@/components/pages/patients/GalleryFilter.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { useToast } from '@/lib/toast'
import { useAuditStore } from '@/stores/audit'
import { formatDateTime, formatTime } from '@/utils/format'

const toast = useToast()
const audit = useAuditStore()

// Quem já saiu da equipe continua no filtro: os registros da pessoa também continuam.
const person = ref('')
const entity = ref('all')
const people = computed(() => (audit.members.length ? [{ value: '', label: 'Todas' }, ...audit.members.map(({ _id, name, isFormer }) => ({ value: _id, label: isFormer ? `${name} (saiu)` : name }))] : []))
const entities = computed(() => (audit.displayOptions.entities?.length ? [{ value: 'all', label: 'Tudo' }, ...audit.displayOptions.entities] : []))
const inUse = computed(() => Number(Boolean(person.value)) + Number(entity.value !== 'all'))
function clear() { person.value = ''; entity.value = 'all' }

const page = ref(1)
const open = ref(null)
const top = ref(null)
async function load() {
  open.value = null
  const result = await audit.fetchLogs({ page: page.value, limit: 20, userId: person.value || undefined, entity: entity.value === 'all' ? undefined : entity.value })
  if (result && !result.success && audit.logs.length) toast.error(result.error)
}
async function goTo(value) {
  page.value = value
  await load()
  top.value?.scrollIntoView?.({ block: 'start' })
}
watch([person, entity], () => { page.value = 1; load() })
onMounted(async () => {
  load()
  const result = await audit.fetchMembers()
  if (result && !result.success) toast.error(result.error)
})

const KINDS = { created: 'Criado', updated: 'Atualizado', deleted: 'Excluído' }
function kindOf({ action = '', title = '' }) {
  if (/_(CREATE|IMPORT|CHECKOUT|APPLIED)$/.test(action)) return 'created'
  if (/_DELETE$/.test(action)) return 'deleted'
  if (action) return 'updated'
  if (/criad|cadastrad|aplicad/i.test(title)) return 'created'
  return /exclu/i.test(title) ? 'deleted' : 'updated'
}
// Nestes o título já diz tudo: "Saiu da equipe", "Removido da equipe".
const isPlain = ({ action }) => ['EMPLOYEE_LEAVE', 'EMPLOYEE_REMOVE', 'EMPLOYEE_INVITE_ACCEPT'].includes(action)
const isFilled = value => value !== null && value !== undefined

function dayLabel(date) {
  if (!date) return 'Sem data'
  if (isToday(date)) return 'Hoje'
  if (isYesterday(date)) return 'Ontem'
  return format(date, date.getFullYear() === new Date().getFullYear() ? "d 'de' MMMM" : "d 'de' MMMM 'de' yyyy", { locale: ptBR })
}
const days = computed(() => {
  const groups = new Map()
  for (const log of audit.logs) {
    const label = dayLabel(log.createdAt ? new Date(log.createdAt) : null)
    if (!groups.has(label)) groups.set(label, [])
    groups.get(label).push(log)
  }
  return [...groups]
})
</script>

<template>
  <Teleport defer to="#tab-actions">
    <GalleryFilter v-model:category="person" v-model:type="entity" no-period label="Filtrar histórico" category-label="Pessoa" type-label="O que mudou" :category-options="people" :type-options="entities" :count="inUse" @clear="clear" />
  </Teleport>
  <SettingsWaiting v-if="audit.isLoading && !audit.logs.length" title="Hoje" :rows="6" has-picture />
  <SettingsNote v-else-if="audit.error && !audit.logs.length" is-error title="O histórico não carregou" text="Confira a internet e tente de novo."><AppButton size="sm" variant="outline" @click="load">Tentar de novo</AppButton></SettingsNote>
  <SettingsNote v-else-if="!audit.logs.length && inUse" title="Nada com esse filtro"><AppButton size="sm" variant="outline" @click="clear">Limpar filtros</AppButton></SettingsNote>
  <SettingsNote v-else-if="!audit.logs.length" title="Nenhuma atividade registrada" text="Quando alguém criar, mudar ou excluir algo importante, o registro aparece aqui." />
  <div v-else ref="top" class="history" :class="{ 'is-loading': audit.isLoading }" :aria-busy="audit.isLoading">
    <PatientPanel v-for="[label, items] in days" :key="label" :title="label" flush class="day">
      <ul>
        <li v-for="log in items" :key="log._id">
          <component :is="log.displayChanges?.length ? 'button' : 'div'" class="audit-item" :type="log.displayChanges?.length ? 'button' : undefined" :aria-expanded="log.displayChanges?.length ? open === log._id : undefined" @click="log.displayChanges?.length && (open = open === log._id ? null : log._id)">
            <TeamAvatar :person="log.user" :size="36" />
            <span class="what">
              <strong><i v-if="!isPlain(log)" class="kind" :class="kindOf(log)" role="img" :aria-label="KINDS[kindOf(log)]" />{{ log.title }}</strong>
              <small>{{ log.description }}</small>
            </span>
            <time :datetime="log.createdAt" :title="formatDateTime(log.createdAt, '')">{{ formatTime(log.createdAt) }}</time>
            <AnimatedIcon v-if="log.displayChanges?.length" name="next" :size="14" class="arrow" />
            <span v-else class="arrow" />
          </component>
          <dl v-if="open === log._id" class="changes">
            <div v-for="(change, i) in log.displayChanges" :key="i" :class="{ long: change.isLongText }">
              <dt>{{ change.field }}</dt>
              <dd>
                <span v-if="isFilled(change.oldValue)" class="old"><b class="sr-only">Antes: </b>{{ change.oldValue }}</span>
                <span v-if="isFilled(change.oldValue) && isFilled(change.newValue)" class="to" aria-hidden="true">→</span>
                <span v-if="isFilled(change.newValue)" class="new"><b class="sr-only">Depois: </b>{{ change.newValue }}</span>
                <small v-if="change.description">{{ change.description }}</small>
              </dd>
            </div>
          </dl>
        </li>
      </ul>
    </PatientPanel>
    <AppPagination v-if="audit.pagination.pages > 1" :current-page="audit.pagination.page" :total-pages="audit.pagination.pages" :total-items="audit.pagination.total" :limit="audit.pagination.limit" @page-change="goTo" />
  </div>
</template>

<style scoped>
.history { display: flex; flex-direction: column; gap: var(--ds-space-4); transition: opacity .2s ease; }
.is-loading { opacity: .55; }
ul, dl, dd { margin: 0; padding: 0; list-style: none; }
li + li { border-top: 1px solid var(--ds-border); }
.audit-item { display: flex; align-items: center; gap: var(--ds-space-3); width: 100%; min-height: 64px; padding: 10px var(--ds-space-4); border: 0; background: none; font: inherit; font-size: var(--ds-font-base); text-align: left; color: inherit; }
button.audit-item { cursor: pointer; }
button.audit-item:hover { background: var(--ds-surface-subtle); }
button.audit-item:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; border-radius: var(--ds-radius-md); }
.what { flex: 1; min-width: 0; }
strong { display: flex; align-items: center; gap: 7px; font-weight: 600; }
small { display: block; margin-top: 2px; overflow-wrap: anywhere; font-size: var(--ds-font-sm); line-height: 1.45; color: var(--ds-text-muted); }
.kind { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--azul-principal); }
.kind.created { background: var(--ds-emerald-500); }
.kind.deleted { background: var(--ds-red-500); }
time { flex: none; font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.arrow { flex: none; width: 14px; color: var(--ds-text-subtle); transition: transform .2s var(--ds-ease-out); }
[aria-expanded='true'] > .arrow { transform: rotate(90deg); }
.changes { display: grid; gap: var(--ds-space-2); padding: 2px var(--ds-space-4) var(--ds-space-4) 64px; font-size: var(--ds-font-sm); }
.changes > div { display: grid; grid-template-columns: 140px minmax(0, 1fr); gap: 2px var(--ds-space-3); }
dt { color: var(--ds-text-muted); }
dd { display: flex; flex-wrap: wrap; gap: 2px 8px; min-width: 0; overflow-wrap: anywhere; }
dd small { width: 100%; }
.old, .to { color: var(--ds-text-muted); }
.new { font-weight: 500; }
.long dd { display: grid; }
.long .to { display: none; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@container (max-width: 520px) {
  .audit-item { align-items: flex-start; padding-inline: var(--ds-space-3); }
  .arrow { margin-top: 3px; }
  .changes { padding-inline: 60px var(--ds-space-3); }
  .changes > div { grid-template-columns: minmax(0, 1fr); }
}
@media (prefers-reduced-motion: reduce) { .arrow, .history { transition: none; } }
</style>

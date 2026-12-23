<script setup>
import { useToast } from 'vue-toastification'
import { computed, onMounted, ref, watch } from 'vue'
import { useAuditStore } from '@/stores/audit'
import { useEmployeesStore } from '@/stores/employees'
import { format, isToday, isYesterday } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  Activity,
  AlertCircle,
  Box,
  Calendar,
  CalendarMinus,
  ChevronDown,
  ClipboardList,
  Clock,
  FileText,
  Package,
  User,
} from 'lucide-vue-next'
import AppTableList from '@/components/global/AppTableList.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'

const toast = useToast()
const auditStore = useAuditStore()
const employeesStore = useEmployeesStore()

const selectedUserId = ref(undefined)
const selectedEntity = ref(undefined)
const currentPage = ref(1)
const expandedLogId = ref(null)

const logs = computed(() => auditStore.logs)
const pagination = computed(() => auditStore.pagination)

const userOptions = computed(() => {
  const users = employeesStore.activeEmployees.map((employee) => ({
    value: employee._id,
    label: employee.name,
  }))
  return [{ value: undefined, label: 'Todos os usuários' }, ...users]
})

const entityOptions = computed(() => [
  { value: undefined, label: 'Todos os tipos' },
  ...(auditStore.displayOptions.entities || []),
])

async function fetchData() {
  const result = await auditStore.fetchLogs({
    page: currentPage.value,
    limit: 20,
    userId: selectedUserId.value || undefined,
    entity: selectedEntity.value || undefined,
  })
  if (result && !result.success) toast.error(result.error)
}

onMounted(() => {
  fetchData()
  employeesStore.fetchEmployees()
})

function handlePageChange(newPage) {
  currentPage.value = newPage
  fetchData()
}

function applyFilters() {
  currentPage.value = 1
  fetchData()
}

watch(selectedUserId, applyFilters)
watch(selectedEntity, applyFilters)

function formatDateTime(dateString) {
  if (!dateString) return ''
  return format(new Date(dateString), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })
}

/** Hora curta à direita da linha: HH:mm no dia corrente, data fora dele. */
function formatShortTime(dateString) {
  if (!dateString) return ''
  const date = new Date(dateString)
  return isToday(date) ? format(date, 'HH:mm') : format(date, 'dd/MM')
}

function getEntityIcon(entity) {
  if (entity === 'Appointment') return Calendar
  if (entity === 'ScheduleBlock') return CalendarMinus
  if (entity === 'Patient') return User
  if (entity === 'Clinic') return FileText
  if (entity === 'ProdutoCatalogo') return Package
  if (entity === 'Lote') return Box
  if (entity === 'KitProcedimento') return ClipboardList
  if (entity === 'Movimentacao') return Activity
  if (entity === 'FacialPlanning') return ClipboardList
  return Clock
}

// ---------------------------------------------------------------- tipo de ação (criado/atualizado/excluído)

const ACTION_CHIPS = {
  created: 'Criado',
  updated: 'Atualizado',
  deleted: 'Excluído',
}

function getActionType(log) {
  const action = String(log.action || '')
  if (/_(CREATE|IMPORT|CHECKOUT|APPLIED)$/.test(action)) return 'created'
  if (/_(DELETE)$/.test(action)) return 'deleted'
  if (action) return 'updated'
  const title = String(log.title || '')
  if (/criad|cadastrad|aplicad/i.test(title)) return 'created'
  if (/exclu/i.test(title)) return 'deleted'
  return 'updated'
}

function getActionChipLabel(log) {
  return ACTION_CHIPS[getActionType(log)]
}

// ---------------------------------------------------------------- agrupamento por dia

const groupedLogs = computed(() => {
  const groups = []
  const index = new Map()

  for (const log of logs.value) {
    const date = log.createdAt ? new Date(log.createdAt) : null
    const key = date ? format(date, 'yyyy-MM-dd') : 'sem-data'
    let group = index.get(key)
    if (!group) {
      group = { key, label: dayLabel(date), items: [] }
      index.set(key, group)
      groups.push(group)
    }
    group.items.push(log)
  }
  return groups
})

function dayLabel(date) {
  if (!date) return 'Sem data'
  if (isToday(date)) return 'Hoje'
  if (isYesterday(date)) return 'Ontem'
  return format(date, "d 'de' MMMM 'de' yyyy", { locale: ptBR })
}

function hasChanges(log) {
  return Array.isArray(log.displayChanges) && log.displayChanges.length > 0
}

function toggleExpand(log) {
  if (!hasChanges(log)) return
  expandedLogId.value = expandedLogId.value === log._id ? null : log._id
}
</script>

<template>
  <div class="audit-scroll">
    <AppTableList
      :loading="auditStore.isLoading && logs.length === 0"
      :is-empty="logs.length === 0"
      empty-title="Nenhuma atividade registrada"
      empty-message="Quando alguém criar, atualizar ou remover algo importante, o registro aparece aqui."
      :pagination="pagination"
      @page-change="handlePageChange"
    >
      <template #filters>
        <div class="filter-group">
          <StyledSelect
            v-model="selectedUserId"
            prefix="Usuário:"
            :options="userOptions"
            :loading="employeesStore.isLoading"
          />
          <StyledSelect v-model="selectedEntity" prefix="Tipo:" :options="entityOptions" />
        </div>
      </template>

      <template #header-info>
        <div class="retention-info" title="O sistema mantém registros dos últimos 30 dias">
          <AlertCircle :size="14" />
          <span>Histórico de 30 dias</span>
        </div>
      </template>

      <ul class="audit-groups">
        <li v-for="group in groupedLogs" :key="group.key" class="audit-group">
          <h3 class="group-day">{{ group.label }}</h3>
          <ul class="group-items">
            <li v-for="log in group.items" :key="log._id" class="audit-item-wrapper">
              <div
                class="audit-item"
                :class="{
                  'is-expandable': hasChanges(log),
                  'is-expanded': expandedLogId === log._id,
                }"
                @click="toggleExpand(log)"
              >
                <span class="log-icon" aria-hidden="true">
                  <component :is="getEntityIcon(log.entity)" :size="17" />
                </span>

                <div class="log-content">
                  <div class="log-title-row">
                    <span class="log-title">{{ log.title }}</span>
                    <span class="action-chip" :class="`is-${getActionType(log)}`">{{ getActionChipLabel(log) }}</span>
                    <!-- Sem rótulo de entidade depois do chip: ele já está no
                         ícone, no título ("Agendamento atualizado") e na
                         descrição ("atualizou um agendamento"). Repetir só polui. -->
                  </div>
                  <p class="log-description">{{ log.description }}</p>
                  <p class="log-user">
                    <span class="log-user-initial" aria-hidden="true">{{ log.user?.name?.charAt(0) || '?' }}</span>
                    {{ log.user?.name || 'Usuário' }}
                  </p>
                </div>

                <div class="log-meta">
                  <span class="log-time" :title="formatDateTime(log.createdAt)">{{ formatShortTime(log.createdAt) }}</span>
                  <ChevronDown
                    v-if="hasChanges(log)"
                    :size="16"
                    class="expand-icon"
                  />
                </div>
              </div>

              <Transition name="expand">
                <div v-if="expandedLogId === log._id" class="changes">
                  <p class="changes-title">O que mudou</p>
                  <ul class="changes-list">
                    <li v-for="(change, index) in log.displayChanges" :key="index" class="change-item">
                      <span class="change-field">{{ change.field }}</span>
                      <span class="change-values" :class="{ 'is-long-text': change.isLongText }">
                        <span v-if="change.oldValue !== null && change.oldValue !== undefined" class="change-chip is-old">
                          {{ change.oldValue }}
                        </span>
                        <span
                          v-if="
                            change.oldValue !== null &&
                            change.oldValue !== undefined &&
                            change.newValue !== null &&
                            change.newValue !== undefined
                          "
                          class="change-arrow"
                          aria-hidden="true"
                        >
                          →
                        </span>
                        <span v-if="change.newValue !== null && change.newValue !== undefined" class="change-chip is-new">
                          {{ change.newValue }}
                        </span>
                      </span>
                      <span v-if="change.description" class="change-description">{{ change.description }}</span>
                    </li>
                  </ul>
                </div>
              </Transition>
            </li>
          </ul>
        </li>
      </ul>
    </AppTableList>
  </div>
</template>

<style scoped>
.audit-scroll {
  /* Preenche o corpo do modal/da tela: a lista rola por dentro e a paginação fica presa embaixo */
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.filter-group {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}
.filter-group :deep(.form-group) {
  margin-bottom: 0;
}
.filter-group :deep(.select-button) {
  min-width: 180px; /* visual, altura e raio vêm de .ds-control */
}

/* Feed agrupado por dia: um cartão por dia, itens separados por fio */
.audit-groups {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  list-style: none;
  margin: 0;
  padding: 0.5rem;
}
.audit-group {
  background: var(--ds-surface);
  border: 1px solid var(--ds-border-subtle);
  border-radius: var(--ds-radius-lg);
  overflow: hidden;
}
.group-day {
  background: var(--ds-surface-muted);
  color: var(--ds-text-muted);
  font-size: var(--ds-font-xs);
  font-weight: 700;
  letter-spacing: 0.06em;
  margin: 0;
  padding: 0.5rem 1rem;
  text-transform: uppercase;
}
.group-items {
  list-style: none;
  margin: 0;
  padding: 0;
}
.group-items > li + li {
  border-top: 1px solid var(--ds-border-subtle);
}

.audit-item-wrapper:focus-within {
  box-shadow: var(--ds-ring);
}

.audit-item {
  align-items: flex-start;
  display: flex;
  gap: 0.75rem;
  padding: 0.8rem 1rem;
}
.audit-item.is-expandable {
  cursor: pointer;
}
.audit-item.is-expandable:hover {
  background: var(--ds-surface-subtle);
}
.audit-item.is-expanded {
  border-bottom: 1px solid var(--ds-border-subtle);
}

.log-icon {
  align-items: center;
  background: var(--ds-surface-brand);
  border-radius: var(--ds-radius-full);
  color: var(--azul-principal);
  display: inline-flex;
  flex-shrink: 0;
  height: 34px;
  justify-content: center;
  width: 34px;
}

.log-content {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}
.log-title-row {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.log-title {
  color: var(--ds-text);
  font-size: var(--ds-font-md);
  font-weight: 600;
}
.action-chip {
  border-radius: var(--ds-radius-full);
  font-size: var(--ds-font-xs);
  font-weight: 700;
  padding: 0.05rem 0.5rem;
}
.action-chip.is-created {
  background: var(--ds-success-bg);
  color: var(--ds-success-text);
}
.action-chip.is-updated {
  background: var(--ds-brand-75);
  color: var(--ds-brand-700);
}
.action-chip.is-deleted {
  background: var(--ds-danger-bg);
  color: var(--ds-danger-text);
}
.log-description {
  color: var(--ds-text-secondary);
  font-size: var(--ds-font-base);
  line-height: 1.45;
  margin: 0;
  overflow-wrap: anywhere;
}
.log-user {
  align-items: center;
  color: var(--ds-text-muted);
  display: flex;
  font-size: var(--ds-font-sm);
  gap: 0.35rem;
  margin: 0;
}
.log-user-initial {
  align-items: center;
  background: var(--ds-surface-brand);
  border-radius: var(--ds-radius-full);
  color: var(--azul-principal);
  display: inline-flex;
  flex-shrink: 0;
  font-size: var(--ds-font-xs);
  font-weight: 700;
  height: 18px;
  justify-content: center;
  width: 18px;
}
.log-time-mobile {
  display: none;
}

.log-meta {
  align-items: center;
  color: var(--ds-text-muted);
  display: flex;
  flex-shrink: 0;
  font-size: var(--ds-font-sm);
  gap: 0.5rem;
  padding-top: 2px;
  white-space: nowrap;
}
.expand-icon {
  color: var(--ds-slate-400);
  transition: transform var(--ds-duration-base) var(--ds-ease);
}
.audit-item.is-expanded .expand-icon {
  transform: rotate(180deg);
}

/* Expansão: o que mudou, com chips antigo → novo */
.changes {
  overflow: hidden;
  padding: 0.25rem 1rem 1rem calc(1rem + 34px + 0.75rem);
}
.changes-title {
  color: var(--ds-text-muted);
  font-size: var(--ds-font-xs);
  font-weight: 700;
  letter-spacing: 0.06em;
  margin: 0 0 0.6rem;
  text-transform: uppercase;
}
.changes-list {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  list-style: none;
  margin: 0;
  padding: 0;
}
.change-item {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}
.change-field {
  color: var(--ds-text-secondary);
  font-size: var(--ds-font-xs);
  font-weight: 700;
}
.change-values {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.change-chip {
  border-radius: 0.4rem;
  font-size: var(--ds-font-sm);
  line-height: 1.5;
  max-width: 100%;
  overflow-wrap: anywhere;
  padding: 0.15rem 0.5rem;
  white-space: pre-wrap;
}
.change-chip.is-old {
  background: var(--ds-danger-bg);
  color: var(--ds-danger-text);
  text-decoration: line-through;
}
.change-chip.is-new {
  background: var(--ds-success-bg);
  color: var(--ds-success-text);
}
.change-values.is-long-text .change-chip {
  border: 1px solid var(--ds-border-subtle);
  display: block;
  line-height: 1.55;
  max-height: 220px;
  overflow: auto;
  text-decoration: none;
  white-space: pre-wrap;
  width: 100%;
}
.change-arrow {
  color: var(--ds-text-muted);
}
.change-description {
  color: var(--ds-text-muted);
  font-size: var(--ds-font-sm);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.expand-enter-active {
  animation: expand-in var(--ds-duration-slow) var(--ds-ease);
  overflow: hidden;
}
.expand-leave-active {
  animation: expand-in var(--ds-duration-slow) var(--ds-ease) reverse;
  overflow: hidden;
}
@keyframes expand-in {
  from {
    max-height: 0;
    opacity: 0;
  }
  to {
    max-height: 500px;
    opacity: 1;
  }
}

.retention-info {
  align-items: center;
  background: var(--ds-surface-muted);
  border-radius: var(--ds-radius-full);
  color: var(--ds-text-muted);
  cursor: help;
  display: flex;
  font-size: var(--ds-font-xs);
  gap: 0.5rem;
  margin-left: auto;
  padding: 0.35rem 0.75rem;
}
.retention-info:hover {
  background: var(--ds-border-subtle);
  color: var(--ds-text-secondary);
}

@media (max-width: 768px) {
  /* Mesmo modelo do desktop: neutraliza o achatar mobile do AppTableList */
  .audit-scroll :deep(.app-table-list-container) {
    border: 1px solid var(--ds-border-subtle);
    border-radius: var(--ds-radius-lg);
    background: var(--ds-surface);
    overflow: hidden;
  }
  .audit-scroll :deep(.filters-header) {
    flex-direction: column;
    align-items: stretch;
    padding: 0.75rem 0.85rem;
    gap: 0.6rem;
  }
  .audit-scroll :deep(.filters-content) {
    flex-direction: row;
    width: auto;
    flex: 1;
    min-width: 0;
  }
  /* Informação continua na DIREITA como no desktop (nunca centralizada):
     quando quebra para a linha de baixo, encosta na margem direita. */
  .audit-scroll :deep(.header-info) {
    width: 100%;
    justify-content: flex-end;
  }
  /* Um filtro por linha: lado a lado, o "Tipo" saía da tela. */
  .filter-group {
    flex-direction: column;
    flex-wrap: nowrap;
    width: 100%;
    min-width: 0;
    gap: 0.5rem;
  }
  .filter-group :deep(.form-group) {
    width: 100%;
    min-width: 0;
    margin-bottom: 0;
  }
  .filter-group :deep(.select-button) {
    min-width: 0;
    width: 100%;
  }
  .retention-info {
    margin-left: 0;
    width: fit-content;
  }
  /* Paginação discreta, mesma cor do card (sem faixa destoante) */
  .audit-scroll :deep(.pagination-container) {
    background: var(--ds-surface);
    border-top: 1px solid var(--ds-border-subtle);
  }
  .audit-item {
    padding: 0.85rem 0.85rem;
    gap: 0.65rem;
  }
  .changes {
    padding: 0.25rem 0.85rem 1rem calc(0.85rem + 34px + 0.65rem);
  }
}

@media (prefers-reduced-motion: reduce) {
  .expand-enter-active,
  .expand-leave-active {
    animation: none;
  }
  .expand-icon {
    transition: none;
  }
}
</style>

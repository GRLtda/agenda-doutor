<script setup lang="ts">
// O funil em lista: a mesma tabela da lista de Atendimentos. Só no computador.
import { Activity, Bell, Settings, Tag, UserRound } from 'lucide-vue-next'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppTableList from '@/components/global/AppTableList.vue'
import { usePermissions } from '@/composables/usePermissions'
import { cardAlerts, money, phoneText, stageLabel } from '../funnel'
import { stageIcon, stageVars } from '../stages'
import type { FunnelCard } from '../funnel'

defineProps<{ cards: FunnelCard[]; now: number }>()
const emit = defineEmits<{ open: [id: string]; schedule: [card: FunnelCard] }>()
const { can } = usePermissions()
</script>

<template>
  <div class="list-container">
    <AppTableList :is-empty="!cards.length" empty-title="Ninguém encontrado" empty-message="Tente ajustar a busca ou o filtro." :hide-header="true">
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th><div class="th-content"><UserRound :size="16" /> Pessoa</div></th>
              <th><div class="th-content centered"><Activity :size="16" /> Etapa</div></th>
              <th><div class="th-content centered"><Bell :size="16" /> Situação</div></th>
              <th><div class="th-content centered"><Tag :size="16" /> Interesse</div></th>
              <th><div class="th-content centered"><Settings :size="16" /> Ações</div></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="card in cards" :key="card.id" @click="emit('open', card.id)">
              <td>
                <div class="patient-cell">
                  <div class="patient-avatar-sm">{{ card.name.charAt(0).toUpperCase() }}</div>
                  <div class="patient-info-col"><button type="button" @click.stop="emit('open', card.id)">{{ card.name }}</button><span>{{ phoneText(card) }}</span></div>
                </div>
              </td>
              <td class="cell-center"><span class="status-badge-list" :style="stageVars(card.stage)"><component :is="stageIcon(card.stage)" :size="14" aria-hidden="true" /> {{ stageLabel(card.stage) }}</span></td>
              <td class="cell-center"><span v-for="alert in cardAlerts(card, now)" :key="alert.text" class="situation">{{ alert.text }}</span></td>
              <td class="cell-center"><div class="datetime-cell"><span>{{ card.interest || 'Não anotado' }}</span><small v-if="card.valueCents">{{ money(card.valueCents) }}</small></div></td>
              <td class="cell-center" @click.stop>
                <AppDropdownActions menu-width="190px">
                  <template #default="{ close }">
                    <button type="button" class="dropdown-item" @click="close(); emit('open', card.id)">Ver detalhes</button>
                    <RouterLink v-if="card.conversationId && can('chat.read')" class="dropdown-item" :to="`/marketing/chat?c=${card.conversationId}`">Conversar</RouterLink>
                    <button v-if="card.patientId && can('atendimentos.create')" type="button" class="dropdown-item" @click="close(); emit('schedule', card)">Agendar</button>
                  </template>
                </AppDropdownActions>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppTableList>
  </div>
</template>

<style scoped>
.list-container { display: flex; flex-direction: column; width: 100%; height: calc(100vh - 220px); overflow: hidden; border-radius: 0.75rem; background: var(--branco); }
.table-wrapper { flex: 1; overflow: auto; }
table { width: 100%; border-collapse: collapse; }
th { position: sticky; top: 0; z-index: 10; padding: 1rem; border-bottom: 1px solid var(--ds-slate-200); background: var(--ds-slate-50); font-size: 0.85rem; font-weight: 600; text-align: left; color: var(--ds-slate-500); }
.th-content { display: flex; align-items: center; gap: 0.5rem; }
.th-content.centered { justify-content: center; }
.th-content svg { color: var(--ds-slate-400); }
td { padding: 1rem; border-bottom: 1px solid var(--ds-slate-100); font-size: 0.95rem; color: var(--ds-slate-700); }
tbody tr { cursor: pointer; transition: background 0.1s; }
tbody tr:hover { background: var(--ds-slate-50); }
.cell-center { text-align: center; }
.patient-cell { display: flex; align-items: center; gap: 0.75rem; }
.patient-avatar-sm { display: flex; flex-shrink: 0; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 50%; background: var(--ds-brand-75); font-size: 0.8rem; font-weight: 600; color: var(--ds-blue-500); }
.patient-info-col { display: flex; flex-direction: column; align-items: flex-start; gap: 0.125rem; min-width: 0; }
.patient-info-col button { padding: 0; border: 0; background: none; font: inherit; font-weight: 600; text-align: left; color: var(--ds-slate-800); cursor: pointer; }
.patient-info-col button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
.patient-info-col span, .datetime-cell small { font-size: 0.8rem; color: var(--ds-slate-500); }
.status-badge-list { display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.25rem 0.6rem; border-radius: 9999px; background: var(--column-bg); font-size: 0.8rem; font-weight: 600; white-space: nowrap; color: color-mix(in srgb, var(--column-color) 72%, var(--ds-black)); }
.situation { display: block; font-size: 0.875rem; }
.datetime-cell { display: flex; flex-direction: column; align-items: center; }
</style>

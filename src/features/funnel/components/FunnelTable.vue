<script setup lang="ts">
// O mesmo funil em lista, no desenho da lista de Atendimentos. Só no computador.
import ChatAvatar from '@/features/chat/components/ChatAvatar.vue'
import { cardAlerts, money, stageLabel } from '../funnel'
import { stageIcon, stageVars } from '../stages'
import type { FunnelCard } from '../funnel'

defineProps<{ cards: FunnelCard[]; now: number }>()
const emit = defineEmits<{ open: [id: string] }>()
</script>

<template>
  <div class="funnel-table ds-scroll">
    <table>
      <thead><tr><th>Pessoa</th><th>Etapa</th><th>Situação</th><th>Interesse</th><th class="is-number">Valor</th></tr></thead>
      <tbody>
        <tr v-for="card in cards" :key="card.id" @click="emit('open', card.id)">
          <td><div class="funnel-table__who"><ChatAvatar :name="card.name" :photo-url="card.photoUrl || ''" :size="34" /><div><button type="button" @click.stop="emit('open', card.id)">{{ card.name }}</button><small>{{ card.phoneFormatted || 'Sem celular' }}</small></div></div></td>
          <td><span class="funnel-table__stage" :style="stageVars(card.stage)"><component :is="stageIcon(card.stage)" :size="14" aria-hidden="true" />{{ stageLabel(card.stage) }}</span></td>
          <td><span v-for="alert in cardAlerts(card, now)" :key="alert.text" class="funnel-table__alert" :class="`is-${alert.tone}`">{{ alert.text }}</span></td>
          <td>{{ card.interest || '' }}</td>
          <td class="is-number"><strong>{{ money(card.valueCents) }}</strong></td>
        </tr>
      </tbody>
    </table>
    <p v-if="!cards.length">Ninguém para mostrar aqui.</p>
  </div>
</template>

<style scoped>
.funnel-table { flex: 1; min-height: 0; overflow: auto; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-lg); background: var(--ds-surface); }
.funnel-table table { width: 100%; border-collapse: collapse; font-size: var(--ds-font-sm); }
.funnel-table th { position: sticky; top: 0; z-index: 1; padding: var(--ds-space-3) var(--ds-space-4); border-bottom: 1px solid var(--ds-border); background: var(--ds-surface-subtle); font-weight: 600; text-align: left; color: var(--ds-text-muted); }
.funnel-table td { padding: var(--ds-space-3) var(--ds-space-4); border-bottom: 1px solid var(--ds-slate-100); color: var(--ds-text-secondary); }
.funnel-table tbody tr { cursor: pointer; }
.funnel-table tbody tr:hover { background: var(--ds-surface-subtle); }
.funnel-table .is-number { text-align: right; white-space: nowrap; }
.funnel-table p { margin: 0; padding: var(--ds-space-10); font-size: var(--ds-font-sm); text-align: center; color: var(--ds-text-muted); }
.funnel-table__who { display: flex; align-items: center; gap: var(--ds-space-3); }
.funnel-table__who > div { display: flex; flex-direction: column; align-items: flex-start; }
.funnel-table__who button { padding: 0; border: 0; background: none; font: inherit; font-weight: 600; text-align: left; color: var(--ds-text); cursor: pointer; }
.funnel-table__who button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
.funnel-table__who small { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.funnel-table__stage { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: var(--ds-radius-full); background: var(--stage-bg); font-size: var(--ds-font-xs); font-weight: 600; white-space: nowrap; color: var(--stage); }
.funnel-table__alert { display: block; font-size: var(--ds-font-xs); font-weight: 600; }
.funnel-table__alert.is-danger { color: var(--ds-danger-text); }
.funnel-table__alert.is-warning { color: var(--ds-warning-text); }
.funnel-table__alert.is-info { color: var(--ds-brand-700); }
.funnel-table__alert.is-success { color: var(--ds-success-text); }
</style>

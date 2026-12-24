<script setup lang="ts">
// Cartão do quadro. Clique abre os detalhes; no computador também dá para arrastar.
import { computed } from 'vue'
import ChatAvatar from '@/features/chat/components/ChatAvatar.vue'
import { cardAlerts, money } from '../funnel'
import type { FunnelCard } from '../funnel'

const props = withDefaults(defineProps<{ card: FunnelCard; now: number; draggable?: boolean }>(), { draggable: false })
const emit = defineEmits<{ open: []; dragstart: [event: DragEvent]; dragend: [] }>()
const alerts = computed(() => cardAlerts(props.card, props.now))
const value = computed(() => money(props.card.valueCents))
</script>

<template>
  <button type="button" class="funnel-card" :draggable="draggable" @click="emit('open')" @dragstart="emit('dragstart', $event)" @dragend="emit('dragend')">
    <span class="funnel-card__top">
      <ChatAvatar :name="card.name" :photo-url="card.photoUrl || ''" :size="32" />
      <span class="funnel-card__who">
        <strong>{{ card.name }}</strong>
        <small>{{ card.interest || card.phoneFormatted || 'Sem interesse anotado' }}</small>
      </span>
    </span>
    <span v-if="alerts.length || value" class="funnel-card__bottom">
      <span v-for="alert in alerts" :key="alert.text" class="funnel-card__alert" :class="`is-${alert.tone}`">{{ alert.text }}</span>
      <span v-if="value" class="funnel-card__value">{{ value }}</span>
    </span>
  </button>
</template>

<style scoped>
.funnel-card { display: flex; flex-direction: column; gap: var(--ds-space-2); width: 100%; padding: var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-control); background: var(--ds-surface); color: var(--ds-text); font: inherit; text-align: left; cursor: pointer; }
.funnel-card:hover { border-color: var(--ds-brand-200); }
.funnel-card:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
.funnel-card[draggable='true']:active { cursor: grabbing; }
.funnel-card__top { display: flex; align-items: center; gap: var(--ds-space-2); min-width: 0; }
.funnel-card__who { display: flex; flex-direction: column; min-width: 0; }
.funnel-card__who strong, .funnel-card__who small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.funnel-card__who strong { font-size: var(--ds-font-sm); font-weight: 600; }
.funnel-card__who small { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.funnel-card__bottom { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.funnel-card__alert { padding: 2px 8px; border-radius: var(--ds-radius-full); font-size: var(--ds-font-xs); font-weight: 600; }
.is-danger { background: var(--ds-danger-bg); color: var(--ds-danger-text); }
.is-warning { background: var(--ds-warning-bg); color: var(--ds-warning-text); }
.is-info { background: var(--ds-brand-75); color: var(--ds-brand-700); }
.is-success { background: var(--ds-success-bg); color: var(--ds-success-text); }
.funnel-card__value { margin-left: auto; font-size: var(--ds-font-xs); font-weight: 700; color: var(--ds-text-secondary); }
</style>

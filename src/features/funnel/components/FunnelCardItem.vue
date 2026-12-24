<script setup lang="ts">
// Cartão do quadro, no desenho do cartão de Atendimentos: quem é, aviso e uma ação. Clique abre os detalhes.
import { computed } from 'vue'
import { CalendarPlus, Clock, MessageCircle } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import ChatAvatar from '@/features/chat/components/ChatAvatar.vue'
import { usePermissions } from '@/composables/usePermissions'
import { cardAlerts, money } from '../funnel'
import type { FunnelCard } from '../funnel'

const props = withDefaults(defineProps<{ card: FunnelCard; now: number; draggable?: boolean }>(), { draggable: false })
const emit = defineEmits<{ open: []; schedule: []; dragstart: [event: DragEvent]; dragend: [] }>()
const { can } = usePermissions()
const alerts = computed(() => cardAlerts(props.card, props.now))
const value = computed(() => money(props.card.valueCents))
// Uma ação por cartão: a que resolve o aviso.
const action = computed(() => {
  const { card } = props
  if (card.missedAt && card.stage === 'talking' && !card.waitingSince && card.patientId && can('atendimentos.create')) return 'schedule'
  return card.conversationId && card.stage !== 'won' && can('chat.read') ? 'chat' : ''
})
</script>

<template>
  <article class="funnel-card" :class="{ 'is-draggable': draggable }" :draggable="draggable" @click="emit('open')" @dragstart="emit('dragstart', $event)" @dragend="emit('dragend')">
    <div class="funnel-card__top">
      <ChatAvatar :name="card.name" :photo-url="card.photoUrl || ''" :size="34" />
      <div class="funnel-card__who">
        <button type="button" :title="card.name" @click.stop="emit('open')">{{ card.name }}</button>
        <small>{{ card.phoneFormatted || 'Sem celular' }}</small>
      </div>
    </div>
    <div v-if="card.interest || value" class="funnel-card__deal"><span>{{ card.interest || 'Orçamento' }}</span><strong v-if="value">{{ value }}</strong></div>
    <div v-if="alerts.length" class="funnel-card__alerts">
      <span v-for="alert in alerts" :key="alert.text" :class="`is-${alert.tone}`"><Clock :size="12" aria-hidden="true" />{{ alert.text }}</span>
    </div>
    <div v-if="action" class="funnel-card__foot" @click.stop>
      <AppButton v-if="action === 'schedule'" size="sm" variant="warning" @click="emit('schedule')"><CalendarPlus :size="15" aria-hidden="true" /> Remarcar</AppButton>
      <AppButton v-else size="sm" :variant="card.waitingSince ? 'primary' : 'outline'" :to="`/marketing/chat?c=${card.conversationId}`"><MessageCircle :size="15" aria-hidden="true" /> {{ card.waitingSince ? 'Responder' : 'Conversar' }}</AppButton>
    </div>
  </article>
</template>

<style scoped>
.funnel-card { display: flex; flex-direction: column; gap: 10px; padding: var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-control); background: var(--ds-surface); box-shadow: 0 1px 2px color-mix(in srgb, var(--ds-black) 4%, transparent); cursor: pointer; transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease; }
.funnel-card:hover { transform: translateY(-1px); border-color: var(--ds-slate-300); box-shadow: 0 4px 12px color-mix(in srgb, var(--ds-black) 8%, transparent); }
.funnel-card:focus-within { border-color: var(--ds-border-focus); }
.funnel-card.is-draggable { cursor: grab; }
.funnel-card.is-draggable:active { cursor: grabbing; }
.funnel-card__top { display: flex; align-items: center; gap: var(--ds-space-2); min-width: 0; }
.funnel-card__who { display: flex; flex-direction: column; min-width: 0; }
.funnel-card__who button { padding: 0; border: 0; outline: 0; background: none; font: inherit; font-size: var(--ds-font-sm); font-weight: 600; text-align: left; color: var(--ds-text); cursor: inherit; }
.funnel-card__who button:focus-visible { text-decoration: underline; }
.funnel-card__who button, .funnel-card__who small, .funnel-card__deal span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.funnel-card__who small { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.funnel-card__deal { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-2); padding: 6px 8px; border-radius: 6px; background: var(--ds-surface-subtle); font-size: var(--ds-font-xs); color: var(--ds-text-secondary); }
.funnel-card__deal strong { flex-shrink: 0; font-weight: 700; color: var(--ds-text); }
.funnel-card__alerts { display: flex; flex-wrap: wrap; gap: 6px; }
.funnel-card__alerts span { display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border: 1px solid transparent; border-radius: 6px; font-size: var(--ds-font-xs); font-weight: 600; }
.funnel-card__alerts svg { flex-shrink: 0; }
.funnel-card__alerts .is-danger { border-color: var(--ds-danger-border); background: var(--ds-danger-bg); color: var(--ds-danger-text); }
.funnel-card__alerts .is-warning { border-color: var(--ds-warning-border); background: var(--ds-warning-bg); color: var(--ds-warning-text); }
.funnel-card__alerts .is-info { border-color: var(--ds-brand-200); background: var(--ds-brand-75); color: var(--ds-brand-700); }
.funnel-card__alerts .is-success { border-color: var(--ds-success-border); background: var(--ds-success-bg); color: var(--ds-success-text); }
.funnel-card__foot { padding-top: 10px; border-top: 1px solid var(--ds-slate-100); cursor: default; }
.funnel-card__foot > * { width: 100%; justify-content: center; }
@media (prefers-reduced-motion: reduce) { .funnel-card { transition: none; } .funnel-card:hover { transform: none; } }
</style>

<script setup lang="ts">
// Cartão do funil, no mesmo BoardCard de Atendimentos: há quanto tempo espera, quem é, o que quer, valor e a próxima ação.
import { computed } from 'vue'
import { CalendarPlus, MessageCircle } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import BoardCard from '@/components/global/BoardCard.vue'
import { usePermissions } from '@/composables/usePermissions'
import { cardLead, money, phoneText } from '../funnel'
import { stageColor, toneColor } from '../stages'
import type { FunnelCard } from '../funnel'

const props = defineProps<{ card: FunnelCard; now: number }>()
const emit = defineEmits<{ open: []; schedule: [] }>()
const { can } = usePermissions()
const top = computed(() => cardLead(props.card, props.now))
const value = computed(() => (can('financeiro.valores') ? money(props.card.valueCents) : ''))
// Uma ação por cartão: a que resolve o aviso.
const action = computed(() => {
  const { card } = props
  if (card.missedAt && card.stage === 'talking' && !card.waitingSince && card.patientId && can('atendimentos.create')) return 'schedule'
  return card.conversationId && card.stage !== 'won' && can('chat.read') ? 'chat' : 'open'
})
</script>

<template>
  <BoardCard class="funnel-card" :lead="top.lead" :hint="top.hint" :name="card.name" :color="toneColor(top.tone, stageColor(card.stage))" @click="emit('open')">
    <span class="line"><span :title="card.interest || undefined">{{ card.interest || phoneText(card) }}</span><b v-if="value">{{ value }}</b></span>
    <span v-if="top.also" class="line">{{ top.also }}</span>
    <template #footer>
      <AppButton v-if="action === 'schedule'" size="sm" variant="warning" @click.stop="emit('schedule')"><CalendarPlus :size="16" aria-hidden="true" /> Remarcar</AppButton>
      <!-- draggable: sem isto o navegador arrasta o link no lugar do cartão. -->
      <AppButton v-else-if="action === 'chat'" size="sm" draggable="false" :variant="card.waitingSince ? 'primary' : 'default'" :to="`/marketing/chat?c=${card.conversationId}`" @click.stop><MessageCircle :size="16" aria-hidden="true" /> {{ card.waitingSince ? 'Responder' : 'Conversar' }}</AppButton>
      <AppButton v-else size="sm" variant="default" @click.stop="emit('open')">Ver detalhes</AppButton>
    </template>
  </BoardCard>
</template>

<style scoped>
.line { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 6px; min-width: 0; margin-top: 2px; font-size: var(--ds-font-xs); line-height: 1.25; color: var(--ds-text-muted); }
/* O valor só desce quando o interesse não cabe ao lado dele. */
.line span { display: -webkit-box; overflow: hidden; max-width: 100%; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow-wrap: anywhere; }
.line b { flex-shrink: 0; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--ds-text); }
</style>

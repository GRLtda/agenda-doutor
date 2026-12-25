<script setup lang="ts">
// Cartão do quadro: o mesmo bloco de Atendimentos (AppointmentsView). Clique abre os detalhes.
import { computed, ref } from 'vue'
import { Bell, CalendarPlus, Clock, MessageCircle, Tag } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import { usePermissions } from '@/composables/usePermissions'
import { cardAlerts, money, phoneText } from '../funnel'
import type { FunnelCard } from '../funnel'

const props = withDefaults(defineProps<{ card: FunnelCard; now: number; draggable?: boolean }>(), { draggable: false })
const emit = defineEmits<{ open: []; schedule: []; dragstart: [event: DragEvent]; dragend: [] }>()
const { can } = usePermissions()
const photoFailed = ref(false)
const alerts = computed(() => cardAlerts(props.card, props.now))
const urgent = computed(() => alerts.value.filter(alert => ['danger', 'warning'].includes(alert.tone)))
const calm = computed(() => alerts.value.filter(alert => !['danger', 'warning'].includes(alert.tone)))
const value = computed(() => money(props.card.valueCents))
// Uma ação por cartão: a que resolve o aviso.
const action = computed(() => {
  const { card } = props
  if (card.missedAt && card.stage === 'talking' && !card.waitingSince && card.patientId && can('atendimentos.create')) return 'schedule'
  return card.conversationId && card.stage !== 'won' && can('chat.read') ? 'chat' : 'open'
})
</script>

<template>
  <article class="funnel-card" :class="{ 'is-draggable': draggable }" :draggable="draggable" @click="emit('open')" @dragstart="emit('dragstart', $event)" @dragend="emit('dragend')">
    <div class="patient-info">
      <div class="patient-avatar">
        <img v-if="card.photoUrl && !photoFailed" :src="card.photoUrl" alt="" referrerpolicy="no-referrer" @error="photoFailed = true" />
        <template v-else>{{ card.name.charAt(0).toUpperCase() }}</template>
      </div>
      <div class="patient-details">
        <span class="patient-name" :title="card.name">{{ card.name }}</span>
        <span class="patient-phone">{{ phoneText(card) }}</span>
      </div>
    </div>

    <div v-if="alerts.length || card.interest || value" class="card-body">
      <span v-for="alert in urgent" :key="alert.text" class="tag-pill"><Bell :size="12" aria-hidden="true" /> {{ alert.text }}</span>
      <span v-for="alert in calm" :key="alert.text" class="time-badge"><Clock :size="14" aria-hidden="true" /> {{ alert.text }}</span>
      <span v-if="card.interest || value" class="time-badge"><Tag :size="14" aria-hidden="true" /> <span v-if="card.interest" :title="card.interest">{{ card.interest }}</span><b v-if="value">{{ value }}</b></span>
    </div>

    <div class="card-footer" @click.stop>
      <AppButton v-if="action === 'schedule'" size="sm" variant="warning" @click="emit('schedule')"><CalendarPlus :size="16" aria-hidden="true" /> Remarcar</AppButton>
      <AppButton v-else-if="action === 'chat'" size="sm" :variant="card.waitingSince ? 'primary' : 'default'" :to="`/marketing/chat?c=${card.conversationId}`"><MessageCircle :size="16" aria-hidden="true" /> {{ card.waitingSince ? 'Responder' : 'Conversar' }}</AppButton>
      <AppButton v-else size="sm" variant="default" @click="emit('open')">Ver Detalhes</AppButton>
    </div>
  </article>
</template>

<style scoped>
.funnel-card { display: flex; flex-direction: column; gap: 0.4rem; padding: 0.6rem; border: 1px solid var(--ds-slate-200); border-radius: 0.5rem; background-color: var(--branco); box-shadow: 0 1px 2px color-mix(in srgb, var(--ds-black) 4%, transparent); cursor: pointer; transition: all 0.2s ease; user-select: none; }
.funnel-card:hover { transform: translateY(-1px); border-color: var(--ds-slate-300); box-shadow: 0 2px 8px color-mix(in srgb, var(--ds-black) 8%, transparent); }
.funnel-card.is-draggable { cursor: grab; }
.funnel-card.is-draggable:active { cursor: grabbing; }
.patient-info { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
.patient-avatar { display: flex; flex-shrink: 0; align-items: center; justify-content: center; width: 28px; height: 28px; overflow: hidden; border: 1px solid var(--ds-slate-200); border-radius: 6px; background: linear-gradient(135deg, var(--ds-slate-50) 0%, var(--ds-slate-200) 100%); font-size: 0.75rem; font-weight: 600; color: var(--column-color, var(--azul-principal)); }
.patient-avatar img { width: 100%; height: 100%; object-fit: cover; }
.patient-details { display: flex; flex-direction: column; min-width: 0; }
.patient-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.75rem; font-weight: 600; line-height: 1.2; color: var(--ds-slate-800); }
.patient-phone { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.65rem; color: var(--ds-slate-500); }
.card-body { display: flex; flex-direction: column; align-items: flex-start; gap: 0.4rem; min-width: 0; }
.tag-pill { display: inline-flex; align-items: center; gap: 0.25rem; padding: 0.15rem 0.4rem; border: 1px solid var(--ds-amber-200); border-radius: 4px; background-color: var(--ds-amber-50); font-size: 0.65rem; font-weight: 500; color: var(--ds-amber-700); }
.time-badge { display: inline-flex; align-items: center; gap: 0.35rem; max-width: 100%; padding: 0.25rem 0.4rem; border: 1px solid var(--ds-slate-200); border-radius: 4px; background-color: var(--ds-slate-50); font-size: 0.7rem; font-weight: 500; color: var(--ds-slate-600); }
.time-badge svg, .tag-pill svg { flex-shrink: 0; }
.time-badge span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.time-badge b { flex-shrink: 0; font-weight: 600; color: var(--ds-slate-800); }
.card-footer { display: flex; margin-top: auto; padding-top: 0.4rem; border-top: 1px solid var(--ds-slate-100); cursor: default; }
.card-footer > * { flex: 1; justify-content: center; }
@media (max-width: 768px) { .patient-phone, .tag-pill, .time-badge { font-size: 0.75rem; } }
@media (prefers-reduced-motion: reduce) { .funnel-card { transition: none; } .funnel-card:hover { transform: none; } }
</style>

<script setup>
// Cartão rápido ao clicar num atendimento da grade: o essencial e o próximo passo, sem sair do Calendário.
import { computed } from 'vue'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Clock, X } from 'lucide-vue-next'
import { PopoverAnchor, PopoverClose, PopoverContent, PopoverPortal, PopoverRoot } from 'reka-ui'
import AppButton from '@/components/global/AppButton.vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import TodayAction from '@/components/pages/resumo/TodayAction.vue'
import { isFutureDay } from '@/composables/useEarlyStart'
import { statusOf, statusTones } from '@/utils/appointmentStatus'

const props = defineProps({ event: { type: Object, default: null }, anchor: { type: Object, default: null }, pending: Boolean })
defineEmits(['close', 'details', 'confirm', 'attend'])

const appointment = computed(() => props.event.originalEvent)
const status = computed(() => statusOf(props.event.status))
const when = computed(() => {
  const [start, end] = [new Date(appointment.value.startTime), new Date(appointment.value.endTime)]
  return `${format(start, "EEEEEE, d 'de' MMM", { locale: ptBR }).replace('.', '')}, ${format(start, 'HH:mm')} até ${format(end, 'HH:mm')}`.replace(/^./, letter => letter.toUpperCase())
})
// Iniciar antes do dia pede confirmação, que fica no detalhe completo.
const hasAction = computed(() => props.event.status === 'Agendado' || !isFutureDay(appointment.value.startTime))
</script>

<template>
  <PopoverRoot :open="Boolean(event)" @update:open="!$event && $emit('close')">
    <PopoverAnchor v-if="anchor" :reference="anchor" />
    <PopoverPortal>
      <!-- O visual fica na caixa interna: a raiz do PopoverContent não recebe o CSS com escopo. -->
      <PopoverContent v-if="event" side="right" align="start" :side-offset="8" :collision-padding="12" style="z-index: 1200; outline: none" :aria-label="`Atendimento de ${event.title}`">
        <div class="card" :style="statusTones(status)">
          <div class="head"><strong>{{ event.title }}</strong><PopoverClose class="close" aria-label="Fechar"><X :size="16" /></PopoverClose></div>
          <span class="status"><i />{{ status.label }}</span>
          <div class="info">
            <p><Clock :size="16" />{{ when }}</p>
            <p v-if="appointment.doctor?.name"><TeamAvatar :person="appointment.doctor" :size="18" />{{ appointment.doctor.name }}</p>
            <p v-if="appointment.notes" class="notes">{{ appointment.notes }}</p>
          </div>
          <div class="actions">
            <TodayAction v-if="hasAction" plain :appointment="appointment" :pending="pending" @confirm="$emit('confirm', $event)" @attend="$emit('attend', $event)" />
            <AppButton size="sm" variant="outline" @click="$emit('details')">Ver detalhes</AppButton>
          </div>
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<style scoped>
.card { width: 288px; padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: 16px; background: var(--ds-surface); box-shadow: var(--ds-shadow-xl); font-family: var(--fonte-principal); color: var(--ds-text); animation: card-in var(--ds-duration-fast) var(--ds-ease-out); }
@keyframes card-in { from { opacity: 0; transform: translateY(4px) scale(.98); } }
.head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--ds-space-2); }
.head strong { font-size: var(--ds-font-lg); font-weight: 600; letter-spacing: -0.01em; line-height: 1.3; }
.close { display: grid; flex-shrink: 0; place-items: center; width: 28px; height: 28px; margin: -4px -6px 0 0; border: 0; border-radius: 8px; background: none; color: var(--ds-text-muted); cursor: pointer; }
.close:hover { background: var(--ds-surface-muted); }
.close:focus-visible { outline: 2px solid var(--ds-border-focus); }
.status { display: inline-flex; align-items: center; gap: 6px; margin-top: 6px; padding: 3px 10px; border-radius: 99px; background: var(--status-fill); font-size: var(--ds-font-xs); font-weight: 600; color: var(--status-text); }
.status i { width: 8px; height: 8px; border-radius: 50%; background: var(--status-color); }
.info { display: grid; gap: var(--ds-space-2); margin: var(--ds-space-3) 0; padding: var(--ds-space-3); border-radius: 12px; background: var(--ds-surface-subtle); font-size: var(--ds-font-sm); }
.info p { display: flex; align-items: center; gap: var(--ds-space-2); margin: 0; font-variant-numeric: tabular-nums; color: var(--ds-text-secondary); }
.info svg { width: 18px; color: var(--ds-text-muted); }
.info .notes { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; color: var(--ds-text-muted); }
.actions { display: flex; gap: var(--ds-space-2); }
.actions > * { flex: 1; }
@media (prefers-reduced-motion: reduce) { .card { animation: none; } }
</style>

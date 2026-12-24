<script setup>
import { computed } from 'vue'
import { BarChart3, ChevronDown } from 'lucide-vue-next'
import LiaReportFiles from './LiaReportFiles.vue'
import { useMoneyMask } from '@/composables/useMoneyMask'

const props = defineProps({ card: { type: Object, required: true }, conversationId: { type: String, default: null } })
const { canSeeValues, MASKED_VALUE } = useMoneyMask()
const formatDate = value => new Intl.DateTimeFormat('pt-BR', { timeZone: props.card.timezone || 'America/Sao_Paulo' }).format(new Date(value))
const period = computed(() => props.card.period?.label === 'all_time' ? 'Todo o histórico' : `${formatDate(props.card.period.from)} a ${formatDate(props.card.period.to)}`)
function format(value, type) {
  if (type === 'currency_cents' && !canSeeValues()) return MASKED_VALUE
  if (value === null || value === undefined) return '—'
  if (type === 'currency_cents') return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value / 100)
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(value)}${type === 'percent' ? '%' : ''}`
}
</script>

<template>
  <section class="clinic-report clarity-mask" :aria-label="card.title" data-clarity-mask="true" data-sentry-mask>
    <header><span class="report-icon"><BarChart3 :size="17" /></span><div><h3>{{ card.title }}</h3><p>{{ period }}</p></div></header>
    <details v-for="(section, index) in card.sections" :key="section.key" :open="index < 2">
      <summary>{{ section.title }} <ChevronDown :size="14" /></summary>
      <dl>
        <div v-for="metric in section.metrics" :key="metric.label">
          <dt>{{ metric.label }}</dt>
          <dd>{{ format(metric.value, metric.type) }}<small v-if="metric.previous !== undefined">antes: {{ format(metric.previous, metric.type) }}</small></dd>
        </div>
      </dl>
      <p v-if="section.note">{{ section.note }}</p>
    </details>
    <LiaReportFiles v-if="card.exportId" :report-id="card.exportId" :conversation-id="conversationId" :title="card.title" />
  </section>
</template>

<style scoped>
/* Mesmo cartão de LiaPatientReport. */
.clinic-report { margin-top: 16px; padding: 18px; border: 1px solid var(--lia-line); border-radius: 16px; background: var(--lia-surface); color: var(--lia-text); }
header { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
.report-icon { display: grid; place-items: center; flex: 0 0 34px; height: 34px; border-radius: 10px; background: var(--lia-tint); color: var(--lia-blue); }
h3 { margin: 0; font-size: 13px; font-weight: 600; }
header p { margin: 4px 0 0; color: var(--lia-muted); font-size: 11px; }
details { border-bottom: 1px solid var(--lia-line); }
summary { display: flex; align-items: center; justify-content: space-between; min-height: 44px; font-size: 13px; font-weight: 500; cursor: pointer; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary svg { color: var(--lia-muted); }
details[open] summary svg { transform: rotate(180deg); }
summary:focus-visible { outline: 2px solid var(--lia-blue); outline-offset: 2px; }
dl { margin: 0 0 12px; }
dl>div { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; font-size: 12px; }
dt { color: var(--lia-muted); }
dd { margin: 0; text-align: right; font-weight: 500; font-variant-numeric: tabular-nums; }
dd small { display: block; margin-top: 2px; color: var(--lia-muted); font-size: 11px; font-weight: 400; }
details p { margin: 0 0 12px; color: var(--lia-muted); font-size: 11px; line-height: 1.6; }
</style>

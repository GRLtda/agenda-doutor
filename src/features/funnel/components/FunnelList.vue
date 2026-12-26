<script setup lang="ts">
// O funil em lista, separado por etapa, como a lista de Pacientes. A cor é a da etapa.
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import PatientInitials from '@/components/pages/pacientes/PatientInitials.vue'
import { usePermissions } from '@/composables/usePermissions'
import { cardLead, money, phoneText } from '../funnel'
import { stageColor, toneColor } from '../stages'
import type { FunnelCard, FunnelStage } from '../funnel'

defineProps<{ groups: Array<{ key: FunnelStage; label: string; count: number; hidden: number; valueCents: number | null; cards: FunnelCard[] }>; now: number; loading?: boolean }>()
const emit = defineEmits<{ open: [id: string]; schedule: [card: FunnelCard] }>()
const { can } = usePermissions()
const priced = can('financeiro.valores')
</script>

<template>
  <div class="funnel-list">
    <div class="box">
      <ul v-if="loading" aria-hidden="true">
        <li v-for="n in 8" :key="n" class="waiting"><AppSkeleton width="40px" height="40px" border-radius="50%" /><span><AppSkeleton :width="n % 2 ? '38%' : '28%'" height="14px" /><AppSkeleton width="22%" height="11px" /></span><AppSkeleton width="96px" height="14px" /></li>
      </ul>
      <template v-else>
        <section v-for="group in groups.filter(({ cards }) => cards.length)" :key="group.key" :aria-label="group.label">
          <h2><i :style="{ background: stageColor(group.key) }" />{{ group.label }}<span>{{ group.count }}</span><b v-if="priced && group.valueCents">{{ money(group.valueCents) }}</b></h2>
          <ul>
            <li v-for="{ card, top } in group.cards.map(card => ({ card, top: cardLead(card, now) }))" :key="card.id">
              <button type="button" class="open" @click="emit('open', card.id)">
                <PatientInitials :name="card.name" :color="stageColor(card.stage)" />
                <span class="who"><strong>{{ card.name }}</strong><small>{{ card.interest || phoneText(card) }}</small></span>
                <span class="top"><span><b :style="{ color: toneColor(top.tone, 'var(--ds-text)') }">{{ top.lead }}</b> {{ top.hint }}</span><small v-if="top.also">{{ top.also }}</small></span>
                <span v-if="priced" class="value">{{ money(card.valueCents) }}</span>
              </button>
              <AppDropdownActions menu-width="190px">
                <template #icon><AnimatedIcon name="more" :size="20" /></template>
                <template #default="{ close }">
                  <button type="button" class="dropdown-item" @click="close(); emit('open', card.id)">Ver detalhes</button>
                  <RouterLink v-if="card.conversationId && can('chat.read')" class="dropdown-item" :to="`/marketing/chat?c=${card.conversationId}`">Conversar</RouterLink>
                  <button v-if="card.patientId && can('atendimentos.create')" type="button" class="dropdown-item" @click="close(); emit('schedule', card)">Agendar</button>
                </template>
              </AppDropdownActions>
            </li>
          </ul>
          <p v-if="group.hidden">Mais {{ group.hidden }} fora da tela. Use a busca.</p>
        </section>
      </template>
    </div>
  </div>
</template>

<style scoped>
.funnel-list { display: flex; flex-direction: column; min-height: 0; padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.box { overflow-y: auto; scrollbar-width: none; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); }
.box::-webkit-scrollbar { display: none; }
ul { margin: 0; padding: 0; list-style: none; }
/* 52px à direita: o total cai na coluna dos valores, antes dos três pontos. */
h2 { position: sticky; z-index: 1; top: 0; display: flex; align-items: center; gap: var(--ds-space-2); min-height: 36px; padding: 6px 52px 6px var(--ds-space-4); background: var(--ds-surface-subtle); font-family: var(--fonte-principal); font-size: var(--ds-font-sm); font-weight: 600; color: var(--ds-text); }
h2 i { width: 8px; height: 8px; border-radius: 50%; }
h2 span { font-weight: 500; color: var(--ds-text-muted); }
h2 b { margin-left: auto; font-weight: 600; font-variant-numeric: tabular-nums; }
li { display: flex; align-items: center; padding-right: var(--ds-space-2); transition: background-color var(--ds-duration-base) ease; }
li + li { border-top: 1px solid var(--ds-border); }
li:hover { background: var(--ds-surface-subtle); }
.open { display: grid; flex: 1; grid-template-columns: auto minmax(0, 1.4fr) minmax(0, 1fr) 96px; align-items: center; gap: var(--ds-space-3); min-width: 0; min-height: 62px; padding: var(--ds-space-2) var(--ds-space-2) var(--ds-space-2) var(--ds-space-4); border: 0; background: none; font: inherit; text-align: left; color: var(--ds-text); cursor: pointer; }
.open:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; border-radius: var(--ds-radius-md); }
.who, .top { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.who strong { font-size: var(--ds-font-base); font-weight: 500; }
.who > *, .top > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
small { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.top { font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.top b { font-weight: 600; }
.value { font-size: var(--ds-font-sm); font-weight: 600; font-variant-numeric: tabular-nums; text-align: right; }
p { margin: 0; padding: var(--ds-space-3); border-top: 1px solid var(--ds-border); font-size: var(--ds-font-sm); text-align: center; color: var(--ds-text-muted); }
.waiting { gap: var(--ds-space-3); min-height: 62px; padding: 10px var(--ds-space-4); }
.waiting > span { display: grid; flex: 1; gap: 8px; }
@media (max-width: 768px) {
  .funnel-list { padding: 0; background: none; }
  /* A página rola: o aviso desce para baixo do nome e o valor fica à direita. */
  .box { overflow: clip; }
  h2 { top: -1.5rem; padding: 6px 44px 6px var(--ds-space-3); }
  .open { grid-template-columns: auto minmax(0, 1fr) auto; gap: 2px 10px; padding: 10px 0 10px var(--ds-space-3); }
  .open > :first-child { grid-row: 1 / 3; }
  .top { grid-column: 2; grid-row: 2; }
  .value { grid-column: 3; grid-row: 1; align-self: start; }
}
@media (prefers-reduced-motion: reduce) { li { transition: none; } }
</style>

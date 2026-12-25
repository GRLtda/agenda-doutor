<script setup>
// Grade do Calendário (dia e semana). Cada coluna é um dia ou, na visão de dia, um profissional.
// Regras e medidas: docs/calendario.md. Contas: utils/calendarLayout.js.
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { Ban } from 'lucide-vue-next'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
import { placeEvents, slotAt } from '@/utils/calendarLayout'
import { formatTime } from '@/utils/format'

const props = defineProps({
  // { key, date, name, number?, person?, doctorId?, isToday, events, blocks, closed, count }
  columns: { type: Array, required: true },
  range: { type: Object, required: true },
  now: { type: Date, required: true },
  loading: Boolean,
  canCreate: Boolean,
  canEditBlocks: Boolean,
  showDoctor: Boolean,
  hideHeads: Boolean,
  // Coluna larga (visão de dia): o cartão mostra também o motivo.
  wide: Boolean,
})
const emit = defineEmits(['create', 'open', 'block', 'day'])

const HOUR = 80
const px = minutes => (minutes / 60) * HOUR
const top = minutes => `${px(minutes - props.range.from)}px`
const height = (from, to) => `${px(to - from)}px`
const hours = computed(() => Array.from({ length: (props.range.to - props.range.from) / 60 }, (_, i) => props.range.from / 60 + i))
const label = minutes => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

// No mínimo 15 min de altura, para o cartão caber o nome.
const placed = computed(() => new Map(props.columns.map(column => [column.key, placeEvents(column.events.map(event => ({ ...event, to: Math.max(event.to, event.from + 15) })))])))
const size = ({ from, to }) => (to - from <= 20 ? 'is-tiny' : to - from < 45 ? 'is-short' : '')

// O profissional vai embaixo do horário. No dia, a largura deixa mostrar também nos de 45 min, com o nome numa linha só.
const hasDoctorLine = ({ doctor, from, to }) => props.showDoctor && doctor && to - from >= (props.columns.length === 1 ? 45 : 60)

const isClosedAllDay = column => column.closed.some(span => span.from <= props.range.from && span.to >= props.range.to)

const nowMinutes = computed(() => props.now.getHours() * 60 + props.now.getMinutes())
const showNow = computed(() => props.columns.some(column => column.isToday) && nowMinutes.value >= props.range.from && nowMinutes.value <= props.range.to)

// --- Clicar num lugar vago abre o agendamento ---
function slotFrom(event, column) {
  if (!props.canCreate) return null
  const minutes = props.range.from + ((event.clientY - event.currentTarget.getBoundingClientRect().top) / HOUR) * 60
  return slotAt(minutes, { date: column.date, closed: column.closed })
}
function create(event, column) {
  if (event.target !== event.currentTarget) return
  const slot = slotFrom(event, column)
  if (slot) emit('create', { date: slot.start, doctor: column.doctorId || null })
}

// --- Abre perto da hora atual ou do primeiro atendimento ---
const scroller = ref(null)
function scrollToStart() {
  const first = Math.min(...props.columns.flatMap(column => column.events.map(event => event.from)), props.range.to)
  const target = showNow.value ? nowMinutes.value - 90 : first - 30
  if (scroller.value) scroller.value.scrollTop = Math.max(0, px(target - props.range.from))
}
const period = computed(() => props.columns.map(({ date }) => date.toDateString()).join('|'))
onMounted(() => nextTick(scrollToStart))
watch([period, () => props.loading], async () => { await nextTick(); if (!props.loading) scrollToStart() })
</script>

<template>
  <div ref="scroller" class="grid" :aria-busy="loading">
    <div class="inner" :style="{ '--hour': `${HOUR}px`, '--columns': columns.length }">
      <div v-if="!hideHeads" class="heads">
        <span class="corner" />
        <component
          :is="column.person ? 'div' : 'button'" v-for="column in columns" :key="`${period}${column.key}`" :type="column.person ? undefined : 'button'" class="head"
          :class="{ 'is-today': column.isToday && !column.person, 'is-person': column.person }" @click="!column.person && emit('day', column.date)"
        >
          <template v-if="column.person">
            <TeamAvatar v-if="column.doctorId" :person="column.person" :size="36" />
            <span class="head-person"><strong>{{ column.name }}</strong><AppSkeleton v-if="loading" width="80px" height="12px" /><small v-else>{{ column.count === 1 ? '1 atendimento' : column.count ? `${column.count} atendimentos` : 'Livre' }}</small></span>
          </template>
          <template v-else><small>{{ column.name }}</small><strong>{{ column.number }}</strong></template>
        </component>
      </div>

      <div class="body" :style="{ height: height(range.from, range.to) }">
        <div class="hours" aria-hidden="true">
          <span v-for="(hour, index) in hours" :key="hour" :style="{ top: `${index * HOUR}px` }" :class="{ 'is-covered': showNow && Math.abs(hour * 60 - nowMinutes) < 14 }">{{ label(hour * 60) }}</span>
          <b v-if="showNow" :style="{ top: top(nowMinutes) }">{{ formatTime(now) }}</b>
        </div>
        <div
          v-for="column in columns" :key="`${period}${column.key}`" class="column" :class="{ 'is-today': column.isToday && columns.length > 1 && !column.person, 'can-create': canCreate }"
          @click="create($event, column)"
        >
          <span v-for="span in column.closed" :key="`c${span.from}`" class="closed" :style="{ top: top(span.from), height: height(span.from, span.to) }"><em v-if="span.to - span.from >= 60">Fechado</em></span>
          <component
            :is="canEditBlocks ? 'button' : 'div'" v-for="block in column.blocks" :key="block.id" :type="canEditBlocks ? 'button' : undefined" class="block"
            :style="{ top: top(block.from), height: height(block.from, block.to) }" :title="block.title" @click.stop="canEditBlocks && emit('block', block.source)"
          ><span><Ban :size="13" aria-hidden="true" />{{ block.title }}</span></component>

          <template v-if="loading">
            <span v-for="n in isClosedAllDay(column) ? 0 : 3" :key="n" class="loading" :style="{ top: `${((columns.indexOf(column) * 37 + n * 190) % 520) + 12}px` }"><AppSkeleton height="100%" border-radius="10px" /></span>
          </template>
          <template v-else>
            <button
              v-for="event in placed.get(column.key)" :key="event.id" type="button" class="event" :class="[size(event), `is-${event.kind}`, { 'is-live': event.status === 'Iniciado', 'is-wide': wide, 'is-single': hasDoctorLine(event) && event.to - event.from < 60 }]"
              :style="[event.tones, { top: top(event.from), height: `calc(${height(event.from, event.to)} - 2px)`, left: `calc(${event.left}% + 2px)`, width: `calc(${event.width}% - 4px)` }]"
              :title="`${event.title}, ${event.time}, ${event.statusLabel}`" @click.stop="emit('open', event.source, $event.currentTarget)"
            >
              <span class="time">{{ event.start }}<small class="until">{{ event.time.slice(event.start.length) }}</small></span>
              <strong>{{ event.title }}</strong>
              <small v-if="wide && event.to - event.from >= 60" class="doctor">{{ event.detail }}</small>
              <small v-if="hasDoctorLine(event)" class="doctor">{{ event.doctor }}</small>
            </button>
          </template>
          <span v-if="showNow" class="now" :class="{ 'is-today': column.isToday }" :style="{ top: top(nowMinutes) }" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Ao passar o período, o conteúdo novo entra pelo lado para onde se foi (--dir: 1 frente, -1 volta). */
@keyframes calendar-slide { from { opacity: 0; transform: translateX(calc(var(--dir, 0) * 36px)); } }
.column, .head { animation: calendar-slide var(--ds-duration-slow) var(--ds-ease-out); }
/* Grade branca, de linhas quase invisíveis: sobre cinza, o fundo claro dos atendimentos fica encardido. Rola sem barra à mostra. */
.grid { --gutter: 64px; --today: color-mix(in srgb, var(--azul-principal) 4%, var(--ds-surface)); --line: color-mix(in srgb, var(--ds-border) 60%, transparent); flex: 1; min-width: 0; min-height: 0; overflow: auto; overscroll-behavior: contain; scrollbar-width: none; border: 1px solid var(--ds-border); border-radius: 16px; background: var(--ds-surface); }
.inner { min-width: calc(var(--gutter) + var(--columns) * 108px); }

.heads { position: sticky; top: -1px; z-index: 6; display: grid; padding-top: 1px; grid-template-columns: var(--gutter) repeat(var(--columns), minmax(0, 1fr)); background: var(--ds-surface); box-shadow: 0 1px 0 var(--line); }
.corner { position: sticky; left: 0; z-index: 1; background: inherit; }
.head { display: grid; justify-items: center; gap: 4px; min-width: 0; padding: var(--ds-space-3) var(--ds-space-2); border: 0; background: none; font: inherit; color: var(--ds-text); }
button.head { cursor: pointer; }
.head small { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.head > strong { display: grid; place-items: center; min-width: 32px; height: 32px; padding: 0 6px; border-radius: 10px; font-size: var(--ds-font-lg); font-weight: 600; font-variant-numeric: tabular-nums; transition: background-color var(--ds-duration-base) ease; }
button.head:not(.is-today):hover > strong { background: var(--ds-surface-muted); }
button.head.is-today:hover > strong { filter: brightness(1.08); }
.head.is-today { background: var(--today); }
.head.is-today small { font-weight: 600; color: var(--azul-principal); }
.head.is-today > strong { background: linear-gradient(180deg, var(--ds-blue-500), var(--azul-principal)); color: var(--branco); }
.is-person { grid-template-columns: auto minmax(0, 1fr); justify-items: start; align-items: center; gap: 10px; padding: var(--ds-space-3) var(--ds-space-4); }
.head-person { display: grid; min-width: 0; }
.head-person strong { overflow: hidden; font-size: var(--ds-font-base); font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }

.body { overflow-x: clip; display: grid; grid-template-columns: var(--gutter) repeat(var(--columns), minmax(0, 1fr)); }
.hours { position: sticky; left: 0; z-index: 5; background: var(--ds-surface); font-size: var(--ds-font-xs); font-variant-numeric: tabular-nums; color: var(--ds-text-subtle); }
.hours span, .hours b { position: absolute; right: 12px; transform: translateY(-50%); }
.hours span:first-child { transform: translateY(4px); }
.hours .is-covered { visibility: hidden; }
.hours b { right: 6px; z-index: 1; padding: 2px 6px; border-radius: 99px; background: var(--azul-principal); font-weight: 600; color: var(--branco); }
.column { position: relative; min-width: 0; border-left: 1px solid var(--line); background-image: linear-gradient(var(--line) 1px, transparent 1px); background-size: 100% var(--hour); background-position: 0 -1px; }
.column.can-create { cursor: pointer; }
.column.is-today { background-color: var(--today); }

.closed, .block { position: absolute; inset-inline: 0; }
.closed { display: grid; place-items: center; background: color-mix(in srgb, var(--ds-surface-muted) 85%, transparent); cursor: default; }
.closed em { font-size: var(--ds-font-xs); font-style: normal; color: var(--ds-text-subtle); }
/* Bloqueio: vermelho listrado, com o nome numa etiqueta cheia. O cancelado também é vermelho, mas liso e riscado. */
.block { --block: var(--ds-red-500); display: flex; align-items: flex-start; margin-inline: 2px; padding: 8px; border: 0; border-radius: 10px; background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--block) 17%, var(--ds-surface)) 0 7px, color-mix(in srgb, var(--block) 9%, var(--ds-surface)) 7px 14px); font: inherit; cursor: default; }
button.block { cursor: pointer; }
button.block:hover { filter: saturate(1.25); }
/* O nome do bloqueio fica acima da linha de agora. */
.block span { position: relative; z-index: 2; display: flex; align-items: center; gap: 5px; max-width: 100%; overflow: hidden; padding: 4px 9px; border-radius: 8px; background: linear-gradient(180deg, var(--ds-red-500), var(--ds-red-600)); font-size: var(--ds-font-xs); font-weight: 600; line-height: 1.25; text-align: left; color: var(--branco); }
.block svg { flex-shrink: 0; }

/* Da mesma família do cartão da Agenda de hoje, no Resumo: fundo liso, quase branco com um toque da cor, contorno fino,
   faixa na cor cheia e as letras da lista: horário em destaque, nome mais fino e profissional em cinza. */
.event { position: absolute; z-index: 2; display: flex; flex-direction: column; container-type: inline-size; overflow: hidden; padding: 5px 5px 3px 17px; border: 1px solid color-mix(in srgb, var(--status-color) 45%, var(--ds-border)); border-radius: 10px; background: color-mix(in srgb, var(--status-color) 8%, var(--ds-surface)); box-shadow: 0 2px 6px color-mix(in srgb, var(--status-color) 13%, transparent); font: inherit; text-align: left; color: var(--ds-text); cursor: pointer; transition: transform var(--ds-duration-base) var(--ds-ease-out), box-shadow var(--ds-duration-base) ease; }
.event::before { content: ''; position: absolute; inset: 7px auto 7px 6px; width: 4px; border-radius: 99px; background: var(--status-color); }
.event:hover { z-index: 3; box-shadow: 0 8px 18px color-mix(in srgb, var(--status-color) 26%, transparent); transform: translateY(-2px); }
.event:focus-visible, .head:focus-visible, .block:focus-visible { z-index: 4; outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
.event strong { display: -webkit-box; flex-shrink: 0; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; font-size: var(--ds-font-sm); font-weight: 500; line-height: 1.25; overflow-wrap: anywhere; }
.event small { overflow: hidden; font-size: var(--ds-font-xs); font-variant-numeric: tabular-nums; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; color: var(--ds-text-muted); }
.event .time { flex-shrink: 0; overflow: hidden; font-size: var(--ds-font-sm); font-weight: 600; font-variant-numeric: tabular-nums; line-height: 1.25; white-space: nowrap; }
.event .until { font-weight: 400; }
.is-wide:not(.is-short, .is-tiny) { padding: 8px 8px 4px 20px; }
/* Visão de dia: sobra largura, então o nome cresce e aparece o motivo ou o tipo. */
.is-wide:not(.is-short, .is-tiny) :is(strong, .time) { font-size: var(--ds-font-base); }
.is-single { padding-block: 4px 2px; }
.is-single strong { -webkit-line-clamp: 1; }
.is-short { padding-block: 3px; }
.is-short strong { -webkit-line-clamp: 1; }
.is-short::before { inset-block: 6px; }
.is-tiny { flex-direction: row; align-items: center; gap: 6px; padding-block: 0; }
.is-tiny strong { flex-shrink: 1; -webkit-line-clamp: 1; font-size: var(--ds-font-xs); }
.is-tiny::before { inset-block: 4px; }
/* Dois ou mais no mesmo horário: sem largura para a hora final, fica só a de início. */
@container (max-width: 80px) {
  .event::before { inset: 0 auto 0 0; width: 3px; border-radius: 0; }
  .until, .event .doctor { display: none; }
  .event strong { margin: 0 -4px 0 -10px; font-size: var(--ds-font-xs); letter-spacing: -0.02em; overflow-wrap: normal; }
  .event .time { margin: 0 -4px 0 -10px; font-size: var(--ds-font-xs); }
}

/* Quem está em atendimento agora: o cartão é igual aos outros, com um ponto pulsando no canto. */
.is-live::after { content: ''; position: absolute; top: 9px; right: 9px; width: 7px; height: 7px; border-radius: 50%; background: var(--status-color); animation: live 1.8s ease-out infinite; }
@container (max-width: 80px) { .is-live::after { display: none; } }
@keyframes live { from { box-shadow: 0 0 0 0 color-mix(in srgb, var(--status-color) 50%, transparent); } to { box-shadow: 0 0 0 8px transparent; } }

.loading { position: absolute; inset-inline: 4px; height: 66px; }
/* Atrás dos cartões, para não riscar o nome; a hora ao lado mostra onde está. */
.now { position: absolute; inset-inline: 0; z-index: 1; height: 2px; margin-top: -1px; background: color-mix(in srgb, var(--azul-principal) 22%, transparent); pointer-events: none; }
.now.is-today { background: var(--azul-principal); }
.now.is-today::before { content: ''; position: absolute; top: -3px; left: -4px; width: 8px; height: 8px; border-radius: 50%; background: var(--azul-principal); }

@media (max-width: 768px) {
  .grid { --gutter: 52px; border-radius: 16px 16px 0 0; }
  .inner { min-width: 0; }
  .event :is(strong, .time) { font-size: var(--ds-font-base); }
}
@media (prefers-reduced-motion: reduce) { .event, .event::after, .column, .head, .head > strong { transition: none; animation: none; } }
</style>

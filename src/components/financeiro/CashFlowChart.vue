<script setup>
// Gráfico principal do Financeiro. Em cima, a linha azul do saldo somando dia a dia; embaixo, no mesmo eixo do tempo,
// o que entrou sobe em verde e o que saiu desce em vermelho. Quando os estornos passam do que entrou (ou do que saiu), a diferença vai para o outro lado, em cinza. São duas réguas separadas: juntas, o saldo amassaria as barras.
// Passar o mouse, tocar, arrastar ou usar as setas mostra o dia; clicar com o mouse (ou Enter) abre o caixa dele.
import { computed, onMounted, ref } from 'vue'
import { useElementSize } from '@vueuse/core'
import { barName, barTick, flowBars, flowUnit, niceScale, smoothPath } from '@/utils/cashFlow'
import { formatCents, shortCents } from '@/utils/cents'

const props = defineProps({ daily: { type: Array, required: true }, period: { type: Array, required: true } }) // daily: [{ date, inCents, outCents }]
const emit = defineEmits(['open'])

const root = ref(null)
const { width, height } = useElementSize(root)
const AXIS = 52
const RIGHT = 10
const TICKS = 26 // régua dos dias, embaixo
const TOP = 26 // nome da faixa
const GAP = 34 // entre as faixas, com o nome da de baixo

const unit = computed(() => flowUnit(props.period))
const bars = computed(() => flowBars(props.daily, props.period))
const slot = computed(() => Math.max(0, width.value - AXIS - RIGHT) / bars.value.length)
const middle = index => AXIS + slot.value * (index + .5)
const barWidth = computed(() => Math.max(2, Math.min(28, slot.value * .58)))

const above = cents => Math.max(0, cents)
const bands = computed(() => {
  const free = Math.max(0, height.value - TOP - GAP - TICKS)
  const upper = Math.round(free * .34)
  const balances = bars.value.map(({ balanceCents }) => balanceCents).filter(value => value !== null)
  const band = (scale, top, size) => ({ ...scale, top, bottom: top + size, y: value => top + ((scale.to - value) / (scale.to - scale.from)) * size })
  return {
    balance: band(niceScale(Math.min(0, ...balances), Math.max(0, ...balances), 3), TOP, upper),
    flow: band(niceScale(-Math.max(0, ...bars.value.map(({ inCents, outCents }) => above(outCents) + above(-inCents))), Math.max(0, ...bars.value.map(({ inCents, outCents }) => above(inCents) + above(-outCents)))), TOP + upper + GAP, free - upper),
  }
})
const grid = computed(() => Object.values(bands.value).flatMap(band => band.ticks.map(tick => ({ key: `${band.top}:${tick}`, y: band.y(tick), label: shortCents(tick), isZero: !tick }))))

// Só a ponta do valor é arredondada; a outra encosta no zero ou na barra que vem antes (`from`). side: 1 sobe, -1 desce.
function barPath(x, cents, side, from = 0) {
  if (cents <= 0) return ''
  const { y } = bands.value.flow
  const base = y(from * side) - side
  const end = y((from + cents) * side)
  const tip = end - (Math.abs(end - y(from * side)) < 2 ? side : 0)
  const half = barWidth.value / 2
  const isUp = tip < base
  const round = Math.min(4, half, Math.abs(tip - base))
  const inner = isUp ? tip + round : tip - round
  return `M${x - half},${base}V${inner}Q${x - half},${tip} ${x - half + round},${tip}H${x + half - round}Q${x + half},${tip} ${x + half},${inner}V${base}Z`
}
const shapes = computed(() => bars.value.map((bar, i) => ({ key: bar.key, up: barPath(middle(i), bar.inCents, 1), down: barPath(middle(i), bar.outCents, -1), back: barPath(middle(i), -bar.inCents, -1, above(bar.outCents)) + barPath(middle(i), -bar.outCents, 1, above(bar.inCents)) })))
const points = computed(() => bars.value.flatMap((bar, i) => (bar.balanceCents === null ? [] : [{ x: middle(i), y: bands.value.balance.y(bar.balanceCents) }])))
const line = computed(() => smoothPath(points.value))
const area = computed(() => { const list = points.value; const zero = bands.value.balance.y(0); return list.length > 1 ? `${line.value}L${list.at(-1).x},${zero}L${list[0].x},${zero}Z` : '' })

// Rótulos com folga de um para o outro; hoje sempre aparece e afasta os vizinhos.
const ticks = computed(() => {
  const room = unit.value === 'day' ? 30 : 46
  const all = bars.value.map((bar, i) => ({ key: bar.key, x: middle(i), isNow: bar.isNow, text: unit.value === 'day' && bar.isNow ? 'hoje' : barTick(bar, unit.value, i === 0) }))
  const kept = all.filter(({ isNow }) => isNow && unit.value === 'day')
  for (const tick of all) if (kept.every(other => Math.abs(other.x - tick.x) >= (other.isNow || tick === all[0] || other.text.length > 2 ? room + 10 : room))) kept.push(tick)
  return kept
})

// ---- Dia em destaque ----
const active = ref(-1)
const current = computed(() => bars.value[active.value])
const isMouse = ref(false)
function point(event) {
  isMouse.value = event.pointerType === 'mouse'
  const x = event.clientX - root.value.getBoundingClientRect().left - AXIS
  active.value = Math.max(0, Math.min(bars.value.length - 1, Math.floor(x / slot.value)))
}
function leave(event) { if (event.pointerType === 'mouse') active.value = -1 }
function step(event) {
  const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
  if (move) {
    event.preventDefault()
    const from = active.value < 0 ? Math.max(0, bars.value.findIndex(({ isNow }) => isNow)) - move : active.value
    active.value = Math.max(0, Math.min(bars.value.length - 1, from + move))
  } else if (event.key === 'Escape') active.value = -1
  else if (event.key === 'Enter') openCurrent()
}
const openCurrent = () => { if (current.value?.inCents || current.value?.outCents) emit('open', [current.value.start, current.value.end]) }
const click = () => { if (isMouse.value) openCurrent() }
const card = computed(() => Math.min(204, width.value / 2 - 4)) // no celular cabe de um lado ou do outro sem cobrir o dia
const cardStyle = computed(() => {
  const x = middle(active.value)
  const isRight = x + 14 + card.value < width.value
  return { width: `${card.value}px`, left: `${Math.max(0, isRight ? x + 14 : x - 14 - card.value)}px` }
})
const rows = computed(() => current.value && [
  current.value.inCents < 0 ? { label: 'Estorno', cents: current.value.inCents, tone: 'back' } : { label: 'Entrou', cents: current.value.inCents, tone: 'in' },
  current.value.outCents < 0 ? { label: 'Estorno de pagamento', cents: -current.value.outCents, tone: 'back' } : { label: 'Saiu', cents: current.value.outCents, tone: 'out' },
  ...(current.value.balanceCents === null ? [] : [{ label: 'Saldo', cents: current.value.balanceCents, tone: 'balance' }]),
])
const spoken = computed(() => (current.value ? `${barName(current.value, unit.value)}: ${rows.value.map(({ label, cents }) => `${label} ${formatCents(cents)}`).join(', ')}` : 'Use as setas para ver cada parte do período'))

// As barras crescem uma vez, a partir do zero, quando o gráfico entra.
const isDrawn = ref(false)
onMounted(() => requestAnimationFrame(() => { isDrawn.value = true }))
</script>

<template>
  <div
    ref="root" class="cash-flow" :class="{ 'is-drawn': isDrawn, 'can-open': current && (current.inCents || current.outCents) }" tabindex="0" role="slider" aria-label="Entrou, saiu e saldo no período"
    aria-valuemin="0" :aria-valuemax="bars.length - 1" :aria-valuenow="Math.max(0, active)" :aria-valuetext="spoken"
    @pointermove="point" @pointerdown="point" @pointerleave="leave" @click="click" @keydown="step" @blur="active = -1"
  >
    <svg v-if="width && height" :width="width" :height="height" aria-hidden="true">
      <rect v-if="current" class="focus" :x="AXIS + slot * active" :y="TOP" :width="slot" :height="bands.flow.bottom - TOP" rx="4" />
      <text class="name" :x="AXIS" :y="12">Saldo acumulado</text>
      <text class="name" :x="AXIS" :y="bands.flow.top - 14">Entrou e saiu</text>
      <g v-for="row in grid" :key="row.key"><line :class="{ zero: row.isZero }" :x1="AXIS" :x2="width - RIGHT" :y1="row.y" :y2="row.y" /><text class="value" :x="AXIS - 10" :y="row.y + 4">{{ row.label }}</text></g>
      <g class="ups" :style="{ transformOrigin: `0 ${bands.flow.y(0)}px` }"><path v-for="shape in shapes" :key="shape.key" :d="shape.up" /></g>
      <g class="downs" :style="{ transformOrigin: `0 ${bands.flow.y(0)}px` }"><path v-for="shape in shapes" :key="shape.key" :d="shape.down" /></g>
      <g class="backs" :style="{ transformOrigin: `0 ${bands.flow.y(0)}px` }"><path v-for="shape in shapes" :key="shape.key" :d="shape.back" /></g>
      <path class="area" :d="area" />
      <path class="line" :d="line" />
      <circle v-if="points.length" class="dot" :cx="(points[active] || points.at(-1)).x" :cy="(points[active] || points.at(-1)).y" r="4.5" />
      <text v-for="tick in ticks" :key="tick.key" class="day" :class="{ now: tick.isNow }" :x="tick.x" :y="height - 6">{{ tick.text }}</text>
    </svg>
    <div v-if="current" class="card" :style="cardStyle" aria-hidden="true">
      <strong>{{ barName(current, unit) }}</strong>
      <p v-for="row in rows" :key="row.label" :class="row.tone"><i />{{ row.label }}<b>{{ formatCents(row.cents) }}</b></p>
    </div>
  </div>
</template>

<style scoped>
.cash-flow { --in: var(--ds-emerald-500); --out: var(--ds-red-500); --balance: var(--azul-principal); position: relative; height: 100%; min-width: 0; border-radius: var(--ds-radius-sm); outline: none; touch-action: pan-y; user-select: none; }
.cash-flow:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 4px; }
.can-open { cursor: pointer; }
svg { display: block; overflow: visible; }
text { font-family: var(--fonte-principal); font-size: 12px; fill: var(--ds-chart-axis); font-variant-numeric: tabular-nums; }
.name { font-weight: 500; fill: var(--ds-text-secondary); }
.value { text-anchor: end; }
.day { text-anchor: middle; }
.now { font-weight: 600; fill: var(--ds-text); }
line { stroke: var(--ds-chart-grid); shape-rendering: crispEdges; }
.zero { stroke: var(--ds-slate-300); }
.focus { fill: var(--ds-surface-muted); }
.ups, .downs, .backs { transform: scaleY(0); transition: transform var(--ds-duration-step) var(--ds-ease-out); }
.is-drawn :is(.ups, .downs, .backs) { transform: none; }
.ups { fill: var(--in); }
.downs { fill: var(--out); }
.backs { fill: var(--ds-slate-400); }
.line { fill: none; stroke: var(--balance); stroke-width: 2.25; stroke-linecap: round; stroke-linejoin: round; }
.area { fill: color-mix(in srgb, var(--balance) 7%, transparent); }
.dot { fill: var(--balance); stroke: var(--ds-surface); stroke-width: 2; }
.card { position: absolute; z-index: 2; top: 20px; display: grid; gap: 6px; padding: var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); box-sizing: border-box; box-shadow: var(--ds-shadow-lg); font-size: var(--ds-font-sm); pointer-events: none; }
.card strong { font-weight: 600; }
.card p { display: flex; align-items: center; gap: 6px; margin: 0; color: var(--ds-text-secondary); }
.card b { margin-left: auto; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--ds-text); }
.card i { width: 8px; height: 8px; border-radius: 50%; background: var(--in); }
.card .out i { background: var(--out); }
.card .back i { background: var(--ds-slate-400); }
.card .balance i { background: var(--balance); }
@media (prefers-reduced-motion: reduce) { .ups, .downs, .backs { transition: none; } }
</style>

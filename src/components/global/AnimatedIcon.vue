<script setup>
// Ícone que se mexe uma vez quando o mouse entra no botão em volta (o botão todo, não só o desenho) ou quando ele é tocado. Dá para chamar play() também.
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { ICONS, MOVES } from './animatedIcons.js'
const props = defineProps({ name: { type: String, required: true }, size: { type: Number, default: 20 }, clickOnly: Boolean }) // clickOnly: não se mexe só de passar o mouse
const root = useTemplateRef('root')
const strokes = useTemplateRef('strokes')
let running = []
function play() {
  if (running.some(item => item.playState === 'running') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  running = (strokes.value ?? []).flatMap((stroke, index) => {
    const move = MOVES[ICONS[props.name][index].move]
    return move && stroke.animate ? [stroke.animate(move.frames, { duration: move.duration, delay: ICONS[props.name][index].delay ?? move.delay })] : []
  })
}
const EVENTS = props.clickOnly ? ['click'] : ['mouseenter', 'click']
let host = null
onMounted(() => { host = root.value.closest('button, a, [role=button]'); EVENTS.forEach(name => host?.addEventListener(name, play)) })
onBeforeUnmount(() => EVENTS.forEach(name => host?.removeEventListener(name, play)))
defineExpose({ play })
</script>

<template>
  <svg ref="root" class="animated-icon" :class="{ clip: ICONS[name].some(stroke => stroke.clip) }" :width="size" :height="size" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path v-for="(stroke, index) in ICONS[name]" :key="index" ref="strokes" :d="stroke.d" :class="{ dot: stroke.dot }" :style="stroke.origin && { transformOrigin: stroke.origin }" pathLength="1" />
  </svg>
</template>

<style scoped>
.animated-icon { flex: none; overflow: visible; }
/* O giro conta a partir do desenho inteiro, não de cada traço; sem isto as peças saem do lugar. */
.clip { overflow: hidden; }
path { stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; transform-box: view-box; }
.dot { fill: currentColor; stroke: none; opacity: 0; }
</style>

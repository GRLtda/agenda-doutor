<script setup>
// Topo de Procedimentos: quantos a clínica oferece e um quadro por categoria, que filtra a lista ao clicar.
import AppSkeleton from '@/components/global/AppSkeleton.vue'

defineProps({
  tiles: { type: Array, required: true }, // catalogByCategory().tiles
  total: { type: Number, default: 0 },
  loading: Boolean,
})
const selected = defineModel({ type: String, default: '' })
const toggle = key => { selected.value = selected.value === key ? '' : key }
</script>

<template>
  <section class="categories" :class="{ 'is-full': tiles.length > 5 }" aria-label="Procedimentos por categoria" :aria-busy="loading">
    <div class="numbers">
      <p v-if="loading" class="total"><AppSkeleton width="60px" height="48px" /><AppSkeleton width="110px" height="16px" /></p>
      <p v-else class="total"><strong>{{ total }}</strong> procedimentos</p>
      <AppSkeleton v-if="loading" height="10px" border-radius="99px" />
      <div v-else class="bar" aria-hidden="true"><i v-for="tile in tiles" :key="tile.key" :class="{ 'is-off': selected && selected !== tile.key }" :style="{ flexGrow: tile.count, background: tile.color }" /></div>
    </div>
    <div v-if="loading" class="tiles" aria-hidden="true"><span v-for="n in 3" :key="n" class="tile"><AppSkeleton width="28px" height="24px" /><AppSkeleton width="70%" height="13px" /></span></div>
    <div v-else class="tiles" :class="{ 'is-even': tiles.length % 3 === 1 }">
      <button v-for="tile in tiles" :key="tile.key" type="button" class="tile" :style="{ '--tone': tile.color }" :title="tile.name" :aria-pressed="selected === tile.key" @click="toggle(tile.key)">
        <strong>{{ tile.count }}</strong>
        <span><i /><em>{{ tile.name }}</em></span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.categories { display: grid; grid-template-columns: minmax(240px, 1fr) minmax(0, 2.8fr); gap: var(--ds-space-2); padding: var(--ds-space-2); border-radius: 16px; background: var(--ds-surface-subtle); }
.numbers { display: flex; flex-direction: column; justify-content: center; gap: var(--ds-space-3); padding: var(--ds-space-3) var(--ds-space-4); }
.total { display: flex; align-items: baseline; gap: var(--ds-space-2); margin: 0; font-size: var(--ds-font-md); color: var(--ds-text-muted); }
.total strong { font-size: 3rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1; font-variant-numeric: tabular-nums; color: var(--ds-text); }
.bar { display: flex; gap: 3px; height: 10px; border-radius: 99px; overflow: hidden; }
.bar i { flex-basis: 0; border-radius: 3px; transition: flex-grow var(--ds-duration-base) ease, opacity var(--ds-duration-base) ease; }
.bar .is-off { opacity: .25; }
.tiles { display: flex; flex-wrap: wrap; gap: var(--ds-space-2); min-width: 0; }
.tile { flex: 1 1 0; display: flex; flex-direction: column; justify-content: center; gap: 6px; box-sizing: border-box; min-width: 0; min-height: 76px; padding: var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); font: inherit; text-align: left; color: var(--ds-text); }
button { cursor: pointer; transition: border-color var(--ds-duration-base) ease, background-color var(--ds-duration-base) ease; }
button:hover { border-color: var(--ds-border-control-hover); }
button[aria-pressed='true'] { border-color: var(--tone); background: color-mix(in srgb, var(--tone) 7%, var(--ds-surface)); }
button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
button strong { font-size: 1.5rem; font-weight: 600; letter-spacing: -0.03em; line-height: 1; font-variant-numeric: tabular-nums; }
button span { display: flex; align-items: flex-start; gap: 6px; min-width: 0; font-size: var(--ds-font-sm); line-height: 1.3; color: var(--ds-text-muted); }
button span i { flex: none; width: 8px; height: 8px; margin-top: 4px; border-radius: 50%; background: var(--tone); }
em { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow-wrap: anywhere; font-style: normal; font-weight: 400; }
/* Seis quadros pedem a largura toda: o total e a barra sobem para uma linha só. */
@container (max-width: 1240px) {
  .is-full { grid-template-columns: minmax(0, 1fr); }
  .is-full .numbers { flex-direction: row; align-items: center; justify-content: flex-start; gap: var(--ds-space-4); padding-block: 4px; }
  .is-full .numbers > :last-child { flex: 1; }
  .is-full .total strong { font-size: 2.25rem; }
}
@container (max-width: 860px) { .categories { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 768px) {
  .numbers { gap: 10px; padding: var(--ds-space-2); }
  .total strong { font-size: 2.25rem; }
  .tiles { gap: 6px; }
  /* Três por linha, ou dois quando sobraria um sozinho: nenhum buraco no fim. */
  .tile { flex-basis: 30%; gap: 4px; min-height: 60px; padding: 8px 10px; }
  .is-even .tile { flex-basis: 45%; }
  button strong { font-size: 1.25rem; }
  /* A bolinha sobe para o lado do número: o nome fica com a largura toda do quadro. */
  .tile { position: relative; }
  button span { font-size: var(--ds-font-xs); }
  button span i { position: absolute; margin: 0; top: 12px; right: 10px; }
}
@media (prefers-reduced-motion: reduce) { .bar i, button { transition: none; } }
</style>

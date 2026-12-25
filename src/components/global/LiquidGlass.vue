<script setup>
// Vidro líquido para o que flutua sobre a página no celular. Ver docs/barra-celular.md.
import { onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { canRefract, refractionMap } from '@/utils/glassRefraction'

const props = defineProps({
  radius: { type: Number, default: 32 },
  /** Quanto a borda puxa o que está atrás (px). */
  bend: { type: Number, default: 34 },
  /** Vidro mais leitoso, para listas de opções. */
  frosted: Boolean,
})

const id = `vidro-${useId().replace(/[^\w-]/g, '')}`
const root = ref(null)
const map = ref(null)
let observer

function draw() {
  // offsetWidth ignora a escala das animações: o mapa é sempre o do tamanho final.
  const width = root.value?.offsetWidth
  const height = root.value?.offsetHeight
  if (!width || !height || (map.value?.width === width && map.value?.height === height)) return
  const href = refractionMap(width, height, props.radius, Math.min(height / 2, 22))
  map.value = href && { href, width, height }
}
onMounted(() => {
  if (props.frosted || !canRefract()) return
  draw()
  observer = new ResizeObserver(draw)
  observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div ref="root" class="liquid-glass" :class="{ 'is-frosted': frosted }" :style="{ borderRadius: `${radius}px` }">
    <!-- O vidro é uma camada à parte: assim o conteúdo fica nítido por cima dele. -->
    <span class="pane" aria-hidden="true" :style="map ? { backdropFilter: `url(#${id}) blur(5px) saturate(1.3)` } : undefined"></span>
    <svg v-if="map" class="filter" aria-hidden="true">
      <filter :id="id" x="0" y="0" :width="map.width" :height="map.height" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
        <feImage :href="map.href" x="0" y="0" :width="map.width" :height="map.height" result="mapa" preserveAspectRatio="none" />
        <feDisplacementMap in="SourceGraphic" in2="mapa" :scale="bend * 2" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
    <slot />
  </div>
</template>

<style scoped>
.liquid-glass { position: relative; }
.pane {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(180deg, color-mix(in srgb, var(--branco) 74%, transparent), color-mix(in srgb, var(--branco) 56%, transparent));
  -webkit-backdrop-filter: blur(14px) saturate(1.8);
  backdrop-filter: blur(14px) saturate(1.8);
  box-shadow:
    0 0 0 .5px color-mix(in srgb, var(--ds-slate-900) 14%, transparent),
    0 12px 32px -6px color-mix(in srgb, var(--ds-slate-900) 24%, transparent),
    0 2px 6px color-mix(in srgb, var(--ds-slate-900) 7%, transparent);
}
/* O fio de luz na borda: forte em cima à esquerda e embaixo à direita, como no vidro de verdade. */
.pane::after {
  content: '';
  position: absolute;
  inset: 0;
  padding: 1.5px;
  border-radius: inherit;
  background: linear-gradient(135deg, var(--branco), color-mix(in srgb, var(--branco) 25%, transparent) 35%, color-mix(in srgb, var(--branco) 25%, transparent) 65%, var(--branco));
  mask: linear-gradient(var(--preto) 0 0) content-box exclude, linear-gradient(var(--preto) 0 0);
}
.is-frosted > .pane {
  background: color-mix(in srgb, var(--branco) 82%, transparent);
  -webkit-backdrop-filter: blur(24px) saturate(1.8);
  backdrop-filter: blur(24px) saturate(1.8);
}
.filter { position: absolute; width: 0; height: 0; }
@media (prefers-reduced-transparency: reduce) { .pane, .is-frosted > .pane { background: var(--branco); } }
</style>

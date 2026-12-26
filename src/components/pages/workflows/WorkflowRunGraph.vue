<script setup>
// Desenho do caminho que a execução usou, só para ver: azul onde está, verde no que passou e vermelho onde falhou.
import { computed } from 'vue'
import dagre from 'dagre'
import { Handle, Position, VueFlow } from '@vue-flow/core'
import { Background } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import '@vue-flow/controls/dist/style.css'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import { runStepColor } from '@/utils/workflowRuns'

const props = defineProps({ graph: { type: Object, required: true }, steps: { type: Array, default: () => [] }, current: { type: Array, default: () => [] } }) // current: onde a execução está agora
const SIZE = { width: 220, height: 56 }
const flow = computed(() => {
  const layout = new dagre.graphlib.Graph().setDefaultEdgeLabel(() => ({}))
  layout.setGraph({ rankdir: 'TB', nodesep: 40, ranksep: 40 })
  props.graph.nodes.forEach(({ key }) => layout.setNode(key, { ...SIZE }))
  const edges = props.graph.edges.filter(({ source, target }) => layout.hasNode(source) && layout.hasNode(target))
  edges.forEach(({ source, target }) => layout.setEdge(source, target))
  dagre.layout(layout)
  return {
    nodes: props.graph.nodes.map(({ key, label }) => {
      const { x, y } = layout.node(key)
      const status = props.current.includes(key) ? 'running' : props.steps.findLast(({ nodeKey }) => nodeKey === key)?.status
      return { id: key, type: 'step', data: { label, color: status ? runStepColor(status) : '' }, position: { x: x - SIZE.width / 2, y: y - SIZE.height / 2 }, style: { width: `${SIZE.width}px` } }
    }),
    edges: edges.map((edge, i) => ({ ...edge, id: edge.key || `edge-${i}` })),
  }
})
</script>

<template>
  <div class="run-graph" role="img" aria-label="Desenho dos passos desta execução">
    <VueFlow :nodes="flow.nodes" :edges="flow.edges" :nodes-draggable="false" :nodes-connectable="false" :edges-updatable="false" :elements-selectable="false" fit-view-on-init :max-zoom="1.5">
      <Background :gap="16" pattern-color="var(--ds-slate-300)" />
      <Controls :show-interactive="false">
        <template #icon-zoom-in><AnimatedIcon name="add" :size="14" /><span class="sr-only">Aumentar</span></template>
        <template #icon-zoom-out><AnimatedIcon name="minus" :size="14" /><span class="sr-only">Diminuir</span></template>
        <template #icon-fit-view><AnimatedIcon name="expand" :size="14" /><span class="sr-only">Ver tudo</span></template>
      </Controls>
      <template #node-step="{ data }">
        <div class="step" :style="data.color && { borderColor: data.color }"><Handle type="target" :position="Position.Top" /><i :style="{ background: data.color || 'var(--ds-slate-300)' }" /><span>{{ data.label }}</span><Handle type="source" :position="Position.Bottom" /></div>
      </template>
    </VueFlow>
  </div>
</template>

<style scoped>
.run-graph { overflow: hidden; height: 340px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-sm); background: var(--ds-surface-subtle); }
.step { display: flex; align-items: center; gap: var(--ds-space-2); min-height: 56px; padding: var(--ds-space-2) var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-sm); background: var(--ds-surface); font-size: var(--ds-font-sm); font-weight: 500; line-height: 1.35; color: var(--ds-text); }
.step i { flex: none; width: 8px; height: 8px; border-radius: 50%; }
.run-graph :deep(.vue-flow__handle) { width: 6px; height: 6px; border: 1px solid var(--ds-slate-400); background: var(--ds-surface); }
.run-graph :deep(.vue-flow__edge-path) { stroke: var(--ds-slate-400); }
.run-graph :deep(.vue-flow__controls) { overflow: hidden; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-sm); box-shadow: var(--ds-shadow-sm); }
.run-graph :deep(.vue-flow__controls-button svg) { fill: none; max-width: none; max-height: none; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>

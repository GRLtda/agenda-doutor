<script setup>
// Caminho de uma automação em passos, com um fio ligando tudo. Onde ele se divide, cada saída vira um grupo com o próprio fio.
defineOptions({ name: 'WorkflowPath' })
defineProps({ steps: { type: Array, required: true } }) // o que workflowPath() devolve em cada "paths"
const COLORS = { trigger: 'var(--ds-orange-500)', action: 'var(--ds-emerald-500)', wait: 'var(--ds-violet-500)', condition: 'var(--ds-blue-500)', control: 'var(--ds-slate-400)' }
</script>

<template>
  <ol class="path" :class="{ off: steps[0]?.off }">
    <li v-for="(step, i) in steps" :key="`${step.key}${i}`">
      <i :style="{ background: COLORS[step.family] }" />
      <div>
        <p>{{ step.again ? `Continua em “${step.title}”` : step.title }}</p>
        <small v-if="step.missing">{{ step.missing }}</small>
        <section v-for="branch in step.branches" :key="branch.label + branch.steps[0]?.key" :class="{ off: branch.off }"><h4>{{ branch.label }}</h4><WorkflowPath :steps="branch.steps" /></section>
      </div>
    </li>
  </ol>
</template>

<style scoped>
/* O que a API não segue: apagado, mas legível. */
.off :is(p, small, h4) { color: var(--ds-text-muted); }
.off i { opacity: .35; }
.path { margin: 0; padding: 0; list-style: none; }
li { position: relative; display: flex; gap: var(--ds-space-3); padding-bottom: var(--ds-space-4); }
li:last-child { padding-bottom: 0; }
/* O fio passa pelo meio das bolinhas e para na última. */
li:not(:last-child)::before { content: ''; position: absolute; top: 12px; bottom: -6px; left: 4px; width: 2px; background: var(--ds-border); }
i { position: relative; flex: none; width: 10px; height: 10px; margin-top: 6px; border-radius: 50%; }
div { flex: 1; min-width: 0; }
p { margin: 0; overflow-wrap: anywhere; font-size: var(--ds-font-base); line-height: 22px; }
small { font-size: var(--ds-font-sm); color: var(--ds-danger-text); }
section { margin-top: var(--ds-space-3); padding: var(--ds-space-3); border-radius: var(--ds-radius-sm); background: var(--ds-surface-subtle); }
section + section { margin-top: var(--ds-space-2); }
h4 { margin: 0 0 var(--ds-space-2); font-size: var(--ds-font-sm); font-weight: 600; color: var(--ds-text-secondary); }
</style>

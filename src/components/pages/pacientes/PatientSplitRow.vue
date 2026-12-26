<script setup>
// Linha da lista do PatientSplit: título, linha menor e, no fim, um selo opcional. "dot" é a cor do ponto antes do título; o espaço "before" troca o ponto por outra coisa, como as iniciais. "isOneLine" corta o texto comprido com reticências, para as linhas ficarem iguais.
defineProps({ title: { type: String, required: true }, detail: { type: String, default: '' }, dot: { type: String, default: '' }, isCurrent: Boolean, isOneLine: Boolean })
</script>

<template>
  <button type="button" class="split-row" :class="{ 'is-current': isCurrent, 'is-one-line': isOneLine }" :aria-current="isCurrent || undefined">
    <slot name="before"><i v-if="dot" :style="{ borderColor: dot }" /></slot><span><strong>{{ title }}</strong><small>{{ detail }}</small></span><slot />
  </button>
</template>

<style scoped>
.split-row { display: flex; align-items: center; gap: var(--ds-space-2); width: 100%; min-height: 62px; padding: 10px var(--ds-space-3) 10px var(--ds-space-4); border: 0; background: none; font: inherit; text-align: left; color: var(--ds-text); cursor: pointer; transition: background-color var(--ds-duration-base) ease; }
.split-row:hover { background: var(--ds-surface-subtle); }
.split-row:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
span { flex: 1; min-width: 0; }
i { flex: none; box-sizing: border-box; width: 12px; height: 12px; margin-right: 4px; border: 3px solid; border-radius: 50%; }
strong { display: block; overflow-wrap: anywhere; font-size: var(--ds-font-base); font-weight: 500; }
small { font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.is-one-line :is(strong, small) { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.split-row > :slotted(*) { flex: none; }
@container (min-width: 621px) {
  .is-current, .is-current:hover { background: var(--ds-surface-brand); }
  .is-current strong { font-weight: 600; color: var(--azul-principal); }
}
</style>

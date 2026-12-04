<script setup>
import { ArrowUpRight, Check } from 'lucide-vue-next'
defineProps({
  module: { type: Object, required: true },
  icon: { type: [Object, Function], required: true },
  available: { type: Number, default: 0 },
  watched: { type: Number, default: 0 },
})
defineEmits(['open'])
</script>

<template>
  <button type="button" class="module-card" @click="$emit('open', module)">
    <div class="module-card-top">
      <span class="module-icon"
        ><component :is="icon" :size="22" :stroke-width="1.8" aria-hidden="true" /></span
      ><span v-if="!available" class="module-status">Em breve</span
      ><ArrowUpRight v-else :size="18" class="module-arrow" aria-hidden="true" />
    </div>
    <span class="module-eyebrow">Módulo {{ String(module.number).padStart(2, '0') }}</span>
    <h3>{{ module.title }}</h3>
    <p>{{ module.description }}</p>
    <div class="module-progress" aria-hidden="true">
      <span :style="{ width: Math.round((watched / module.lessons.length) * 100) + '%' }" />
    </div>
    <div class="module-card-bottom">
      <span
        >{{ module.lessons.length }} aulas<span v-if="available">
          · {{ available }} {{ available === 1 ? 'disponível' : 'disponíveis' }}</span
        ></span
      ><span v-if="watched" class="watched"
        ><Check :size="14" aria-hidden="true" /> {{ watched }}
        {{ watched === 1 ? 'assistida' : 'assistidas' }}</span
      ><span v-else class="module-arrow" aria-hidden="true"
        >Explorar <ArrowUpRight :size="14"
      /></span>
    </div>
  </button>
</template>

<style scoped>
.module-progress {
  width: 100%;
  height: 6px;
  border-radius: 99px;
  background: var(--ds-border);
  overflow: hidden;
  margin: 0 0 12px;
}
.module-progress span {
  display: block;
  height: 100%;
  border-radius: 99px;
  background: linear-gradient(90deg, #5b8bf7, var(--azul-principal));
}
.module-card {
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 24px;
  text-align: left;
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-xl, 18px);
  background: linear-gradient(160deg, var(--ds-surface) 55%, var(--ds-surface-brand));
  box-shadow: var(--ds-shadow-xs);
  color: var(--ds-text);
  cursor: pointer;
  transition:
    border-color 200ms,
    transform 200ms;
}
.module-card:hover {
  border-color: var(--ds-border-control-hover);
  transform: translateY(-2px);
}
.module-card:focus-visible {
  outline: 2px solid var(--ds-border-focus);
  outline-offset: 3px;
}
.module-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  margin-bottom: 24px;
}
.module-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-brand);
  color: var(--azul-principal);
}
.module-status {
  background: var(--ds-surface-muted);
  color: var(--ds-text-muted);
  padding: 4px 8px;
  border-radius: var(--ds-radius-full);
  font-size: 0.6875rem;
  font-weight: 500;
}
.module-eyebrow {
  color: var(--ds-text-muted);
  font-size: 0.75rem;
  margin-bottom: 8px;
}
h3 {
  margin: 0 0 8px;
  font-size: 1.0625rem;
  font-weight: 600;
  line-height: 1.4;
}
p {
  margin: 0 0 24px;
  font-size: 0.875rem;
  color: var(--ds-text-muted);
  line-height: 1.65;
}
.module-card-bottom {
  margin-top: auto;
  padding-top: 16px;
  border-top: 1px solid var(--ds-border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  width: 100%;
  font-size: 0.75rem;
  color: var(--ds-text-muted);
}
.module-arrow,
.watched {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.module-arrow {
  color: var(--ds-text-secondary);
}
.watched {
  color: var(--ds-success-text);
}
@media (prefers-reduced-motion: reduce) {
  .module-card,
  .module-card:hover {
    transition: none;
    transform: none;
  }
}
</style>

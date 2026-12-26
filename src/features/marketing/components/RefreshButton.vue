<script setup>
// Botão de atualizar: as setas correm até a resposta chegar.
import { onUnmounted, ref } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
const props = defineProps({ label: { type: String, required: true }, run: { type: Function, required: true } })
const arrows = ref(null)
const isRunning = ref(false)
let spin
async function start() {
  if (isRunning.value) return
  isRunning.value = true
  spin = setInterval(() => arrows.value?.play(), 100)
  try { await props.run() } finally { clearInterval(spin); isRunning.value = false }
}
onUnmounted(() => clearInterval(spin))
</script>

<template>
  <AppButton class="refresh" size="sm" variant="outline" :disabled="isRunning" :title="label" :aria-label="label" @click="start"><AnimatedIcon ref="arrows" click-only name="refresh" :size="16" /></AppButton>
</template>

<style scoped>
.refresh { width: var(--ds-control-height-sm); padding: 0; }
.refresh:disabled { opacity: 1; }
@media (max-width: 768px) { .refresh { width: var(--ds-control-height-md); height: var(--ds-control-height-md); } }
</style>

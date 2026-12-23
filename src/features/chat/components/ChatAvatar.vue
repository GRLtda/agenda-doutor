<script setup>
// Foto do contato ou inicial em círculo azul claro (mesmo padrão do avatar das tabelas).
import { computed, ref, watch } from 'vue'
import { initials } from '../chatFormat'

const props = defineProps({
  name: { type: String, default: '' },
  photoUrl: { type: String, default: '' },
  size: { type: Number, default: 40 },
})
const failed = ref(false)
watch(() => props.photoUrl, () => { failed.value = false })
const style = computed(() => ({ width: `${props.size}px`, height: `${props.size}px`, fontSize: `${Math.round(props.size * 0.4)}px` }))
</script>

<template>
  <span class="chat-avatar" :style="style" aria-hidden="true">
    <img v-if="photoUrl && !failed" :src="photoUrl" alt="" referrerpolicy="no-referrer" decoding="async" @error="failed = true" />
    <span v-else>{{ initials(name) }}</span>
  </span>
</template>

<style scoped>
.chat-avatar {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: var(--ds-radius-full);
  background: var(--ds-surface-brand);
  color: var(--azul-principal);
  font-weight: 700;
  line-height: 1;
}
.chat-avatar img { width: 100%; height: 100%; object-fit: cover; }
</style>

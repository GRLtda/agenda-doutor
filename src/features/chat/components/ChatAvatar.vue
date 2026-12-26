<script setup>
// Foto do contato ou as iniciais. Com "color", as iniciais ficam no tom da situação, como em Pacientes; sem ela, azul claro.
import { computed, ref, watch } from 'vue'
import { initials } from '../chatFormat'

const props = defineProps({
  name: { type: String, default: '' },
  photoUrl: { type: String, default: '' },
  size: { type: Number, default: 40 },
  color: { type: String, default: '' },
})
const failed = ref(false)
watch(() => props.photoUrl, () => { failed.value = false })
const style = computed(() => ({ width: `${props.size}px`, height: `${props.size}px`, fontSize: `${Math.round(props.size * (props.color ? 0.35 : 0.4))}px`, '--tone': props.color || undefined }))
</script>

<template>
  <span class="chat-avatar" :class="{ 'is-toned': color }" :style="style" aria-hidden="true">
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
.is-toned { background: color-mix(in srgb, var(--tone) 12%, var(--ds-surface)); font-weight: 600; letter-spacing: -0.01em; color: color-mix(in srgb, var(--tone) 82%, var(--ds-black)); }
.chat-avatar img { width: 100%; height: 100%; object-fit: cover; }
</style>

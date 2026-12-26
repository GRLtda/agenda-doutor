<script setup>
// Iniciais do paciente no tom da situação dele.
import { initials } from '@/utils/patientSituation'
defineProps({ name: { type: String, default: '' }, size: { type: Number, default: 40 }, color: { type: String, default: 'var(--azul-principal)' } })
</script>

<template>
  <span class="initials" :style="{ '--tone': color, width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * .35)}px` }" aria-hidden="true">{{ initials(name) }}</span>
</template>

<style scoped>
.initials { display: grid; flex-shrink: 0; place-items: center; border-radius: 50%; background: color-mix(in srgb, var(--tone) 12%, var(--ds-surface)); font-weight: 600; letter-spacing: -0.01em; color: color-mix(in srgb, var(--tone) 82%, var(--ds-black)); }
</style>

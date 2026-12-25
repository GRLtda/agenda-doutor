<script setup>
import { ref, watch } from 'vue'
import { Building2 } from 'lucide-vue-next'

// Foto redonda da clínica no visual do onboarding. Sem foto (ou se ela não abrir), mostra o prédio.
const props = defineProps({
  src: { type: String, default: '' },
  name: { type: String, default: '' },
  // 'sm' (56px) | 'md' (72px, sobre a foto do painel) | 'lg' (116px)
  size: { type: String, default: 'lg' },
  // Contorno azul em vez de cinza
  highlight: { type: Boolean, default: false },
})
const failed = ref(false)
watch(() => props.src, () => { failed.value = false })
const iconSize = { sm: 26, md: 30, lg: 40 }
</script>

<template>
  <span class="clinic-av" :class="[`is-${size}`, { 'is-highlight': highlight, 'has-photo': src && !failed }]">
    <img v-if="src && !failed" :src="src" :alt="name ? `Foto de ${name}` : ''" @error="failed = true" />
    <Building2 v-else :size="iconSize[size]" aria-hidden="true" />
  </span>
</template>

<style scoped>
.clinic-av {
  display: flex; align-items: center; justify-content: center; flex: none; overflow: hidden; box-sizing: border-box;
  border-radius: 50%; background: var(--ds-indigo-50); color: var(--azul-principal);
}
.clinic-av img { display: block; width: 100%; height: 100%; object-fit: cover; }
.is-sm { width: 56px; height: 56px; }
.is-md { width: 72px; height: 72px; border: 2px solid rgba(255, 255, 255, 0.55); }
.is-md:not(.has-photo) { background: rgba(255, 255, 255, 0.2); color: var(--branco); }
.is-lg { width: 116px; height: 116px; border: 2px dashed var(--ds-brand-200); }
.is-lg.has-photo { border: 3px solid var(--branco); background: var(--branco); box-shadow: 0 0 0 2px var(--ds-slate-200); }
.is-lg.has-photo.is-highlight { box-shadow: 0 0 0 2px var(--azul-principal), 0 10px 24px rgba(0, 87, 255, 0.22); }
</style>

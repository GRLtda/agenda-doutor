<script setup>
// Lista de pacientes como a agenda de contatos do celular, separada por letra.
import { computed } from 'vue'
import { ChevronRight } from 'lucide-vue-next'
import PatientInitials from './PatientInitials.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import { phoneLabel, situationOf } from '@/utils/patientSituation'
const props = defineProps({ patients: { type: Array, required: true }, loading: Boolean, selectedId: { type: String, default: '' } })
defineEmits(['select', 'open']) // um clique mostra o cartão; dois abrem a ficha
const groups = computed(() => {
  const letters = new Map()
  for (const patient of props.patients) {
    const letter = (patient.name || '').trim().normalize('NFD').charAt(0).toUpperCase() || '#'
    if (!letters.has(letter)) letters.set(letter, [])
    letters.get(letter).push({ patient, situation: situationOf(patient) })
  }
  return [...letters]
})
</script>

<template>
  <div class="contacts">
    <section v-if="loading" aria-hidden="true">
      <h3><AppSkeleton width="14px" height="12px" /></h3>
      <ul><li v-for="n in 9" :key="n"><span class="contact"><AppSkeleton width="40px" height="40px" border-radius="50%" /><span class="person"><AppSkeleton :width="n % 2 ? '45%' : '60%'" height="14px" /><AppSkeleton width="35%" height="10px" /></span><AppSkeleton width="96px" height="14px" /></span></li></ul>
    </section>
    <section v-for="[letter, people] in groups" v-else :key="letter" :aria-label="`Letra ${letter}`">
      <h3>{{ letter }}</h3>
      <ul>
        <li v-for="{ patient, situation } in people" :key="patient._id" :class="{ 'is-selected': patient._id === selectedId }">
          <button type="button" class="contact" @click="$emit('select', patient)" @dblclick="$emit('open', patient)">
            <PatientInitials :name="patient.name" :color="situation.color" />
            <span class="person"><strong>{{ patient.name }}</strong><small>{{ phoneLabel(patient) || patient.email }}</small><span class="when below" aria-hidden="true"><i :style="{ background: situation.color }" />{{ situation.title }}</span></span>
            <span class="when side"><i :style="{ background: situation.color }" />{{ situation.title }}</span>
            <ChevronRight :size="16" />
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
ul { margin: 0; padding: 0; list-style: none; }
/* A rolagem é da página, que tem 1.5rem de respiro em cima: a letra gruda na borda, sem vão. */
h3 { position: sticky; z-index: 1; top: -1.5rem; padding: 6px var(--ds-space-4); background: var(--ds-surface-subtle); font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-muted); }
li { display: flex; align-items: center; transition: background-color var(--ds-duration-base) ease; }
li + li { border-top: 1px solid var(--ds-border); }
li:hover { background: var(--ds-surface-subtle); }
li.is-selected { background: var(--ds-surface-brand); }
.contact { display: flex; flex: 1; align-items: center; gap: var(--ds-space-3); min-width: 0; min-height: 62px; padding: var(--ds-space-2) var(--ds-space-3) var(--ds-space-2) var(--ds-space-4); border: 0; background: none; font: inherit; text-align: left; color: var(--ds-text); }
button { cursor: pointer; }
button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; border-radius: var(--ds-radius-md); }
.contact svg { flex-shrink: 0; color: var(--ds-text-subtle); }
.person { display: flex; flex: 1; flex-direction: column; gap: 2px; min-width: 0; }
.person strong { font-size: var(--ds-font-base); font-weight: 500; }
.person strong, small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
small { font-size: var(--ds-font-xs); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.when { display: flex; flex-shrink: 0; align-items: center; gap: 6px; font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-secondary); }
.when i { flex-shrink: 0; width: 8px; height: 8px; border-radius: 50%; }
.below { display: none; }
@media (max-width: 640px) {
  .contact { gap: 10px; padding-left: var(--ds-space-3); padding-right: var(--ds-space-2); }
  .when { font-size: var(--ds-font-xs); }
  /* A situação desce para o telefone caber inteiro. */
  .side { display: none; }
  .below { display: flex; margin-top: 2px; }
}
@media (prefers-reduced-motion: reduce) { li { transition: none; } }
</style>

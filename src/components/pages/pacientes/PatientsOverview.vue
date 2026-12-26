<script setup>
// Topo de Pacientes: os quatro grupos, que filtram a lista ao clicar.
import SituationOverview from '@/components/global/SituationOverview.vue'
import { SITUATIONS } from '@/utils/patientSituation'
defineProps({ counts: { type: Object, default: null } })
const selected = defineModel({ type: String, default: '' })
</script>

<template>
  <SituationOverview v-model="selected" :items="SITUATIONS" :counts="counts" :nouns="['paciente', 'pacientes']" label="Pacientes por situação" />
</template>

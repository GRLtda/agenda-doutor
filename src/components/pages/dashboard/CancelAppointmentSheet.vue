<script setup>
// Folha que pergunta o motivo antes de cancelar um agendamento. Quem abre cancela de verdade no "confirm".
import { ref } from 'vue'
import AppButton from '@/components/global/AppButton.vue'
import AppChoice from '@/components/global/AppChoice.vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import BottomSheet from '@/components/global/BottomSheet.vue'

defineProps({
  loading: Boolean,
  absolute: Boolean, // dentro de uma gaveta, no lugar de cobrir a tela
  required: Boolean, // a clínica exige o motivo
  summary: { type: String, default: '' }, // de quem e quando: "Paulo Alves, 28/12 às 15:30"
})
const emit = defineEmits(['close', 'confirm'])

const cancelReason = ref('')
const reasonOptions = ['Paciente desistiu', 'Imprevisto médico', 'Erro de agendamento', 'Não compareceu', 'Duplicidade', 'Procedimento contraindicado', 'Remarcado', 'Outro'].map((reason) => ({ value: reason, label: reason }))
</script>

<template>
  <BottomSheet :absolute="absolute" @close="emit('close')">
    <template #header>
      <h3>Cancelar agendamento?</h3>
      <p>{{ summary ? `${summary}. ` : '' }}Dá para reabrir depois.</p>
    </template>

    <div class="reasons">
      <AppChoice v-model="cancelReason" :label="required ? 'Motivo' : 'Motivo (opcional)'" :options="reasonOptions" clearable />
      <AppTextarea v-model="cancelReason" aria-label="Motivo com suas palavras" placeholder="Ou escreva com suas palavras" :rows="2" :maxlength="140" />
    </div>

    <template #footer>
      <div class="actions">
        <AppButton variant="outline" @click="emit('close')">Voltar</AppButton>
        <AppButton variant="dangerous" :loading="loading" :disabled="loading" @click="emit('confirm', cancelReason)">Cancelar agendamento</AppButton>
      </div>
    </template>
  </BottomSheet>
</template>

<style scoped>
h3 { margin: 0; font-size: var(--ds-font-lg); font-weight: 600; color: var(--ds-text); }
p { margin: 2px 0 0; font-size: var(--ds-font-base); color: var(--ds-text-muted); }
.reasons { display: grid; gap: var(--ds-space-4); padding: 0 var(--ds-space-2); }
.actions { display: grid; grid-template-columns: 1fr 1fr; gap: var(--ds-space-2); }
@media (max-width: 400px) { .actions { grid-template-columns: auto 1fr; } }
</style>

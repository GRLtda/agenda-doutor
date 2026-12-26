<script setup>
// Respostas possíveis de uma pergunta de múltipla escolha, na pergunta principal e na condicional. Só de CreateAnamnesisModal.
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import FormInput from '@/components/global/FormInput.vue'
import RowTool from '@/components/global/RowTool.vue'
defineProps({ options: { type: Array, default: () => [] } })
defineEmits(['write', 'add', 'remove'])
</script>

<template>
  <div class="answers" role="group" aria-label="Respostas possíveis">
    <span class="label">Respostas possíveis</span>
    <div v-for="(option, index) in options" :key="index" class="answer">
      <FormInput :model-value="option" placeholder="Texto da resposta" :input-attrs="{ 'aria-label': `Resposta ${index + 1}` }" @update:model-value="$emit('write', index, $event)" />
      <RowTool icon="trash" :label="`Remover resposta ${index + 1}`" @click="$emit('remove', index)" />
    </div>
    <AppButton class="add" size="sm" variant="outline" @click="$emit('add')"><AnimatedIcon name="add" :size="16" />Resposta</AppButton>
  </div>
</template>

<style scoped>
.answers { display: grid; gap: var(--ds-space-2); }
.label { font-size: 0.875rem; font-weight: 500; }
.answer { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--ds-space-1); }
.add { justify-self: start; }
</style>

<script setup>
import { ref, watch, onMounted } from 'vue'

const props = defineProps({
  modelValue: {
    type: Number,
    default: 0,
  },
  placeholder: {
    type: String,
    default: 'R$ 0,00',
  },
})

const emit = defineEmits(['update:modelValue'])

const inputRef = ref(null)
const displayValue = ref('')

const formatCurrency = (value) => {
  if (value === undefined || value === null) return ''
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)
}

const parseCurrency = (value) => {
  return Number(value.replace(/[^0-9]/g, '')) / 100
}

const handleInput = (event) => {
  const value = event.target.value
  const numericValue = parseCurrency(value)
  emit('update:modelValue', numericValue)
  
  // Update display value to keep cursor position logic simple for now, 
  // or just let the watcher handle it (might jump cursor)
  // For a simple "money mask", we usually update the input value immediately
  // But let's try a smoother approach:
  // We only update the display value if it's different to avoid cursor jumps if possible,
  // but with currency formatting it's tricky.
  // Let's stick to the "update on input" for the mask effect.
  displayValue.value = formatCurrency(numericValue)
}

watch(
  () => props.modelValue,
  (newValue) => {
    displayValue.value = formatCurrency(newValue)
  },
  { immediate: true }
)
</script>

<template>
  <input
    ref="inputRef"
    type="text"
    class="currency-input ds-control"
    :value="displayValue"
    @input="handleInput"
    :placeholder="placeholder"
  />
</template>

<style scoped>
/* Borda, fundo, raio, hover, foco e placeholder vêm de .ds-control (controls.css). */
.currency-input {
  height: var(--ds-control-height);
  padding: 0 1rem;
  font-size: 1rem;
  font-family: inherit;
  width: 100%;
}
</style>

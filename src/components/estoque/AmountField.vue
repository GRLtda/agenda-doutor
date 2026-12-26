<script setup>
// Quantidade com vírgula, como se escreve: "2,5". Quem usa recebe número, ou null com o campo vazio.
import { nextTick, ref, watch } from 'vue'
import FormInput from '@/components/global/FormInput.vue'

const props = defineProps({ modelValue: { type: Number, default: null }, whole: Boolean }) // whole: teclado só de números no celular
const emit = defineEmits(['update:modelValue'])
const write = value => (Number.isFinite(value) ? String(value).replace('.', ',') : '')
function read(typed) {
  let clean = typed.replace(/[^\d.,-]/g, '')
  // 1.500 é mil e quinhentos; 2.5, de quem digita ponto, é dois e meio.
  if (clean.includes(',') || /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(clean)) clean = clean.replace(/\./g, '').replace(',', '.')
  const value = parseFloat(clean)
  return Number.isFinite(value) ? value : null
}
const text = ref(write(props.modelValue))
watch(() => props.modelValue, value => { if (value !== read(text.value)) text.value = write(value) })
function change(typed) { text.value = typed; if (read(typed) !== props.modelValue) emit('update:modelValue', read(typed)) }
/** Ao sair, o campo mostra o que foi entendido. */
async function settle() { await nextTick(); text.value = write(read(text.value)) }
</script>

<template>
  <FormInput :model-value="text" :input-attrs="{ inputmode: whole ? 'numeric' : 'decimal', autocomplete: 'off' }" @update:model-value="change" @focusout="settle" />
</template>

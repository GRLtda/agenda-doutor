<script setup>
// EstoqueFormLote.vue — Formulário de entrada de mercadoria (criação de lote)
import { ref, watch, computed } from 'vue'
import FormInput from '@/components/global/FormInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import { measureOf } from '@/utils/stock'
import AmountField from './AmountField.vue'

const props = defineProps({
  modelValue: {
    type: Object,
    required: true,
  },
  produtos: {
    type: Array,
    default: () => [],
  },
})

const emit = defineEmits(['update:modelValue'])

const form = ref({ ...props.modelValue })
const errors = ref({})

watch(() => props.modelValue, (val) => {
  // Evitar overwrite se estamos no meio de uma edição local
  if (JSON.stringify(form.value) !== JSON.stringify(val)) {
    form.value = { ...val }
  }
}, { deep: true })

function validate() {
  const newErrors = {}
  
  if (!form.value.produtoId) newErrors.produtoId = 'Selecione um produto'
  
  if (!form.value.numeroLote || form.value.numeroLote.trim().length === 0) {
    newErrors.numeroLote = 'Número do lote é obrigatório'
  } else if (form.value.numeroLote.length > 100) {
    newErrors.numeroLote = 'Máximo de 100 caracteres'
  }

  if (!form.value.dataValidade) {
    newErrors.dataValidade = 'Data de validade é obrigatória'
  } else {
    const dataVal = new Date(form.value.dataValidade)
    const hojeData = new Date()
    hojeData.setHours(0, 0, 0, 0)
    if (dataVal <= hojeData) {
      newErrors.dataValidade = 'A validade deve ser uma data futura'
    }
  }

  if (!form.value.saldoInicial && form.value.saldoInicial !== 0) {
    newErrors.saldoInicial = 'Quantidade é obrigatória'
  } else if (form.value.saldoInicial <= 0) {
    newErrors.saldoInicial = 'Quantidade deve ser maior que zero'
  } else if (produtoSelecionado.value?.aceitaFracao === false && !Number.isInteger(Number(form.value.saldoInicial))) {
    newErrors.saldoInicial = `"${produtoSelecionado.value.nome}" não aceita quantidade quebrada. Informe um número inteiro.`
  }

  if (form.value.fornecedor && form.value.fornecedor.length > 200) {
    newErrors.fornecedor = 'Máximo de 200 caracteres'
  }
  if (form.value.notaFiscal && form.value.notaFiscal.length > 100) {
    newErrors.notaFiscal = 'Máximo de 100 caracteres'
  }

  errors.value = newErrors
  return Object.keys(newErrors).length === 0
}

function update(field, value) {
  form.value[field] = value
  
  // Se a data mudar, garantir que seja enviada no formato que o Zod espera (ISO datetime)
  // Mas no form interno mantemos YYYY-MM-DD para o input Date
  let valueToEmit = value
  if (field === 'dataValidade' && value) {
    // Adiciona T00:00:00Z para satisfazer z.datetime() do backend
    valueToEmit = `${value}T12:00:00.000Z`
  }

  const updatedForm = { ...form.value }
  if (field === 'dataValidade') updatedForm.dataValidade = valueToEmit

  emit('update:modelValue', updatedForm)
  
  // Limpa erro do campo ao digitar
  if (errors.value[field]) {
    delete errors.value[field]
  }
}

// Recusa da API volta para o campo (docs/estoque.md).
function setErrors(fields = {}) {
  errors.value = { ...fields }
}

defineExpose({ validate, setErrors })

// Data mínima para validade = amanhã (pois o backend pede data futura)
const amanha = new Date()
amanha.setDate(amanha.getDate() + 1)
const amanhaISO = [amanha.getFullYear(), amanha.getMonth() + 1, amanha.getDate()].map(n => String(n).padStart(2, '0')).join('-') // no fuso de quem usa

const produtoSelecionado = computed(() => props.produtos.find((p) => p._id === form.value.produtoId))

const opcoesProdutos = computed(() => 
  props.produtos.map(p => ({
    label: `${p.nome} (${measureOf(p.unidadeMedida, 1)})`,
    value: p._id
  }))
)
</script>

<template>
  <div class="stock-form">
    <StyledSelect label="Produto" required :options="opcoesProdutos" :model-value="form.produtoId" :error="errors.produtoId" @update:model-value="update('produtoId', $event)" />
    <FormInput label="Número do lote" required placeholder="Ex: LT-2025-001" :model-value="form.numeroLote" :error="errors.numeroLote" @update:model-value="update('numeroLote', $event)" />
    <FormInput label="Data de validade" required type="date" :input-attrs="{ min: amanhaISO }" :model-value="form.dataValidade?.split('T')[0]" :error="errors.dataValidade" @update:model-value="update('dataValidade', $event)" />
    <AmountField label="Quantidade recebida" required placeholder="Ex: 10" :whole="produtoSelecionado?.aceitaFracao === false" :model-value="form.saldoInicial" :error="errors.saldoInicial" @update:model-value="update('saldoInicial', $event)" />
    <FormInput label="Fornecedor" placeholder="Ex: Distribuidora Médica" :model-value="form.fornecedor" :error="errors.fornecedor" @update:model-value="update('fornecedor', $event)" />
    <FormInput label="Nota fiscal" placeholder="Ex: NF-0042" :model-value="form.notaFiscal" :error="errors.notaFiscal" @update:model-value="update('notaFiscal', $event)" />
    <p class="hint">A entrada aparece em Movimentações com o seu nome.</p>
  </div>
</template>

<style scoped src="./stockForm.css"></style>

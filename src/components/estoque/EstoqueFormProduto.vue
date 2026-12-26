<script setup>
// EstoqueFormProduto.vue — Formulário de produto (criar/editar)
import { ref, watch } from 'vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import FormInput from '@/components/global/FormInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import Switch from '@/components/global/Switch.vue'
import AmountField from './AmountField.vue'

const props = defineProps({
  modelValue: {
    type: Object,
    required: true,
  },
})

const emit = defineEmits(['update:modelValue'])

const form = ref({ ...props.modelValue })
const errors = ref({})

watch(() => props.modelValue, (val) => {
  if (JSON.stringify(form.value) !== JSON.stringify(val)) {
    form.value = { ...val }
  }
}, { deep: true })

function validate() {
  const newErrors = {}

  if (!form.value.nome || form.value.nome.trim().length < 2) {
    newErrors.nome = 'O nome deve ter pelo menos 2 caracteres'
  } else if (form.value.nome.length > 200) {
    newErrors.nome = 'Máximo de 200 caracteres'
  }

  if (!form.value.unidadeMedida) {
    newErrors.unidadeMedida = 'Selecione uma unidade de medida'
  } else if (!unidades.find(u => u.value === form.value.unidadeMedida)) {
    newErrors.unidadeMedida = 'Unidade de medida inválida'
  }

  if (form.value.categoria && form.value.categoria.length > 100) {
    newErrors.categoria = 'Máximo de 100 caracteres'
  }

  if (form.value.fabricante && form.value.fabricante.length > 200) {
    newErrors.fabricante = 'Máximo de 200 caracteres'
  }

  if (form.value.quantidadeMinima < 0) {
    newErrors.quantidadeMinima = 'Não pode ser negativa'
  }

  errors.value = newErrors
  return Object.keys(newErrors).length === 0
}

function update(field, value) {
  form.value[field] = value
  emit('update:modelValue', { ...form.value })
  
  if (errors.value[field]) {
    delete errors.value[field]
  }
}

function setErrors(fields = {}) {
  errors.value = { ...fields }
}

defineExpose({ validate, setErrors })

const unidades = [
  { label: 'Unidade', value: 'UNIDADE' },
  { label: 'mL', value: 'ML' },
  { label: 'Seringa', value: 'SERINGA' }
]

const categorias = [
  { label: 'Sem categoria', value: '' },
  { label: 'Preenchimento', value: 'Preenchimento' },
  { label: 'Toxina Botulínica', value: 'Toxina Botulínica' },
  { label: 'Skinbooster', value: 'Skinbooster' },
  { label: 'Fio', value: 'Fio' },
  { label: 'Anestésico', value: 'Anestésico' },
  { label: 'Material cirúrgico', value: 'Material cirúrgico' },
  { label: 'Descartáveis', value: 'Descartáveis' },
  { label: 'Outros', value: 'Outros' }
]
</script>

<template>
  <div class="stock-form">
    <FormInput label="Nome do produto" required placeholder="Ex: Ácido hialurônico 1 mL" :model-value="form.nome" :error="errors.nome" @update:model-value="update('nome', $event)" />
    <StyledSelect label="Unidade de medida" required :options="unidades" :model-value="form.unidadeMedida" :error="errors.unidadeMedida" @update:model-value="update('unidadeMedida', $event)" />
    <StyledSelect label="Categoria" :options="categorias" :model-value="form.categoria" :error="errors.categoria" @update:model-value="update('categoria', $event)" />
    <FormInput label="Fabricante" placeholder="Ex: Galderma" :model-value="form.fabricante" :error="errors.fabricante" @update:model-value="update('fabricante', $event)" />
    <AppTextarea label="Descrição" placeholder="Ex: indicação de uso, conservação ou apresentação" :maxlength="1000" :model-value="form.descricao || ''" :error="errors.descricao || ''" @update:model-value="update('descricao', $event)" />
    <div class="field">
      <AmountField label="Mínimo em casa" placeholder="0" :model-value="form.quantidadeMinima" :error="errors.quantidadeMinima" @update:model-value="update('quantidadeMinima', $event ?? 0)" />
      <p class="hint">Quando tiver menos que isso, o produto aparece no Resumo.</p>
    </div>
    <div class="fraction">
      <div><span class="label">Pode usar quantidade quebrada</span><p class="hint">Por exemplo, 0,5 mL.</p></div>
      <Switch :model-value="Boolean(form.aceitaFracao)" aria-label="Pode usar quantidade quebrada" @update:model-value="update('aceitaFracao', $event)" />
    </div>
  </div>
</template>

<style scoped src="./stockForm.css"></style>
<style scoped>
.fraction { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-3); }
</style>

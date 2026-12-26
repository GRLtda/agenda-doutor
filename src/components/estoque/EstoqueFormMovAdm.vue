<script setup>
// EstoqueFormMovAdm.vue — Formulário de baixa administrativa
import { ref, watch, computed } from 'vue'
import AppTextarea from '@/components/global/AppTextarea.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import { amountLabel, formatAmount, measureOf, validityLabel } from '@/utils/stock'
import AmountField from './AmountField.vue'

const props = defineProps({
  modelValue: {
    type: Object,
    required: true,
  },
  lotes: {
    type: Array,
    default: () => [],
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
  if (JSON.stringify(form.value) !== JSON.stringify(val)) {
    form.value = { ...val }
  }
}, { deep: true })

function validate() {
  const newErrors = {}

  if (!form.value.produtoId) newErrors.produtoId = 'Selecione um produto'
  if (!form.value.loteId) newErrors.loteId = 'Selecione um lote'
  if (!form.value.motivo) newErrors.motivo = 'Selecione o motivo'
  
  if (!form.value.quantidade && form.value.quantidade !== 0) {
    newErrors.quantidade = 'Quantidade é obrigatória'
  } else if (form.value.quantidade <= 0) {
    newErrors.quantidade = 'Deve ser maior que zero'
  } else if (form.value.quantidade > saldoMaximo.value) {
    newErrors.quantidade = `Este lote só tem ${formatAmount(saldoMaximo.value)}.`
  } else if (produto.value?.aceitaFracao === false && !Number.isInteger(form.value.quantidade)) {
    newErrors.quantidade = `"${produto.value.nome}" não aceita quantidade quebrada. Informe um número inteiro.`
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

// Recusa da API volta para o campo (docs/estoque.md).
function setErrors(fields = {}) {
  errors.value = { ...fields }
}

defineExpose({ validate, setErrors })

const motivos = [
  { value: 'VENCIMENTO', label: 'Vencimento' },
  { value: 'AVARIA',     label: 'Avaria' },
  { value: 'AJUSTE_INVENTARIO', label: 'Ajuste de estoque' },
  { value: 'PERDA',      label: 'Perda ou extravio' },
]

const produto = computed(() => props.produtos.find(({ _id }) => _id === form.value.produtoId))
const loteSelecionado = computed(() =>
  props.lotes.find((l) => l._id === form.value.loteId)
)

const saldoMaximo = computed(() => loteSelecionado.value?.saldoAtual ?? Infinity)

const opcoesProdutos = computed(() => 
  props.produtos.map(p => ({
    label: `${p.nome} (${measureOf(p.unidadeMedida, 1)})`,
    value: p._id
  }))
)

const opcoesLotes = computed(() => 
  props.lotes.map(l => ({
    label: `${l.numeroLote} · tem ${amountLabel(l.saldoAtual, produto.value?.unidadeMedida)} · vence ${validityLabel(l.dataValidade)}`,
    value: l._id
  }))
)
</script>

<template>
  <div class="stock-form">
    <StyledSelect label="Produto" required :options="opcoesProdutos" :model-value="form.produtoId" :error="errors.produtoId" @update:model-value="update('produtoId', $event)" />
    <StyledSelect label="Lote" required :options="opcoesLotes" :model-value="form.loteId" :error="errors.loteId" @update:model-value="update('loteId', $event)" />
    <div class="field" role="group" aria-label="Motivo">
      <span class="label">Motivo<span class="required">*</span></span>
      <div class="reasons">
        <button v-for="m in motivos" :key="m.value" type="button" class="reason" :aria-pressed="form.motivo === m.value" @click="update('motivo', m.value)">{{ m.label }}</button>
      </div>
      <span v-if="errors.motivo" class="error">{{ errors.motivo }}</span>
    </div>
    <AmountField label="Quantidade" required placeholder="Ex: 3" :whole="produto?.aceitaFracao === false" :model-value="form.quantidade" :error="errors.quantidade" @update:model-value="update('quantidade', $event)" />
    <AppTextarea label="Observação" placeholder="Ex: caixa molhou no armário" :maxlength="500" :model-value="form.observacao || ''" :error="errors.observacao || ''" @update:model-value="update('observacao', $event)" />
    <p class="hint">A baixa aparece em Movimentações com o seu nome e não dá para desfazer.</p>
  </div>
</template>

<style scoped src="./stockForm.css"></style>
<style scoped>
.reasons { display: grid; grid-template-columns: 1fr 1fr; gap: var(--ds-space-2); }
.reason { min-height: var(--ds-control-height); padding: 0 var(--ds-space-2); border: 1px solid var(--ds-border-control); border-radius: var(--ds-radius-control); background: var(--ds-control-bg); font: inherit; font-size: var(--ds-font-base); color: var(--ds-text-secondary); cursor: pointer; }
.reason:hover { background: var(--ds-surface-subtle); }
.reason[aria-pressed='true'] { border-color: var(--azul-principal); background: var(--ds-surface-brand); font-weight: 500; color: var(--azul-principal); }
.reason:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
</style>

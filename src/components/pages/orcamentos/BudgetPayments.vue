<script setup>
/** Formas de pagamento do orçamento, com valor por forma, entrada, parcelas e vencimento (docs/orcamentos.md). */
import { computed } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppDateField from '@/components/global/AppDateField.vue'
import CurrencyInput from '@/components/global/CurrencyInput.vue'
import FormInput from '@/components/global/FormInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { BUDGET_PAYMENT_METHODS, MAX_INSTALLMENTS, paymentDifference, toCents } from '@/utils/budgets'

const props = defineProps({
  modelValue: { type: Array, required: true },
  // Total do orçamento em reais.
  total: { type: Number, required: true },
  // { índice: { method, amountCents, installments, dueDate, description } }
  errors: { type: Object, default: () => ({}) },
  // Erro da soma.
  error: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue'])

const money = (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
const totalCents = computed(() => toCents(props.total))
const difference = computed(() => paymentDifference(props.modelValue, totalCents.value))

const patch = (index, change) => emit('update:modelValue', props.modelValue.map((item, i) => (i === index ? { ...item, ...change } : item)))
const remove = (index) => emit('update:modelValue', props.modelValue.filter((_, i) => i !== index))
// A forma nova já vem com o que falta, para fechar a conta sem digitar.
const add = () => emit('update:modelValue', [...props.modelValue, { method: 'PIX', installments: 1, amountCents: Math.max(0, difference.value ?? totalCents.value), description: '' }])
const fillRest = (index) => patch(index, { amountCents: (props.modelValue[index].amountCents || 0) + (difference.value ?? totalCents.value) })
const canFill = (index) => (props.modelValue[index].amountCents || 0) + (difference.value ?? totalCents.value) > 0 && difference.value !== 0

const installmentOptions = (payment) => Array.from({ length: MAX_INSTALLMENTS }, (_, i) => {
  const count = i + 1
  if (count === 1) return { value: 1, label: 'À vista' }
  return { value: count, label: payment.amountCents > 0 ? `${count}x de ${money(payment.amountCents / 100 / count)}` : `Até ${count}x` }
})
</script>

<template>
  <PatientPanel title="Como vai pagar" flush>
    <template #actions><AppButton variant="outline" size="sm" @click="add"><AnimatedIcon name="add" :size="16" />Adicionar</AppButton></template>

    <p v-if="!modelValue.length" class="empty">Nenhuma forma de pagamento combinada.</p>

    <article v-for="(payment, index) in modelValue" :key="index">
      <div class="fields">
        <StyledSelect
          :model-value="payment.method"
          label="Forma"
          :options="BUDGET_PAYMENT_METHODS"
          :error="errors[index]?.method || ''"
          @update:model-value="patch(index, { method: $event, installments: 1 })"
        />
        <div class="field">
          <span class="field-label">Valor</span>
          <CurrencyInput
            :model-value="(payment.amountCents || 0) / 100"
            :class="{ 'has-error': errors[index]?.amountCents }"
            :aria-label="`Valor da forma ${index + 1}`"
            :aria-invalid="errors[index]?.amountCents ? 'true' : undefined"
            @update:model-value="patch(index, { amountCents: toCents($event) })"
          />
          <span v-if="errors[index]?.amountCents" class="error-text" role="alert">{{ errors[index].amountCents }}</span>
        </div>
        <StyledSelect
          v-if="payment.method === 'CARTAO_CREDITO'"
          class="wide"
          :model-value="payment.installments || 1"
          label="Parcelas"
          :options="installmentOptions(payment)"
          :error="errors[index]?.installments || ''"
          @update:model-value="patch(index, { installments: $event })"
        />
        <AppDateField
          :model-value="String(payment.dueDate || '').slice(0, 10)"
          label="Vencimento (opcional)"
          :error="errors[index]?.dueDate || ''"
          @update:model-value="patch(index, { dueDate: $event })"
        />
        <FormInput
          :model-value="payment.description || ''"
          label="Descrição (opcional)"
          placeholder="Ex.: no dia do procedimento"
          :input-attrs="{ maxlength: 300 }"
          :error="errors[index]?.description || ''"
          @update:model-value="patch(index, { description: $event })"
        />
      </div>
      <div class="foot">
        <FormInput
          :model-value="Boolean(payment.isDownPayment)"
          type="checkbox"
          :name="`down-payment-${index}`"
          label="É a entrada"
          @update:model-value="patch(index, { isDownPayment: $event })"
        />
        <AppButton v-if="canFill(index)" variant="outline" size="sm" @click="fillRest(index)">Usar o que falta</AppButton>
        <button type="button" class="remove" title="Remover" :aria-label="`Remover ${BUDGET_PAYMENT_METHODS.find((m) => m.value === payment.method)?.label || 'forma'}`" @click="remove(index)"><AnimatedIcon name="trash" :size="18" /></button>
      </div>
    </article>

    <p v-if="error" class="balance is-wrong" role="alert">{{ error }}</p>
    <p v-else-if="difference > 0" class="balance is-open" role="status">Falta distribuir {{ money(difference / 100) }}</p>
    <p v-else-if="difference < 0" class="balance is-open" role="status">Passou {{ money(-difference / 100) }} do total</p>
    <p v-else-if="difference === 0" class="balance" role="status">O total está todo distribuído</p>
  </PatientPanel>
</template>

<style scoped>
p { margin: 0; }
.empty { padding: var(--ds-space-5) var(--ds-space-4); text-align: center; color: var(--ds-text-muted); }
article { display: grid; gap: var(--ds-space-2); padding: var(--ds-space-4) var(--ds-space-4) var(--ds-space-2); }
article + article { border-top: 1px solid var(--ds-border); }
.field { display: grid; align-content: start; gap: 0.5rem; min-width: 0; }
.field-label { font-size: 0.875rem; font-weight: 500; }
.foot { display: flex; align-items: center; gap: var(--ds-space-2); min-height: 44px; }
.foot > :first-child { flex: 1; min-width: 0; }
.remove { display: grid; flex-shrink: 0; place-items: center; width: 40px; height: 40px; border: 0; border-radius: var(--ds-radius-control); background: none; color: var(--ds-text-muted); cursor: pointer; }
.remove:hover { background: var(--ds-surface-muted); color: var(--ds-text); }
.remove:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
.error-text { font-size: var(--ds-font-sm); color: var(--ds-text-danger); }
.balance { padding: var(--ds-space-3) var(--ds-space-4); border-top: 1px solid var(--ds-border); font-weight: 500; font-variant-numeric: tabular-nums; color: var(--ds-emerald-700); }
.balance.is-open { color: var(--ds-amber-700); }
.balance.is-wrong { color: var(--ds-text-danger); }
@media (max-width: 640px) { article, .balance { padding-inline: var(--ds-space-3); } }
</style>

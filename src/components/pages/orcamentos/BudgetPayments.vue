<script setup>
/** Formas de pagamento do orçamento, com valor por forma, entrada, parcelas e vencimento (docs/orcamentos.md). */
import { computed } from 'vue'
import { CreditCard, Plus, Trash2 } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import CurrencyInput from '@/components/global/CurrencyInput.vue'
import FormInput from '@/components/global/FormInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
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
  <section class="payments">
    <header>
      <h3><CreditCard :size="16" aria-hidden="true" /> Formas de pagamento</h3>
      <AppButton variant="ghost" size="sm" @click="add"><Plus :size="16" /> Adicionar</AppButton>
    </header>

    <p v-if="!modelValue.length" class="empty">Nenhuma forma de pagamento definida.</p>

    <article v-for="(payment, index) in modelValue" :key="index" class="payment">
      <div class="row">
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
      </div>
      <div class="row">
        <StyledSelect
          v-if="payment.method === 'CARTAO_CREDITO'"
          :model-value="payment.installments || 1"
          label="Parcelas"
          :options="installmentOptions(payment)"
          :error="errors[index]?.installments || ''"
          @update:model-value="patch(index, { installments: $event })"
        />
        <FormInput
          :model-value="String(payment.dueDate || '').slice(0, 10)"
          type="date"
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
      <div class="row foot">
        <FormInput
          :model-value="Boolean(payment.isDownPayment)"
          type="checkbox"
          :name="`down-payment-${index}`"
          label="É a entrada"
          @update:model-value="patch(index, { isDownPayment: $event })"
        />
        <div class="foot-actions">
          <AppButton v-if="canFill(index)" variant="ghost" size="sm" @click="fillRest(index)">Usar o que falta</AppButton>
          <button type="button" class="remove" :aria-label="`Remover ${BUDGET_PAYMENT_METHODS.find((m) => m.value === payment.method)?.label || 'forma'}`" @click="remove(index)">
            <Trash2 :size="16" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>

    <p v-if="error" class="error-text" role="alert">{{ error }}</p>
    <p v-else-if="difference > 0" class="balance is-open" role="status">Falta distribuir {{ money(difference / 100) }}</p>
    <p v-else-if="difference < 0" class="balance is-open" role="status">Passou {{ money(-difference / 100) }} do total</p>
    <p v-else-if="difference === 0" class="balance" role="status">O total está todo distribuído</p>
  </section>
</template>

<style scoped>
.payments { display: flex; flex-direction: column; gap: 0.75rem; }
header { display: flex; justify-content: space-between; align-items: center; }
h3 { display: flex; align-items: center; gap: 0.5rem; margin: 0; font-size: 0.875rem; font-weight: 600; color: var(--ds-slate-700); }
.empty { margin: 0; padding: 1rem; text-align: center; font-size: 0.875rem; color: var(--ds-slate-500); background: var(--ds-slate-50); border: 1px dashed var(--ds-slate-300); border-radius: 0.75rem; }
.payment { display: flex; flex-direction: column; gap: 0.75rem; padding: 1rem; border: 1px solid var(--ds-slate-200); border-radius: 0.75rem; }
.row { display: flex; gap: 0.75rem; align-items: flex-start; }
.row > * { flex: 1; min-width: 0; margin-bottom: 0; }
.field { display: flex; flex-direction: column; gap: 0.5rem; }
.field-label { font-size: 0.875rem; font-weight: 500; color: var(--ds-slate-700); }
.foot { align-items: center; justify-content: space-between; }
.foot-actions { display: flex; justify-content: flex-end; align-items: center; gap: 0.5rem; }
.remove { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; border: 0; border-radius: 0.5rem; background: none; color: var(--ds-slate-500); cursor: pointer; }
.remove:hover { background: var(--ds-red-50); color: var(--ds-red-600); }
.remove:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; }
.error-text { margin: 0; font-size: 0.8125rem; color: var(--ds-red-600); }
.balance { margin: 0; font-size: 0.875rem; font-weight: 600; color: var(--ds-green-600); }
.balance.is-open { color: var(--ds-amber-700); }
@media (max-width: 600px) { .row:not(.foot) { flex-direction: column; align-items: stretch; } }
</style>

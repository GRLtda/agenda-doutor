<script setup>
// Endereço pelo CEP: os outros campos aparecem preenchidos ou, sem CEP, para escrever à mão.
import { computed, ref, watch } from 'vue'
import { fetchAddressByCEP } from '@/api/external'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import FormInput from '@/components/global/FormInput.vue'
import { onlyDigits } from '@/utils/patientForm'
const address = defineModel({ type: Object, required: true })
const FOUND = { street: 'street', district: 'neighborhood', city: 'city', state: 'state' }
const manual = ref(false)
const status = ref('') // '', loading, found, missing
const number = ref(null)
const isOpen = computed(() => manual.value || Boolean(status.value) || Object.entries(address.value).some(([key, value]) => key !== 'cep' && value))
const filled = {} // o que o último CEP preencheu
let request = 0
async function search() {
  const current = ++request
  const cep = onlyDigits(address.value.cep)
  if (cep.length !== 8) { if (status.value) manual.value = true; status.value = ''; return }
  status.value = 'loading'
  const found = await fetchAddressByCEP(cep)
  if (current !== request) return // o CEP mudou no meio da busca
  status.value = found ? 'found' : 'missing'
  // O que veio do CEP anterior sai; o que a pessoa escreveu só muda se o CEP trouxer outro valor.
  for (const [key, from] of Object.entries(FOUND)) {
    const value = found?.[from] || ''
    if (value || address.value[key] === filled[key]) address.value[key] = value
    filled[key] = value
  }
}
watch(() => onlyDigits(address.value.cep), search)
</script>

<template>
  <div class="address">
    <div class="cep">
      <FormInput v-model="address.cep" label="CEP" placeholder="00000-000" cep-mask :input-attrs="{ inputmode: 'numeric' }" />
      <button v-if="!isOpen" type="button" @click="manual = true">Não sei o CEP</button>
      <p v-else-if="status === 'missing'" role="status">Não achamos esse CEP. Escreva abaixo ou <button type="button" @click="search">tente de novo</button>.</p>
    </div>
    <div v-if="isOpen" class="rest" :aria-busy="status === 'loading'">
      <template v-if="status === 'loading'">
        <div v-for="field in [['Rua', 'street'], ['Bairro', 'district'], ['Cidade', 'city'], ['UF', 'state']]" :key="field[1]" :class="field[1]" class="waiting"><span>{{ field[0] }}</span><AppSkeleton height="var(--ds-control-height)" border-radius="var(--ds-radius-control)" /></div>
      </template>
      <template v-else>
        <FormInput v-model="address.street" class="street" label="Rua" placeholder="Rua das Flores" />
        <FormInput v-model="address.district" class="district" label="Bairro" placeholder="Centro" />
        <FormInput v-model="address.city" class="city" label="Cidade" placeholder="Recife" />
        <FormInput :model-value="address.state" class="state" label="UF" placeholder="PE" :input-attrs="{ maxlength: 2, autocapitalize: 'characters' }" @update:model-value="address.state = String($event).toUpperCase()" />
      </template>
      <FormInput ref="number" v-model="address.number" class="number" label="Número" placeholder="123" />
      <FormInput v-model="address.complement" class="complement" label="Complemento" placeholder="Apto 101" />
    </div>
  </div>
</template>

<style scoped>
.address { display: grid; gap: var(--ds-space-4); }
.address :deep(.form-group) { margin-bottom: 0; }
.cep { display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--ds-space-2) var(--ds-space-4); }
.cep > :first-child { width: 180px; }
.cep button { min-height: 32px; padding: 0; border: 0; background: none; font: inherit; font-size: var(--ds-font-sm); font-weight: 500; color: var(--azul-principal); cursor: pointer; }
.cep > button { height: var(--ds-control-height); }
.cep button:focus-visible { outline: 2px solid var(--ds-border-focus); border-radius: 4px; }
.cep p { margin: 0; padding-bottom: 6px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.rest { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: var(--ds-space-4); animation: open var(--ds-duration-base) var(--ds-ease-out); }
@keyframes open { from { opacity: 0; transform: translateY(-6px); } }
.street { grid-column: span 6; order: 1; }
.number { grid-column: span 2; order: 2; }
.complement { grid-column: span 4; order: 3; }
.district { grid-column: span 2; order: 4; }
.city { grid-column: span 3; order: 5; }
.state { grid-column: span 1; order: 6; }
.waiting span { display: block; margin-bottom: 0.5rem; font-size: 0.875rem; font-weight: 500; }
@media (max-width: 640px) {
  .district { grid-column: span 6; }
  .city { grid-column: span 4; }
  .state { grid-column: span 2; }
}
@media (prefers-reduced-motion: reduce) { .rest { animation: none; } }
</style>

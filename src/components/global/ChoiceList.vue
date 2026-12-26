<script setup>
// Escolher uma pessoa, um modelo ou um item numa lista à vista, com busca em cima, no lugar de uma caixa de seleção.
// Vai dentro de um PatientPanel flush, que dá a borda. Rola por dentro; setas do teclado trocam a escolha. Documentação: docs/componentes-compartilhados.md#choicelist
import { computed, ref, useId } from 'vue'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'

const props = defineProps({
  options: { type: Array, required: true }, // { value, label, detail?, disabled? }
  label: { type: String, required: true }, // lido pelo leitor de tela
  placeholder: { type: String, default: 'Buscar' },
  searchFrom: { type: Number, default: 6 }, // a busca só aparece a partir de tantas opções; 0 mostra sempre
  remote: Boolean, // quem usa filtra: a lista só avisa o que foi digitado, em "search"
  clearable: Boolean, // tocar na escolhida desmarca
  loading: Boolean,
  failure: { type: String, default: '' }, // a lista não carregou: mostra o motivo e "Tentar de novo"
  empty: { type: String, default: 'Nada por aqui ainda.' },
  error: { type: String, default: '' }, // erro do campo
})
const emit = defineEmits(['search', 'retry'])
const selected = defineModel({ type: /** @type {import('vue').PropType<string | number | null>} */ ([String, Number]), default: null })
const id = useId()

const text = ref('')
const plain = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const shown = computed(() => {
  const wanted = plain(text.value.trim())
  return props.remote || !wanted ? props.options : props.options.filter(({ label, detail }) => plain(`${label} ${detail || ''}`).includes(wanted))
})
const hasSearch = computed(() => props.remote || (!props.failure && props.options.length >= props.searchFrom))
function search(value) { text.value = value; emit('search', value) }
function press(event, value) { if (props.clearable && selected.value === value) { event.preventDefault(); selected.value = null } }
</script>

<template>
  <div class="choice-list" :class="{ 'has-error': error }">
    <AppSearchInput v-if="hasSearch" class="find" :model-value="text" :placeholder="placeholder" :aria-label="placeholder" @update:model-value="search" />
    <div class="box ds-scroll" role="radiogroup" :aria-label="label" :aria-busy="loading" :aria-describedby="error ? `${id}-erro` : undefined">
      <template v-if="loading"><div v-for="n in 4" :key="n" class="row" aria-hidden="true"><slot name="waiting" /><span class="words"><AppSkeleton :width="`${64 - (n % 3) * 12}%`" height="14px" /><AppSkeleton width="28%" height="12px" /></span></div></template>
      <div v-else-if="failure" class="state" role="alert"><p>{{ failure }}</p><AppButton size="sm" variant="outline" @click="emit('retry')"><AnimatedIcon name="refresh" :size="16" />Tentar de novo</AppButton></div>
      <div v-else-if="!shown.length" class="state"><p>{{ text.trim() ? `Nada com “${text.trim()}”.` : empty }}</p></div>
      <template v-else>
        <label v-for="option in shown" :key="option.value" class="row" :class="{ 'is-on': selected === option.value, 'is-off': option.disabled }">
          <input v-model="selected" type="radio" :name="id" :value="option.value" :disabled="option.disabled" @click="press($event, option.value)">
          <slot name="before" :option="option" />
          <span class="words"><strong>{{ option.label }}</strong><small v-if="option.detail">{{ option.detail }}</small></span>
          <slot name="after" :option="option" />
          <AnimatedIcon class="mark" name="tick" :size="18" />
        </label>
      </template>
    </div>
    <slot name="footer" />
    <p v-if="error" :id="`${id}-erro`" class="error form-error" role="alert" tabindex="-1">{{ error }}</p>
  </div>
</template>

<style scoped>
.choice-list { min-width: 0; font-size: var(--ds-font-base); color: var(--ds-text); }
.find { width: auto; margin: var(--ds-space-3); }
.find + .box { border-top: 1px solid var(--ds-border); }
/* Corta no meio de uma linha: dá para ver que tem mais. */
.box { overflow-y: auto; overscroll-behavior: contain; max-height: var(--choice-height, 310px); }
.row { position: relative; display: flex; align-items: center; gap: var(--ds-space-3); min-height: 48px; padding: var(--ds-space-2) var(--ds-space-4); cursor: pointer; transition: background-color var(--ds-duration-base) ease; }
.row + .row { border-top: 1px solid var(--ds-border); }
.row:hover { background: var(--ds-surface-subtle); }
.is-on, .is-on:hover { background: var(--ds-surface-brand); }
.is-off { cursor: not-allowed; }
.is-off .words { opacity: .55; }
.row:has(:focus-visible) { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
input { position: absolute; width: 1px; height: 1px; margin: 0; opacity: 0; }
.words { flex: 1; display: grid; gap: 2px; min-width: 0; }
strong { overflow-wrap: anywhere; font-weight: 500; }
.is-on strong { font-weight: 600; color: var(--azul-principal); }
small { font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.mark { visibility: hidden; color: var(--azul-principal); }
.is-on .mark { visibility: visible; }
.state { display: grid; justify-items: center; gap: var(--ds-space-3); padding: var(--ds-space-6) var(--ds-space-4); text-align: center; line-height: 1.5; color: var(--ds-text-muted); }
p { margin: 0; }
.error { padding: var(--ds-space-3) var(--ds-space-4); border-top: 1px solid var(--ds-border-danger); font-size: var(--ds-font-xs); font-weight: 500; color: var(--ds-text-danger); outline: none; }
@media (max-width: 640px) { .row { padding-inline: var(--ds-space-3); } }
@media (prefers-reduced-motion: reduce) { .row { transition: none; } }
</style>

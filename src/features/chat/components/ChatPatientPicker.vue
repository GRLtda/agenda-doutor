<script setup>
// Busca de paciente para vincular ao contato ou iniciar conversa. Lista com seleção única.
import { onBeforeUnmount, ref, watch } from 'vue'
import { Check, SearchX } from 'lucide-vue-next'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import ChatAvatar from './ChatAvatar.vue'
import { searchPatients } from '@/api/patients'
import { chatErrorMessage } from '../chatFormat'

const props = defineProps({ modelValue: { type: Object, default: null }, initialSearch: { type: String, default: '' } })
const emit = defineEmits(['update:modelValue'])

const search = ref(props.initialSearch)
const results = ref([])
const loading = ref(false)
const error = ref('')
let timer = null
let seq = 0

async function run(term) {
  const request = ++seq
  if (term.trim().length < 2) { results.value = []; loading.value = false; error.value = ''; return }
  loading.value = true
  error.value = ''
  try {
    const { data } = await searchPatients(term.trim())
    if (request !== seq) return
    results.value = (data?.data || []).map(p => ({ id: String(p._id || p.id), name: p.name, phone: p.phone || '', countryCode: p.countryCode || '55', photo: p.profilePhotoUrl || '' }))
  } catch (err) {
    if (request === seq) error.value = chatErrorMessage(err, 'Não conseguimos buscar os pacientes. Tente de novo.')
  } finally {
    if (request === seq) loading.value = false
  }
}
watch(search, term => {
  clearTimeout(timer)
  timer = setTimeout(() => run(term), 250)
}, { immediate: !!props.initialSearch })
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="picker">
    <AppSearchInput v-model="search" placeholder="Buscar paciente por nome, CPF ou celular" autofocus />
    <div v-if="loading" class="picker__list" aria-busy="true">
      <div v-for="n in 3" :key="n" class="picker__sk"><AppSkeleton width="36px" height="36px" border-radius="50%" /><AppSkeleton width="55%" height="12px" /></div>
    </div>
    <p v-else-if="error" class="picker__state is-error" role="alert">{{ error }}</p>
    <p v-else-if="search.trim().length < 2" class="picker__state">Digite pelo menos 2 letras para buscar.</p>
    <p v-else-if="!results.length" class="picker__state"><SearchX :size="16" aria-hidden="true" /> Nenhum paciente com “{{ search.trim() }}”.</p>
    <div v-else class="picker__list" role="radiogroup" aria-label="Pacientes encontrados">
      <button
        v-for="p in results"
        :key="p.id"
        type="button"
        role="radio"
        class="picker__item"
        :class="{ 'is-selected': modelValue?.id === p.id }"
        :aria-checked="modelValue?.id === p.id"
        @click="emit('update:modelValue', p)"
      >
        <ChatAvatar :name="p.name" :photo-url="p.photo" :size="36" />
        <span class="picker__info"><strong>{{ p.name }}</strong><span>{{ p.phone || 'Sem celular cadastrado' }}</span></span>
        <Check v-if="modelValue?.id === p.id" :size="16" class="picker__check" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.picker { display: flex; flex-direction: column; gap: var(--ds-space-3); }
.picker__list { display: flex; flex-direction: column; gap: var(--ds-space-2); }
.picker__sk { display: flex; align-items: center; gap: var(--ds-space-3); padding: var(--ds-space-2); }
.picker__item { display: flex; align-items: center; gap: var(--ds-space-3); min-height: 56px; padding: var(--ds-space-2) var(--ds-space-3); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface); text-align: left; font: inherit; color: var(--ds-text); cursor: pointer; }
.picker__item:hover { border-color: var(--ds-border-control-hover); }
.picker__item:focus-visible { outline: none; box-shadow: var(--ds-ring); }
.picker__item.is-selected { border-color: var(--ds-border-focus); background: var(--ds-surface-brand); }
.picker__info { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.picker__info strong { font-size: var(--ds-font-base); }
.picker__info span { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
.picker__check { color: var(--azul-principal); }
.picker__state { display: flex; align-items: center; justify-content: center; gap: var(--ds-space-2); margin: 0; padding: var(--ds-space-6) var(--ds-space-3); font-size: var(--ds-font-sm); color: var(--ds-text-muted); text-align: center; }
.picker__state.is-error { color: var(--ds-text-danger); }
</style>

<script setup>
// Busca de paciente para vincular ao contato, iniciar conversa ou colocar no funil. Vai dentro de um PatientPanel flush.
// Escolhido, fica só ele à vista; "Trocar" reabre a busca.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import AppButton from '@/components/global/AppButton.vue'
import AppSearchInput from '@/components/global/AppSearchInput.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import ChoiceList from '@/components/global/ChoiceList.vue'
import ChatAvatar from './ChatAvatar.vue'
import { searchPatients } from '@/api/patients'
import { phoneLabel } from '@/utils/patientSituation'
import { chatErrorMessage } from '../chatFormat'

const props = defineProps({ modelValue: { type: Object, default: null }, initialSearch: { type: String, default: '' }, fieldError: { type: String, default: '' } })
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
const detail = person => (person.phone ? phoneLabel(person) : 'Sem celular cadastrado')
const options = computed(() => results.value.map(person => ({ ...person, value: person.id, label: person.name, detail: detail(person) })))
const choose = id => emit('update:modelValue', results.value.find(person => person.id === id) || null)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="picker">
    <div v-if="modelValue" class="picked">
      <ChatAvatar :name="modelValue.name" :photo-url="modelValue.photo || ''" :size="40" />
      <div><strong>{{ modelValue.name }}</strong><small>{{ detail(modelValue) }}</small></div>
      <AppButton size="sm" variant="outline" @click="emit('update:modelValue', null)">Trocar</AppButton>
    </div>
    <p v-if="modelValue && fieldError" class="error" role="alert">{{ fieldError }}</p>
    <template v-if="!modelValue">
      <AppSearchInput v-model="search" class="find" placeholder="Buscar por nome, CPF ou celular" aria-label="Buscar paciente por nome, CPF ou celular" autofocus />
      <ChoiceList
        :model-value="null"
        :options="options"
        :search-from="Infinity"
        label="Pacientes encontrados"
        :loading="loading"
        :failure="error"
        :empty="search.trim().length < 2 ? 'Digite pelo menos 2 letras.' : `Nenhum paciente com “${search.trim()}”.`"
        :error="fieldError"
        @update:model-value="choose"
        @retry="run(search)"
      >
        <template #before="{ option }"><ChatAvatar :name="option.name" :photo-url="option.photo" :size="36" /></template>
        <template #waiting><AppSkeleton width="36px" height="36px" border-radius="50%" /></template>
      </ChoiceList>
    </template>
  </div>
</template>

<style scoped>
.find { width: auto; margin: var(--ds-space-3); }
.find + * { border-top: 1px solid var(--ds-border); }
.picked { display: flex; align-items: center; gap: var(--ds-space-3); padding: var(--ds-space-3) var(--ds-space-4); }
.picked > div:nth-child(2) { flex: 1; display: grid; gap: 2px; min-width: 0; font-size: var(--ds-font-base); }
.picked strong { overflow-wrap: anywhere; font-weight: 600; }
.picked small { font-size: var(--ds-font-sm); font-variant-numeric: tabular-nums; color: var(--ds-text-muted); }
.error { margin: 0; padding: var(--ds-space-3) var(--ds-space-4); border-top: 1px solid var(--ds-border-danger); font-size: var(--ds-font-sm); line-height: 1.45; color: var(--ds-text-danger); }
@media (max-width: 640px) { .picked { padding-inline: var(--ds-space-3); } }
</style>

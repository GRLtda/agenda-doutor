<script setup>
// Endereços: a lista e, por cima dela, o formulário de criar ou editar. O CEP preenche o que ainda não foi digitado.
import { computed, nextTick, onMounted, ref } from 'vue'
import { fetchAddressByCEP } from '@/api/external'
import { deleteUnit, formatUnitAddress, listUnits, saveUnit } from '@/api/units'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppConfirmDialog from '@/components/global/AppConfirmDialog.vue'
import AppDropdownActions from '@/components/global/AppDropdownActions.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import FormInput from '@/components/global/FormInput.vue'
import Switch from '@/components/global/Switch.vue'
import SettingsNote from '@/components/pages/configuracoes/SettingsNote.vue'
import SettingsRow from '@/components/pages/configuracoes/SettingsRow.vue'
import SettingsSaveBar from '@/components/pages/configuracoes/SettingsSaveBar.vue'
import SettingsWaiting from '@/components/pages/configuracoes/SettingsWaiting.vue'
import PatientPanel from '@/components/pages/pacientes/PatientPanel.vue'
import { formatCEP } from '@/directives/cep-mask.js'
import { useCreateFromQuery } from '@/composables/useCreateFromQuery'
import { useSettingsLevel, useUnsavedSettings } from '@/composables/useSettingsWindow'
import { useToast } from '@/lib/toast'
import { useAuthStore } from '@/stores/auth'
import { usePermissionsStore } from '@/stores/permissions'

const auth = useAuthStore()
const toast = useToast()
const permissionsStore = usePermissionsStore()
const canManage = computed(() => permissionsStore.can('configuracoes.unidades'))
const units = ref([])
const loading = ref(true)
const cepLoading = ref(false)
const cepMessage = ref('')
let cepRequest = 0
let knownCep = '' // só consulta quando o CEP muda: abrir ou sair do campo não troca a rua
const saving = ref(false)
const loadError = ref('')
const formError = ref('')
const errors = ref({})
const form = ref(null)
const formElement = ref(null)
const original = ref('')
const legacyAddress = ref(null)
const labels = { cep: 'CEP', street: 'Rua', number: 'Número', complement: 'Complemento', district: 'Bairro', city: 'Cidade', state: 'UF' }
const limits = { cep: 9, street: 150, number: 20, district: 100, complement: 150, city: 100, state: 2 }

const isDirty = computed(() => Boolean(form.value) && JSON.stringify(form.value) !== original.value)
useUnsavedSettings(isDirty)
useSettingsLevel(() => Boolean(form.value), { label: 'Endereços', back: closeForm })
function closeForm() { if (!saving.value) form.value = null }

useCreateFromQuery(() => { if (!form.value) return edit(null) }, () => canManage.value && !loading.value && !loadError.value && !saving.value)

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const { data } = await listUnits()
    units.value = data.units
    legacyAddress.value = data.legacyAddress
  } catch { loadError.value = 'Não foi possível carregar os endereços. Tente novamente.' }
  finally { loading.value = false }
}
async function edit(unit) {
  cepRequest++; cepLoading.value = false; cepMessage.value = ''
  errors.value = {}; formError.value = ''
  form.value = {
    id: unit?._id || null, name: unit?.name || '', isDefault: unit?.isDefault || !units.value.length,
    address: Object.fromEntries(Object.keys(labels).map(key => [key, unit?.address?.[key] || (!units.value.length ? legacyAddress.value?.[key] : '') || ''])),
  }
  form.value.address.cep = formatCEP(form.value.address.cep)
  knownCep = form.value.address.cep.replace(/\D/g, '')
  original.value = JSON.stringify(form.value)
  await nextTick()
  formElement.value?.querySelector('input')?.focus({ preventScroll: true })
}
function clearError(field) { delete errors.value[field]; formError.value = '' }
async function updateAddress(key, isRetry = false) {
  if (key === 'cep' && !isRetry && form.value.address.cep.replace(/\D/g, '') === knownCep) return
  clearError('address.' + key)
  if (key !== 'cep') return
  const request = ++cepRequest
  const currentForm = form.value
  const cep = currentForm.address.cep.replace(/\D/g, '')
  knownCep = cep
  cepMessage.value = ''; cepLoading.value = false
  if (cep.length !== 8) return
  const before = { ...currentForm.address }
  cepLoading.value = true
  try {
    const address = await fetchAddressByCEP(cep)
    if (request !== cepRequest || form.value !== currentForm) return
    if (!address) {
      cepMessage.value = 'Não foi possível consultar este CEP. Tente novamente ou preencha o endereço manualmente.'
      return
    }
    for (const [field, value] of Object.entries({ street: address.street, district: address.neighborhood, city: address.city, state: address.state })) {
      if (value && currentForm.address[field] === before[field]) {
        currentForm.address[field] = value
        clearError('address.' + field)
      }
    }
  } finally {
    if (request === cepRequest) cepLoading.value = false
  }
}
async function focusError() {
  await nextTick()
  formElement.value?.querySelector('.has-error input, input.has-error, [aria-invalid="true"], .form-error')?.focus()
}
function validate() {
  errors.value = {}
  if (!form.value.name.trim()) errors.value.name = 'Nome é obrigatório.'
  else if (form.value.name.trim().length > 100) errors.value.name = 'Nome deve ter no máximo 100 caracteres.'
  for (const [key, label] of Object.entries(labels)) {
    const value = form.value.address[key].trim()
    if (key !== 'complement' && !value) errors.value[`address.${key}`] = `${label} é obrigatório.`
    else if (value.length > limits[key]) errors.value[`address.${key}`] = `${label} deve ter no máximo ${limits[key]} caracteres.`
  }
  if (!/^\d{5}-?\d{3}$/.test(form.value.address.cep.trim())) errors.value['address.cep'] = 'Informe um CEP com 8 dígitos.'
  if (!'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ').includes(form.value.address.state.trim().toUpperCase())) errors.value['address.state'] = 'Informe uma UF válida.'
  return !Object.keys(errors.value).length
}
async function submit() {
  if (saving.value) return
  formError.value = ''
  if (!validate()) { await focusError(); return }
  saving.value = true
  try {
    await saveUnit(form.value.id, { name: form.value.name, address: form.value.address, isDefault: form.value.isDefault })
    form.value = null
    toast.success('Endereço salvo com sucesso.')
    await load()
    await auth.fetchUser()
  } catch (error) {
    errors.value = error.response?.data?.fields || {}
    if (!Object.keys(errors.value).length || errors.value.form) formError.value = errors.value.form || error.response?.data?.message || 'Não foi possível salvar. Tente novamente.'
    await focusError()
  } finally { saving.value = false }
}
async function makeDefault(unit) {
  if (saving.value) return
  saving.value = true
  try {
    await saveUnit(unit._id, { name: unit.name, address: unit.address, isDefault: true })
    await load()
    await auth.fetchUser()
    toast.success('Endereço padrão atualizado.')
  } catch (error) {
    if (error.response?.data?.fields) { await edit(unit); errors.value = error.response.data.fields; await focusError() }
    else toast.error(error.response?.data?.message || 'O endereço padrão não mudou. Tente de novo.')
  } finally { saving.value = false }
}
const leaving = ref(null) // o endereço que está para ser excluído
async function remove() {
  if (saving.value || !leaving.value) return
  saving.value = true
  try {
    await deleteUnit(leaving.value._id)
    await load()
    toast.success('Endereço excluído.')
  } catch (error) { toast.error(error.response?.data?.message || 'O endereço não foi excluído. Tente de novo.') }
  finally { saving.value = false; leaving.value = null }
}
onMounted(load)
</script>

<template>
  <Teleport defer to="#tab-actions">
    <AppButton v-if="canManage && !form && units.length" size="sm" variant="primary" :disabled="loading || saving || !!loadError" @click="edit(null)"><AnimatedIcon name="add" :size="16" />Novo endereço</AppButton>
  </Teleport>

  <form v-if="form && canManage" ref="formElement" class="unit-form" novalidate @submit.prevent="submit">
    <PatientPanel :title="form.id ? 'Editar endereço' : 'Novo endereço'">
      <p v-if="formError" class="form-error" role="alert" tabindex="-1">{{ formError }}</p>
      <div class="address">
        <FormInput v-model="form.name" class="wide" label="Nome do endereço" placeholder="Ex.: Consultório Centro" :error="errors.name" required :disabled="saving" @update:model-value="clearError('name')" />
        <div v-for="(label, key) in labels" :key="key" :class="key">
          <div v-if="cepLoading && ['street', 'district', 'city', 'state'].includes(key)" class="searching" aria-busy="true" :aria-label="'Consultando ' + label"><span>{{ label }}</span><AppSkeleton height="44px" border-radius="10px" /></div>
          <FormInput v-else v-model="form.address[key]" :label="label" :required="key !== 'complement'" :error="errors['address.' + key]" :cep-mask="key === 'cep'" :disabled="saving" :placeholder="key === 'number' ? 'Ex.: 120 ou s/n' : key === 'state' ? 'Ex.: SP' : ''" @update:model-value="updateAddress(key)" />
        </div>
        <div v-if="cepMessage" class="wide cep-message" role="status"><span>{{ cepMessage }}</span><AppButton type="button" variant="outline" size="sm" :disabled="saving" @click="updateAddress('cep', true)">Consultar de novo</AppButton></div>
      </div>
    </PatientPanel>
    <PatientPanel title="Uso" flush>
      <SettingsRow label="Endereço padrão" hint="Já vem escolhido nos novos agendamentos.">
        <Switch v-model="form.isDefault" aria-label="Endereço padrão" :disabled="saving || units.find(unit => unit._id === form.id)?.isDefault || !units.length" />
      </SettingsRow>
    </PatientPanel>
    <SettingsSaveBar always :is-dirty="isDirty" :is-saving="saving" @cancel="closeForm" />
  </form>

  <SettingsWaiting v-else-if="loading" title="Locais de atendimento" :rows="3" />
  <SettingsNote v-else-if="loadError" is-error title="Os endereços não carregaram" text="Confira a internet e tente de novo."><AppButton size="sm" variant="outline" @click="load">Tentar de novo</AppButton></SettingsNote>
  <SettingsNote v-else-if="!units.length" title="Nenhum endereço cadastrado" :text="legacyAddress?.street ? 'O endereço atual da clínica continua valendo. Cadastre para poder escolher o local em cada agendamento.' : 'Cadastre onde a clínica atende para usar nos agendamentos.'">
    <AppButton v-if="canManage" size="sm" variant="primary" @click="edit(null)"><AnimatedIcon name="add" :size="16" />Novo endereço</AppButton>
  </SettingsNote>
  <PatientPanel v-else title="Locais de atendimento" flush>
    <ul>
      <li v-for="unit in units" :key="unit._id">
        <component :is="canManage ? 'button' : 'div'" :type="canManage ? 'button' : undefined" class="unit" :disabled="canManage ? saving : undefined" @click="canManage && edit(unit)">
          <strong>{{ unit.name }}<em v-if="unit.isDefault">Padrão</em></strong>
          <small>{{ formatUnitAddress(unit.address) }}</small>
        </component>
        <AppDropdownActions v-if="canManage" menu-width="210px" :disabled="saving">
          <template #default="{ close }">
            <button type="button" class="dropdown-item" @click="close(); edit(unit)"><AnimatedIcon name="edit" :size="16" />Editar</button>
            <template v-if="!unit.isDefault">
              <button type="button" class="dropdown-item" @click="close(); makeDefault(unit)"><AnimatedIcon name="pin" :size="16" />Definir como padrão</button>
              <button type="button" class="dropdown-item delete" @click="close(); leaving = unit"><AnimatedIcon name="trash" :size="16" />Excluir</button>
            </template>
          </template>
        </AppDropdownActions>
      </li>
    </ul>
  </PatientPanel>
  <AppConfirmDialog :model-value="Boolean(leaving)" :title="`Excluir ${leaving?.name}?`" description="Os atendimentos que já usam este endereço continuam com ele." confirm-label="Excluir" :loading="saving" @update:model-value="leaving = null" @confirm="remove" />
</template>

<style scoped>
.unit-form { flex: 1 0 auto; display: flex; flex-direction: column; gap: var(--ds-space-4); }
.address { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: var(--ds-space-4); }
.address > * { grid-column: span 2; min-width: 0; }
.address > .street, .address > .complement { grid-column: span 4; }
.address > .city { grid-column: span 3; }
.address > .state { grid-column: span 1; }
.address > .wide { grid-column: 1 / -1; }
.searching span { display: block; margin-bottom: 8px; font-size: var(--ds-font-base); font-weight: 500; }
.cep-message { display: flex; align-items: center; flex-wrap: wrap; gap: var(--ds-space-3); font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.form-error { margin: 0 0 var(--ds-space-4); font-size: var(--ds-font-base); color: var(--ds-red-600); outline: 0; }
ul { margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; gap: var(--ds-space-2); padding-right: var(--ds-space-3); }
li + li { border-top: 1px solid var(--ds-border); }
li:has(button.unit:hover) { background: var(--ds-surface-subtle); }
.unit { flex: 1; min-width: 0; padding: 14px 0 14px var(--ds-space-4); border: 0; background: none; font: inherit; text-align: left; color: inherit; }
button.unit { cursor: pointer; }
button.unit:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; border-radius: var(--ds-radius-md); }
strong { display: block; overflow-wrap: anywhere; font-size: var(--ds-font-base); font-weight: 600; }
em { margin-left: var(--ds-space-2); font-size: var(--ds-font-sm); font-style: normal; font-weight: 500; color: var(--azul-principal); }
small { display: block; margin-top: 2px; font-size: var(--ds-font-sm); line-height: 1.45; color: var(--ds-text-muted); }
@container (max-width: 620px) {
  .address > *, .address > .street { grid-column: 1 / -1; }
  .address > .number, .address > .state { grid-column: span 2; }
  .address > .complement, .address > .city { grid-column: span 4; }
}
</style>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Building2, Camera, Trash2, Upload, ArrowRight, Loader2, AlertCircle } from 'lucide-vue-next'
import { useClinicStore } from '@/stores/clinic'
import { useAuthStore } from '@/stores/auth'
import FormInput from '@/components/global/FormInput.vue'
import { fetchAddressByCEP } from '@/api/external'
import { validateCNPJ } from '@/helpers/cnpj-validator'
import OnboardingNotice from '@/components/pages/onboarding/OnboardingNotice.vue'
import { describeOnboardingError, openSupportChat } from '@/utils/onboardingErrors'
import { createLatestGuard, mayHaveCreatedClinic } from '@/utils/onboardingResume'

// Etapa 1 do onboarding. Cria a clínica (ou atualiza, quando a pessoa volta dos
// horários) e envia a foto opcional. Documentação: docs/onboarding-visual.md
const emit = defineEmits(['success', 'preview'])
const clinicStore = useClinicStore()
const authStore = useAuthStore()

const MAX_PHOTO_BYTES = 5 * 1024 * 1024
const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp']

const emptyAddress = () => ({ cep: '', street: '', number: '', district: '', city: '', state: '' })
const existing = computed(() => authStore.user?.clinic || null)
const isEditing = computed(() => Boolean(existing.value?._id || existing.value?.id || existing.value?.name))

const clinicData = ref({ name: '', responsibleName: '', cnpj: '', address: emptyAddress() })
const notice = ref(null) // contrato: src/utils/onboardingErrors.js
const errors = ref({})
const saving = ref(false)
const formElement = ref(null)

// Foto (opcional): só é enviada depois que a clínica existe.
const photoFile = ref(null)
const photoUrl = ref('')
const photoError = ref(null)
const dragging = ref(false)
const clinicSaved = ref(false)

function revokePhotoUrl() {
  if (photoUrl.value.startsWith('blob:')) URL.revokeObjectURL(photoUrl.value)
}

function clearError(field) { delete errors.value[field]; notice.value = null }
async function focusError() {
  await nextTick()
  formElement.value?.querySelector('input.has-error, .ob-notice')?.focus()
}

function loadExisting() {
  const c = existing.value
  if (!c) return
  const a = c.address || {}
  clinicData.value = {
    name: c.name || '',
    responsibleName: c.responsibleName || '',
    cnpj: c.cnpj || '',
    address: { ...emptyAddress(), ...Object.fromEntries(Object.keys(emptyAddress()).map((k) => [k, a[k] || ''])) },
  }
  photoUrl.value = c.logoUrl || ''
}

function pickPhoto(file) {
  photoError.value = null
  if (!file) return
  if (!PHOTO_TYPES.includes(file.type)) {
    photoError.value = 'Esse formato não é aceito. Envie uma imagem JPG, PNG ou WebP.'
    return
  }
  if (file.size > MAX_PHOTO_BYTES) {
    photoError.value = 'A imagem tem mais de 5 MB. Escolha uma foto menor ou reduza o tamanho dela.'
    return
  }
  revokePhotoUrl()
  photoFile.value = file
  photoUrl.value = URL.createObjectURL(file)
}
function onFile(event) {
  pickPhoto(event.target.files?.[0])
  event.target.value = ''
}
function onDrop(event) {
  dragging.value = false
  pickPhoto(event.dataTransfer?.files?.[0])
}
function removePhoto() {
  revokePhotoUrl()
  photoFile.value = null
  photoUrl.value = ''
  photoError.value = null
}

watch(
  [clinicData, photoUrl],
  () => emit('preview', { ...clinicData.value, address: { ...clinicData.value.address }, photoUrl: photoUrl.value }),
  { deep: true, immediate: true },
)

// Só a consulta do último CEP digitado preenche o endereço: a resposta de um
// CEP anterior pode chegar depois e sobrescrever o endereço certo (rede móvel).
const cepGuard = createLatestGuard()
watch(
  () => clinicData.value.address.cep,
  async (newCep) => {
    const numericCep = newCep.replace(/\D/g, '')
    // CEP da clínica já salva (voltou dos horários): não sobrescreve o endereço editado.
    const savedCep = String(existing.value?.address?.cep || '').replace(/\D/g, '')
    if (numericCep.length !== 8 || numericCep === savedCep) {
      cepGuard.cancel()
      return
    }
    const token = cepGuard.next()
    {
      const address = await fetchAddressByCEP(numericCep)
      if (address && cepGuard.isCurrent(token)) {
        clinicData.value.address.street = address.street
        clinicData.value.address.district = address.neighborhood
        clinicData.value.address.city = address.city
        clinicData.value.address.state = address.state
        // Campo preenchido pelo CEP deixa de estar em erro.
        for (const key of ['street', 'district', 'city', 'state']) {
          if (clinicData.value.address[key]?.trim()) delete errors.value['address.' + key]
        }
      }
    }
  },
)

onMounted(loadExisting)
onBeforeUnmount(() => { revokePhotoUrl(); cepGuard.cancel() })

function validate() {
  errors.value = {}
  if (!clinicData.value.name.trim()) errors.value.name = 'Informe o nome da clínica para continuar.'
  if (!clinicData.value.responsibleName.trim()) errors.value.responsibleName = 'Informe o nome do responsável pela clínica.'
  for (const key of ['cep', 'street', 'number', 'district', 'city', 'state']) {
    if (!clinicData.value.address[key].trim()) errors.value['address.' + key] = 'Campo obrigatório.'
  }
  const cleanedCnpj = clinicData.value.cnpj.replace(/\D/g, '')
  if (cleanedCnpj && !validateCNPJ(clinicData.value.cnpj)) errors.value.cnpj = 'Informe um CNPJ válido ou deixe o campo em branco.'
  return Object.keys(errors.value).length === 0
}

function buildPayload() {
  const cleanedCnpj = clinicData.value.cnpj.replace(/\D/g, '')
  const payload = {
    name: clinicData.value.name,
    responsibleName: clinicData.value.responsibleName,
    address: clinicData.value.address,
  }
  // O CNPJ só entra no payload quando preenchido.
  if (cleanedCnpj) payload.cnpj = cleanedCnpj
  return payload
}

// Ao voltar dos horários, só reenvia o que mudou (o CNPJ da clínica já criada
// não deve ser reenviado sem necessidade).
function buildUpdatePayload() {
  const payload = buildPayload()
  const c = existing.value || {}
  const a = c.address || {}
  const unchanged =
    payload.name === (c.name || '') &&
    payload.responsibleName === (c.responsibleName || '') &&
    Object.keys(payload.address).every((k) => (payload.address[k] || '') === (a[k] || ''))
  const cnpjSame = (payload.cnpj || '') === String(c.cnpj || '').replace(/\D/g, '')
  if (cnpjSame) delete payload.cnpj
  return unchanged && cnpjSame ? null : payload
}

async function uploadPhoto() {
  if (!photoFile.value) return true
  const formData = new FormData()
  formData.append('image', photoFile.value)
  const { success, error } = await clinicStore.uploadLogo(formData)
  if (!success) {
    // A clínica já existe: sincroniza o /me (pulado na criação) para o app saber disso.
    await authStore.fetchUser()
    const described = describeOnboardingError('logo', error)
    photoError.value = described.message
    return false
  }
  photoFile.value = null
  return true
}

function skipPhoto() {
  removePhoto()
  emit('success')
}

const KNOWN_FIELDS = ['name', 'responsibleName', 'cnpj', 'address.cep', 'address.street', 'address.number', 'address.district', 'address.city', 'address.state']

// A resposta da criação pode se perder (rede caiu, timeout) com a clínica já
// salva; o reenvio então falha com "já possui clínica" e a pessoa ficava presa.
// Confere a conta: se a clínica existe, segue com ela (e grava o que mudou).
async function recoverCreatedClinic(failed, refresh) {
  if (!mayHaveCreatedClinic(failed.error)) return failed
  try {
    await authStore.fetchUser()
  } catch {
    return failed
  }
  if (!existing.value) return failed
  const payload = buildUpdatePayload()
  return payload ? clinicStore.updateClinicDetails(payload, { refresh }) : { success: true }
}

async function handleCreateClinic() {
  if (saving.value) return
  notice.value = null
  if (!validate()) { await focusError(); return }
  saving.value = true

  if (!clinicSaved.value) {
    // Com foto pendente, o /me só é recarregado depois do envio dela (uma chamada a menos).
    const refresh = !photoFile.value
    let result
    if (isEditing.value) {
      const payload = buildUpdatePayload()
      result = payload ? await clinicStore.updateClinicDetails(payload, { refresh }) : { success: true }
    } else {
      result = await clinicStore.createClinic(buildPayload(), { refresh })
      if (!result.success) result = await recoverCreatedClinic(result, refresh)
    }

    if (!result.success) {
      saving.value = false
      const described = describeOnboardingError('clinic', result.error)
      const fields = described.fields || {}
      errors.value = Object.fromEntries(Object.entries(fields).filter(([key]) => KNOWN_FIELDS.includes(key)))
      // Erro sem campo conhecido (ou só de campos desconhecidos) aparece como aviso.
      if (!Object.keys(errors.value).length) notice.value = described
      await focusError()
      return
    }
    clinicSaved.value = true
  }

  const uploaded = await uploadPhoto()
  saving.value = false
  if (uploaded) emit('success')
}

function onNoticeAction(action) {
  if (action === 'retry') return handleCreateClinic()
  if (action === 'support') return openSupportChat()
  if (action === 'login') return authStore.logout?.()
}

const photoLabel = computed(() => (photoUrl.value ? 'Trocar foto' : 'Enviar foto'))
</script>

<template>
  <div class="ob-step">
    <header class="ob-rise ob-d1 ob-hd">
      <h1 class="ob-h1">
        Vamos criar sua
        <span class="ob-acc">clínica<svg class="ob-sq" viewBox="0 0 120 9" preserveAspectRatio="none" aria-hidden="true"><path d="M2 5.5C20 1 35 8.5 55 4.5S95 1.5 118 5" /></svg></span>
      </h1>
      <p class="ob-sub">Preencha as informações principais da sua clínica para começar. Leva menos de dois minutos.</p>
    </header>

    <form ref="formElement" novalidate class="ob-form" aria-label="Dados da clínica" @submit.prevent="handleCreateClinic">
      <section class="ob-sec ob-rise ob-d3" aria-labelledby="ob-s1">
        <h2 id="ob-s1" class="ob-sec-h"><span class="ob-sec-n">1</span>Identidade</h2>

        <div class="photo-card">
          <div class="avatar-wrap" :class="{ 'is-drag': dragging }">
            <input
              id="clinic-photo" type="file" accept="image/png,image/jpeg,image/webp" class="avatar-file"
              aria-label="Escolher foto da clínica" :disabled="saving"
              @change="onFile" @dragenter="dragging = true" @dragleave="dragging = false" @drop.prevent="onDrop" @dragover.prevent
            />
            <div class="avatar" :class="{ 'has-photo': photoUrl }">
              <img v-if="photoUrl" :key="photoUrl" :src="photoUrl" alt="Foto da clínica" />
              <span v-else class="avatar-ph"><Building2 :size="40" aria-hidden="true" /></span>
            </div>
            <span class="avatar-cam" aria-hidden="true"><Camera :size="16" /></span>
          </div>
          <div class="photo-text">
            <span class="photo-title">Foto da clínica</span>
            <span class="photo-hint">JPG, PNG ou WebP, até 5 MB. Aparece no painel e nas mensagens aos pacientes.</span>
            <div class="photo-actions">
              <label for="clinic-photo" class="btn-sm"><Upload :size="15" aria-hidden="true" /><span>{{ photoLabel }}</span></label>
              <button v-if="photoUrl" type="button" class="btn-sm is-danger" :disabled="saving" @click="removePhoto">
                <Trash2 :size="15" aria-hidden="true" /><span>Remover</span>
              </button>
            </div>
            <div v-if="photoError" class="field-err" role="alert">
              <AlertCircle :size="14" aria-hidden="true" /><span>{{ photoError }}</span>
            </div>
            <button v-if="photoError && clinicSaved" type="button" class="ob-ghost skip" @click="skipPhoto">Continuar sem foto</button>
          </div>
        </div>

        <div class="grid">
          <div class="col-12">
            <FormInput
              v-model="clinicData.name" :error="errors['name']" :disabled="saving" label="Nome da Clínica"
              placeholder="Ex: Clínica Bem-Estar" autocomplete="organization" required @update:model-value="clearError('name')"
            />
          </div>
          <div class="col-7">
            <FormInput
              v-model="clinicData.responsibleName" :error="errors['responsibleName']" :disabled="saving" label="Nome do Responsável"
              placeholder="Quem é o responsável legal" autocomplete="name" required @update:model-value="clearError('responsibleName')"
            />
          </div>
          <div class="col-5">
            <FormInput
              v-model="clinicData.cnpj" :error="errors['cnpj']" :disabled="saving" label="CNPJ (opcional)"
              placeholder="00.000.000/0000-00" cnpj-mask @update:model-value="clearError('cnpj')"
            />
          </div>
        </div>
      </section>

      <section class="ob-sec ob-rise ob-d4" aria-labelledby="ob-s2">
        <h2 id="ob-s2" class="ob-sec-h"><span class="ob-sec-n">2</span>Endereço</h2>
        <div class="grid">
          <div class="col-5">
            <FormInput v-model="clinicData.address.cep" required :error="errors['address.cep']" :disabled="saving" label="CEP" placeholder="00000-000" autocomplete="postal-code" @update:model-value="clearError('address.cep')" />
          </div>
          <div class="col-7">
            <FormInput v-model="clinicData.address.street" required :error="errors['address.street']" :disabled="saving" label="Rua / Logradouro" placeholder="Ex: Av. Brasil" autocomplete="address-line1" @update:model-value="clearError('address.street')" />
          </div>
          <div class="col-4">
            <FormInput v-model="clinicData.address.number" required :error="errors['address.number']" :disabled="saving" label="Número" placeholder="Ex: 123" autocomplete="address-line2" @update:model-value="clearError('address.number')" />
          </div>
          <div class="col-8">
            <FormInput v-model="clinicData.address.district" required :error="errors['address.district']" :disabled="saving" label="Bairro" placeholder="Ex: Centro" autocomplete="address-level2" @update:model-value="clearError('address.district')" />
          </div>
          <div class="col-8">
            <FormInput v-model="clinicData.address.city" required :error="errors['address.city']" :disabled="saving" label="Cidade" placeholder="Sua cidade" autocomplete="address-level2" @update:model-value="clearError('address.city')" />
          </div>
          <div class="col-4">
            <FormInput v-model="clinicData.address.state" required :error="errors['address.state']" :disabled="saving" label="Estado" placeholder="Seu estado" autocomplete="address-level1" @update:model-value="clearError('address.state')" />
          </div>
        </div>
      </section>

      <div class="ob-rise ob-d5 actions">
        <OnboardingNotice v-if="notice" :notice="notice" :busy="saving" @action="onNoticeAction" />
        <button type="submit" class="ob-cta" :class="{ 'is-busy': saving }" :disabled="saving">
          <template v-if="saving"><Loader2 :size="20" class="ob-spin" aria-hidden="true" /><span>Salvando...</span></template>
          <template v-else><span>Salvar e Continuar</span><span class="ob-cta-arrow"><ArrowRight :size="20" aria-hidden="true" /></span></template>
        </button>
        <p class="note">Você poderá editar esses dados depois em Configurações.</p>
      </div>
    </form>
  </div>
</template>

<style scoped>
.ob-step { display: flex; flex-direction: column; gap: 28px; }
.ob-hd { display: flex; flex-direction: column; gap: 12px; }
.ob-form { display: flex; flex-direction: column; gap: 28px; }
.grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 14px 16px; }
.col-12 { grid-column: span 12; } .col-8 { grid-column: span 8; } .col-7 { grid-column: span 7; }
.col-5 { grid-column: span 5; } .col-4 { grid-column: span 4; }
.actions { display: flex; flex-direction: column; gap: 14px; }
.note { margin: 0; text-align: center; font-size: 13px; color: var(--ds-slate-500); }

.photo-card { display: flex; gap: 24px; align-items: center; padding: 18px; border: 1px solid var(--ds-border); border-radius: 18px; background: rgba(255, 255, 255, 0.7); }
.avatar-wrap { position: relative; width: 116px; height: 116px; flex: none; }
.avatar-file { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; z-index: 3; font-size: 0; }
.avatar {
  width: 100%; height: 100%; border-radius: 50%; background: var(--ds-indigo-50); border: 2px dashed var(--ds-brand-200); display: flex;
  align-items: center; justify-content: center; overflow: hidden; color: var(--azul-principal); transition: transform 0.25s, border-color 0.2s, background-color 0.2s;
}
.avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
.avatar.has-photo { border: 3px solid var(--branco); box-shadow: 0 0 0 2px var(--azul-principal), 0 10px 24px rgba(0, 87, 255, 0.22); animation: ob-pop 0.5s cubic-bezier(0.3, 1.5, 0.5, 1) both; }
.avatar-ph { display: flex; animation: ob-float 3.2s ease-in-out infinite; }
.avatar-wrap:hover .avatar { transform: scale(1.04); border-color: var(--azul-principal); background: var(--ds-indigo-100); }
.avatar-wrap.is-drag .avatar { transform: scale(1.08); border-color: var(--azul-principal); background: var(--ds-brand-100); }
.avatar-file:focus-visible + .avatar { outline: 3px solid rgba(59, 130, 246, 0.5); outline-offset: 3px; }
.avatar-cam {
  position: absolute; right: 2px; bottom: 4px; width: 34px; height: 34px; border-radius: 50%; background: var(--azul-principal); color: var(--branco);
  display: flex; align-items: center; justify-content: center; border: 3px solid var(--branco); pointer-events: none; transition: transform 0.2s;
}
.avatar-wrap:hover .avatar-cam { transform: scale(1.12) rotate(-8deg); }
.photo-text { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.photo-title { font-size: 15px; font-weight: 650; }
.photo-hint { font-size: 13px; line-height: 1.45; color: var(--ds-slate-500); max-width: 36ch; }
.photo-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 4px; }
.btn-sm {
  display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px; border: 1px solid var(--ds-slate-200); border-radius: 10px;
  background: var(--branco); color: var(--ds-slate-900); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; transition: border-color 0.2s, background-color 0.2s, color 0.2s;
}
.btn-sm:hover { border-color: var(--azul-principal); color: var(--azul-principal); background: var(--ds-brand-50); }
.btn-sm.is-danger:hover { border-color: var(--ds-red-500); color: var(--ds-red-600); background: var(--ds-red-50); }
.btn-sm:disabled { opacity: 0.6; cursor: not-allowed; }
.field-err { display: flex; gap: 6px; align-items: flex-start; color: var(--ds-red-600); font-size: 13px; line-height: 1.35; animation: ob-fade-down 0.25s ease both; }
.field-err svg { flex: none; margin-top: 1px; }
.skip { align-self: flex-start; min-height: 36px; padding: 0; color: var(--azul-principal); }

@media (max-width: 640px) {
  .photo-card { flex-direction: column; text-align: center; padding: 16px; }
  .photo-text { align-items: center; }
  .photo-actions { justify-content: center; }
  .col-7, .col-5, .col-8, .col-4 { grid-column: span 12; }
}
</style>

<script setup>
import { ref, onMounted, computed } from 'vue'
import { useEmployeesStore } from '@/stores/employees'
import { usePlanAccess } from '@/composables/usePlanAccess'
import { useUnsavedSettings } from '@/composables/useSettingsWindow'
import { useToast } from '@/lib/toast'
import FormInput from '@/components/global/FormInput.vue'
import StyledSelect from '@/components/global/StyledSelect.vue'
import AppButton from '@/components/global/AppButton.vue'
import StepSuccess from '@/components/global/StepSuccess.vue'
import { Copy, CheckCircle2, Share2, Mail, User, Calendar, Clock } from 'lucide-vue-next'
import StepDrawer from '@/components/global/StepDrawer.vue'
import StepDrawerAction from '@/components/global/StepDrawerAction.vue'
import { fetchRoles } from '@/api/permissions'

const emit = defineEmits(['close'])
const employeesStore = useEmployeesStore()
const { currentPlan } = usePlanAccess()
const toast = useToast()

const email = ref('')
const role = ref('recepcionista')
// Cargos da clínica (inclui personalizados). Sem acesso à lista, usa os modelos.
const clinicRoles = ref([])
const roleError = ref('')
const validationError = ref(null)
const generatedLink = ref(null)
const linkCopied = ref(false)
const canShare = ref(false)
const suggestedRole = ref(role.value)
useUnsavedSettings(() => !generatedLink.value && (Boolean(email.value.trim()) || role.value !== suggestedRole.value))

const roleOptions = computed(() => {
  if (clinicRoles.value.length) {
    return clinicRoles.value
      .filter((r) => !r.isProtected && !(currentPlan.value === 'basic' && r.baseRole === 'medico'))
      .map((r) => ({ value: r._id, label: r.name }))
  }
  const options = [
    { value: 'recepcionista', label: 'Recepcionista' },
    { value: 'medico', label: 'Médico' },
    { value: 'gerente', label: 'Gerente' },
  ]

  if (currentPlan.value === 'basic') {
    return options.filter((opt) => opt.value !== 'medico')
  }

  return options
})

onMounted(async () => {
  if (typeof navigator !== 'undefined' && navigator.share) {
    canShare.value = true
  }
  try {
    clinicRoles.value = await fetchRoles()
    const recep = clinicRoles.value.find((r) => r.systemKey === 'recepcionista') || clinicRoles.value.find((r) => !r.isProtected)
    if (recep) role.value = suggestedRole.value = recep._id
  } catch {
    clinicRoles.value = []
  }
})

const expirationDate = computed(() => {
  const date = new Date()
  date.setDate(date.getDate() + 7)
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
})

const formattedRole = computed(() => {
  const selected = roleOptions.value.find((r) => r.value === role.value)
  return selected ? selected.label : role.value
})

function validateEmail(email) {
  const re =
    /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/
  return re.test(String(email).toLowerCase())
}

async function handleInvite() {
  validationError.value = null
  if (!email.value || !validateEmail(email.value)) {
    validationError.value = 'Por favor, insira um e-mail válido.'
    return
  }

  roleError.value = ''
  const usingClinicRoles = clinicRoles.value.length > 0
  const { success, data, error } = await employeesStore.inviteEmployee(
    usingClinicRoles ? { email: email.value, roleId: role.value } : { email: email.value, role: role.value },
  )

  // Tenta extrair o token de diferentes locais para garantir compatibilidade
  const token = data?.invitation?.token || data?.invitationToken || data?.token

  if (success && token) {
    const origin = window.location.origin
    generatedLink.value = `${origin}/e/${token}`
  } else {
    console.error('Erro ao criar convite: ', { success, data, error })
    // Erro de cargo (ex.: cargo com acesso maior que o seu) vai no campo de cargo.
    if (/cargo|acesso/i.test(error || '') && !/e-mail/i.test(error || '')) roleError.value = error
    else validationError.value =
      error || 'O convite não foi criado porque o link de acesso não foi gerado. Tente de novo em instantes.'
  }
}

function markLinkAsCopied() {
  linkCopied.value = true
  setTimeout(() => (linkCopied.value = false), 1800)
  toast.info('Link copiado!')
}

function copyLink() {
  if (!generatedLink.value) return

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard
      .writeText(generatedLink.value)
      .then(markLinkAsCopied)
      .catch((err) => {
        console.error('Erro ao copiar o link com Clipboard API:', err)
        toast.error('Não foi possível copiar o link porque o navegador não permitiu. Selecione o link no campo e copie manualmente.')
      })
  } else {
    // Fallback for browsers that do not support Clipboard API
    const textarea = document.createElement('textarea')
    textarea.value = generatedLink.value
    textarea.style.position = 'fixed' // Avoid scrolling to bottom
    textarea.style.opacity = '0' // Hide it
    document.body.appendChild(textarea)
    textarea.focus()
    textarea.select()
    try {
      document.execCommand('copy')
      markLinkAsCopied()
    } catch (err) {
      console.error('Erro ao copiar o link com execCommand:', err)
      toast.error('Não foi possível copiar o link porque o navegador não permitiu. Selecione o link no campo e copie manualmente.')
    } finally {
      document.body.removeChild(textarea)
    }
  }
}

async function shareLink() {
  if (!generatedLink.value) return
  try {
    await navigator.share({
      title: 'Convite para a Clínica',
      text: `Olá! Você foi convidado como ${formattedRole.value}. Abra o link para criar sua conta ou, se já tiver uma, entrar e aceitar.`,
      url: generatedLink.value,
    })
  } catch (err) {
    console.error('Erro ao compartilhar:', err)
  }
}
</script>

<template>
  <StepDrawer
    size="lg"
    :title="generatedLink ? 'Convite criado' : 'Convidar novo membro'"
    :subtitle="generatedLink ? 'O link de acesso foi gerado com sucesso.' : 'Envie um convite para um novo funcionário.'"
    :cancel-label="generatedLink ? 'Fechar' : 'Cancelar'"
    :finish-label="generatedLink ? (linkCopied ? 'Copiado' : 'Copiar link') : 'Gerar convite'"
    :finish-icon="generatedLink ? (linkCopied ? CheckCircle2 : Copy) : Mail"
    :loading="employeesStore.isLoading"
    :success="!!generatedLink"
    @finish="generatedLink ? copyLink() : handleInvite()"
    @close="$emit('close')"
  >
    <template v-if="generatedLink && canShare" #footer-middle>
      <StepDrawerAction :icon="Share2" label="Compartilhar" @click="shareLink" />
    </template>


    <div class="drawer-body-padded">
      <Transition name="ds-step" mode="out-in">
        <div v-if="!generatedLink" key="form">
          <FormInput
            v-model="email"
            label="E-mail do Convidado"
            type="email"
            placeholder="email@exemplo.com"
            :error="validationError || ''"
            @update:model-value="validationError = null"
          />
          <div style="margin-top: 1.5rem">
            <StyledSelect v-model="role" :options="roleOptions" label="Cargo do membro" :error="roleError || false" @update:model-value="roleError = ''" />
            <p v-if="roleError" class="role-error" role="alert">{{ roleError }}</p>
          </div>
        </div>

        <div v-else key="done" class="success-body">
          <StepSuccess
            title="Convite criado com sucesso"
            text="Também enviamos por e-mail. Se preferir, mande o link: a pessoa cria a conta ou entra com a que já tem."
            label="Convite criado com sucesso"
          />

          <div class="details-card">
            <div class="detail-item">
              <div class="detail-icon"><Mail :size="20" /></div>
              <div class="detail-text">
                <span class="label">Enviado para</span>
                <span class="value">{{ email }}</span>
              </div>
            </div>

            <div class="detail-row">
              <div class="detail-item half">
                <div class="detail-icon"><User :size="20" /></div>
                <div class="detail-text">
                  <span class="label">Cargo</span>
                  <span class="value highlight">{{ formattedRole }}</span>
                </div>
              </div>
              <div class="detail-item half">
                <div class="detail-icon"><Calendar :size="20" /></div>
                <div class="detail-text">
                  <span class="label">Válido até</span>
                  <span class="value">{{ expirationDate }}</span>
                </div>
              </div>
            </div>
          </div>

          <div class="link-card">
            <span class="form-label">Link de acesso</span>
            <div class="link-wrapper">
              <FormInput
                class="link-input"
                :model-value="generatedLink"
                :input-attrs="{ readonly: true, 'aria-label': 'Link de acesso do convite' }"
              />
              <AppButton
                size="lg"
                :variant="linkCopied ? 'secondary' : 'outline'"
                :title="linkCopied ? 'Copiado' : 'Copiar link'"
                @click="copyLink"
              >
                <CheckCircle2 v-if="linkCopied" :size="16" />
                <Copy v-else :size="16" />
                {{ linkCopied ? 'Copiado' : 'Copiar' }}
              </AppButton>
            </div>
            <p class="info">
              <Clock :size="16" aria-hidden="true" />
              {{ linkCopied ? 'Link copiado para a área de transferência.' : 'O link expira automaticamente em 7 dias.' }}
            </p>
          </div>
        </div>
      </Transition>
    </div>

  </StepDrawer>
</template>

<style scoped>
.drawer-body-padded {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.success-body {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

/* Card de Detalhes */
.details-card {
  background-color: var(--ds-slate-50);
  border: 1px solid var(--ds-slate-200);
  border-radius: 1rem;
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.detail-row {
  display: flex;
  gap: 1rem;
}

.detail-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.detail-item.half {
  flex: 1;
  min-width: 0;
}

.detail-icon {
  width: 36px;
  height: 36px;
  background: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ds-slate-500);
  flex-shrink: 0;
}

.detail-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.detail-text .label {
  font-size: 0.75rem;
  color: var(--ds-slate-400);
  font-weight: 600;
  text-transform: uppercase;
  margin-bottom: 2px;
}

.detail-text .value {
  font-size: 0.95rem;
  color: var(--ds-slate-800);
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.detail-text .value.highlight {
  color: var(--azul-principal);
}

/* Link de acesso */
.link-card {
  background: var(--ds-slate-50);
  border: 1px solid var(--ds-slate-200);
  border-radius: 8px;
  padding: 1rem;
}

.form-label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 500;
  font-size: 0.875rem;
}

.link-wrapper {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}

.link-input {
  flex: 1;
  min-width: 0;
}

.info {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.875rem;
  color: var(--cinza-texto);
  margin: 0.5rem 0 0;
}

@media (max-width: 640px) {
  .detail-row {
    flex-direction: column;
    gap: 1rem;
  }
}

.role-error {
  margin: 0.35rem 0 0;
  color: var(--ds-danger, #b91c1c);
  font-size: 0.85rem;
}
</style>

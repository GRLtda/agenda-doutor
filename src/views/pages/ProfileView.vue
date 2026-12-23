<script setup>
import { ref, computed, onMounted, onBeforeUnmount, reactive, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { usePermissionsStore } from '@/stores/permissions'
import {
  User,
  Pencil,
  Check,
  X,
  Shield,
  KeyRound,
  Monitor,
  Camera,
  Loader2,
  CreditCard,
  HardDrive,
  Link2,
  Clock,
  Smartphone,
  Info,
  CheckCircle2,
  AlertCircle,
  MessageCircle,
  Circle,
  Mail,
  Fingerprint,
} from 'lucide-vue-next'
import FormInput from '@/components/global/FormInput.vue'
import VerificationCodeInput from '@/components/global/VerificationCodeInput.vue'
import PasswordInput from '@/components/global/PasswordInput.vue'
import AppTabs from '@/components/global/AppTabs.vue'
import Switch from '@/components/global/Switch.vue'
import ActiveSessionsView from './profile/ActiveSessionsView.vue'
import SubscriptionView from './assinatura/SubscriptionView.vue'
import StorageUsage from '@/components/global/StorageUsage.vue'
import ConnectedExperiences from '@/components/profile/ConnectedExperiences.vue'
import EmailPreferences from '@/components/profile/EmailPreferences.vue'
import PasskeysManager from '@/components/profile/PasskeysManager.vue'
import StepUpPanel from '@/components/profile/StepUpPanel.vue'
import TwoFactorManager from '@/components/profile/TwoFactorManager.vue'
import SecurityModal from '@/components/global/SecurityModal.vue'
import SecurityAlertDot from '@/components/auth/SecurityAlertDot.vue'
import SecurityCard from '@/components/profile/SecurityCard.vue'
import SecurityOverview from '@/components/profile/SecurityOverview.vue'
import StatusPill from '@/components/global/StatusPill.vue'
import FormAlert from '@/components/global/FormAlert.vue'
import AppButton from '@/components/global/AppButton.vue'
import { usePasskeyStatus } from '@/composables/usePasskeys'
import { useToast } from 'vue-toastification'

const props = defineProps({
  activeTab: {
    type: String,
    default: 'personal',
  },
  hideTabs: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['update:activeTab'])

const authStore = useAuthStore()
const toast = useToast()
// Já começa carregando: as abas montavam, sumiam e montavam de novo, repetindo as consultas.
const isLoading = ref(true)
const isSaving = ref(false)
const isEditing = ref(false)
const showEmailStepUp = ref(false)

// Photo upload state
const photoInput = ref(null)
const isUploadingPhoto = ref(false)

// O modal controla a aba por prop quando as abas internas estão ocultas.
const activeTab = ref(props.activeTab || 'personal')

watch(
  () => props.activeTab,
  (value) => {
    if (['personal', 'security', 'connected', 'devices', 'subscription', 'storage', 'email'].includes(value)) {
      activeTab.value = value
    }
  }
)

const setActiveTab = (value) => {
  activeTab.value = value
  emit('update:activeTab', value)
}

const user = computed(() => authStore.user)
const clinic = computed(() => authStore.user?.clinic)
const permissionsStore = usePermissionsStore()
const isOwner = computed(() => permissionsStore.can('assinatura.manage'))
const canSeeStorage = computed(() => permissionsStore.can('configuracoes.armazenamento'))
const profileTabItems = computed(() => {
  const items = [
    { value: 'personal', label: 'Informações Pessoais', icon: User },
    { value: 'security', label: 'Segurança', icon: Shield },
    { value: 'connected', label: 'Experiências Conectadas', icon: Link2 },
    { value: 'devices', label: 'Dispositivos Conectados', icon: Monitor },
    { value: 'email', label: 'E-mails', icon: Mail },
  ]

  if (canSeeStorage.value) {
    items.splice(4, 0, { value: 'storage', label: 'Armazenamento', icon: HardDrive })
  }

  if (isOwner.value) {
    items.push({ value: 'subscription', label: 'Assinatura', icon: CreditCard })
  }

  return items
})
const userLocation = computed(() => {
  const city = clinic.value?.address?.city
  const state = clinic.value?.address?.state

  if (city && state) return `${city}, ${state}`
  if (city) return city
  if (state) return state
  return 'Localização não informada'
})

const formData = reactive({
  name: '',
  email: ''
})

const resetPasswordData = reactive({
  token: '',
  newPassword: '',
})

const isSendingResetCode = ref(false)
const isResettingPassword = ref(false)
const isSavingFinancialAlerts = ref(false)

const roleLabels = {
  owner: 'Proprietário',
  admin: 'Administrador',
  employee: 'Funcionário',
  staff: 'Equipe'
}

const getInitials = (name) => {
  if (!name) return 'U'
  const parts = name.split(' ')
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  }
  return name[0].toUpperCase()
}

const formatDate = (dateString) => {
  if (!dateString) return 'N/A'
  const date = new Date(dateString)
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  })
}

const startEditing = () => {
  formData.name = user.value?.name || ''
  formData.email = user.value?.email || ''
  isEditing.value = true
}

const cancelEditing = () => {
  isEditing.value = false
}

const saveProfile = async () => {
  if (!formData.name || !formData.email) {
    toast.error('Nome e email são obrigatórios')
    return
  }

  // Trocar o e-mail é sensível: a API pede reforço de identidade quando falta.
  if (formData.email !== (user.value?.email || '') && emailChangeNeedsReauth) {
    showEmailStepUp.value = true
    return
  }

  isSaving.value = true
  const result = await authStore.updateProfile({
    name: formData.name,
    email: formData.email
  })
  isSaving.value = false

  if (result.success) {
    toast.success('Perfil atualizado com sucesso!')
    isEditing.value = false
    showEmailStepUp.value = false
  } else if (result.code === 'reauth_required') {
    showEmailStepUp.value = true
  } else {
    toast.error(result.error)
  }
}

const emailChangeNeedsReauth = computed(() => formData.email !== (user.value?.email || ''))

// ---------------------------------------------------------------- Segurança: definir / redefinir senha
const MIN_PASSWORD_LENGTH = 8 // mesma regra da API
const RESEND_SECONDS = 60

// Fluxo progressivo (padrão do cartão de chaves): uma coisa por vez.
// idle → email (destino) → code → password → done. Tudo no SecurityModal (docs/security-modal.md).
const pwStep = ref('idle')

// Resumo da aba Segurança: conta quantas proteções estão ativas e sugere a próxima.
const { status: passkeyStatus } = usePasskeyStatus()
const protections = computed(() => {
  const list = [{ id: 'sec-password-title', on: authStore.hasPassword, label: 'Definir senha', icon: KeyRound }]
  list.push({ id: 'sec-2fa-title', on: authStore.twoFactor?.enabled === true, label: 'Ativar duas etapas', icon: Shield })
  if (passkeyStatus.value?.enabled) {
    list.push({ id: 'sec-passkeys-title', on: (authStore.passkeys || []).length > 0, label: 'Adicionar chave de acesso', icon: Fingerprint })
  }
  return list
})
const protectionsTotal = computed(() => protections.value.length)
const protectionsActive = computed(() => protections.value.filter((item) => item.on).length)
const nextProtection = computed(() => protections.value.find((item) => !item.on) || null)
const goToProtection = (id) => {
  const el = document.getElementById(id)
  el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
}
const codeSent = ref(false)
const cooldown = ref(0)
const codeError = ref('')
const passwordError = ref('')
const feedback = ref(null) // { type: 'error' | 'warning' | 'success', title, text }
let cooldownTimer = null

const cooldownLabel = computed(() => `${Math.floor(cooldown.value / 60)}:${String(cooldown.value % 60).padStart(2, '0')}`)
const passwordRules = computed(() => {
  const value = resetPasswordData.newPassword
  const met = value.length >= MIN_PASSWORD_LENGTH
  return [{ id: 'length', text: `Pelo menos ${MIN_PASSWORD_LENGTH} caracteres`, met, bad: Boolean(passwordError.value) && !met }]
})

watch(() => resetPasswordData.token, () => { codeError.value = '' })
watch(() => resetPasswordData.newPassword, () => { passwordError.value = '' })

const startCooldown = (seconds = RESEND_SECONDS) => {
  clearInterval(cooldownTimer)
  cooldown.value = seconds
  cooldownTimer = setInterval(() => {
    cooldown.value -= 1
    if (cooldown.value <= 0) clearInterval(cooldownTimer)
  }, 1000)
}
onBeforeUnmount(() => clearInterval(cooldownTimer))

// Falha geral (sem campo): conexão, limite de pedidos ou indisponibilidade. Sem termos técnicos.
const generalFailure = (result, { sending }) => {
  if (!result.status) {
    return {
      type: 'error',
      title: sending ? 'Não foi possível enviar o código.' : 'Não foi possível salvar a nova senha.',
      text: sending
        ? 'Não conseguimos confirmar o envio. Confira seu e-mail antes de solicitar outro código.'
        : 'Não conseguimos confirmar a alteração. Tente entrar com a nova senha; se precisar, peça outro código.',
    }
  }
  if (result.status === 429) {
    return { type: 'warning', title: 'Muitos pedidos.', text: 'Por segurança, aguarde um pouco antes de tentar de novo.' }
  }
  return {
    type: 'error',
    title: sending ? 'Não foi possível solicitar o código por e-mail.' : 'Não foi possível salvar a nova senha.',
    text: sending
      ? result.error || 'Tente novamente em alguns minutos ou fale com o suporte.'
      : 'Não conseguimos confirmar a alteração. Tente entrar com a nova senha; se precisar, peça outro código.',
  }
}

const sendResetCode = async () => {
  if (isSendingResetCode.value || cooldown.value > 0) return
  const accountEmail = user.value?.email
  feedback.value = null
  if (!accountEmail) {
    feedback.value = { type: 'error', title: 'Não foi possível enviar o código.', text: 'Não encontramos o e-mail da sua conta. Entre de novo e tente outra vez.' }
    return
  }

  isSendingResetCode.value = true
  const result = await authStore.requestPasswordReset(accountEmail)
  isSendingResetCode.value = false

  if (result.success) {
    codeSent.value = true
    startCooldown()
    return true
  }
  feedback.value = generalFailure(result, { sending: true })
  return false
}

const setMode = computed(() => !authStore.hasPassword)
const pwWasSetMode = ref(false)
const modalOpen = computed(() => pwStep.value !== 'idle')
const modalDone = computed(() => pwStep.value === 'done')
const PW_STEPS = ['email', 'code', 'password', 'done']
const modalStepIndex = computed(() => Math.max(0, PW_STEPS.indexOf(pwStep.value)))
const modalCopy = computed(() => {
  const set = setMode.value
  const map = {
    email: [set ? 'Definir senha' : 'Redefinir senha', 'Enviaremos um código para o seu e-mail.'],
    code: ['Digite o código', 'Confirme que o e-mail é seu.'],
    password: [set ? 'Crie a sua senha' : 'Crie a nova senha', 'Quase lá.'],
    done: ['Agora você está mais protegido', pwWasSetMode.value ? 'Sua conta agora também entra com e-mail e senha.' : 'Sua senha foi trocada e as sessões antigas foram encerradas.'],
  }
  return map[pwStep.value] || ['', '']
})
const modalNextLabel = computed(() => {
  if (pwStep.value === 'email') return cooldown.value > 0 ? `Aguarde ${cooldownLabel.value}` : 'Enviar código'
  if (pwStep.value === 'code') return 'Continuar'
  if (pwStep.value === 'password') return setMode.value ? 'Definir senha' : 'Salvar nova senha'
  return pwWasSetMode.value ? 'Concluir' : 'Entrar'
})
// Falha geral do fluxo vai na faixa do modal (sucesso aparece no cartão ao fechar).
const modalFeedback = computed(() => (feedback.value && feedback.value.type !== 'success' ? feedback.value : null))

/** Abre o modal no destino do código. O e-mail só é enviado quando a pessoa confirma. */
const startPasswordFlow = () => {
  if (pwStep.value !== 'idle') return
  codeError.value = ''
  passwordError.value = ''
  feedback.value = null
  pwStep.value = 'email'
}

/** Envia o código e avança para a etapa dele. */
const sendCodeAndContinue = async () => {
  if (isSendingResetCode.value || cooldown.value > 0) return
  const sent = await sendResetCode()
  if (sent) pwStep.value = 'code'
}

/** Reenvia o código mantendo a etapa atual (cooldown continua valendo). */
const resendCode = async () => {
  if (pwStep.value !== 'code') return
  const sent = await sendResetCode()
  if (sent) resetPasswordData.token = ''
}

/** Etapa do código → só avança com o código completo; a senha aparece em seguida. */
const continueToPassword = () => {
  codeError.value = ''
  const token = resetPasswordData.token.trim()
  if (!/^\d{6}$/.test(token)) {
    codeError.value = 'Informe o código de 6 dígitos recebido por e-mail.'
    return
  }
  feedback.value = null
  pwStep.value = 'password'
}

const backToCode = () => {
  passwordError.value = ''
  feedback.value = null
  pwStep.value = 'code'
}

const cancelPasswordFlow = () => {
  pwStep.value = 'idle'
  codeError.value = ''
  passwordError.value = ''
  feedback.value = null
  resetPasswordData.token = ''
  resetPasswordData.newPassword = ''
}

const resetPassword = async () => {
  if (isResettingPassword.value) return
  passwordError.value = ''
  feedback.value = null

  const token = resetPasswordData.token.trim()
  if (!resetPasswordData.newPassword) passwordError.value = 'Informe a nova senha.'
  else if (resetPasswordData.newPassword.length < MIN_PASSWORD_LENGTH) passwordError.value = `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`
  else if (resetPasswordData.newPassword.length > 128) passwordError.value = 'A senha deve ter no máximo 128 caracteres.'
  if (passwordError.value) return

  const wasSettingPassword = !authStore.hasPassword
  isResettingPassword.value = true
  const result = await authStore.performPasswordReset({ email: user.value?.email, token, newPassword: resetPasswordData.newPassword })
  isResettingPassword.value = false

  if (result.success) {
    codeSent.value = false
    cooldown.value = 0
    clearInterval(cooldownTimer)
    resetPasswordData.token = ''
    resetPasswordData.newPassword = ''
    pwWasSetMode.value = wasSettingPassword
    // Quem acabou de definir a primeira senha continua logado: atualiza o perfil agora.
    // Quem redefiniu sai ao fechar o modal (as sessões antigas já foram encerradas).
    if (wasSettingPassword) {
      try { await authStore.fetchUser() } catch { /* o perfil atualiza ao fechar */ }
    }
    pwStep.value = 'done'
    return
  }

  // Erro no código devolve à etapa dele, com a mensagem no campo (a senha digitada é preservada).
  if (result.status && result.status < 500 && result.status !== 429) {
    if (/senha/i.test(result.error || '') && !/c[óo]digo/i.test(result.error || '')) passwordError.value = result.error
    else {
      pwStep.value = 'code'
      codeError.value = 'O código está incorreto ou expirou. Confira o e-mail ou peça um novo código.'
    }
    return
  }
  feedback.value = generalFailure(result, { sending: false })
}

const onModalClose = () => {
  if (isSendingResetCode.value || isResettingPassword.value) return
  if (pwStep.value === 'done') {
    const wasSet = pwWasSetMode.value
    cancelPasswordFlow()
    if (wasSet) feedback.value = { type: 'success', title: 'Senha definida.', text: 'Agora você pode entrar com e-mail e senha ou com o Google.' }
    else authStore.logout()
    return
  }
  cancelPasswordFlow()
}
const onModalBack = () => {
  if (pwStep.value === 'password') backToCode()
  else if (pwStep.value === 'code') { feedback.value = null; codeError.value = ''; pwStep.value = 'email' }
  else cancelPasswordFlow()
}
const onModalNext = () => {
  if (pwStep.value === 'email') sendCodeAndContinue()
  else if (pwStep.value === 'code') continueToPassword()
  else if (pwStep.value === 'password') resetPassword()
  else onModalClose()
}

const refreshUserData = async () => {
  isLoading.value = true
  try {
    await authStore.fetchUser()
  } catch (error) {
    console.error('Erro ao atualizar dados do usuário:', error)
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  refreshUserData()
})

// Photo upload handlers
function triggerPhotoUpload() {
  photoInput.value?.click()
}

async function handlePhotoUpload(event) {
  const file = event.target.files?.[0]
  if (!file) return

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']
  if (!allowedTypes.includes(file.type)) {
    toast.error('Formato inválido. Use JPEG, PNG ou WebP.')
    return
  }

  if (file.size > 5 * 1024 * 1024) {
    toast.error('Imagem muito grande. Máximo 5MB.')
    return
  }

  isUploadingPhoto.value = true

  const result = await authStore.uploadProfilePhoto(file)

  isUploadingPhoto.value = false

  if (result.success) {
    toast.success('Foto atualizada com sucesso!')
  } else {
    toast.error(result.error || 'Erro ao fazer upload')
  }

  if (photoInput.value) photoInput.value.value = ''
}

async function handlePhotoDelete() {
  if (!confirm('Tem certeza que deseja remover sua foto de perfil?')) return

  isUploadingPhoto.value = true

  const result = await authStore.deleteProfilePhoto()

  isUploadingPhoto.value = false

  if (result.success) {
    toast.success('Foto removida com sucesso!')
  } else {
    toast.error(result.error || 'Erro ao remover foto')
  }
}

const updateFinancialAlerts = async (enabled) => {
  isSavingFinancialAlerts.value = true
  const result = await authStore.updateProfile({
    financialWhatsappAlertsEnabled: enabled
  })
  isSavingFinancialAlerts.value = false

  if (result.success) {
    toast.success('Preferência de alertas atualizada.')
  } else {
    toast.error(result.error || 'Não foi possível atualizar os alertas.')
  }
}
</script>

<template>
  <div class="page-container">
    <div v-if="isLoading" class="loading-state">
      <div class="spinner"></div>
    </div>

    <div v-else class="content-wrapper">
      <!-- Profile Header -->
      <header v-if="activeTab === 'personal'" class="profile-header">
        <div class="header-content">
          <div class="profile-identity">
            <div class="avatar-container">
              <div class="avatar" :class="{ 'has-photo': user?.profilePhotoUrl }">
                <img v-if="user?.profilePhotoUrl" :src="user.profilePhotoUrl" alt="Foto de perfil" class="avatar-image" />
                <span v-else>{{ getInitials(user?.name) }}</span>

                <!-- Loading overlay -->
                <div v-if="isUploadingPhoto" class="avatar-loading-overlay">
                  <Loader2 :size="28" class="animate-spin" />
                </div>
              </div>

              <button
                type="button"
                class="avatar-upload-btn"
                :disabled="isUploadingPhoto"
                @click="triggerPhotoUpload"
              >
                <Camera :size="14" />
                <span>{{ user?.profilePhotoUrl ? 'Alterar imagem' : 'Adicionar imagem' }}</span>
              </button>

              <!-- Hidden file input -->
              <input
                ref="photoInput"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                style="display: none;"
                @change="handlePhotoUpload"
              />
            </div>

            <div class="user-info">
              <h1 class="user-name">{{ user?.name || 'Usuário' }}</h1>
              <p class="user-email">{{ user?.email || 'email@exemplo.com' }}</p>
              <p class="user-location">{{ userLocation }}</p>
              <div class="user-badges">
                <span class="badge role-badge">
                  {{ roleLabels[user?.role] || 'Membro' }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <!-- Tabs Navigation -->
      <nav v-if="!hideTabs" class="tabs-container">
        <AppTabs
          :model-value="activeTab"
          @update:model-value="setActiveTab"
          :items="profileTabItems"
        />
      </nav>


      <!-- Tab Content Area -->
      <main class="tab-content">

        <!-- Personal Info Tab -->
        <transition name="fade" mode="out-in">
          <div v-if="activeTab === 'personal'" class="personal-layout">
            <section class="content-card simple-section">
              <div class="card-header simple-header">
                <div class="header-text">
                  <h2>Informações pessoais</h2>
                  <p>Dados básicos da sua conta</p>
                </div>

                <div class="header-actions">
                  <button v-if="!isEditing" @click="startEditing" class="action-btn edit-btn">
                    <Pencil :size="16" />
                    <span>Editar</span>
                  </button>
                  <div v-else class="edit-actions">
                    <button @click="cancelEditing" class="action-btn cancel-btn" title="Cancelar">
                      <X :size="16" />
                    </button>
                    <button @click="saveProfile" class="action-btn save-btn" title="Salvar" :disabled="isSaving">
                      <Check :size="16" />
                      <span>{{ isSaving ? 'Salvando...' : 'Salvar' }}</span>
                    </button>
                  </div>
                </div>
              </div>

              <StepUpPanel
                v-if="showEmailStepUp"
                :level="(authStore.twoFactor?.enabled ? 'strong' : 'base')"
                :has-password="authStore.hasPassword"
                :has-passkeys="(authStore.passkeys || []).length > 0"
                :has-two-factor="authStore.twoFactor?.enabled === true"
                :provider-id="(authStore.connectedIdentities?.[0]?.provider || '')"
                provider-name="Google"
                action-label="alterar o e-mail da conta"
                return-to="/perfil"
                @confirmed="saveProfile"
                @cancelled="showEmailStepUp = false"
              />

              <div class="simple-info-grid">
                <div class="simple-info-item">
                  <span class="simple-label">Nome completo</span>
                  <div v-if="!isEditing" class="simple-value">{{ user?.name || 'Não informado' }}</div>
                  <FormInput
                    v-else
                    v-model="formData.name"
                    placeholder="Seu nome completo"
                  />
                </div>

                <div class="simple-info-item">
                  <span class="simple-label">Email de acesso</span>
                  <div v-if="!isEditing" class="simple-value">{{ user?.email || 'Não informado' }}</div>
                  <FormInput
                    v-else
                    v-model="formData.email"
                    placeholder="Seu email"
                    type="email"
                  />
                </div>

                <div class="simple-info-item">
                  <span class="simple-label">Função no sistema</span>
                  <div class="simple-value">{{ roleLabels[user?.role] || 'Não informado' }}</div>
                </div>

                <div class="simple-info-item">
                  <span class="simple-label">Membro desde</span>
                  <div class="simple-value">{{ formatDate(clinic?.createdAt) }}</div>
                </div>
              </div>
            </section>

            <section v-if="isOwner" class="content-card simple-section">
              <div class="card-header simple-header">
                <div class="header-text">
                  <h2>Alertas financeiros por WhatsApp</h2>
                  <p>Receba avisos de falha de pagamento, fim do teste e bloqueio de acesso.</p>
                </div>
              </div>

              <div class="financial-alert-row">
                <div>
                  <p class="financial-alert-title">Avisos da assinatura</p>
                  <p class="financial-alert-description">
                    Enviados para o seu número quando houver eventos importantes de cobrança.
                  </p>
                </div>
                <Switch
                  :model-value="user?.financialWhatsappAlertsEnabled !== false"
                  :disabled="isSavingFinancialAlerts"
                  @update:model-value="updateFinancialAlerts"
                />
              </div>
            </section>
          </div>

          <div v-else-if="activeTab === 'security'" class="security-layout">
            <!-- Resumo: quantas proteções estão ativas (senha, 2FA, chave de acesso) -->
            <SecurityOverview :active="protectionsActive" :total="protectionsTotal">
              <template v-if="nextProtection" #action>
                <AppButton variant="primary" @click="goToProtection(nextProtection.id)">
                  <component :is="nextProtection.icon" :size="16" aria-hidden="true" /> {{ nextProtection.label }}
                </AppButton>
              </template>
            </SecurityOverview>

            <!-- Verificação em duas etapas (TOTP) + dispositivos confiáveis -->
            <TwoFactorManager />

            <!-- Chaves de acesso (Passkey / WebAuthn): criar, renomear e remover. Ver docs/auth/PASSKEYS.md -->
            <PasskeysManager />

            <!-- Definir senha (conta criada pelo Google) / Redefinir senha -->
            <SecurityCard
              class="password-card"
              :data-mode="authStore.hasPassword ? 'reset' : 'set'"
              :icon="KeyRound"
              :title="authStore.hasPassword ? 'Redefinir senha' : 'Definir senha'"
              title-id="sec-password-title"
              :description="authStore.hasPassword
                ? 'Receba um código por e-mail e cadastre uma nova senha. Depois, entre novamente nos seus dispositivos.'
                : 'Defina uma senha para também poder entrar com e-mail e senha. Enviaremos um código de confirmação para o e-mail da sua conta.'"
            >
              <template #badge>
                <StatusPill v-if="authStore.hasPassword" tone="success">Senha definida</StatusPill>
                <StatusPill v-else tone="warning">Sem senha</StatusPill>
                <SecurityAlertDot :alerts="authStore.securityAlerts" size="sm" />
              </template>
              <template #actions>
                <AppButton class="sec-send-btn" :variant="authStore.hasPassword ? 'default' : 'primary'" :disabled="pwStep !== 'idle'" @click="startPasswordFlow">
                  <KeyRound :size="16" aria-hidden="true" /> {{ authStore.hasPassword ? 'Redefinir senha' : 'Definir senha' }}
                </AppButton>
              </template>

              <FormAlert v-if="!authStore.hasPassword" borderless variant="info" title="Sua conta foi criada com o Google.">
                Ela ainda não tem senha. Seu acesso com o Google continua funcionando depois que você definir uma.
              </FormAlert>

              <!-- Avisos do cartão (sem toast: o usuário vê o aviso junto ao que está fazendo) -->
              <FormAlert v-if="feedback" borderless :variant="feedback.type === 'success' ? 'success' : feedback.type === 'warning' ? 'warning' : 'error'" :title="feedback.title">{{ feedback.text }}</FormAlert>

              <!-- Repouso: só o destino do código — nenhum campo exposto sem função imediata -->
              <p class="sec-idle-note">
                O código de confirmação vai para o e-mail da conta: <strong>{{ user?.email }}</strong>.
              </p>

              <SecurityModal
                :open="modalOpen"
                flow="password"
                :title="modalCopy[0]"
                :subtitle="modalCopy[1]"
                :steps="4"
                :step="modalStepIndex"
                :done="modalDone"
                :busy="isSendingResetCode || isResettingPassword"
                :error="modalFeedback?.text || ''"
                :error-title="modalFeedback?.title || ''"
                :error-tone="modalFeedback?.type === 'warning' ? 'warning' : 'error'"
                :back-label="pwStep === 'code' || pwStep === 'password' ? 'Voltar' : 'Cancelar'"
                :next-label="modalNextLabel"
                :next-disabled="pwStep === 'email' && cooldown > 0"
                :hide-back="modalDone"
                @close="onModalClose"
                @back="onModalBack"
                @next="onModalNext"
              >
                <template v-if="pwStep === 'email'">
                  <p class="pwm-text">Enviaremos um código de 6 dígitos para o e-mail da sua conta. Ele vale por 15 minutos.</p>
                  <div class="pwm-email">
                    <Mail :size="17" aria-hidden="true" />
                    <span>{{ user?.email }}</span>
                  </div>
                  <p v-if="cooldown > 0" class="pwm-hint" role="status">Já enviamos um código. Você pode pedir outro em {{ cooldownLabel }}.</p>
                </template>
                <template v-else-if="pwStep === 'code'">
                  <p class="pwm-text">Digite o código de 6 dígitos que enviamos para <strong>{{ user?.email }}</strong>. Confira também a caixa de spam.</p>
                  <VerificationCodeInput
                    v-model="resetPasswordData.token"
                    label="Código de verificação"
                    data-sm-autofocus
                    :disabled="isResettingPassword"
                    :error="codeError"
                  />
                  <p class="pwm-text pwm-resend">
                    Não recebeu?
                    <button type="button" class="pwm-link" :disabled="isSendingResetCode || cooldown > 0" @click="resendCode">
                      {{ cooldown > 0 ? `Reenviar em ${cooldownLabel}` : 'Reenviar código' }}
                    </button>
                  </p>
                </template>
                <template v-else-if="pwStep === 'password'">
                  <FormAlert v-if="authStore.hasPassword" variant="warning" title="Atenção:">
                    Ao salvar, todas as sessões ativas são encerradas e você entrará novamente com a nova senha.
                  </FormAlert>
                  <div class="simple-info-item">
                    <span class="simple-label">Nova senha</span>
                    <PasswordInput
                      v-model="resetPasswordData.newPassword"
                      data-sm-autofocus
                      :show-validation="false"
                      :error="passwordError"
                      autocomplete="new-password"
                      :disabled="isResettingPassword"
                    />
                    <ul class="sec-rules" aria-label="Requisitos da senha">
                      <li v-for="rule in passwordRules" :key="rule.id" :class="{ 'is-met': rule.met, 'is-bad': rule.bad }">
                        <CheckCircle2 v-if="rule.met" :size="15" aria-hidden="true" />
                        <AlertCircle v-else-if="rule.bad" :size="15" aria-hidden="true" />
                        <Circle v-else :size="15" aria-hidden="true" />
                        <span>{{ rule.text }}<span v-if="rule.met" class="sec-sr-only"> (atendido)</span></span>
                      </li>
                    </ul>
                  </div>
                </template>
                <template v-else>
                  <ul class="pwm-done">
                    <li><Check :size="18" aria-hidden="true" /><span>Senha <strong>{{ pwWasSetMode ? 'definida' : 'atualizada' }}</strong></span></li>
                    <li v-if="!pwWasSetMode"><Check :size="18" aria-hidden="true" /><span>Sessões antigas encerradas</span></li>
                    <li><Check :size="18" aria-hidden="true" /><span>{{ pwWasSetMode ? 'Entre com e-mail e senha ou com o Google' : 'Entre agora com a nova senha' }}</span></li>
                  </ul>
                </template>
              </SecurityModal>
            </SecurityCard>
          </div>

          <div v-else-if="activeTab === 'connected'" class="connected-tab-wrapper">
            <ConnectedExperiences @go-security="setActiveTab('security')" />
          </div>

          <div v-else-if="activeTab === 'devices'" class="devices-tab-wrapper">
            <ActiveSessionsView />
          </div>

          <div v-else-if="activeTab === 'storage' && canSeeStorage" class="storage-tab-wrapper">
            <StorageUsage detailed />
          </div>

          <div v-else-if="activeTab === 'email'" class="email-prefs-tab-wrapper">
            <EmailPreferences />
          </div>

          <div v-else-if="activeTab === 'subscription' && isOwner" class="subscription-tab-wrapper">
            <SubscriptionView />
          </div>

        </transition>
      </main>
    </div>
  </div>
</template>

<style scoped>
/* ---- conteúdo do SecurityModal (redefinição de senha) ---- */
.pwm-text { margin: 0; color: var(--ds-text-muted); font-size: var(--ds-font-base); line-height: 1.5; }
.pwm-text strong { color: var(--ds-text); }
.pwm-hint { margin: 0; color: var(--ds-text-muted); font-size: var(--ds-font-sm); }
.pwm-email { display: flex; align-items: center; gap: var(--ds-space-2); min-height: var(--ds-control-height); padding: 0 var(--ds-control-padding-x); border: 1px solid var(--ds-border-control); border-radius: var(--ds-radius-control); background: var(--ds-surface-subtle); color: var(--ds-text); font-size: var(--ds-font-md); overflow-wrap: anywhere; }
.pwm-email svg { flex: none; color: var(--ds-text-subtle); }
.pwm-resend { font-size: var(--ds-font-sm); }
.pwm-link { border: 0; background: none; padding: 0; color: var(--azul-principal); font: inherit; font-weight: 600; cursor: pointer; }
.pwm-link:hover:not(:disabled) { text-decoration: underline; }
.pwm-link:disabled { color: var(--ds-text-muted); cursor: not-allowed; }
.pwm-done { display: flex; flex-direction: column; gap: 10px; margin: 0; padding: 0; list-style: none; }
.pwm-done li { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); color: var(--ds-text-secondary); font-size: var(--ds-font-base); }
.pwm-done li svg { flex: none; color: var(--azul-principal); }
.pwm-done li strong { color: var(--ds-text); }

.content-wrapper {
  width: 100%;
  max-width: 100%;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.loading-state {
  display: flex;
  justify-content: center;
  align-items: center;
  height: 50vh;
  width: 100%;
}

.spinner {
  width: 40px;
  height: 40px;
  border: 3px solid var(--ds-slate-200);
  border-top-color: var(--ds-blue-500);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

/* Header Styles */
.profile-header {
  background: white;
  border-radius: 12px;
  padding: 1rem;
  border: 1px solid var(--ds-slate-200);
}

.header-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.profile-identity {
  min-width: 0;
  display: flex;
  align-items: flex-start;
  gap: 1.25rem;
}

.avatar-container {
  position: relative;
  flex-shrink: 0;
  width: 150px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.avatar {
  width: 92px;
  height: 92px;
  background: var(--ds-indigo-50);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2rem;
  font-weight: 700;
  color: var(--azul-principal);
  border: 1px solid var(--ds-slate-200);
  overflow: hidden;
  position: relative;
}

.avatar.has-photo {
  background: transparent;
}

.avatar-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* Avatar overlay styles */
.avatar-loading-overlay,
.avatar-loading-overlay {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
}

.avatar-loading-overlay {
  background-color: rgba(0, 0, 0, 0.6);
  color: white;
}

.avatar-upload-btn {
  width: 100%;
  min-height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  padding: 0.35rem 0.55rem;
  border: 1px solid var(--ds-slate-200);
  border-radius: 8px;
  background: var(--branco);
  color: var(--ds-slate-700);
  font-size: 0.72rem;
  font-weight: 600;
  line-height: 1.1;
  text-align: center;
  cursor: pointer;
  transition: all 0.2s ease;
}

.avatar-upload-btn:hover {
  border-color: var(--azul-principal);
  color: var(--azul-principal);
  background: var(--ds-slate-50);
}

.avatar-upload-btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.user-info {
  min-width: 0;
  flex: 1;
}

.financial-alert-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.financial-alert-title {
  margin: 0 0 0.25rem;
  color: var(--ds-slate-900);
  font-weight: 600;
}

.financial-alert-description {
  margin: 0;
  color: var(--ds-slate-500);
  font-size: 0.875rem;
}

.user-name {
  font-size: 1.15rem;
  font-weight: 600;
  color: var(--ds-slate-900);
  margin: 0;
}

.user-email {
  color: var(--ds-slate-500);
  font-size: 0.9rem;
  margin: 0.2rem 0 0;
}

.user-location {
  color: var(--ds-slate-400);
  font-size: 0.82rem;
  margin: 0.2rem 0 0.55rem;
}

.user-name,
.user-email,
.user-location {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.badge {
  display: inline-flex;
  padding: 0.2rem 0.65rem;
  border-radius: 9999px;
  font-size: 0.72rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.role-badge {
  background: var(--ds-slate-100);
  color: var(--ds-slate-600);
  border: 1px solid var(--ds-slate-200);
}

.animate-spin {
  animation: spin 1s linear infinite;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* Tabs Navigation */
.tabs-container {
  display: flex;
  justify-content: flex-start;
}


/* Content Area */
.personal-layout {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  animation: slideIn 0.3s ease-out;
}

.simple-section {
  padding: 1.35rem 1.5rem;
}

.simple-header {
  margin-bottom: 1.25rem;
  padding-bottom: 1rem;
}

.simple-info-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.2rem 1.8rem;
}

.simple-info-item {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.simple-label {
  font-size: 0.76rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--ds-slate-400);
  font-weight: 600;
}

.simple-value {
  color: var(--ds-slate-900);
  font-size: 0.95rem;
  line-height: 1.4;
  word-break: break-word;
}

.security-layout {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  padding: 0.24rem 0.75rem;
  font-size: 0.72rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.status-pill.disabled {
  background: var(--ds-slate-100);
  color: var(--ds-slate-500);
  border: 1px solid var(--ds-slate-200);
}

.security-message p {
  margin: 0;
  font-size: 0.9rem;
  color: var(--ds-slate-600);
  line-height: 1.45;
}

.security-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.1rem 1.25rem;
}

.security-actions {
  margin-top: 0.25rem;
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
}

.devices-tab-wrapper,
.subscription-tab-wrapper {
  animation: slideIn 0.3s ease-out;
}

.content-card {
  background: white;
  border-radius: 12px;
  padding: 1.5rem;
  border: 1px solid var(--ds-slate-200);
  animation: slideIn 0.3s ease-out;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 1.5rem;
  border-bottom: 1px solid var(--ds-slate-100);
  padding-bottom: 1rem;
}

.header-text h2 {
  font-size: 1.05rem;
  font-weight: 600;
  color: var(--ds-slate-900);
  margin: 0 0 0.25rem 0;
}

.header-text p {
  color: var(--ds-slate-500);
  font-size: 0.84rem;
  margin: 0;
}

.header-actions {
  display: flex;
  gap: 0.75rem;
  align-items: center;
}

/* Action Buttons */
.action-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.46rem 0.9rem;
  border-radius: 8px;
  border: 1px solid var(--ds-slate-300);
  background: white;
  font-weight: 500;
  font-size: 0.82rem;
  cursor: pointer;
  transition: all 0.2s;
  color: var(--ds-slate-700);
}

.action-btn:hover {
  background: var(--ds-slate-50);
  border-color: var(--ds-slate-300);
}

.save-btn {
  background: var(--ds-green-600);
  border-color: var(--ds-green-600);
  color: white;
}

.save-btn:hover {
  background: var(--ds-green-700);
  border-color: var(--ds-green-700);
  color: white;
}

.save-btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.cancel-btn {
  color: var(--ds-red-500);
  border-color: var(--ds-red-100);
}

.cancel-btn:hover {
  background: var(--ds-red-50);
  border-color: var(--ds-red-200);
}

.edit-actions {
  display: flex;
  gap: 0.5rem;
}

/* Fields Grid */
.fields-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 1.5rem;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.field-group label {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  color: var(--ds-slate-500);
  letter-spacing: 0.05em;
}

.read-only-field {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  background: var(--ds-slate-50);
  border: 1px solid var(--ds-slate-200);
  border-radius: 8px;
  color: var(--ds-slate-900);
  font-size: 0.95rem;
}

.read-only-field.disabled {
  background: var(--ds-slate-100);
  color: var(--ds-slate-500);
}

.field-icon {
  color: var(--ds-slate-400);
}

/* Clinic Branding Styles */
.branding-section {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  margin-bottom: 2rem;
  padding: 1rem;
  background: var(--ds-slate-50);
  border-radius: 12px;
  border: 1px dashed var(--ds-slate-300);
}

.clinic-logo-wrapper img {
  width: 64px;
  height: 64px;
  border-radius: 12px;
  object-fit: cover;
  box-shadow: 0 2px 4px rgba(0,0,0,0.05);
}

.logo-placeholder {
  width: 64px;
  height: 64px;
  border-radius: 12px;
  background: white;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ds-slate-400);
  border: 1px solid var(--ds-slate-200);
}

.branding-info h3 {
  font-size: 1rem;
  font-weight: 600;
  color: var(--ds-slate-900);
  margin: 0 0 0.25rem 0;
}

.branding-info p {
  font-size: 0.875rem;
  color: var(--ds-slate-500);
  margin: 0;
}

.plan-badge {
  padding: 0.35rem 1rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
}

.plan-badge.basic { background: var(--ds-sky-100); color: var(--ds-sky-700); }
.plan-badge.premium { background: var(--ds-amber-100); color: var(--ds-amber-700); }
.plan-badge.enterprise { background: var(--ds-purple-100); color: var(--ds-purple-700); }

@keyframes spin {
  to { transform: rotate(360deg); }
}

@keyframes slideIn {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}@media (max-width: 640px) {

  .header-content {
    align-items: flex-start;
  }

  .profile-identity {
    width: 100%;
    gap: 1rem;
  }

  .avatar-container {
    width: 128px;
  }

  .avatar {
    width: 82px;
    height: 82px;
    font-size: 1.75rem;
  }

  .avatar-upload-btn {
    flex-wrap: wrap;
    min-height: 32px;
    padding: 0.35rem 0.45rem;
    font-size: 0.68rem;
  }

  .simple-info-grid {
    grid-template-columns: 1fr;
  }

  .security-form-grid {
    grid-template-columns: 1fr;
  }

  .fields-grid {
    grid-template-columns: 1fr;
  }

  .card-header {
    flex-direction: column;
    gap: 1rem;
  }

  .action-btn {
    width: 100%;
    justify-content: center;
  }

  .branding-section {
    flex-direction: column;
    text-align: center;
  }
}
.sec-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.3rem 0.7rem;
  border: 1px solid var(--ds-slate-200);
  border-radius: 999px;
  background: var(--ds-slate-100);
  color: var(--ds-slate-600);
  font-size: 0.78rem;
  font-weight: 700;
  white-space: nowrap;
}
.sec-option {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  padding: 0.85rem 1rem;
  border: 1px solid var(--ds-slate-100);
  border-radius: 12px;
  background: var(--ds-slate-50);
}
.sec-option-icon {
  flex: none;
  color: var(--ds-slate-500);
}
.sec-option-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.sec-option-text strong {
  color: var(--ds-slate-700);
  font-size: 0.9rem;
  font-weight: 500;
}
.sec-option-text span {
  color: var(--ds-slate-500);
  font-size: 0.8125rem;
}
/* Repouso do cartão de senha: só o destino do código, sem campos expostos. */
.sec-idle-note {
  margin: 0;
  color: var(--ds-slate-500);
  font-size: 0.875rem;
  line-height: 1.5;
}
.sec-idle-note strong {
  color: var(--ds-slate-700);
  font-weight: 600;
  overflow-wrap: anywhere;
}

/* Requisitos da senha */
.sec-rules {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.sec-rules li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--ds-slate-500);
  font-size: 0.8125rem;
  transition: color var(--ds-duration-base) var(--ds-ease);
}
.sec-rules li.is-met { color: var(--ds-emerald-700); }
.sec-rules li.is-bad { color: var(--ds-red-600); }
.sec-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
@keyframes sec-spin {
  to { transform: rotate(360deg); }
}@media (max-width: 767px) {
  .sec-send-btn {
    flex-basis: 100%;
  }
  .sec-pill {
    margin-left: 52px;
  }
}@media (prefers-reduced-motion: reduce) {
  .sec-collapse-enter-active,
  .sec-collapse-leave-active,
  .sec-card .action-btn,
  .sec-rules li {
    transition: none;
  }
}
</style>

<script setup>
/**
 * Cartão "Autenticação em duas etapas" da aba Segurança — no padrão do cartão
 * de chaves de acesso (cabeçalho com tile + badge, corpo progressivo).
 *
 * Ativação em etapas: reforço de identidade → QR do app autenticador → código
 * de confirmação → códigos de recuperação (exibidos uma única vez, com download).
 * Gerenciar: desativar (reforço forte), regerar códigos e dispositivos confiáveis
 * (lista com revogação).
 *
 * Recursos (decidido com o produto, 12/12/2026):
 *  - 2FA adaptativa: o desafio só aparece no login em situações de risco
 *    (dispositivo/IP desconhecido, antifraude) — dispositivo confiável (30 dias)
 *    entra direto.
 *  - Passkey dispensa o TOTP no login e serve de reforço (nível forte).
 *  - Redefinição de senha por e-mail NUNCA desativa a 2FA; quem perdeu o
 *    autenticador e os códigos usa a recuperação por e-mail (janela de 72 h,
 *    cancelável por quem tem acesso).
 * - Estado "recuperação em andamento": banner crítico com o fim da janela e a
 *   ação de cancelar.
 */
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import {
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Smartphone,
  Laptop,
  Download,
  Copy,
  Trash2,
  RefreshCw,
  ShieldAlert,
  X,
  Check,
} from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import SecurityCard from '@/components/profile/SecurityCard.vue'
import SecurityRow from '@/components/profile/SecurityRow.vue'
import SecurityActionBlock from '@/components/profile/SecurityActionBlock.vue'
import StatusPill from '@/components/global/StatusPill.vue'
import FormAlert from '@/components/global/FormAlert.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import {
  getTwoFactorStatus,
  twoFactorSetupStart,
  twoFactorSetupConfirm,
  twoFactorDisable,
  twoFactorRegenerateRecoveryCodes,
  twoFactorRecoveryCancel,
  getTrustedDevices,
  revokeTrustedDevice,
} from '@/api/twofactor'
import { parseTwoFactorApiError, formatTwoFactorSecret } from '@/composables/useTwoFactor'
import AppButton from '@/components/global/AppButton.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import FormInput from '@/components/global/FormInput.vue'
import VerificationCodeInput from '@/components/global/VerificationCodeInput.vue'
import StepUpPanel from '@/components/profile/StepUpPanel.vue'
import SecurityModal from '@/components/global/SecurityModal.vue'

const route = useRoute()
const authStore = useAuthStore()
const isLoading = ref(true)
const feedback = ref(null) // { type: 'success' | 'error' | 'warning', title, text }
const enabled = computed(() => authStore.twoFactor?.enabled === true)
const recoveryPending = computed(() => authStore.twoFactor?.recoveryPending?.active === true)
const recoveryEndsAt = computed(() => authStore.twoFactor?.recoveryPending?.ends_at || authStore.twoFactor?.recoveryPending?.endsAt || null)
const hasPasskeys = computed(() => (authStore.passkeys || []).length > 0)
const hasProvider = computed(() => (authStore.connectedIdentities || []).length > 0)
const hasPassword = computed(() => authStore.hasPassword)

const qrDataUrl = ref('')
const manualSecret = ref('')
const confirmCode = ref('')
const confirmError = ref('')
const recoveryCodes = ref([])
const codesSaved = ref(false)
const busy = ref(false)

// Reforço de identidade (step-up) antes das ações sensíveis.
const pendingAction = ref(null) // 'disable' (inline, dentro do modal Gerenciar)
const showStepUp = ref(false)
const stepUpLevel = ref('base')

// Dispositivos confiáveis.
const trusted = ref([])
const trustedLoading = ref(false)

function setFeedback(type, title, text) {
  feedback.value = { type, title, text }
}

async function refreshAccount() {
  await authStore.fetchUser()
}

async function loadTrusted() {
  if (!enabled.value) {
    trusted.value = []
    return
  }
  trustedLoading.value = true
  try {
    const response = await getTrustedDevices()
    trusted.value = response.data?.data?.devices || []
  } catch {
    trusted.value = []
  } finally {
    trustedLoading.value = false
  }
}

// ---------------------------------------------------------------- reforço
function startAction(action) {
  feedback.value = null
  if (action === 'setup' || action === 'regenerate') {
    // Novos códigos abre dentro do Gerenciar: o "Voltar" da primeira etapa volta para ele.
    const fromManage = modalFlow.value === 'manage'
    openModal(action)
    returnToManage.value = fromManage && action === 'regenerate'
    return
  }
  pendingAction.value = action
  // Desativar é crítico: com 2FA ativa o reforço é `strong` (TOTP/passkey/código de recuperação).
  stepUpLevel.value = 'strong'
  showStepUp.value = true
}

function onStepUpConfirmed() {
  const action = pendingAction.value
  pendingAction.value = null
  if (action === 'disable') runDisable()
}

function onStepUpError(error) {
  // Falha geral do reforço sobe à faixa do modal (nunca toast).
  modalErrorTone.value = 'error'
  modalError.value = error?.message || 'Não foi possível confirmar sua identidade. Tente de novo.'
}

function cancelStepUp() {
  pendingAction.value = null
  showStepUp.value = false
}

// ---------------------------------------------------------------- modal (ativação e novos códigos)
// Ativação: identidade → QR → código → códigos de recuperação → pronto.
// Novos códigos: identidade → códigos. Gerenciar: ações, dispositivos e desativar.
// Tudo no SecurityModal (docs/security-modal.md).
const modalFlow = ref('') // '' | 'setup' | 'regenerate' | 'manage'
const returnToManage = ref(false)
const manageNote = ref('')
const manageView = ref('devices') // 'devices' | 'regenerate' | 'disable' (telas do Gerenciar)
const MANAGE_COPY = {
  devices: ['Gerenciar verificação em duas etapas', 'Veja os dispositivos confiáveis e escolha uma ação nos botões abaixo.'],
  regenerate: ['Gerar novos códigos de recuperação', 'Leia o que acontece antes de gerar.'],
  disable: ['Desativar a verificação em duas etapas', 'Leia os riscos antes de continuar.'],
}
const modalStep = ref(0)
const modalError = ref('')
const modalErrorTone = ref('error')
const stepUpRef = ref(null)
const codesError = ref('')
const copyNote = ref('')
const secretCopied = ref(false)

const MODAL_COPY = {
  setup: [
    ['Confirme sua identidade', 'Primeiro, uma checagem rápida de segurança.'],
    ['Escaneie o QR Code', 'Adicione a conta ao seu app autenticador.'],
    ['Confirme o código', 'Prova de que o app está configurado.'],
    ['Códigos de recuperação', 'Seu plano B se perder o celular.'],
    ['Agora você está mais protegido', 'A verificação em duas etapas está ativa na sua conta.'],
  ],
  regenerate: [
    ['Confirme sua identidade', 'Primeiro, uma checagem rápida de segurança.'],
    ['Novos códigos de recuperação', 'Os códigos anteriores deixaram de valer.'],
  ],
  manage: [
    ['Gerenciar verificação em duas etapas', 'Escolha o que fazer. Antes de cada ação, pedimos o código do aplicativo autenticador.'],
  ],
}
const MODAL_NEXT = { setup: ['Confirmar', 'Continuar', 'Ativar verificação', 'Continuar', 'Concluir'], regenerate: ['Confirmar', 'Concluir'], manage: ['Fechar'] }
const modalOpen = computed(() => modalFlow.value !== '')
const modalCopy = computed(() => (modalFlow.value === 'manage' ? MANAGE_COPY[manageView.value] : MODAL_COPY[modalFlow.value]?.[modalStep.value]) || ['', ''])
const modalSteps = computed(() => (MODAL_COPY[modalFlow.value] || []).length)
const modalNextLabel = computed(() => MODAL_NEXT[modalFlow.value]?.[modalStep.value] || 'Continuar')
const modalDone = computed(() => modalFlow.value === 'setup' && modalStep.value === 4)
const modalBusy = computed(() => busy.value || Boolean(stepUpRef.value?.busy))
const onCodesStep = computed(() => (modalFlow.value === 'setup' && modalStep.value === 3) || (modalFlow.value === 'regenerate' && modalStep.value === 1))
const modalHideBack = computed(() => modalDone.value || onCodesStep.value)
const modalHideNext = computed(() => modalFlow.value === 'manage')
const modalBackLabel = computed(() => {
  if (modalFlow.value === 'manage') return manageView.value === 'devices' ? 'Fechar' : 'Voltar'
  if (modalFlow.value === 'regenerate' && modalStep.value === 0 && returnToManage.value) return 'Voltar'
  return modalStep.value <= (modalFlow.value === 'setup' ? 1 : 0) ? 'Cancelar' : 'Voltar'
})
const modalActionLabel = computed(() => (modalFlow.value === 'regenerate' ? 'gerar novos códigos de recuperação' : 'ativar a verificação em duas etapas'))

function setModalError(parsed) {
  modalError.value = parsed.message
  modalErrorTone.value = parsed.code === 'rate_limited' ? 'warning' : 'error'
}

function openModal(flow) {
  qrDataUrl.value = ''
  manualSecret.value = ''
  confirmCode.value = ''
  confirmError.value = ''
  recoveryCodes.value = []
  codesSaved.value = false
  codesError.value = ''
  copyNote.value = ''
  secretCopied.value = false
  modalError.value = ''
  manageNote.value = ''
  returnToManage.value = false
  cancelStepUp()
  modalStep.value = 0
  modalFlow.value = flow
}

function openManage() {
  feedback.value = null
  manageView.value = 'devices'
  openModal('manage')
}

function goManage(view) {
  modalError.value = ''
  manageNote.value = ''
  cancelStepUp()
  manageView.value = view
}

function closeModal() {
  const wasSetupDone = modalDone.value
  const regenerated = modalFlow.value === 'regenerate' && modalStep.value === 1
  cancelStepUp()
  returnToManage.value = false
  modalFlow.value = ''
  modalStep.value = 0
  recoveryCodes.value = []
  qrDataUrl.value = ''
  manualSecret.value = ''
  if (wasSetupDone) {
    loadTrusted()
    setFeedback('success', 'Verificação em duas etapas ativada.', 'Ela entra em ação quando algo parecer diferente do habitual nos seus acessos.')
  } else if (regenerated) {
    setFeedback('success', '', 'Novos códigos gerados. Os anteriores foram invalidados.')
  }
}

/** X, Esc e clique fora: nunca perdem os códigos de recuperação sem o aceite. */
function onModalClose() {
  if (modalBusy.value) return
  if (onCodesStep.value && !codesSaved.value) {
    codesError.value = 'Guarde seus códigos de recuperação e marque a caixa antes de fechar. Eles não aparecem de novo.'
    return
  }
  closeModal()
}

function onModalBack() {
  modalError.value = ''
  if (modalFlow.value === 'manage') {
    if (manageView.value === 'devices') closeModal()
    else goManage('devices')
  } else if (modalFlow.value === 'regenerate' && modalStep.value === 0 && returnToManage.value) {
    returnToManage.value = false
    modalFlow.value = 'manage'
  } else if (modalStep.value === 2) modalStep.value = 1
  else closeModal()
}

function onModalNext() {
  modalError.value = ''
  const step = modalStep.value
  if (modalFlow.value === 'manage') {
    return
  } else if (step === 0) {
    stepUpRef.value?.submit()
  } else if (modalFlow.value === 'setup' && step === 1) {
    modalStep.value = 2
  } else if (modalFlow.value === 'setup' && step === 2) {
    runConfirm()
  } else if (onCodesStep.value) {
    if (!codesSaved.value) {
      codesError.value = 'Confirme que guardou seus códigos de recuperação antes de continuar.'
      return
    }
    if (modalFlow.value === 'setup') modalStep.value = 4
    else closeModal()
  } else {
    closeModal()
  }
}

function onModalStepUpConfirmed() {
  if (modalFlow.value === 'setup') runSetup()
  else runRegenerate()
}

function onStepUpFailed(parsed) {
  setModalError(parsed)
}

async function runSetup() {
  busy.value = true
  try {
    const response = await twoFactorSetupStart()
    qrDataUrl.value = response.data?.data?.qr_data_url || ''
    manualSecret.value = response.data?.data?.secret || ''
    confirmCode.value = ''
    confirmError.value = ''
    codesSaved.value = false
    modalStep.value = 1
  } catch (error) {
    setModalError(parseTwoFactorApiError(error))
  } finally {
    busy.value = false
  }
}

async function runConfirm() {
  confirmError.value = ''
  if (!/^\d{6}$/.test(confirmCode.value.trim())) {
    confirmError.value = 'Informe o código de 6 dígitos do app autenticador.'
    return
  }
  busy.value = true
  try {
    try {
      const response = await twoFactorSetupConfirm(confirmCode.value.trim())
      recoveryCodes.value = response.data?.data?.recovery_codes || []
      modalStep.value = 3
    } catch (error) {
      const parsed = parseTwoFactorApiError(error)
      // Erro do código fica no campo; falha geral (conexão, limite) vai para a faixa do modal.
      if (parsed.fields?.code || parsed.code === 'code_invalid') confirmError.value = parsed.fields?.code || parsed.message
      else if (parsed.code === 'challenge_invalid_or_expired' || parsed.code === 'two_factor_already_enabled') {
        setModalError(parsed)
        modalStep.value = parsed.code === 'two_factor_already_enabled' ? 0 : 1
      } else setModalError(parsed)
      return
    }
    // A conta já tem 2FA: atualiza o perfil sem derrubar o modal se a leitura falhar.
    try { await refreshAccount() } catch { /* o cartão atualiza ao fechar */ }
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- gerenciar
async function runDisable() {
  showStepUp.value = false
  busy.value = true
  try {
    try {
      await twoFactorDisable()
      await refreshAccount()
      await loadTrusted()
      recoveryCodes.value = []
      closeModal()
      setFeedback('success', 'Verificação desativada.', 'Você pode ativá-la novamente quando quiser.')
    } catch (error) {
      const parsed = parseTwoFactorApiError(error)
      if (parsed.code === 'reauth_required') showStepUp.value = true
      else setModalError(parsed)
    }
  } finally {
    busy.value = false
  }
}

async function runRegenerate() {
  busy.value = true
  try {
    const response = await twoFactorRegenerateRecoveryCodes()
    recoveryCodes.value = response.data?.data?.recovery_codes || []
    codesSaved.value = false
    modalStep.value = 1
  } catch (error) {
    setModalError(parseTwoFactorApiError(error))
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- recuperação (janela)
async function cancelRecovery() {
  busy.value = true
  try {
    try {
      await twoFactorRecoveryCancel()
      await refreshAccount()
      setFeedback('success', 'Recuperação cancelada.', 'A verificação em duas etapas continua ativa na sua conta.')
    } catch (error) {
      setFeedback('error', '', parseTwoFactorApiError(error).message)
    }
  } finally {
    busy.value = false
  }
}

// ---------------------------------------------------------------- dispositivos confiáveis
async function revoke(id) {
  busy.value = true
  try {
    try {
      await revokeTrustedDevice(id)
      await loadTrusted()
      modalError.value = ''
      manageNote.value = 'A confiança deste dispositivo foi removida. Ele pedirá o código no próximo acesso.'
    } catch (error) {
      setModalError(parseTwoFactorApiError(error))
    }
  } finally {
    busy.value = false
  }
}

function downloadCodes() {
  const content = ['Seus códigos de recuperação do Agenda Doutor', 'Cada código pode ser usado uma única vez.', '', ...recoveryCodes.value].join('\n')
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'codigos-de-recuperacao-agenda-doutor.txt'
  link.click()
  URL.revokeObjectURL(url)
}

async function copyCodes() {
  try {
    await navigator.clipboard.writeText(recoveryCodes.value.join('\n'))
    copyNote.value = 'Códigos copiados.'
  } catch {
    copyNote.value = 'Não foi possível copiar daqui. Use “Baixar arquivo”.'
  }
}

async function copySecret() {
  try {
    await navigator.clipboard.writeText(String(manualSecret.value).replace(/\s/g, ''))
    secretCopied.value = true
    setTimeout(() => { secretCopied.value = false }, 2500)
  } catch {
    secretCopied.value = false
  }
}

function formatDate(value) {
  if (!value) return ''
  try {
    return new Date(value).toLocaleDateString('pt-BR')
  } catch {
    return ''
  }
}

onMounted(async () => {
  // /me pode ainda não ter o campo (cache local): consulta o status direto.
  try {
    const response = await getTwoFactorStatus()
    const snapshot = response.data?.data || { enabled: false, recovery_pending: { active: false } }
    if (authStore.user) authStore.user.twoFactor = snapshot
  } catch {
    // recurso fora do ar: o cartão simplesmente segue com o estado do /me
  }
  await loadTrusted()
  isLoading.value = false
})
</script>

<template>
  <SecurityCard
    :icon="Smartphone"
    title="Verificação em duas etapas"
    title-id="sec-2fa-title"
    description="Uma segunda chave de segurança nos acessos incomuns: dispositivo novo, IP diferente ou sinal de risco. No dia a dia, o login segue direto."
    :active="enabled"
  >
    <template #badge>
      <StatusPill v-if="enabled" tone="success">Ativa</StatusPill>
      <StatusPill v-else tone="warning">Recomendado</StatusPill>
    </template>
    <template #actions>
      <AppButton
        :variant="enabled ? 'default' : 'primary'"
        :loading="busy"
        :disabled="recoveryPending"
        @click="enabled ? openManage() : startAction('setup')"
      >
        <template v-if="enabled">Gerenciar</template>
        <template v-else><ShieldCheck :size="16" aria-hidden="true" /> Configurar</template>
      </AppButton>
    </template>

    <FormAlert v-if="feedback" borderless :variant="feedback.type === 'success' ? 'success' : 'error'" :title="feedback.title">{{ feedback.text }}</FormAlert>

    <!-- Recuperação em andamento: aviso crítico, cancelável -->
    <FormAlert v-if="recoveryPending" borderless variant="warning" :icon="AlertTriangle" title="Recuperação em andamento.">
      A verificação em duas etapas será desativada em {{ formatDate(recoveryEndsAt) }}. Se foi você, ignore; se não foi, cancele agora.
      <template #action>
        <AppButton variant="primary" size="sm" :disabled="busy" @click="cancelRecovery">Cancelar recuperação</AppButton>
      </template>
    </FormAlert>

    <p class="tfm-foot">
      <ShieldCheck :size="14" aria-hidden="true" />
      <span>Avisamos por e-mail sempre que a verificação é ativada, desativada ou entra em recuperação.</span>
    </p>

    <SecurityModal
      :open="modalOpen"
      flow="twofactor"
      :title="modalCopy[0]"
      :subtitle="modalCopy[1]"
      :steps="modalSteps"
      :step="modalStep"
      :done="modalDone"
      :busy="modalBusy"
      :error="modalError"
      :error-tone="modalErrorTone"
      :back-label="modalBackLabel"
      :next-label="modalNextLabel"
      :hide-back="modalHideBack"
      :hide-next="modalHideNext"
      @close="onModalClose"
      @back="onModalBack"
      @next="onModalNext"
    >
      <template v-if="modalFlow === 'manage' && manageView === 'devices'" #footer-middle>
        <span class="tfm-foot-actions">
          <AppButton type="button" variant="default" size="lg" @click="goManage('regenerate')"><RefreshCw :size="16" aria-hidden="true" /><span class="tfm-long">Gerar novos códigos</span><span class="tfm-short">Novos códigos</span></AppButton>
          <AppButton type="button" variant="dangerous" size="lg" @click="goManage('disable')"><X :size="16" aria-hidden="true" /><span class="tfm-long">Desativar verificação</span><span class="tfm-short">Desativar</span></AppButton>
        </span>
      </template>

      <template v-if="modalFlow === 'manage'">
        <div class="tfm-manage">
          <!-- Início: dispositivos confiáveis. As ações ficam nos botões do rodapé -->
          <div v-if="manageView === 'devices'" class="tfm-trusted is-block">
            <p class="tfm-subtitle">Dispositivos confiáveis</p>
            <p class="tfm-hint">Não pedem o código em acessos reconhecidos, por 30 dias. Eles não dispensam a confirmação das ações sensíveis.</p>
            <div v-if="trustedLoading" role="status" aria-busy="true"><AppSkeleton height="56px" /></div>
            <AppEmptyState
              v-else-if="!trusted.length"
              :icon="Smartphone"
              title="Nenhum dispositivo confiável"
              text="Ao entrar com o código em um aparelho novo, marque “Confiar neste dispositivo”."
            />
            <template v-else>
              <SecurityRow
                v-for="device in trusted"
                :key="device.id"
                :icon="Laptop"
                :title="device.name"
                :meta="`Desde ${formatDate(device.createdAt)} · até ${formatDate(device.expiresAt)}`"
              >
                <template #actions>
                  <AppButton variant="ghost" size="sm" :disabled="busy" aria-label="Remover confiança do dispositivo" @click="revoke(device.id)">
                    <Trash2 :size="16" aria-hidden="true" /> Remover confiança
                  </AppButton>
                </template>
              </SecurityRow>
            </template>
          </div>

          <SecurityActionBlock
            v-else-if="manageView === 'regenerate'"
            :icon="RefreshCw"
            title="Gerar novos códigos de recuperação"
            description="Os códigos de recuperação entram no lugar do aplicativo se você perder o celular."
            :risks="[
              'Os códigos atuais deixam de funcionar na hora.',
              'Os novos aparecem uma única vez: guarde-os antes de fechar a janela.',
            ]"
          >
            <template #actions>
              <AppButton variant="default" :loading="busy" @click="startAction('regenerate')"><RefreshCw :size="16" aria-hidden="true" /> Gerar novos códigos</AppButton>
            </template>
          </SecurityActionBlock>

          <SecurityActionBlock
            v-else
            danger
            :icon="ShieldAlert"
            title="Desativar a verificação em duas etapas"
            description="A conta volta a entrar só com a senha. Recomendamos manter ativa."
            :risks="[
              'Sua conta passa a depender só da senha: quem a descobrir consegue entrar.',
              'Os códigos de recuperação e os dispositivos confiáveis são apagados.',
              'Ações sensíveis, como trocar o e-mail ou remover chaves de acesso, passam a pedir só a senha.',
              'Para reativar, você precisará configurar o aplicativo de novo.',
            ]"
          >
            <template #actions>
              <AppButton variant="dangerous" :loading="busy" :disabled="showStepUp" @click="startAction('disable')"><X :size="16" aria-hidden="true" /> Desativar verificação</AppButton>
            </template>
            <StepUpPanel
              v-if="showStepUp"
              :level="stepUpLevel"
              :has-password="hasPassword"
              :has-passkeys="hasPasskeys"
              :has-two-factor="enabled"
              provider-id=""
              action-label="desativar a verificação em duas etapas"
              :return-to="route.fullPath || '/perfil'"
              @confirmed="onStepUpConfirmed"
              @cancelled="cancelStepUp"
              @failed="onStepUpError"
            />
          </SecurityActionBlock>

          <p v-if="manageNote && manageView === 'devices'" class="tfm-note" role="status">{{ manageNote }}</p>
        </div>
      </template>

      <template v-else-if="modalStep === 0">
        <p class="tfm-lead"><ShieldCheck :size="16" aria-hidden="true" /> Por segurança, confirme sua identidade para {{ modalActionLabel }}.</p>
        <StepUpPanel
          ref="stepUpRef"
          embedded
          :level="modalFlow === 'regenerate' ? 'strong' : 'base'"
          :has-password="hasPassword"
          :has-passkeys="hasPasskeys"
          :has-two-factor="enabled"
          provider-id=""
          :action-label="modalActionLabel"
          :return-to="route.fullPath || '/perfil'"
          @confirmed="onModalStepUpConfirmed"
          @failed="onStepUpFailed"
        />
      </template>

      <template v-else-if="modalFlow === 'setup' && modalStep === 1">
        <div class="tfm-qr-row">
          <img v-if="qrDataUrl" :src="qrDataUrl" alt="Código QR para configurar o app autenticador" class="tfm-qr" width="160" height="160" />
          <ol class="tfm-steps">
            <li><span>1</span> Abra o app autenticador (Google Authenticator, Authy, 1Password) e adicione uma conta.</li>
            <li><span>2</span> Escaneie o QR. Sem câmera? Digite a chave abaixo.</li>
          </ol>
        </div>
        <div class="tfm-key">
          <code>{{ formatTwoFactorSecret(manualSecret) }}</code>
          <AppButton type="button" variant="outline" size="sm" @click="copySecret">
            <Check v-if="secretCopied" :size="14" aria-hidden="true" /><Copy v-else :size="14" aria-hidden="true" />
            {{ secretCopied ? 'Copiada' : 'Copiar' }}
          </AppButton>
        </div>
      </template>

      <template v-else-if="modalFlow === 'setup' && modalStep === 2">
        <p class="tfm-text">Digite o código de seis dígitos que o app mostra agora. Ele muda a cada 30 segundos.</p>
        <VerificationCodeInput v-model="confirmCode" label="Código de confirmação do app" data-sm-autofocus :error="confirmError" :disabled="busy" @input="confirmError = ''" />
      </template>

      <template v-else-if="onCodesStep">
        <FormAlert variant="warning" title="Guarde estes códigos agora.">Eles não aparecem de novo. Cada um vale uma única vez e substitui o app se você perder o celular.</FormAlert>
        <div class="pk-codes">
          <code v-for="code in recoveryCodes" :key="code">{{ code }}</code>
        </div>
        <div class="pk-codes-actions">
          <button type="button" class="pk-inline-action" @click="copyCodes"><Copy :size="13" aria-hidden="true" /> Copiar todos</button>
          <button type="button" class="pk-inline-action" @click="downloadCodes"><Download :size="13" aria-hidden="true" /> Baixar arquivo</button>
          <span v-if="copyNote" class="tfm-note" role="status">{{ copyNote }}</span>
        </div>
        <FormInput v-model="codesSaved" class="pk-check" type="checkbox" name="recovery-codes-saved" label="Guardei meus códigos em lugar seguro." :error="codesError" @update:model-value="codesError = ''" />
      </template>

      <template v-else-if="modalDone">
        <ul class="tfm-done">
          <li><CheckCircle2 :size="20" aria-hidden="true" /><span>App autenticador <strong>confirmado</strong></span></li>
          <li><CheckCircle2 :size="20" aria-hidden="true" /><span>Códigos de recuperação <strong>guardados</strong></span></li>
          <li><CheckCircle2 :size="20" aria-hidden="true" /><span>Acessos incomuns passam a pedir o código</span></li>
        </ul>
      </template>
    </SecurityModal>
  </SecurityCard>
</template>

<style scoped>
.pk-codes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: var(--ds-space-2);
  padding: var(--ds-space-3);
  border: 1px dashed var(--ds-border);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-subtle);
}
.pk-codes code {
  color: var(--ds-text);
  font-family: var(--ds-font-mono, monospace);
  font-size: var(--ds-font-md);
  font-weight: 600;
  letter-spacing: 1px;
}
.pk-codes-actions {
  display: flex;
  gap: var(--ds-space-3);
}
.pk-inline-action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 0;
  background: transparent;
  color: var(--azul-principal);
  font: inherit;
  font-size: var(--ds-font-sm);
  font-weight: 600;
  cursor: pointer;
  padding: 0;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.pk-inline-action:focus-visible {
  outline: 2px solid var(--ds-border-focus);
  outline-offset: 2px;
  border-radius: 4px;
}
.pk-check {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  color: var(--ds-text-secondary);
  font-size: var(--ds-font-sm);
}
/* ---- conteúdo do SecurityModal ---- */
.tfm-lead { display: flex; align-items: flex-start; gap: var(--ds-space-2); margin: 0; color: var(--ds-text-secondary); font-size: var(--ds-font-base); font-weight: 500; line-height: 1.45; }
.tfm-lead svg { flex: none; margin-top: 2px; color: var(--azul-principal); }
.tfm-text { margin: 0; color: var(--ds-text-muted); font-size: var(--ds-font-base); line-height: 1.5; }
.tfm-qr-row { display: flex; align-items: flex-start; gap: var(--ds-space-5); }
.tfm-qr { flex: none; width: 160px; height: 160px; padding: 10px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-lg); background: var(--ds-surface); }
.tfm-steps { display: flex; flex-direction: column; gap: var(--ds-space-3); margin: 0; padding: 0; list-style: none; color: var(--ds-text-secondary); font-size: var(--ds-font-base); line-height: 1.5; }
.tfm-steps li { display: flex; gap: 10px; }
.tfm-steps span { display: grid; flex: none; place-content: center; width: 22px; height: 22px; border-radius: var(--ds-radius-full); background: var(--ds-surface-brand); color: var(--azul-principal); font-size: var(--ds-font-xs); font-weight: 700; }
.tfm-key { display: flex; align-items: center; gap: var(--ds-space-2); padding: 8px 8px 8px 12px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-control); background: var(--ds-surface-subtle); }
.tfm-key code { flex: 1; min-width: 0; color: var(--ds-text); font-family: var(--ds-font-mono, monospace); font-size: var(--ds-font-base); font-weight: 600; letter-spacing: 1px; overflow-wrap: anywhere; }
.tfm-note { color: var(--ds-text-muted); font-size: var(--ds-font-sm); }
.tfm-done { display: flex; flex-direction: column; gap: 10px; margin: 0; padding: 0; list-style: none; }
.tfm-done li { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); color: var(--ds-text-secondary); font-size: var(--ds-font-base); }
.tfm-done li svg { flex: none; color: var(--azul-principal); }
.tfm-done li strong { color: var(--ds-text); }
@media (max-width: 600px) { .tfm-qr-row { flex-direction: column; align-items: center; }
}
.tfm-subtitle { margin: 0; color: var(--ds-text-muted); font-size: var(--ds-font-sm); font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; }
.tfm-hint { margin: 0; color: var(--ds-text-muted); font-size: var(--ds-font-sm); line-height: 1.5; }
.tfm-foot-actions { display: flex; gap: var(--ds-space-3); margin-left: auto; }
.tfm-short { display: none; }
@media (max-width: 768px) { .tfm-foot-actions { flex: 1 1 100%; order: -1; margin-left: 0; } .tfm-long { display: none; } .tfm-short { display: inline; } }
.tfm-manage { display: flex; flex-direction: column; gap: var(--ds-space-4); }
.tfm-trusted { display: flex; flex-direction: column; gap: var(--ds-space-3); }
.tfm-trusted.is-block { padding: var(--ds-space-5); border-radius: var(--ds-radius-md); background: var(--ds-surface-subtle); }
.tfm-trusted.is-block :deep(.sec-row) { background: var(--ds-surface); }
.tfm-trusted.is-block .tfm-subtitle { color: var(--ds-text); font-size: var(--ds-font-lg); font-weight: 700; letter-spacing: 0; text-transform: none; }
.tfm-trusted.is-block .tfm-hint { color: var(--ds-text-secondary); font-size: var(--ds-font-base); }
@media (max-width: 768px) { .tfm-trusted.is-block { padding: var(--ds-space-4); } }
.tfm-foot { display: flex; align-items: flex-start; gap: var(--ds-space-2); margin: var(--ds-space-2) 0 0; color: var(--ds-text-muted); font-size: var(--ds-font-sm); line-height: 1.5; }
.tfm-foot svg { flex: none; margin-top: 2px; color: var(--azul-principal); }
</style>

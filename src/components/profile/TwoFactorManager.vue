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
  AlertCircle,
  AlertTriangle,
  ShieldCheck,
  Smartphone,
  Cloud,
  Download,
  Copy,
  Trash2,
  RefreshCw,
  X,
} from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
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

// Fluxo de ativação: idle → qr → confirm → codes (concluído volta ao repouso).
const step = ref('idle') // 'idle' | 'qr' | 'confirm' | 'codes'
const qrDataUrl = ref('')
const manualSecret = ref('')
const confirmCode = ref('')
const confirmError = ref('')
const recoveryCodes = ref([])
const codesSaved = ref(false)
const busy = ref(false)

// Reforço de identidade (step-up) antes das ações sensíveis.
const pendingAction = ref(null) // 'setup' | 'disable' | 'regenerate'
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
  pendingAction.value = action
  // O nível vem da conta: com 2FA ativa as ações críticas pedem `strong`
  // (TOTP/passkey/código de recuperação). Sem 2FA, `base` (como hoje).
  stepUpLevel.value = action === 'setup' ? 'base' : 'strong'
  showStepUp.value = true
}

function onStepUpConfirmed() {
  const action = pendingAction.value
  pendingAction.value = null
  if (action === 'setup') runSetup()
  else if (action === 'disable') runDisable()
  else if (action === 'regenerate') runRegenerate()
}

function onStepUpError(error) {
  // Falha geral do reforço sobe ao banner do cartão (nunca toast).
  setFeedback('error', '', error?.message || 'Não foi possível confirmar sua identidade. Tente de novo.')
}

function cancelStepUp() {
  pendingAction.value = null
  showStepUp.value = false
}

// ---------------------------------------------------------------- ativação
async function runSetup() {
  showStepUp.value = false
  busy.value = true
  try {
    try {
      const response = await twoFactorSetupStart()
      qrDataUrl.value = response.data?.data?.qr_data_url || ''
      manualSecret.value = response.data?.data?.secret || ''
      confirmCode.value = ''
      confirmError.value = ''
      codesSaved.value = false
      step.value = 'qr'
    } catch (error) {
      const parsed = parseTwoFactorApiError(error)
      if (parsed.code === 'reauth_required') {
        showStepUp.value = true
        return
      }
      setFeedback('error', '', parsed.message)
    }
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
      step.value = 'codes'
      await refreshAccount()
    } catch (error) {
      const parsed = parseTwoFactorApiError(error)
      confirmError.value = parsed.fields?.code || parsed.message
    }
  } finally {
    busy.value = false
  }
}

async function finishActivation() {
  if (!codesSaved.value) {
    setFeedback('error', '', 'Confirme que guardou seus códigos de recuperação antes de concluir.')
    return
  }
  step.value = 'idle'
  recoveryCodes.value = []
  await loadTrusted()
  setFeedback('success', 'Verificação em duas etapas ativada.', 'Ela entra em ação quando algo parecer diferente do habitual nos seus acessos.')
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
      step.value = 'idle'
      recoveryCodes.value = []
      setFeedback('success', 'Verificação desativada.', 'Você pode ativá-la novamente quando quiser.')
    } catch (error) {
      const parsed = parseTwoFactorApiError(error)
      if (parsed.code === 'reauth_required') showStepUp.value = true
      else setFeedback('error', '', parsed.message)
    }
  } finally {
    busy.value = false
  }
}

async function runRegenerate() {
  showStepUp.value = false
  busy.value = true
  try {
    try {
      const response = await twoFactorRegenerateRecoveryCodes()
      recoveryCodes.value = response.data?.data?.recovery_codes || []
      codesSaved.value = false
      step.value = 'codes'
      setFeedback('success', '', 'Novos códigos gerados. Os anteriores foram invalidados.')
    } catch (error) {
      const parsed = parseTwoFactorApiError(error)
      if (parsed.code === 'reauth_required') showStepUp.value = true
      else setFeedback('error', '', parsed.message)
    }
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
      setFeedback('success', '', 'A confiança deste dispositivo foi removida. Ele pedirá o código no próximo acesso.')
    } catch (error) {
      setFeedback('error', '', parseTwoFactorApiError(error).message)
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
    setFeedback('success', '', 'Códigos copiados para a área de transferência.')
  } catch {
    // clipboard indisponível: o usuário usa o download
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
  <section class="content-card simple-section sec-card pk-card" aria-labelledby="sec-2fa-title">
    <header class="pk-head">
      <span class="pk-tile" aria-hidden="true"><Smartphone :size="20" /></span>
      <div class="pk-head-text">
        <h2 id="sec-2fa-title" class="pk-title">
          Verificação em duas etapas
          <span v-if="enabled" class="pk-badge is-active"><CheckCircle2 :size="11" aria-hidden="true" /> Ativa</span>
          <span v-else class="pk-badge">Desativada</span>
        </h2>
        <p>Uma segunda chave de segurança nos acessos incomuns: dispositivo novo, IP diferente ou sinal de risco. No dia a dia, o login segue direto.</p>
      </div>
      <AppButton
        v-if="step === 'idle'"
        :variant="enabled ? 'outline' : 'primary'"
        size="sm"
        :loading="busy"
        :disabled="recoveryPending"
        @click="enabled ? (step = 'manage') : startAction('setup')"
      >
        <template v-if="enabled">Gerenciar</template>
        <template v-else>Configurar</template>
      </AppButton>
    </header>

    <div class="pk-body">
      <p v-if="feedback" class="pk-banner" :class="`is-${feedback.type}`" :role="feedback.type === 'success' ? 'status' : 'alert'">
        <CheckCircle2 v-if="feedback.type === 'success'" :size="18" aria-hidden="true" />
        <AlertCircle v-else :size="18" aria-hidden="true" />
        <span><strong v-if="feedback.title">{{ feedback.title }}</strong> {{ feedback.text }}</span>
      </p>

      <!-- Recuperação em andamento: aviso crítico, cancelável -->
      <div v-if="recoveryPending" class="pk-banner is-error" role="alert">
        <AlertTriangle :size="18" aria-hidden="true" />
        <span>
          <strong>Recuperação em andamento.</strong> A verificação em duas etapas será desativada em
          {{ formatDate(recoveryEndsAt) }}. Se foi você, ignore; se não foi, cancele agora.
          <button type="button" class="pk-inline-action" :disabled="busy" @click="cancelRecovery">Cancelar recuperação</button>
        </span>
      </div>

      <!-- ATIVAÇÃO: etapa 1 — instalar o app e escanear o QR -->
      <template v-if="step === 'qr'">
        <div class="pk-step">
          <p class="pk-step-title">1. No app autenticador (Google Authenticator, Authy, 1Password...), toque em "+" e leia o código abaixo.</p>
          <img v-if="qrDataUrl" :src="qrDataUrl" alt="Código QR para configurar o app autenticador" class="pk-qr" width="180" height="180" />
          <p class="pk-manual">
            Não pode escanear? Use a chave manual:
            <code class="pk-secret">{{ formatTwoFactorSecret(manualSecret) }}</code>
          </p>
          <div class="pk-actions">
            <AppButton variant="primary" size="sm" @click="step = 'confirm'">Continuar</AppButton>
            <AppButton variant="ghost" size="sm" :disabled="busy" @click="step = 'idle'">Cancelar</AppButton>
          </div>
        </div>
      </template>

      <!-- ATIVAÇÃO: etapa 2 — confirmar o código do app -->
      <template v-else-if="step === 'confirm'">
        <div class="pk-step">
          <p class="pk-step-title">2. Digite o código que o app está mostrando agora.</p>
          <VerificationCodeInput v-model="confirmCode" label="Código do app autenticador" :error="confirmError" :disabled="busy" @input="confirmError = ''" />
          <div class="pk-actions">
            <AppButton variant="primary" size="sm" :loading="busy" @click="runConfirm">Ativar</AppButton>
            <AppButton variant="ghost" size="sm" :disabled="busy" @click="step = 'qr'">Voltar</AppButton>
          </div>
        </div>
      </template>

      <!-- ATIVAÇÃO: etapa 3 — códigos de recuperação (uma única vez) -->
      <template v-else-if="step === 'codes'">
        <div class="pk-step">
          <p class="pk-step-title">
            3. Estes são seus <strong>códigos de recuperação</strong>. Cada um funciona uma única vez,
            quando você não tiver o app em mãos. Eles <strong>não serão mostrados de novo</strong>.
          </p>
          <div class="pk-codes">
            <code v-for="code in recoveryCodes" :key="code">{{ code }}</code>
          </div>
          <div class="pk-codes-actions">
            <button type="button" class="pk-inline-action" @click="copyCodes"><Copy :size="13" aria-hidden="true" /> Copiar todos</button>
            <button type="button" class="pk-inline-action" @click="downloadCodes"><Download :size="13" aria-hidden="true" /> Baixar arquivo</button>
          </div>
          <FormInput v-model="codesSaved" class="pk-check" type="checkbox" name="recovery-codes-saved" label="Guardei meus códigos em lugar seguro." />
          <div class="pk-actions">
            <AppButton variant="primary" size="sm" :disabled="!codesSaved" @click="finishActivation">Concluir</AppButton>
            <AppButton variant="ghost" size="sm" :disabled="busy || recoveryCodes.length === 0" @click="runRegenerate">Gerar novos</AppButton>
          </div>
        </div>
      </template>

      <!-- GERENCIAR (ativa): reforço → desativar / regerar / dispositivos -->
      <template v-else-if="step === 'manage' && enabled">
        <div class="pk-step">
          <p class="pk-step-title">O que você quer gerenciar?</p>
          <ul class="pk-manage-list">
            <li>
              <div class="pk-manage-text">
                <strong>Códigos de recuperação</strong>
                <span>Gerar um novo conjunto invalida os atuais.</span>
              </div>
              <AppButton variant="outline" size="sm" :loading="busy" @click="startAction('regenerate')"><RefreshCw :size="14" aria-hidden="true" /> Regerar</AppButton>
            </li>
            <li>
              <div class="pk-manage-text">
                <strong>Desativar verificação</strong>
                <span>A conta volta a entrar só com o primeiro fator.</span>
              </div>
              <AppButton variant="outline" size="sm" :loading="busy" @click="startAction('disable')"><X :size="14" aria-hidden="true" /> Desativar</AppButton>
            </li>
          </ul>
          <div class="pk-actions">
            <AppButton variant="ghost" size="sm" @click="step = 'idle'">Voltar</AppButton>
          </div>
        </div>
      </template>

      <!-- GERENCIAR: dispositivos confiáveis (ativa) -->
      <template v-else-if="enabled">
        <div class="pk-trusted">
          <p class="pk-trusted-title">Dispositivos confiáveis</p>
          <p class="pk-trusted-hint">Não pedem o código em acessos reconhecidos, por 30 dias. Eles não dispensam a confirmação das ações sensíveis.</p>
          <div v-if="trustedLoading" class="pk-trusted-empty" role="status" aria-busy="true">Carregando...</div>
          <AppEmptyState
            v-else-if="!trusted.length"
            class="pk-trusted-empty"
            :icon="Smartphone"
            title="Nenhum dispositivo confiável"
            text="Ao entrar com o código em um aparelho novo, marque “Confiar neste dispositivo”."
          />
          <ul v-else class="pk-trusted-list">
            <li v-for="device in trusted" :key="device.id" class="pk-trusted-row">
              <Cloud :size="16" class="pk-row-icon" aria-hidden="true" />
              <div class="pk-trusted-info">
                <strong>{{ device.name }}</strong>
                <span>Desde {{ formatDate(device.createdAt) }} · até {{ formatDate(device.expiresAt) }}</span>
              </div>
              <AppButton variant="ghost" size="sm" :disabled="busy" aria-label="Remover confiança do dispositivo" @click="revoke(device.id)">
                <Trash2 :size="14" aria-hidden="true" /><span class="pk-action-label">Remover confiança</span>
              </AppButton>
            </li>
          </ul>
          <button v-if="enabled" type="button" class="pk-inline-action" @click="step = 'manage'">
            Gerenciar códigos e verificação
          </button>
        </div>
      </template>

      <!-- Reforço de identidade (step-up) -->
      <StepUpPanel
        v-if="showStepUp"
        :level="stepUpLevel"
        :has-password="hasPassword"
        :has-passkeys="hasPasskeys"
        :has-two-factor="enabled"
        provider-id=""
        :action-label="pendingAction === 'disable' ? 'desativar a verificação em duas etapas' : pendingAction === 'regenerate' ? 'regenerar os códigos de recuperação' : 'ativar a verificação em duas etapas'"
        :return-to="route.fullPath || '/perfil'"
        @confirmed="onStepUpConfirmed"
        @cancelled="cancelStepUp"
        @error="onStepUpError"
      />

      <p class="pk-footnote">
        <ShieldCheck :size="14" aria-hidden="true" />
        <span>Avisamos por e-mail sempre que a verificação é ativada, desativada ou entra em recuperação.</span>
      </p>
    </div>
  </section>
</template>

<style scoped>
.pk-head {
  display: flex;
  align-items: flex-start;
  gap: 0.9rem;
  padding: 1.35rem 1.5rem;
  border-bottom: 1px solid var(--ds-border-subtle);
  flex-wrap: wrap;
}
.pk-tile {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: var(--ds-indigo-50);
  color: var(--azul-principal);
}
.pk-head-text {
  flex: 1;
  min-width: 180px;
}
.pk-title {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
  color: var(--ds-text);
}
.pk-head-text p {
  margin: 0.2rem 0 0;
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--ds-text-muted);
}
.pk-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: var(--ds-radius-full);
  background: var(--ds-surface-muted);
  color: var(--ds-text-muted);
  font-size: var(--ds-font-xs);
  font-weight: 600;
  line-height: 1.4;
}
.pk-badge.is-active {
  background: var(--ds-success-bg);
  color: var(--ds-success-text);
  box-shadow: inset 0 0 0 1px var(--ds-success-border);
}

.pk-body {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
  padding: 1.35rem 1.5rem 1.5rem;
}

.pk-banner {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  margin: 0;
  padding: 0.75rem 0.9rem;
  border: 1px solid;
  border-radius: 10px;
  font-size: 0.875rem;
  line-height: 1.45;
}
.pk-banner svg { flex: none; margin-top: 1px; }
.pk-banner.is-success { background: var(--ds-success-bg); border-color: var(--ds-success-border); color: var(--ds-success-text); }
.pk-banner.is-error { background: var(--ds-danger-bg); border-color: var(--ds-danger-border); color: var(--ds-danger-text); }
.pk-banner.is-warning { background: var(--ds-warning-bg); border-color: var(--ds-warning-border); color: var(--ds-warning-text); }

.pk-step {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-3);
}
.pk-step-title {
  margin: 0;
  color: var(--ds-text-secondary);
  font-size: var(--ds-font-base);
  line-height: 1.5;
}
.pk-qr {
  align-self: center;
  width: 180px;
  height: 180px;
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface);
  padding: var(--ds-space-2);
}
.pk-manual {
  margin: 0;
  color: var(--ds-text-muted);
  font-size: var(--ds-font-sm);
  line-height: 1.5;
}
.pk-secret {
  display: inline-block;
  margin-top: 4px;
  padding: 6px 10px;
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-sm);
  background: var(--ds-surface-subtle);
  color: var(--ds-text);
  font-family: var(--ds-font-mono, monospace);
  font-size: var(--ds-font-sm);
  letter-spacing: 1px;
  overflow-wrap: anywhere;
}
.pk-actions {
  display: flex;
  gap: var(--ds-space-2);
}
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
.pk-manage-list {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
.pk-manage-list li {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3);
  padding: var(--ds-space-3);
  border: 1px solid var(--ds-border-subtle);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-subtle);
}
.pk-manage-text {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.pk-manage-text strong {
  color: var(--ds-text);
  font-size: var(--ds-font-md);
  font-weight: 600;
}
.pk-manage-text span {
  color: var(--ds-text-muted);
  font-size: var(--ds-font-sm);
}
.pk-trusted {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-2);
}
.pk-trusted-title {
  margin: 0;
  color: var(--ds-text);
  font-size: var(--ds-font-md);
  font-weight: 600;
}
.pk-trusted-hint {
  margin: 0;
  color: var(--ds-text-muted);
  font-size: var(--ds-font-sm);
  line-height: 1.45;
}
.pk-trusted-empty {
  padding: var(--ds-space-4) 0;
}
.pk-trusted-list {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
.pk-trusted-row {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3);
  padding: var(--ds-space-3);
  border: 1px solid var(--ds-border-subtle);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-subtle);
}
.pk-row-icon {
  flex: none;
  color: var(--azul-principal);
}
.pk-trusted-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.pk-trusted-info strong {
  color: var(--ds-text);
  font-size: var(--ds-font-md);
  font-weight: 600;
}
.pk-trusted-info span {
  color: var(--ds-text-muted);
  font-size: var(--ds-font-sm);
}
.pk-action-label { display: none; }
.pk-footnote {
  display: flex;
  align-items: flex-start;
  gap: var(--ds-space-2);
  margin: 0;
  padding-top: var(--ds-space-3);
  border-top: 1px solid var(--ds-border-subtle);
  color: var(--ds-text-muted);
  font-size: var(--ds-font-sm);
  line-height: 1.45;
}
.pk-footnote svg { flex: none; margin-top: 2px; }

@media (max-width: 600px) {
  .pk-head { flex-wrap: wrap; }
  .pk-actions :deep(.app-button) { flex: 1; min-height: 44px; }
  .pk-action-label { display: inline; }
  .pk-trusted-row { flex-wrap: wrap; }
}
</style>

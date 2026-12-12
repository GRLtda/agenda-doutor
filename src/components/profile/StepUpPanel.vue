<script setup>
/**
 * Painel de confirmação de identidade (step-up), compartilhado por todos os
 * cartões de segurança: 2FA, chaves de acesso e experiências conectadas.
 *
 * - Nível `base` (conta sem 2FA): senha, chave de acesso (biometria inline) ou
 *   o provedor conectado — exatamente como antes.
 * - Nível `strong` (conta com 2FA ativa): o app autenticador (TOTP) ou um
 *   código de recuperação passam a ser exigidos; senha e Google não bastam.
 * - As opções aparecem em ordem de conveniência conforme o que a conta tem.
 * - Erros inline, em português, sem termos técnicos. O grant dura 10 minutos:
 *   uma confirmação cobre toda a sessão de configuração.
 */
import { ref } from 'vue'
import { Fingerprint, ShieldCheck, Smartphone, KeyRound } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import FormInput from '@/components/global/FormInput.vue'
import { reauthWithPassword } from '@/api/oauth'
import { parseOAuthApiError } from '@/composables/useOAuth'
import { passkeyReauth } from '@/composables/usePasskeys'
import { confirmWithTotp, confirmWithRecoveryCode, parseTwoFactorApiError } from '@/composables/useTwoFactor'

const props = defineProps({
  // 'base' | 'strong' — `strong` exige 2FA/código de recuperação (conta com 2FA ativa).
  level: { type: String, default: 'base' },
  hasPassword: { type: Boolean, default: false },
  hasPasskeys: { type: Boolean, default: false },
  hasTwoFactor: { type: Boolean, default: false },
  providerId: { type: String, default: '' }, // provedor conectado (ex.: 'google')
  providerName: { type: String, default: '' },
  // Rótulo do que está sendo autorizado (ex.: 'desativar a verificação em duas etapas').
  actionLabel: { type: String, required: true },
  returnTo: { type: String, default: '' },
})

const emit = defineEmits(['confirmed', 'cancelled', 'confirm-provider'])

const password = ref('')
const passwordError = ref('')
const totpCode = ref('')
const totpError = ref('')
const recoveryCode = ref('')
const recoveryError = ref('')
const busy = ref(false)
const showRecoveryInput = ref(false)

const strong = () => props.level === 'strong' && props.hasTwoFactor
const canPasskey = () => props.hasPasskeys
const canTotp = () => props.hasTwoFactor
const canPassword = () => !strong() && props.hasPassword
const canProvider = () => !strong() && Boolean(props.providerId)

function reset() {
  password.value = ''
  passwordError.value = ''
  totpCode.value = ''
  totpError.value = ''
  recoveryCode.value = ''
  recoveryError.value = ''
  busy.value = false
  showRecoveryInput.value = false
}

function finish() {
  reset()
  emit('confirmed')
}

function setError(error, target) {
  const parsed = typeof error?.message === 'string' && error.code ? error : parseTwoFactorApiError(error)
  if (parsed.code === 'network' || ['rate_limited', 'security_blocked', 'account_disabled'].includes(parsed.code)) {
    reset()
    emit('cancelled')
    // Falha geral sobe ao cartão: repassa sem tocar (o cartão exibe).
    throw Object.assign(new Error(parsed.message), { code: parsed.code, handled: 'panel' })
  }
  if (target === 'totp') totpError.value = parsed.fields?.code || parsed.message
  else if (target === 'recovery') recoveryError.value = parsed.fields?.code || parsed.message
  else passwordError.value = parsed.fields?.password || parsed.message
}

async function confirmWithPassword() {
  passwordError.value = ''
  if (!password.value) {
    passwordError.value = 'Informe sua senha.'
    return
  }
  busy.value = true
  try {
    await reauthWithPassword(password.value)
    finish()
  } catch (error) {
    const parsed = parseOAuthApiError(error)
    if (parsed.code === 'reauth_invalid_password') passwordError.value = parsed.fields?.password || parsed.message
    else setError(parsed, 'password')
  } finally {
    busy.value = false
  }
}

async function confirmWithPasskey() {
  if (busy.value) return
  busy.value = true
  try {
    const result = await passkeyReauth()
    if (!result.ok) {
      // Cancelamento no dispositivo não é falha: o usuário decide o próximo passo.
      if (result.error?.code !== 'user_cancelled') setError(result.error, 'password')
      return
    }
    finish()
  } finally {
    busy.value = false
  }
}

async function confirmWithTotpCode() {
  totpError.value = ''
  if (!/^\d{6}$/.test(totpCode.value.trim())) {
    totpError.value = 'Informe o código de 6 dígitos do app autenticador.'
    return
  }
  busy.value = true
  try {
    const result = await confirmWithTotp(totpCode.value.trim())
    if (!result.ok) setError(result.error, 'totp')
    else finish()
  } finally {
    busy.value = false
  }
}

async function confirmWithRecovery() {
  recoveryError.value = ''
  const raw = recoveryCode.value.trim()
  if (raw.replace(/[^A-Za-z0-9]/g, '').length !== 10) {
    recoveryError.value = 'Informe um código de recuperação no formato A1B2C-D3E4F.'
    return
  }
  busy.value = true
  try {
    const result = await confirmWithRecoveryCode(raw)
    if (!result.ok) setError(result.error, 'recovery')
    else finish()
  } finally {
    busy.value = false
  }
}

async function confirmWithProvider() {
  // O redirecionamento (e a ação pendente no sessionStorage) é do chamador:
  // cada cartão sabe o que retomar quando o usuário volta do Google.
  if (!props.providerId) return
  reset()
  emit('confirm-provider')
}
</script>

<template>
  <div class="step-up" role="group" aria-label="Confirmação de identidade">
    <p class="step-up-title">
      <ShieldCheck :size="16" aria-hidden="true" />
      <span>Por segurança, confirme sua identidade para {{ actionLabel }}.</span>
    </p>

    <form v-if="canTotp()" class="step-up-method" novalidate @submit.prevent="confirmWithTotpCode">
      <FormInput
        v-model="totpCode"
        label="Código do app autenticador"
        inputmode="numeric"
        autocomplete="one-time-code"
        :error="totpError"
        @input="totpError = ''"
      >
        <template v-if="canPasskey()" #label-action>
          <button type="button" class="step-up-alt" :disabled="busy" @click="confirmWithPasskey">
            <Fingerprint :size="13" aria-hidden="true" /> Usar a chave de acesso
          </button>
        </template>
      </FormInput>
      <div class="step-up-actions">
        <AppButton type="submit" variant="primary" size="sm" :loading="busy">
          <Smartphone :size="15" aria-hidden="true" /> Confirmar código
        </AppButton>
        <AppButton type="button" variant="ghost" size="sm" :disabled="busy" @click="reset(); emit('cancelled')">Cancelar</AppButton>
      </div>
      <button v-if="showRecoveryInput || !canPasskey()" type="button" class="step-up-recovery-link" @click="showRecoveryInput = true">
        <KeyRound :size="13" aria-hidden="true" /> Usar um código de recuperação
      </button>
    </form>

    <form v-else-if="canPassword()" class="step-up-method" novalidate @submit.prevent="confirmWithPassword">
      <FormInput
        v-model="password"
        type="password"
        label="Senha atual"
        autocomplete="current-password"
        :error="passwordError"
        @input="passwordError = ''"
      >
        <template v-if="canPasskey()" #label-action>
          <button type="button" class="step-up-alt" :disabled="busy" @click="confirmWithPasskey">
            <Fingerprint :size="13" aria-hidden="true" /> Usar a chave de acesso
          </button>
        </template>
      </FormInput>
      <div class="step-up-actions">
        <AppButton type="submit" variant="primary" size="sm" :loading="busy">Confirmar</AppButton>
        <AppButton type="button" variant="ghost" size="sm" :disabled="busy" @click="reset(); emit('cancelled')">Cancelar</AppButton>
      </div>
    </form>

    <div v-else class="step-up-method">
      <AppButton v-if="canPasskey()" variant="primary" size="sm" :loading="busy" @click="confirmWithPasskey">
        <Fingerprint :size="15" aria-hidden="true" /> Confirmar com a chave de acesso
      </AppButton>
      <AppButton v-if="canProvider()" variant="outline" size="sm" :disabled="busy" @click="confirmWithProvider">
        <ShieldCheck :size="15" aria-hidden="true" /> Confirmar pelo {{ providerName || 'Google' }}
      </AppButton>
      <AppButton variant="ghost" size="sm" :disabled="busy" @click="reset(); emit('cancelled')">Cancelar</AppButton>
    </div>

    <form v-if="canTotp() && showRecoveryInput" class="step-up-method" novalidate @submit.prevent="confirmWithRecovery">
      <FormInput
        v-model="recoveryCode"
        label="Código de recuperação"
        placeholder="A1B2C-D3E4F"
        :error="recoveryError"
        @input="recoveryError = ''"
      />
      <div class="step-up-actions">
        <AppButton type="submit" variant="primary" size="sm" :loading="busy">Confirmar</AppButton>
        <AppButton type="button" variant="ghost" size="sm" :disabled="busy" @click="showRecoveryInput = false">Voltar</AppButton>
      </div>
    </form>
  </div>
</template>

<style scoped>
.step-up {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--ds-space-3);
  padding: var(--ds-space-4);
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-subtle);
}
.step-up-title {
  display: flex;
  align-items: flex-start;
  gap: var(--ds-space-2);
  margin: 0;
  color: var(--ds-text-secondary);
  font-size: var(--ds-font-base);
  line-height: 1.45;
}
.step-up-title svg {
  flex: none;
  margin-top: 2px;
  color: var(--ds-border-focus);
}
.step-up-method {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--ds-space-2);
  width: 100%;
}
.step-up-actions {
  display: flex;
  gap: var(--ds-space-2);
}
.step-up-alt {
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
}
.step-up-alt:hover:not(:disabled) {
  color: var(--ds-blue-700, var(--azul-escuro));
}
.step-up-alt:focus-visible {
  outline: 2px solid var(--ds-border-focus);
  outline-offset: 2px;
  border-radius: 4px;
}
.step-up-recovery-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 0;
  background: transparent;
  color: var(--ds-text-muted);
  font: inherit;
  font-size: var(--ds-font-sm);
  cursor: pointer;
  padding: 0;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.step-up-recovery-link:hover {
  color: var(--ds-text-secondary);
}

@media (max-width: 600px) {
  .step-up-actions :deep(.app-button) {
    flex: 1;
    min-height: 44px;
  }
}
</style>

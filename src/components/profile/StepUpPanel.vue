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
import { ref, watch } from 'vue'
import { Fingerprint, ShieldCheck, Smartphone, KeyRound } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'
import FormInput from '@/components/global/FormInput.vue'
import VerificationCodeInput from '@/components/global/VerificationCodeInput.vue'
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
  // Dentro do SecurityModal: sem caixa, sem título e sem os botões próprios
  // (o rodapé do modal chama `submit()`); as opções alternativas continuam aqui.
  embedded: { type: Boolean, default: false },
})

const emit = defineEmits(['confirmed', 'cancelled', 'confirm-provider', 'busy', 'failed'])

const password = ref('')
const passwordError = ref('')
const totpCode = ref('')
const totpError = ref('')
const recoveryCode = ref('')
const recoveryError = ref('')
const busy = ref(false)
const showRecoveryInput = ref(false)

watch(busy, value => emit('busy', value))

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
    emit('failed', parsed)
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

/** Falha geral já foi repassada pelo evento `failed`: não deixa a exceção solta no manipulador do formulário. */
async function guard(action) {
  try {
    await action()
  } catch (error) {
    if (error?.handled !== 'panel') throw error
  }
}

/** Ação principal do modo embutido: o rodapé do SecurityModal chama isto. */
async function submit() {
  if (busy.value) return
  // Falha geral já repassada pelo evento `failed`; o modal mostra a faixa.
  await guard(async () => {
    if (canTotp()) await (showRecoveryInput.value ? confirmWithRecovery() : confirmWithTotpCode())
    else if (canPassword()) await confirmWithPassword()
    else if (canPasskey()) await confirmWithPasskey()
    else await confirmWithProvider()
  })
}

async function confirmWithProvider() {
  // O redirecionamento (e a ação pendente no sessionStorage) é do chamador:
  // cada cartão sabe o que retomar quando o usuário volta do Google.
  if (!props.providerId) return
  reset()
  emit('confirm-provider')
}

defineExpose({ submit, busy })
</script>

<template>
  <div class="step-up" :class="{ 'is-embedded': embedded }" role="group" aria-label="Confirmação de identidade">
    <header v-if="!embedded" class="su-head">
      <span class="su-tile" aria-hidden="true"><ShieldCheck :size="20" /></span>
      <div class="su-head-text">
        <h3 class="su-title">Confirme que é você</h3>
        <p class="su-text">Por segurança, confirme sua identidade para {{ actionLabel }}.</p>
      </div>
    </header>

    <form v-if="canTotp()" class="step-up-method" novalidate @submit.prevent="guard(confirmWithTotpCode)">
      <VerificationCodeInput
        v-model="totpCode"
        class="su-code"
        label="Código do app autenticador"
        :disabled="busy"
        :error="totpError"
        @input="totpError = ''"
      />
      <div v-if="!embedded" class="step-up-actions">
        <AppButton type="button" variant="ghost" :disabled="busy" @click="reset(); emit('cancelled')">Cancelar</AppButton>
        <AppButton type="submit" variant="primary" :loading="busy">
          <Smartphone :size="15" aria-hidden="true" /> Confirmar código
        </AppButton>
      </div>
      <div v-if="!showRecoveryInput" class="su-alt">
        <span class="su-alt-label">Sem acesso ao app?</span>
        <button type="button" class="step-up-recovery-link" :disabled="busy" @click="showRecoveryInput = true">
          <KeyRound :size="16" aria-hidden="true" /> Código de recuperação
        </button>
        <button v-if="canPasskey()" type="button" class="step-up-alt" :disabled="busy" @click="guard(confirmWithPasskey)">
          <Fingerprint :size="16" aria-hidden="true" /> Chave de acesso
        </button>
      </div>
    </form>

    <form v-else-if="canPassword()" class="step-up-method" novalidate @submit.prevent="guard(confirmWithPassword)">
      <FormInput
        v-model="password"
        type="password"
        label="Senha atual"
        autocomplete="current-password"
        :error="passwordError"
        @input="passwordError = ''"
      >
        <template v-if="canPasskey()" #label-action>
          <button type="button" class="step-up-alt is-link" :disabled="busy" @click="guard(confirmWithPasskey)">
            <Fingerprint :size="13" aria-hidden="true" /> Usar a chave de acesso
          </button>
        </template>
      </FormInput>
      <div v-if="!embedded" class="step-up-actions">
        <AppButton type="button" variant="ghost" :disabled="busy" @click="reset(); emit('cancelled')">Cancelar</AppButton>
        <AppButton type="submit" variant="primary" :loading="busy">Confirmar</AppButton>
      </div>
    </form>

    <div v-else class="step-up-method">
      <AppButton v-if="canPasskey()" variant="primary" :loading="busy" @click="guard(confirmWithPasskey)">
        <Fingerprint :size="15" aria-hidden="true" /> Confirmar com a chave de acesso
      </AppButton>
      <AppButton v-if="canProvider()" variant="outline" :disabled="busy" @click="confirmWithProvider">
        <ShieldCheck :size="15" aria-hidden="true" /> Confirmar pelo {{ providerName || 'Google' }}
      </AppButton>
      <AppButton v-if="!embedded" variant="ghost" :disabled="busy" @click="reset(); emit('cancelled')">Cancelar</AppButton>
    </div>

    <form v-if="canTotp() && showRecoveryInput" class="step-up-method" novalidate @submit.prevent="guard(confirmWithRecovery)">
      <FormInput
        v-model="recoveryCode"
        label="Código de recuperação"
        placeholder="A1B2C-D3E4F"
        :error="recoveryError"
        @input="recoveryError = ''"
      />
      <div v-if="!embedded" class="step-up-actions">
        <AppButton type="button" variant="ghost" :disabled="busy" @click="showRecoveryInput = false">Voltar</AppButton>
        <AppButton type="submit" variant="primary" :loading="busy">Confirmar</AppButton>
      </div>
      <div v-else class="su-alt">
        <button type="button" class="step-up-alt" :disabled="busy" @click="showRecoveryInput = false">
          <Smartphone :size="16" aria-hidden="true" /> Voltar para o app autenticador
        </button>
      </div>
    </form>
  </div>
</template>

<style scoped>
/* Modelo inline: fundo suave (sem contorno), ícone e texto na lateral, código no centro. */
.step-up {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--ds-space-4);
  padding: 18px 20px;
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-subtle);
}
.step-up.is-embedded {
  padding: 0;
  border-radius: 0;
  background: transparent;
}
.su-head {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3);
  min-width: 0;
}
.su-tile {
  display: grid;
  flex: none;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-brand);
  color: var(--azul-principal);
}
.su-head-text { min-width: 0; text-align: left; }
.su-title {
  margin: 0 0 2px;
  color: var(--ds-text);
  font-size: var(--ds-font-md);
  font-weight: 700;
  line-height: 1.3;
}
.su-text {
  margin: 0;
  color: var(--ds-text-secondary);
  font-size: var(--ds-font-sm);
  line-height: 1.5;
}
.step-up-method {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--ds-space-3);
  width: 100%;
}
/* Código centralizado: rótulo, caixas e mensagem de erro. */
.su-code { margin-bottom: 0; }
.su-code :deep(.code-label),
.su-code :deep(.code-error) { text-align: center; }
.step-up-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-2);
}
/* Alternativas: um contêiner azul claro sólido com os botões lado a lado. */
.su-alt {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px 10px;
  padding: 10px 12px;
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-brand);
}
.su-alt-label {
  color: var(--ds-text-secondary);
  font-size: var(--ds-font-sm);
  font-weight: 500;
}
.step-up-alt,
.step-up-recovery-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-2);
  min-height: 40px;
  padding: 0 14px;
  border: 0;
  border-radius: var(--ds-radius-control);
  background: var(--ds-blue-100);
  color: var(--azul-escuro);
  font: inherit;
  font-size: var(--ds-font-sm);
  font-weight: 600;
  cursor: pointer;
  transition: background var(--ds-duration-fast);
}
.step-up-alt:hover:not(:disabled),
.step-up-recovery-link:hover:not(:disabled) { background: var(--ds-blue-300); }
.step-up-alt:disabled,
.step-up-recovery-link:disabled { cursor: not-allowed; opacity: 0.6; }
.step-up-alt:focus-visible,
.step-up-recovery-link:focus-visible {
  outline: 2px solid var(--ds-border-focus);
  outline-offset: 2px;
}
/* Dentro do rótulo de uma senha: link pequeno, não botão. */
.step-up-alt.is-link {
  gap: 4px;
  min-height: 0;
  padding: 0;
  background: transparent;
  color: var(--azul-principal);
  font-size: var(--ds-font-sm);
}
.step-up-alt.is-link:hover:not(:disabled) { background: transparent; color: var(--azul-escuro); }

@media (max-width: 600px) {
  .step-up { gap: var(--ds-space-3); padding: 16px; }
  .step-up-actions { flex-direction: column-reverse; align-items: stretch; }
  .step-up-actions :deep(.app-button) { width: 100%; min-height: 44px; }
  .su-alt { flex-direction: column; align-items: stretch; text-align: center; }
  .step-up-alt:not(.is-link),
  .step-up-recovery-link { min-height: 44px; }
}
</style>

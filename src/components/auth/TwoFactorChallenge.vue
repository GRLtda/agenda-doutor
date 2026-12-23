<script setup>
/**
 * Desafio da verificação em duas etapas, igual para quem entra com senha e com Google.
 * Aceita o código do app, um código de recuperação ou a recuperação por e-mail (docs/auth/TWO_FACTOR.md).
 */
import { computed, ref } from 'vue'
import { KeyRound, ShieldOff, Smartphone } from 'lucide-vue-next'
import { twoFactorRecoveryConfirm, twoFactorRecoveryStart, twoFactorVerify } from '@/api/twofactor'
import { parseTwoFactorApiError } from '@/composables/useTwoFactor'
import AuthBanner from '@/components/auth/AuthBanner.vue'
import AuthHeader from '@/components/auth/AuthHeader.vue'
import AppButton from '@/components/global/AppButton.vue'
import FormInput from '@/components/global/FormInput.vue'
import VerificationCodeInput from '@/components/global/VerificationCodeInput.vue'

const props = defineProps({
  challengeToken: { type: String, required: true },
  subtitle: { type: String, default: 'Notamos algo diferente do habitual neste acesso. Digite o código do app autenticador.' },
})
const emit = defineEmits(['success', 'expired', 'unavailable', 'back'])

const mode = ref('app') // 'app' | 'recovery-code' | 'email' | 'pending'
const code = ref('')
const recoveryCode = ref('')
const emailCode = ref('')
const error = ref('')
const notice = ref(null)
const trustDevice = ref(false)
const sent = ref(false)
const busy = ref(false)
const pendingEndsAt = ref(null)
const pendingUntil = computed(() => (pendingEndsAt.value ? `até ${new Date(pendingEndsAt.value).toLocaleDateString('pt-BR')}` : 'por 72 horas'))
const headerSubtitle = computed(() => (mode.value === 'recovery-code' ? 'Digite um dos códigos de recuperação que você guardou ao ativar a verificação.' : props.subtitle))

function switchTo(next) {
  mode.value = next
  error.value = ''
  notice.value = null
}

/** Desafio vencido ou recurso desligado: quem chamou decide para onde ir. */
function leaveOn(parsed) {
  if (parsed.code === 'challenge_invalid_or_expired') emit('expired')
  else if (['two_factor_disabled', 'two_factor_not_enabled'].includes(parsed.code)) emit('unavailable')
  else return false
  return true
}

async function run(action, onError) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  notice.value = null
  try {
    await action()
  } catch (err) {
    const parsed = parseTwoFactorApiError(err)
    if (!leaveOn(parsed)) onError(parsed)
  } finally {
    busy.value = false
  }
}

function submitCode() {
  const isRecovery = mode.value === 'recovery-code'
  const compact = recoveryCode.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (isRecovery && compact.length !== 10) {
    error.value = 'Informe o código de recuperação completo, com 10 letras e números. Exemplo: A1B2C-D3E4F.'
    return
  }
  if (!isRecovery && !/^\d{6}$/.test(code.value.trim())) {
    error.value = 'Informe o código de 6 dígitos do app autenticador.'
    return
  }
  const value = isRecovery ? `${compact.slice(0, 5)}-${compact.slice(5)}` : code.value.trim()
  return run(
    async () => emit('success', (await twoFactorVerify(props.challengeToken, value, trustDevice.value)).data?.data),
    (parsed) => { error.value = parsed.message },
  )
}

function sendEmail() {
  return run(
    async () => {
      await twoFactorRecoveryStart({ challenge_token: props.challengeToken })
      sent.value = true
      emailCode.value = ''
    },
    (parsed) => { notice.value = { tone: 'error', title: 'Não foi possível enviar o e-mail.', text: parsed.message } },
  )
}

function confirmEmail() {
  if (!/^\d{6}$/.test(emailCode.value.trim())) {
    error.value = 'Informe o código de 6 dígitos enviado ao seu e-mail.'
    return
  }
  return run(
    async () => {
      const response = await twoFactorRecoveryConfirm(props.challengeToken, emailCode.value.trim())
      pendingEndsAt.value = response.data?.data?.ends_at || null
      mode.value = 'pending'
    },
    (parsed) => { error.value = parsed.message },
  )
}
</script>

<template>
  <div v-if="mode === 'pending'" class="challenge">
    <AuthHeader accent="Recuperação" after="em andamento" subtitle="A verificação em duas etapas está suspensa a partir de agora. Você já pode entrar sem o código." />
    <AuthBanner tone="warning">
      Ela fica suspensa {{ pendingUntil }} e depois é desativada, a menos que alguém com acesso cancele em Perfil → Segurança. Avisamos pelo e-mail da conta.
    </AuthBanner>
    <AppButton type="button" variant="primary" size="lg" class="challenge-cta" @click="emit('back')">Entrar agora</AppButton>
  </div>

  <div v-else class="challenge">
    <AuthHeader accent="Verificação" after="em duas etapas" :subtitle="headerSubtitle" />
    <AuthBanner v-if="notice" :tone="notice.tone" :title="notice.title">{{ notice.text }}</AuthBanner>

    <form v-if="mode !== 'email'" class="auth-form" novalidate aria-label="Verificação em duas etapas" @submit.prevent="submitCode">
      <VerificationCodeInput
        v-if="mode === 'app'"
        v-model="code"
        label="Código do app autenticador"
        :disabled="busy"
        :error="error"
        @input="error = ''"
      />
      <FormInput
        v-else
        v-model="recoveryCode"
        label="Código de recuperação"
        name="recovery-code"
        placeholder="A1B2C-D3E4F"
        autocomplete="off"
        :icon="KeyRound"
        :input-attrs="{ autocapitalize: 'characters', autocorrect: 'off', spellcheck: 'false', maxlength: 24 }"
        :disabled="busy"
        :error="error"
        @input="error = ''"
      />
      <FormInput v-model="trustDevice" type="checkbox" name="trust-device" label="Confiar neste dispositivo por 30 dias" :disabled="busy" />
      <AppButton type="submit" variant="primary" size="lg" class="challenge-cta" :loading="busy" :disabled="busy">
        <Smartphone :size="18" aria-hidden="true" /> Confirmar e entrar
      </AppButton>
    </form>

    <form v-else class="auth-form" novalidate @submit.prevent="confirmEmail">
      <AuthBanner v-if="!sent" tone="info">
        Vamos enviar um código para o e-mail da conta. Ao confirmar, a verificação em duas etapas fica suspensa por 72 horas e depois é desativada. Quem tem acesso à conta é avisado e pode cancelar.
      </AuthBanner>
      <AuthBanner v-else tone="success">Código enviado. Confira também a pasta de spam.</AuthBanner>
      <VerificationCodeInput v-if="sent" v-model="emailCode" label="Código recebido por e-mail" :disabled="busy" :error="error" @input="error = ''" />
      <AppButton v-if="sent" type="submit" variant="primary" size="lg" class="challenge-cta" :loading="busy" :disabled="busy">Iniciar recuperação</AppButton>
      <AppButton v-else type="button" variant="primary" size="lg" class="challenge-cta" :loading="busy" :disabled="busy" @click="sendEmail">Receber código por e-mail</AppButton>
    </form>

    <footer class="auth-footer">
      <p v-if="mode === 'app'">
        <ShieldOff :size="14" aria-hidden="true" />
        <a href="#" @click.prevent="switchTo('email')">Não consigo gerar um código agora</a>
      </p>
      <p v-if="mode === 'app'"><a href="#" @click.prevent="switchTo('recovery-code')">Usar um código de recuperação</a></p>
      <p v-if="mode === 'email' && sent">Não recebeu? <a href="#" @click.prevent="sendEmail">Reenviar código</a></p>
      <p v-if="mode !== 'app'"><a href="#" @click.prevent="switchTo('app')">Voltar para a verificação</a></p>
      <p><a href="#" @click.prevent="emit('back')">Voltar ao login</a></p>
    </footer>
  </div>
</template>

<style scoped>
.challenge { display: flex; flex-direction: column; gap: 0.75rem; }
.auth-form { display: flex; flex-direction: column; }
.auth-form :deep(.form-group) { margin-bottom: 1.125rem; }
.auth-form :deep(.auth-banner) { margin-bottom: 1.125rem; }
.challenge-cta { width: 100%; }
.auth-footer { display: flex; flex-direction: column; align-items: center; gap: 0.25rem; font-size: 0.875rem; color: var(--ds-text-muted); }
.auth-footer p { display: inline-flex; align-items: center; gap: 0.375rem; margin: 0; }
.auth-footer a { color: var(--azul-principal); font-weight: 600; text-decoration: none; }
.auth-footer a:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; border-radius: 4px; }
@media (max-width: 900px) {
  .auth-footer a { display: inline-flex; align-items: center; min-height: 44px; }
  .challenge-cta { height: 52px; }
}
</style>

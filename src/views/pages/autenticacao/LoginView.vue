<script setup>
/**
 * Entrar. Vive dentro da casca AuthShell (foto e layout fixos). Etapas: login → recuperar senha → redefinir → contato.
 *
 * Cuidados de tela de acesso:
 * - Atributos de preenchimento (username / current-password, name, inputmode, autocapitalize) para gerenciadores de
 *   senha e teclados do celular reconhecerem o formulário; aviso de Caps Lock e olho de mostrar/ocultar a senha.
 * - Mensagem de credenciais genérica (não revela se o e-mail existe), clique duplo bloqueado e contagem regressiva
 *   quando a API limita as tentativas.
 * - Todo erro tem aviso próprio, em português, sem termos técnicos e com uma saída (tentar de novo, redefinir, suporte).
 */
import { ref, computed, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import FormInput from '@/components/global/FormInput.vue'
import VerificationCodeInput from '@/components/global/VerificationCodeInput.vue'
import PasswordInput from '@/components/global/PasswordInput.vue'
import AppButton from '@/components/global/AppButton.vue'
import AuthHeader from '@/components/auth/AuthHeader.vue'
import AuthBanner from '@/components/auth/AuthBanner.vue'
import SocialLoginSection from '@/components/auth/SocialLoginSection.vue'
import PasskeyLoginSection from '@/components/auth/PasskeyLoginSection.vue'
import TwoFactorChallenge from '@/components/auth/TwoFactorChallenge.vue'
import {
  Mail,
  ArrowRight,
  Clock,
  LifeBuoy,
  RefreshCw,
  KeyRound,
  WifiOff,
  ServerCrash,
  Zap,
  BadgeDollarSign,
  HeartHandshake,
} from 'lucide-vue-next'

const router = useRouter()
const authStore = useAuthStore()

// --- ESTADO ---
const step = ref('login')
const isLoading = ref(false)
const notice = ref(null) // { tone, title, text, icon, action } — aviso do topo do formulário
const notificationMessage = ref(null)
const fieldErrors = ref({ email: '', password: '' })
const retryCountdown = ref(0)
let countdownTimer = null

const email = ref('')
const password = ref('')
const recoveryEmail = ref('')
const recoveryErrors = ref({ email: '', token: '', password: '' })
const token = ref('')
const newPassword = ref('')
// Desafio da verificação em duas etapas (senha OK, código do app pendente).
const twoFactorChallenge = ref(null) // { challenge_token, expires_in }
const emailInputRef = ref(null)
const passwordInputRef = ref(null)

const isLoginFormValid = computed(() => email.value.trim() !== '' && password.value.length > 0)
const countdownLabel = computed(() => `${Math.floor(retryCountdown.value / 60)}:${String(retryCountdown.value % 60).padStart(2, '0')}`)
const isBlocked = computed(() => retryCountdown.value > 0)

// Caminho interno para voltar depois do login (?redirect=). Só aceita caminho do próprio app.
const redirectQuery = computed(() => {
  const redirect = router.currentRoute.value.query.redirect
  return typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : ''
})
const oauthReturnTo = redirectQuery
// Quem chega aqui por um link protegido vê por que precisa entrar.
const comingFromProtectedPage = computed(() => Boolean(redirectQuery.value))

const whatsappLink = 'https://wa.me/5511921923978'
function openWhatsapp() {
  window.open(whatsappLink, '_blank', 'noopener,noreferrer')
}

// Atributos que ajudam gerenciadores de senha e o teclado do celular.
const emailAttrs = { inputmode: 'email', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'next' }
const passwordAttrs = { name: 'password', enterkeyhint: 'go', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false' }

function clearFieldError(field) {
  if (fieldErrors.value[field]) fieldErrors.value[field] = ''
  if (notice.value) notice.value = null
}

function startCountdown(seconds) {
  clearInterval(countdownTimer)
  retryCountdown.value = Math.max(1, Math.min(Number(seconds) || 60, 3600))
  countdownTimer = setInterval(() => {
    retryCountdown.value -= 1
    if (retryCountdown.value <= 0) {
      clearInterval(countdownTimer)
      notice.value = null
    }
  }, 1000)
}
onBeforeUnmount(() => clearInterval(countdownTimer))

function goToStep(stepName) {
  step.value = stepName
  notice.value = null
  notificationMessage.value = null
  isLoading.value = false
  recoveryErrors.value = { email: '', token: '', password: '' }
}

function createPassword() {
  recoveryEmail.value = email.value.trim()
  goToStep('forgot')
}

// Traduz a falha do login em aviso: cada situação tem texto próprio e uma saída.
function noticeForLoginFailure(result) {
  switch (result.code) {
    case 'AUTH_INVALID_CREDENTIALS':
      return { tone: 'error', title: 'E-mail ou senha incorretos.', text: 'Confira os dados e tente novamente.' }
    case 'AUTH_RATE_LIMITED':
      startCountdown(result.details?.retry_after)
      return {
        tone: 'warning',
        icon: Clock,
        title: 'Muitas tentativas de acesso.',
        text: 'Por segurança, aguarde um pouco antes de tentar de novo. Você pode redefinir a senha agora.',
        action: 'forgot',
      }
    case 'AUTH_PASSWORD_LOGIN_UNAVAILABLE':
      return {
        tone: 'info',
        title: 'Esta conta ainda não tem senha.',
        text: 'Entre com o Google no botão abaixo ou crie uma senha pelo seu e-mail.',
        action: 'create-password',
      }
    case 'AUTH_SUBSCRIPTION_REQUIRED':
      return {
        tone: 'warning',
        title: 'O acesso da clínica está pausado.',
        text: 'A assinatura precisa de atenção. Peça ao responsável pela clínica para regularizar ou fale com o suporte.',
        action: 'support',
      }
    case 'AUTH_SESSION_REVOKED':
      return { tone: 'info', title: 'Sua sessão terminou por segurança.', text: 'Entre novamente para continuar de onde parou.' }
    default:
      break
  }
  if (!result.status) {
    return {
      tone: 'error',
      icon: WifiOff,
      title: 'Não foi possível entrar.',
      text: 'Não conseguimos falar com o sistema. Confira sua conexão e tente novamente.',
      action: 'retry',
    }
  }
  if (result.status === 429) {
    startCountdown(result.details?.retry_after)
    return { tone: 'warning', icon: Clock, title: 'Muitas tentativas de acesso.', text: 'Aguarde um pouco antes de tentar de novo.', action: 'forgot' }
  }
  if (result.status >= 500) {
    return {
      tone: 'error',
      icon: ServerCrash,
      title: 'Não foi possível entrar agora.',
      text: 'O sistema não concluiu o acesso. Seus dados continuam aqui; tente novamente em instantes.',
      action: 'retry',
    }
  }
  return { tone: 'error', title: '', text: result.error || 'E-mail ou senha incorretos. Confira os dados e tente novamente.' }
}

async function handleLogin() {
  if (isLoading.value || isBlocked.value) return
  notice.value = null
  fieldErrors.value = { email: '', password: '' }
  isLoading.value = true

  // Sincronização forçada para o preenchimento automático do iOS (que nem sempre dispara "input").
  const emailValue = emailInputRef.value?.inputRef?.value || email.value
  const passwordValue = passwordInputRef.value?.inputRef?.value || password.value
  if (email.value !== emailValue) email.value = emailValue
  if (password.value !== passwordValue) password.value = passwordValue

  const result = await authStore.login({ email: emailValue.trim(), password: passwordValue })
  isLoading.value = false

  // Verificação em duas etapas: senha certa + código do app pendente.
  if (result.two_factor_required) {
    twoFactorChallenge.value = { challenge_token: result.challenge_token, expires_in: result.challenge_expires_in }
    step.value = 'twofactor'
    return
  }

  if (result.success) {
    // Só caminhos internos (redirectQuery já descarta endereços externos e //host).
    if (redirectQuery.value) router.push(redirectQuery.value)
    else router.push({ name: 'resumo-dashboard' })
    return
  }

  // Erros por campo vão no campo; se existirem, não repete o aviso geral.
  const fieldList = result.details?.fields
  if (Array.isArray(fieldList) && fieldList.length > 0) {
    fieldList.forEach((err) => {
      if (Object.prototype.hasOwnProperty.call(fieldErrors.value, err.field)) fieldErrors.value[err.field] = err.message
    })
    return
  }
  notice.value = noticeForLoginFailure(result)
}

async function handlePasskeySuccess() {
  // Mesmos destinos do login por senha: volta ao link protegido ou vai ao painel.
  if (redirectQuery.value) router.push(redirectQuery.value)
  else router.push({ name: 'resumo-dashboard' })
}

// ---------------------------------------------------------------- 2FA: desafio e recuperação
async function finishTwoFactorLogin(tokens) {
  const session = await authStore.loginWithTokens(tokens)
  if (session?.success) return handlePasskeySuccess()
  leaveTwoFactor({ tone: 'error', title: 'Não foi possível concluir o acesso.', text: 'Tente entrar de novo em instantes.' })
}

// goToStep limpa os avisos, então o aviso vem depois.
function leaveTwoFactor(message = null) {
  goToStep('login')
  notice.value = message
}
const onTwoFactorExpired = () =>
  leaveTwoFactor({ tone: 'warning', title: 'Essa verificação expirou.', text: 'Entre novamente com e-mail e senha para continuar.' })
const onTwoFactorUnavailable = () =>
  leaveTwoFactor({ tone: 'info', title: 'A verificação em duas etapas não está ativa.', text: 'Você pode entrar com e-mail e senha.' })

async function handleForgotPassword() {
  if (isLoading.value || isBlocked.value) return
  notice.value = null
  notificationMessage.value = null
  recoveryErrors.value.email = ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoveryEmail.value.trim())) {
    recoveryErrors.value.email = 'Informe o e-mail da sua conta.'
    return
  }
  isLoading.value = true
  const { success, error, status, message } = await authStore.requestPasswordReset(recoveryEmail.value.trim())
  isLoading.value = false
  if (success) {
    goToStep('reset-code')
    notificationMessage.value = message || 'Se houver uma conta com esse e-mail, enviaremos um código. Confira também a pasta de spam.'
  } else {
    if (status === 400) recoveryErrors.value.email = error || 'Confira o e-mail informado.'
    else {
      if (status === 429) startCountdown(60)
      notice.value = { tone: 'error', title: 'Não foi possível solicitar o código.', text: error || 'Tente novamente em alguns instantes.' }
    }
  }
}

// Etapa 2: só avança com o código completo; a nova senha vem em seguida.
function continueToResetPassword() {
  notice.value = null
  recoveryErrors.value.token = /^\d{6}$/.test(token.value.trim()) ? '' : 'Informe o código de 6 dígitos recebido por e-mail.'
  if (recoveryErrors.value.token) return
  step.value = 'reset-password'
}

const isPasswordError = (message) => /^(A|Esta) senha/.test(message || '')

async function handleResetPassword() {
  if (isLoading.value) return
  notice.value = null
  recoveryErrors.value.password = newPassword.value.length >= 8 && newPassword.value.length <= 128 ? '' : 'A senha deve ter de 8 a 128 caracteres.'
  if (recoveryErrors.value.password) return
  isLoading.value = true
  const { success, error, status } = await authStore.performPasswordReset({ email: recoveryEmail.value.trim(), token: token.value.trim(), newPassword: newPassword.value })
  isLoading.value = false
  if (success) {
    email.value = recoveryEmail.value.trim()
    token.value = ''
    newPassword.value = ''
    goToStep('login')
    notificationMessage.value = 'Senha redefinida com sucesso. Faça login para continuar.'
  } else {
    if (status === 400 && isPasswordError(error)) recoveryErrors.value.password = error
    else if (status === 400) {
      // Código errado/expirado volta à etapa dele, com a mensagem no campo; a senha digitada é preservada.
      step.value = 'reset-code'
      recoveryErrors.value.token = error || 'O código está incorreto ou expirou. Peça um novo código.'
    }
    else notice.value = { tone: 'error', title: 'Não foi possível redefinir a senha.', text: error || 'Confira sua conexão e tente novamente.' }
  }
}
</script>

<template>
  <div class="login-view">
    <Transition name="step" mode="out-in">
      <!-- ENTRAR -->
      <div v-if="step === 'login'" key="login" class="step-body">
        <AuthHeader
          before="Bem-vindo"
          accent="de volta"
          subtitle="Entre para acompanhar os atendimentos de hoje e o que precisa da sua atenção."
        />

        <Transition name="notice">
          <AuthBanner v-if="notificationMessage" key="ok" tone="success">{{ notificationMessage }}</AuthBanner>
          <AuthBanner
            v-else-if="notice"
            :key="notice.title + notice.text"
            :tone="notice.tone"
            :title="notice.title"
            :icon="notice.icon"
          >
            {{ notice.text }}
            <template v-if="notice.action" #action>
              <button v-if="notice.action === 'retry'" type="button" class="banner-btn" @click="handleLogin">
                <RefreshCw :size="14" aria-hidden="true" /> Tentar novamente
              </button>
              <button v-else-if="notice.action === 'forgot'" type="button" class="banner-btn" @click="goToStep('forgot')">
                <KeyRound :size="14" aria-hidden="true" /> Esqueci minha senha
              </button>
              <button v-else-if="notice.action === 'create-password'" type="button" class="banner-btn" @click="createPassword">
                <KeyRound :size="14" aria-hidden="true" /> Criar senha
              </button>
              <button v-else-if="notice.action === 'support'" type="button" class="banner-btn" @click="openWhatsapp">
                <LifeBuoy :size="14" aria-hidden="true" /> Falar com o suporte
              </button>
            </template>
          </AuthBanner>
          <AuthBanner v-else-if="comingFromProtectedPage" key="redirect" tone="info">
            Entre para continuar de onde parou.
          </AuthBanner>
        </Transition>

        <form class="auth-form" method="post" action="#" aria-label="Entrar na sua conta" novalidate @submit.prevent="handleLogin">
          <FormInput
            ref="emailInputRef"
            v-model="email"
            label="E-mail"
            type="email"
            name="email"
            placeholder="seuemail@exemplo.com"
            autocomplete="username"
            :icon="Mail"
            :input-attrs="emailAttrs"
            :required="true"
            :hide-required-asterisk="true"
            :error="fieldErrors.email"
            @input="clearFieldError('email')"
          />
          <PasswordInput
            ref="passwordInputRef"
            v-model="password"
            label="Senha"
            placeholder="Sua senha"
            autocomplete="current-password"
            :icon="true"
            :input-attrs="passwordAttrs"
            :required="true"
            :show-validation="false"
            :hide-required-asterisk="true"
            :error="fieldErrors.password"
            @input="clearFieldError('password')"
          >
            <template #label-action>
              <a href="#" class="link-accent" @click.prevent="goToStep('forgot')">Esqueceu a senha?</a>
            </template>
          </PasswordInput>

          <AppButton
            type="submit"
            variant="primary"
            size="lg"
            class="auth-cta"
            :loading="isLoading"
            :disabled="!isLoginFormValid || isBlocked"
          >
            <template v-if="isBlocked"><Clock :size="18" aria-hidden="true" /> Aguarde {{ countdownLabel }}</template>
            <template v-else>Entrar <ArrowRight :size="18" aria-hidden="true" /></template>
          </AppButton>
        </form>

        <SocialLoginSection intent="login" :return-to="oauthReturnTo" :disabled="isLoading" />

        <PasskeyLoginSection :disabled="isLoading" @success="handlePasskeySuccess" />

        <footer class="auth-footer">
          <p>
            Ainda não tem conta?
            <router-link to="/register" class="link-accent">Crie sua conta</router-link>
          </p>
          <p class="help-line">
            <LifeBuoy :size="15" aria-hidden="true" />
            Precisa de ajuda? <a href="#" class="link-help" @click.prevent="openWhatsapp">Falar com o suporte</a>
          </p>
        </footer>
      </div>

      <!-- RECUPERAR SENHA -->
      <div v-else-if="step === 'forgot'" key="forgot" class="step-body">
        <AuthHeader accent="Recuperar" after="senha" subtitle="Informe o e-mail da sua conta para receber um código de recuperação." />
        <Transition name="notice">
          <AuthBanner v-if="notice" :tone="notice.tone" :title="notice.title">{{ notice.text }}</AuthBanner>
        </Transition>
        <form class="auth-form" novalidate @submit.prevent="handleForgotPassword">
          <FormInput
            v-model="recoveryEmail"
            label="E-mail da conta"
            name="recoveryEmail"
            type="email"
            placeholder="seuemail@exemplo.com"
            autocomplete="username"
            :icon="Mail"
            :input-attrs="emailAttrs"
            :required="true"
            :error="recoveryErrors.email"
            @input="recoveryErrors.email = ''"
          />
          <AppButton type="submit" variant="primary" size="lg" class="auth-cta" :loading="isLoading" :disabled="isLoading || isBlocked">{{ isBlocked ? `Aguarde ${countdownLabel}` : 'Enviar código' }}</AppButton>
        </form>
        <footer class="auth-footer">
          <p>Lembrou a senha? <a href="#" class="link-accent" @click.prevent="goToStep('login')">Voltar ao login</a></p>
        </footer>
      </div>

      <!-- REDEFINIR SENHA — ETAPA 1: CÓDIGO -->
      <div v-else-if="step === 'reset-code'" key="reset-code" class="step-body">
        <AuthHeader accent="Redefinir" after="senha" subtitle="Digite o código de 6 dígitos enviado por e-mail. Ele vale por 15 minutos." />
        <Transition name="notice">
          <AuthBanner v-if="notice" :tone="notice.tone" :title="notice.title">{{ notice.text }}</AuthBanner>
          <AuthBanner v-else-if="notificationMessage" tone="success">{{ notificationMessage }}</AuthBanner>
        </Transition>
        <form class="auth-form" novalidate @submit.prevent="continueToResetPassword">
          <VerificationCodeInput
            v-model="token"
            label="Código de Verificação"
            name="token"
            :required="true"
            :disabled="isLoading"
            :error="recoveryErrors.token"
            @input="recoveryErrors.token = ''"
          />
          <AppButton type="submit" variant="primary" size="lg" class="auth-cta" :disabled="isLoading">Continuar <ArrowRight :size="18" aria-hidden="true" /></AppButton>
        </form>
        <footer class="auth-footer">
          <p>Não recebeu o código? <a href="#" class="link-accent" @click.prevent="goToStep('forgot')">Tentar novamente</a></p>
        </footer>
      </div>

      <!-- REDEFINIR SENHA — ETAPA 2: NOVA SENHA -->
      <div v-else-if="step === 'reset-password'" key="reset-password" class="step-body">
        <AuthHeader accent="Nova" after="senha" subtitle="Ao salvar, todas as sessões ativas são encerradas e você entra novamente com a nova senha." />
        <Transition name="notice">
          <AuthBanner v-if="notice" :tone="notice.tone" :title="notice.title">{{ notice.text }}</AuthBanner>
        </Transition>
        <form class="auth-form" novalidate @submit.prevent="handleResetPassword">
          <PasswordInput v-model="newPassword" label="Nova Senha" :required="true" :icon="true" :error="recoveryErrors.password" @input="recoveryErrors.password = ''" />
          <AppButton type="submit" variant="primary" size="lg" class="auth-cta" :loading="isLoading" :disabled="isLoading">Salvar nova senha</AppButton>
        </form>
        <footer class="auth-footer">
          <p>Errou o código? <a href="#" class="link-accent" @click.prevent="step = 'reset-code'">Voltar para o código</a></p>
        </footer>
      </div>

      <!-- VERIFICAÇÃO EM DUAS ETAPAS: desafio do app autenticador -->
      <div v-else-if="step === 'twofactor'" key="twofactor" class="step-body">
        <TwoFactorChallenge
          :challenge-token="twoFactorChallenge.challenge_token"
          @success="finishTwoFactorLogin"
          @expired="onTwoFactorExpired"
          @unavailable="onTwoFactorUnavailable"
          @back="leaveTwoFactor()"
        />
      </div>

      <!-- CONTATO -->
      <div v-else-if="step === 'contact'" key="contact" class="step-body">
        <AuthHeader accent="Fale" after="com um especialista" subtitle="Para melhor atendimento, cadastro via consultoria." />
        <ul class="features-list">
          <li>
            <Zap :size="20" class="feature-icon" />
            <div><strong>Resposta Rápida</strong><p>Inicie seu projeto hoje mesmo, sem longas esperas.</p></div>
          </li>
          <li>
            <BadgeDollarSign :size="20" class="feature-icon" />
            <div><strong>Valor Acessível</strong><p>Planos justos e transparentes para sua clínica decolar.</p></div>
          </li>
          <li>
            <HeartHandshake :size="20" class="feature-icon" />
            <div><strong>Suporte Humanizado</strong><p>Converse diretamente com nossa equipe, sem robôs.</p></div>
          </li>
        </ul>
        <AppButton variant="primary" size="lg" class="auth-cta" @click="openWhatsapp">Entrar em contato</AppButton>
        <footer class="auth-footer">
          <p>Já tem uma conta? <a href="#" class="link-accent" @click.prevent="goToStep('login')">Voltar ao Login</a></p>
        </footer>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.login-view {
  position: relative;
}
.step-body {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.auth-form {
  display: flex;
  flex-direction: column;
}
.auth-form :deep(.form-group),
.auth-form :deep(.password-input-group) {
  margin-bottom: 1.125rem;
}
.auth-cta {
  width: 100%;
  margin-top: 0.25rem;
  gap: 0.5rem;
}
.auth-cta :deep(.button-content) {
  gap: 0.625rem;
}

.link-accent {
  color: var(--azul-principal);
  font-size: 0.84375rem;
  font-weight: 600;
  text-decoration: none;
  transition: color 0.2s ease;
}
.auth-footer .link-accent {
  font-size: inherit;
}
.link-accent:hover {
  color: var(--azul-escuro);
}
.link-accent:focus-visible,
.link-help:focus-visible,
.banner-btn:focus-visible {
  outline: 2px solid var(--azul-principal);
  outline-offset: 2px;
  border-radius: 4px;
}

.auth-footer {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  text-align: center;
  font-size: 0.875rem;
  color: var(--ds-text-muted);
  line-height: 1.5;
}
.auth-footer p {
  margin: 0;
}
.help-line {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
}
.link-help {
  color: var(--ds-slate-700);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.banner-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  min-height: 32px;
  padding: 0 0.625rem;
  border: 1px solid currentColor;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 600;
}
.banner-btn:hover {
  background: rgba(255, 255, 255, 0.55);
}

.features-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.features-list li {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  text-align: left;
}
.feature-icon {
  flex: none;
  margin-top: 0.125rem;
  color: var(--azul-principal);
}
.features-list strong {
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--ds-text);
}
.features-list p {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--ds-text-muted);
}

/* Troca de etapa e aviso */
.step-enter-active,
.step-leave-active {
  transition: opacity 0.2s ease;
}
.step-enter-from,
.step-leave-to {
  opacity: 0;
}
.notice-enter-active,
.notice-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}
.notice-enter-from,
.notice-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

/* Celular: alvos de toque de 44px+ e botão de 52px */
@media (max-width: 900px) {
  .step-body {
    gap: 1.25rem;
  }
  .auth-cta {
    height: 52px;
  }
  .auth-form :deep(.form-input) {
    min-height: 52px;
  }
  .link-accent {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }
  .banner-btn {
    min-height: 44px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .step-enter-active,
  .step-leave-active,
  .notice-enter-active,
  .notice-leave-active {
    transition: none;
  }
}
</style>

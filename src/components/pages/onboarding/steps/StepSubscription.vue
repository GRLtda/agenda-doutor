<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  AlertCircle, ArrowLeft, ArrowRight, Check, ChevronDown, Gift, Loader2, MessageCircle, RefreshCw,
  ServerCrash, ShieldAlert, Timer, Users, WifiOff, Building2, Info, CreditCard,
} from 'lucide-vue-next'
import { createCheckoutSession } from '@/api/subscriptions/subscriptions.service'
import ClinicLogo from '@/components/global/ClinicLogo.vue'
import UserDropdown from '@/components/global/UserDropdown.vue'
import { useAuthStore } from '@/stores/auth'
import { formatCNPJ } from '@/directives/cnpj-mask.js'
import { parseApiError } from '@/utils/apiError'
import { useClinicStore } from '@/stores/clinic'
import '@/assets/css/onboarding.css'

// Escolha do plano no onboarding. A cobrança, o checkout e a Stripe continuam
// exatamente como antes: esta tela só apresenta os planos e traduz os erros.
// Documentação: docs/onboarding-assinatura-e-trial.md e docs/onboarding-visual.md
const authStore = useAuthStore()
const clinicStore = useClinicStore()

const props = defineProps({
  installationFeeCharged: {
    type: Boolean,
    default: false,
  },
  // Como a pessoa voltou do checkout: 'canceled' (fechou a Stripe) ou 'declined' (cartão recusado).
  returnState: {
    type: String,
    default: null,
    validator: (value) => [null, 'canceled', 'declined'].includes(value),
  },
})

const emit = defineEmits(['back', 'dashboard'])

const selectedPlan = ref('basic')
const loadingPlan = ref(null)
const errorMessage = ref(null)
const errorKind = ref('error')
const errorTitle = ref('')
const errorActions = ref([])
const isUserMenuOpen = ref(false)
const hasProfilePhotoError = ref(false)
const hasClinicPhotoError = ref(false)

const plans = [
  {
    id: 'premium',
    doctors: 'Até 3 médicos',
    title: 'Equipe',
    price: 15900,
    displayPrice: 'R$159',
    description: 'Para clínicas em crescimento com mais profissionais e mais capacidade.',
    features: [
      'Até 3 profissionais',
      'Histórico clínico centralizado',
      'Controle de equipe',
      'Melhor custo por médico',
    ],
  },
  {
    id: 'basic',
    doctors: '1 médico',
    title: 'Essencial',
    price: 9990,
    displayPrice: 'R$99,90',
    description: 'Para clínicas enxutas começarem com agenda, pacientes e rotina organizada.',
    features: [
      '1 profissional atendendo',
      'Agenda e cadastro de pacientes',
      'Prontuários e anamnese',
      'Suporte inicial',
    ],
    highlight: true,
  },
  {
    id: 'enterprise',
    doctors: 'Até 5 médicos',
    title: 'Clínica',
    price: 19900,
    displayPrice: 'R$199',
    description: 'Para operações mais completas, com mais profissionais atendendo todos os dias.',
    features: [
      'Até 5 profissionais',
      'Fluxo completo da clínica',
      'Mais capacidade de agenda',
      'Escala para a equipe',
    ],
  },
]

const selectedPlanData = computed(
  () => plans.find((plan) => plan.id === selectedPlan.value) || plans[0],
)
const userName = computed(() => authStore.user?.name || '')
const userInitial = computed(() => userName.value.trim().charAt(0).toUpperCase() || 'U')
const profilePhotoUrl = computed(() => {
  if (hasProfilePhotoError.value) return null
  return authStore.user?.profilePhotoUrl || null
})
const clinic = computed(() => authStore.user?.clinic || null)
const clinicPhotoUrl = computed(() => (hasClinicPhotoError.value ? null : clinic.value?.logoUrl || null))
const clinicLine = computed(() => {
  const digits = String(clinic.value?.cnpj || '').replace(/\D/g, '')
  return digits ? `CNPJ ${formatCNPJ(digits)}` : 'CNPJ não informado'
})
const installationFeeAmount = 10000
const shouldChargeInstallation = computed(() => !props.installationFeeCharged)

// Campanha de autocadastro (ex.: feira): teste na Stripe com cartão obrigatório.
// Nada é cobrado hoje; mensalidade e taxa entram na primeira fatura após o teste.
const campaignOffer = computed(() => authStore.user?.signupCampaignOffer || null)
const firstChargeDate = computed(() => {
  if (!campaignOffer.value) return null
  const date = new Date()
  date.setDate(date.getDate() + campaignOffer.value.trialDays)
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
})
const firstChargeAmount = computed(() => {
  return selectedPlanData.value.price + (shouldChargeInstallation.value ? installationFeeAmount : 0)
})
const totalToday = computed(() => {
  if (campaignOffer.value) return 0
  return firstChargeAmount.value
})

function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value / 100)
}

const noticeIcons = { wifi: WifiOff, server: ServerCrash, clock: Timer, shield: ShieldAlert, info: Info, alert: AlertCircle }
const errorIcon = ref('alert')
const retryAfter = ref(0)
let retryTimer = 0

function handleSupport() {
  const message = encodeURIComponent('Olá! Preciso de ajuda para escolher meu plano.')
  window.open(`https://wa.me/5511921923978?text=${message}`, '_blank', 'noopener,noreferrer')
}

// Traduz a falha do checkout em uma mensagem com o motivo e o próximo passo.
// O `code` e a `action` vêm da API (docs/ASSINATURA_E_TRIAL.md#erros-do-checkout).
function describeError(error) {
  const e = parseApiError(error)
  const retryText = 'Nada foi cobrado.'
  if (e.offline) {
    return { kind: 'warning', icon: 'wifi', title: 'Sem conexão com a internet', message: `Não conseguimos abrir o checkout porque a conexão caiu. ${retryText} Confira a internet e tente de novo.`, actions: ['retry'] }
  }
  if (e.status === 401) {
    return { kind: 'info', icon: 'shield', title: 'Sua sessão terminou por segurança', message: 'Entre novamente para continuar escolhendo o plano. Nada foi cobrado e os dados da clínica continuam salvos.', actions: ['login'] }
  }
  if (e.code === 'TRIAL_ACTIVE') {
    return { kind: 'info', icon: 'info', title: 'Seu teste gratuito ainda está ativo', message: e.message || 'Você pode usar o Agenda Doutor normalmente. Escolha um plano quando o teste estiver perto de acabar.', actions: ['panel'] }
  }
  if (e.status === 429 || e.action === 'wait') {
    return { kind: 'warning', icon: 'clock', title: e.code === 'CHECKOUT_IN_PROGRESS' ? 'Já estamos abrindo o checkout' : 'Muitas tentativas seguidas', message: e.message || 'Aguarde cerca de um minuto e tente de novo.', actions: ['retry'], wait: e.retryAfterSeconds || (e.status === 429 ? 60 : 0) }
  }
  if (e.action === 'support' || e.retryable === false) {
    return { kind: 'error', icon: 'server', title: 'Este plano não pôde ser aberto agora', message: e.message || `O pagamento deste plano não está disponível. ${retryText} Fale com o suporte para concluir a assinatura.`, actions: ['support'] }
  }
  if (e.status >= 500) {
    return { kind: 'error', icon: 'server', title: 'Não foi possível abrir o checkout', message: e.message || `Tivemos um problema do nosso lado. ${retryText} Tente novamente em instantes ou fale com o suporte.`, actions: ['retry', 'support'] }
  }
  return { kind: 'error', icon: 'alert', title: 'Não foi possível iniciar o pagamento', message: e.message || 'Não foi possível iniciar o pagamento. Tente novamente.', actions: ['retry', 'support'] }
}

function startCountdown(seconds) {
  window.clearInterval(retryTimer)
  retryAfter.value = seconds
  if (!seconds) return
  retryTimer = window.setInterval(() => {
    retryAfter.value = Math.max(0, retryAfter.value - 1)
    if (!retryAfter.value) window.clearInterval(retryTimer)
  }, 1000)
}
onBeforeUnmount(() => window.clearInterval(retryTimer))

function showError(info) {
  startCountdown(info.wait || 0)
  errorKind.value = info.kind
  errorIcon.value = info.icon
  errorTitle.value = info.title
  errorMessage.value = info.message
  errorActions.value = info.actions
}

// Retorno do checkout com cartão recusado: abre o portal para trocar o cartão
// (evita criar uma segunda assinatura). Falhas usam as mesmas mensagens.
async function updateCard() {
  if (loadingPlan.value) return
  errorMessage.value = null
  loadingPlan.value = 'card'
  try {
    const { success, data, error } = await clinicStore.createPortalSession()
    if (success && data?.url) {
      window.location.href = data.url
      return
    }
    showError(describeError(typeof error === 'object' ? error : { response: { status: 500, data: {} } }))
  } finally {
    loadingPlan.value = null
  }
}

async function login() {
  await authStore.logout?.()
}

async function handleSubscribe(planId = selectedPlan.value) {
  if (loadingPlan.value) return
  selectedPlan.value = planId
  errorMessage.value = null
  loadingPlan.value = planId

  try {
    const response = await createCheckoutSession({
      plan: planId,
      context: 'onboarding',
    })

    const url = response.data?.url
    if (!url) {
      showError({ kind: 'error', icon: 'alert', title: 'Não foi possível abrir o checkout', message: 'Não foi possível abrir o checkout. Tente novamente.', actions: ['retry', 'support'] })
      return
    }

    window.location.href = url
  } catch (error) {
    showError(describeError(error))
  } finally {
    loadingPlan.value = null
  }
}

const buttonLabel = (plan) =>
  loadingPlan.value === plan.id
    ? 'Abrindo checkout...'
    : campaignOffer.value
      ? `Começar ${campaignOffer.value.trialDays} dias grátis`
      : 'Escolher plano'
</script>

<template>
  <main class="ob-scope ob-bg pricing-page ob-scroll">
    <header class="pricing-topbar ob-rise">
      <div class="brand"><ClinicLogo size="140px" /></div>

      <div class="topbar-actions">
        <button class="back-button" type="button" aria-label="Voltar para os horários de funcionamento" @click="emit('back')">
          <ArrowLeft :size="16" aria-hidden="true" />
          <span>Voltar aos horários</span>
        </button>

        <div class="clinic-chip" title="Clínica conectada">
          <span class="clinic-photo">
            <img v-if="clinicPhotoUrl" :src="clinicPhotoUrl" alt="Foto da clínica" @error="hasClinicPhotoError = true" />
            <Building2 v-else :size="18" aria-hidden="true" />
            <span class="clinic-dot" aria-hidden="true"></span>
          </span>
          <span class="clinic-info">
            <strong>{{ clinic?.name || 'Sua clínica' }}</strong>
            <span>{{ clinicLine }}</span>
          </span>
        </div>

        <div
          class="user-menu"
          v-click-outside="() => (isUserMenuOpen = false)"
          @keydown.esc="isUserMenuOpen = false"
        >
          <button
            class="avatar-button"
            :class="{ 'is-open': isUserMenuOpen }"
            type="button"
            :aria-expanded="isUserMenuOpen"
            aria-haspopup="menu"
            aria-label="Abrir menu da conta"
            @click="isUserMenuOpen = !isUserMenuOpen"
          >
            <img
              v-if="profilePhotoUrl"
              :src="profilePhotoUrl"
              :alt="`Foto de ${userName || 'usuário'}`"
              @error="hasProfilePhotoError = true"
            />
            <span v-else class="avatar-fallback" aria-hidden="true">{{ userInitial }}</span>
            <span v-if="userName" class="user-text"><strong>{{ userName }}</strong><small>Responsável</small></span>
            <ChevronDown :size="15" aria-hidden="true" />
          </button>

          <UserDropdown
            v-if="isUserMenuOpen"
            direction="down"
            variant="onboarding"
            @click="isUserMenuOpen = false"
          />
        </div>
      </div>
    </header>

    <section class="pricing-shell">
      <div class="pricing-heading ob-rise ob-d1">
        <h1 class="ob-h1">
          Escolha o
          <span class="ob-acc">plano<svg class="ob-sq" viewBox="0 0 120 9" preserveAspectRatio="none" aria-hidden="true"><path d="M2 5.5C20 1 35 8.5 55 4.5S95 1.5 118 5" /></svg></span>
          da sua clínica
        </h1>
        <p class="ob-sub">
          Selecione a capacidade de atendimento ideal. Você será direcionado para o checkout seguro
          da Stripe.
        </p>
      </div>

      <div v-if="campaignOffer" class="campaign-banner" role="status">
        <Gift :size="18" aria-hidden="true" />
        <p>
          <strong>{{ campaignOffer.trialDays }} dias grátis · {{ campaignOffer.label }}.</strong>
          Cadastre o cartão agora e a primeira cobrança acontece só em {{ firstChargeDate }}.
          Cancele quando quiser antes disso.
        </p>
      </div>

      <div v-if="returnState === 'canceled' && !errorMessage" class="ob-notice info" role="status">
        <span class="ob-notice-ico"><Info :size="20" aria-hidden="true" /></span>
        <div class="notice-body">
          <strong>Checkout cancelado</strong>
          <p>Você saiu do pagamento antes de concluir, então nada foi cobrado. Escolha o plano de novo quando quiser continuar.</p>
        </div>
      </div>

      <div v-if="returnState === 'declined' && !errorMessage" class="ob-notice error" role="alert">
        <span class="ob-notice-ico"><CreditCard :size="20" aria-hidden="true" /></span>
        <div class="notice-body">
          <strong>Pagamento não aprovado</strong>
          <p>{{ authStore.user?.paymentIssue?.message || 'O banco não aprovou o pagamento. Tente com outro cartão ou fale com o emissor do cartão.' }}</p>
          <div class="ob-notice-act">
            <button type="button" class="ob-notice-btn" :disabled="Boolean(loadingPlan)" @click="updateCard">
              <Loader2 v-if="loadingPlan === 'card'" :size="15" class="ob-spin" aria-hidden="true" />
              <CreditCard v-else :size="15" aria-hidden="true" /><span>Tentar com outro cartão</span>
            </button>
            <button type="button" class="ob-notice-btn" @click="handleSupport"><MessageCircle :size="15" aria-hidden="true" /><span>Falar com o suporte</span></button>
          </div>
        </div>
      </div>

      <div v-if="errorMessage" class="ob-notice" :class="errorKind" role="alert">
        <span class="ob-notice-ico"><component :is="noticeIcons[errorIcon]" :size="20" aria-hidden="true" /></span>
        <div class="notice-body">
          <strong>{{ errorTitle }}</strong>
          <p class="error-message">{{ errorMessage }}</p>
          <div class="ob-notice-act">
            <button v-if="errorActions.includes('retry')" type="button" class="ob-notice-btn" :disabled="Boolean(loadingPlan) || retryAfter > 0" @click="handleSubscribe()">
              <RefreshCw :size="15" aria-hidden="true" /><span>{{ retryAfter > 0 ? `Tentar novamente em ${retryAfter}s` : 'Tentar novamente' }}</span>
            </button>
            <button v-if="errorActions.includes('panel')" type="button" class="ob-notice-btn" @click="emit('dashboard')">
              <span>Ir para o painel</span><ArrowRight :size="15" aria-hidden="true" />
            </button>
            <button v-if="errorActions.includes('login')" type="button" class="ob-notice-btn" @click="login">
              <span>Entrar novamente</span>
            </button>
            <button v-if="errorActions.includes('support')" type="button" class="ob-notice-btn" @click="handleSupport">
              <MessageCircle :size="15" aria-hidden="true" /><span>Falar com o suporte</span>
            </button>
          </div>
        </div>
      </div>

      <div class="plans-grid ob-rise ob-d2">
        <article
          v-for="plan in plans"
          :key="plan.id"
          class="plan-card"
          :class="{ selected: selectedPlan === plan.id, highlighted: plan.highlight }"
          @click="selectedPlan = plan.id"
        >
          <div class="plan-card-top">
            <div class="plan-icon"><Users :size="18" aria-hidden="true" /></div>
            <span v-if="plan.highlight" class="plan-tag">Mais escolhido</span>
            <span v-if="selectedPlan === plan.id" class="plan-selmark" aria-hidden="true"><Check :size="14" /></span>
          </div>

          <div class="plan-copy">
            <span class="plan-doctors">{{ plan.doctors }}</span>
            <h2>{{ plan.title }}</h2>
            <p>{{ plan.description }}</p>
          </div>

          <div class="plan-price">
            <strong>{{ plan.displayPrice }}</strong>
            <span>/mês</span>
          </div>

          <button class="plan-button" type="button" :disabled="Boolean(loadingPlan)" @click.stop="handleSubscribe(plan.id)">
            <Loader2 v-if="loadingPlan === plan.id" :size="17" class="ob-spin" aria-hidden="true" />
            <span>{{ buttonLabel(plan) }}</span>
            <ArrowRight v-if="loadingPlan !== plan.id" :size="17" aria-hidden="true" />
          </button>

          <ul class="features-list">
            <li v-for="feature in plan.features" :key="feature">
              <Check :size="15" aria-hidden="true" />
              <span>{{ feature }}</span>
            </li>
          </ul>
        </article>
      </div>

      <section
        class="checkout-summary ob-rise ob-d3"
        :class="{ 'has-campaign': campaignOffer }"
        aria-label="Resumo de cobrança"
      >
        <div>
          <span>Plano selecionado</span>
          <strong>{{ selectedPlanData.doctors }} · {{ selectedPlanData.displayPrice }}/mês</strong>
        </div>
        <div v-if="shouldChargeInstallation">
          <span>Taxa de instalação</span>
          <strong>{{ formatCurrency(installationFeeAmount) }}</strong>
        </div>
        <div v-else>
          <span>Taxa de instalação</span>
          <strong class="success-text">Isenta</strong>
        </div>
        <div>
          <span>Total hoje</span>
          <strong :class="{ 'success-text': campaignOffer }">{{ formatCurrency(totalToday) }}</strong>
        </div>
        <div v-if="campaignOffer">
          <span>Primeira cobrança em {{ firstChargeDate }}</span>
          <strong>{{ formatCurrency(firstChargeAmount) }}</strong>
        </div>
      </section>

      <p class="purchase-note">
        Ao continuar, você concorda com as diretrizes de compra e cobrança mensal.
      </p>
    </section>
  </main>
</template>

<style scoped>
.pricing-page { color: var(--preto); height: 100vh; height: 100dvh; overflow-y: auto; padding: 1.25rem clamp(1rem, 3vw, 3rem) 2.5rem; }
.pricing-topbar { align-items: center; display: flex; gap: 12px; justify-content: space-between; margin: 0 auto; max-width: 1120px; position: relative; z-index: 30; }
.brand { align-items: center; display: flex; flex: none; }
.topbar-actions { align-items: center; display: flex; gap: 10px; min-width: 0; }

.back-button {
  align-items: center; background: #fff; border: 1px solid #e5e7eb; border-radius: 999px; color: #4b5563; cursor: pointer; display: inline-flex;
  font: inherit; font-size: 13px; font-weight: 700; gap: 6px; min-height: 40px; padding: 0 14px; transition: border-color 0.2s, color 0.2s;
}
.back-button:hover { border-color: var(--azul-principal); color: var(--azul-principal); }
.back-button:focus-visible, .avatar-button:focus-visible { outline: 3px solid rgba(59, 130, 246, 0.4); outline-offset: 2px; }

.clinic-chip {
  align-items: center; background: #fff; border: 1px solid #e6eaf0; border-radius: 18px; box-shadow: 0 1px 3px rgba(16, 24, 40, 0.06);
  display: flex; gap: 12px; min-height: 54px; min-width: 0; padding: 6px 16px 6px 7px;
}
.clinic-photo { background: #eef2ff; border-radius: 50%; color: var(--azul-principal); display: flex; align-items: center; justify-content: center; flex: none; height: 40px; position: relative; width: 40px; }
.clinic-photo img { border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 0 1px #e6eaf0; height: 100%; object-fit: cover; width: 100%; }
.clinic-dot { background: #10b981; border: 2px solid #fff; border-radius: 50%; bottom: -1px; height: 12px; position: absolute; right: -1px; width: 12px; }
.clinic-dot::after { animation: ob-ping 2.2s ease-out infinite; border: 2px solid #10b981; border-radius: 50%; content: ''; inset: -4px; opacity: 0; position: absolute; }
.clinic-info { display: flex; flex-direction: column; line-height: 1.25; min-width: 0; }
.clinic-info strong { font-size: 14px; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.clinic-info span { color: #64748b; font-size: 12px; }

.user-menu { position: relative; }
.avatar-button {
  align-items: center; background: #fff; border: 1px solid #e5e7eb; border-radius: 999px; color: #64748b; cursor: pointer; display: flex; gap: 8px;
  min-height: 44px; padding: 4px 10px 4px 5px; transition: border-color 0.2s;
}
.avatar-button:hover, .avatar-button.is-open { border-color: var(--azul-principal); }
.avatar-button > svg { transition: transform 0.25s; }
.avatar-button.is-open > svg { transform: rotate(180deg); }
.avatar-button img, .avatar-fallback { border-radius: 50%; height: 34px; width: 34px; }
.avatar-button img { object-fit: cover; }
.avatar-fallback { align-items: center; background: #e8efff; color: var(--azul-principal); display: flex; font-size: 0.85rem; font-weight: 800; justify-content: center; }
.user-text { display: flex; flex-direction: column; line-height: 1.2; text-align: left; }
.user-text strong { color: #0f172a; font-size: 13px; max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.user-text small { color: #64748b; font-size: 11px; }

.pricing-shell { display: flex; flex-direction: column; gap: 22px; margin: 2rem auto 0; max-width: 1120px; }
.pricing-heading { display: flex; flex-direction: column; gap: 12px; }
.pricing-heading .ob-h1 { font-size: clamp(30px, 3.6vw, 42px); }
.pricing-heading .ob-sub { max-width: 60ch; }

.campaign-banner { align-items: flex-start; animation: ob-fade-down 0.35s ease both; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 14px; color: #14532d; display: flex; gap: 12px; padding: 14px 16px; }
.campaign-banner svg { color: #059669; flex-shrink: 0; margin-top: 2px; }
.campaign-banner p { font-size: 14px; line-height: 1.5; margin: 0; }
.notice-body { min-width: 0; }
.notice-body .error-message { margin: 3px 0 0; font-size: 14px; line-height: 1.45; color: inherit; text-align: left; }

.plans-grid { align-items: stretch; display: grid; gap: 18px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.plan-card {
  background: rgba(255, 255, 255, 0.92); border: 1px solid #e6eaf0; border-radius: 20px; cursor: pointer; display: flex; flex-direction: column; gap: 16px; padding: 22px; position: relative;
  transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1), border-color 0.2s;
}
.plan-card::after { /* sombra animada por opacity (evita repintar box-shadow) */
  border-radius: inherit; box-shadow: 0 16px 32px rgba(15, 23, 42, 0.1); content: ''; inset: 0; opacity: 0; pointer-events: none; position: absolute; transition: opacity 0.25s;
}
.plan-card:hover { transform: translateY(-4px); }
.plan-card:hover::after { opacity: 1; }
.plan-card.selected { border-color: var(--azul-principal); }
.plan-card.selected::after { box-shadow: 0 0 0 3px rgba(0, 87, 255, 0.16), 0 16px 32px rgba(0, 87, 255, 0.12); opacity: 1; }
.plan-card.highlighted { background: linear-gradient(180deg, #f5f8ff, #fff 55%); }
.plan-card-top { align-items: center; display: flex; gap: 8px; min-height: 36px; }
.plan-icon { align-items: center; background: #eef2ff; border-radius: 10px; color: var(--azul-principal); display: flex; height: 36px; justify-content: center; width: 36px; }
.plan-tag { background: #e3ebff; border-radius: 999px; color: var(--azul-principal); font-size: 12px; font-weight: 700; padding: 4px 10px; }
.plan-selmark { align-items: center; animation: ob-pop 0.35s cubic-bezier(0.3, 1.6, 0.5, 1) both; background: var(--azul-principal); border-radius: 50%; color: #fff; display: flex; height: 24px; justify-content: center; margin-left: auto; width: 24px; }
.plan-doctors { color: var(--azul-principal); font-size: 13px; font-weight: 700; }
.plan-copy h2 { font-size: 24px; letter-spacing: -0.01em; margin: 2px 0 6px; }
.plan-copy p { color: #64748b; font-size: 14px; line-height: 1.5; margin: 0; }
.plan-price { align-items: baseline; display: flex; gap: 4px; }
.plan-price strong { font-size: 34px; letter-spacing: -0.02em; }
.plan-price span { color: #64748b; font-size: 15px; }
.plan-button {
  align-items: center; background: #fff; border: 1px solid var(--azul-principal); border-radius: 12px; color: var(--azul-principal); cursor: pointer; display: inline-flex; font: inherit;
  font-size: 15px; font-weight: 650; gap: 10px; height: 48px; justify-content: center; transition: background-color 0.2s, color 0.2s;
}
.plan-button:hover:not(:disabled), .plan-card.selected .plan-button, .plan-card.highlighted .plan-button { background: var(--azul-principal); color: #fff; }
.plan-button:focus-visible { outline: 3px solid rgba(59, 130, 246, 0.5); outline-offset: 2px; }
.plan-button:disabled { cursor: not-allowed; opacity: 0.6; }
.features-list { border-top: 1px solid #eef1f5; display: flex; flex-direction: column; gap: 10px; list-style: none; margin: 0; padding: 14px 0 0; }
.features-list li { align-items: flex-start; color: #334155; display: flex; font-size: 14px; gap: 10px; }
.features-list svg { color: #059669; flex: none; margin-top: 2px; }

.checkout-summary {
  align-items: center; background: rgba(255, 255, 255, 0.94); border: 1px solid #e6eaf0; border-radius: 18px; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
  display: grid; gap: 14px 20px; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); padding: 18px 22px;
}
.checkout-summary > div { display: flex; flex-direction: column; gap: 2px; }
.checkout-summary span { color: #64748b; font-size: 13px; }
.checkout-summary strong { font-size: 17px; }
.success-text { color: #059669; }
.purchase-note { color: #64748b; font-size: 13px; margin: 0; text-align: center; }

@media (max-width: 960px) { .plans-grid { grid-template-columns: 1fr; } .plan-card { padding: 18px; } }
@media (max-width: 760px) {
  .pricing-topbar { flex-wrap: wrap; }
  .topbar-actions { flex-wrap: wrap; width: 100%; }
  .clinic-chip { flex: 1 1 100%; order: 3; }
  .user-text { display: none; }
  .back-button span { display: none; }
  .back-button { padding: 0 12px; }
}
</style>

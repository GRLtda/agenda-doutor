<script setup>
import { computed, ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import OnboardingShell from '@/components/pages/onboarding/OnboardingShell.vue'
import StepCreateClinic from '@/components/pages/onboarding/steps/StepCreateClinic.vue'
import StepWorkingHours from '@/components/pages/onboarding/steps/StepWorkingHours.vue'
import StepSubscription from '@/components/pages/onboarding/steps/StepSubscription.vue'
import StepReady from '@/components/pages/onboarding/steps/StepReady.vue'
import PaymentSuccess from '@/components/pages/onboarding/PaymentSuccess.vue'
import { AlertCircle, Building, Clock, CheckCircle } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { resumeStep } from '@/utils/onboardingResume'
import SubscriptionOwnerOnly from '@/components/pages/onboarding/SubscriptionOwnerOnly.vue'
import { usePermissionsStore } from '@/stores/permissions'
import { openSupportChat } from '@/utils/onboardingErrors'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const permissionsStore = usePermissionsStore()
// Só o owner gerencia a assinatura: membro de clínica sem assinatura ativa vê o aviso, não o checkout.
const needsOwnerForSubscription = computed(() => (
  permissionsStore.isReady && !!authStore.user?.clinic && !permissionsStore.can('assinatura.manage') && !hasActiveSubscription.value
))
const currentStep = ref(1)
const subscriptionStatus = ref(null)
const isCheckingPayment = ref(false)
const isPreparingPlans = ref(false)
// Retorno do checkout: 'canceled' (fechou a Stripe) ou 'declined' (cartão recusado).
const returnState = ref(null)
// Falha ao carregar a conta (sem conexão/servidor): mostra "Falha ao carregar os planos".
const loadFailed = ref(false)

const activeSubscriptionStatuses = ['active', 'trialing', 'lifetime', 'past_due']

const steps = [
  { name: 'Dados da Clínica', subtitle: 'Informações principais', icon: Building },
  { name: 'Horário', subtitle: 'Funcionamento', icon: Clock },
  { name: 'Concluído', subtitle: 'Tudo pronto', icon: CheckCircle },
]

const clinic = computed(() => authStore.user?.clinic || null)
const isPaymentSuccessReturn = computed(() => route.query.payment === 'success')
const paymentIssue = computed(() => authStore.user?.paymentIssue || null)
const hasActiveSubscription = computed(() => {
  const status = subscriptionStatus.value || clinic.value?.subscriptionStatus
  if (activeSubscriptionStatuses.includes(status)) {
    return true
  }

  if (clinic.value?.isTrialAccount && clinic.value?.trialEndsAt) {
    return new Date(clinic.value.trialEndsAt) > new Date()
  }

  const planCode = String(authStore.user?.planStatus?.plan || '').toLowerCase()
  const planDescription = String(authStore.user?.planStatus?.planDescription || '').toLowerCase()
  const isLegacyLifetime = planCode === 'lifetime' || planDescription.includes('vital')

  if (isLegacyLifetime) {
    return true
  }

  return false
})
const installationFeeCharged = computed(() => !!clinic.value?.installationFeeCharged)

function nextStep() {
  if (currentStep.value < 5) {
    currentStep.value++
  }
}

function previousStep() {
  if (currentStep.value === 4) {
    currentStep.value = 2
    return
  }

  if (currentStep.value > 1) {
    currentStep.value--
  }
}

async function syncOnboardingStep() {
  isCheckingPayment.value = true
  loadFailed.value = false
  const canceledReturn = route.query.payment === 'canceled'
  try {
    const maxAttempts = isPaymentSuccessReturn.value ? 4 : 1

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await authStore.fetchUser()
      subscriptionStatus.value = authStore.user?.clinic?.subscriptionStatus || null

      // Cartão recusado: não espera a confirmação, que nunca virá.
      if (paymentIssue.value && !canceledReturn) break
      if (!authStore.user?.clinic || hasActiveSubscription.value || attempt === maxAttempts - 1) {
        break
      }

      await new Promise((resolve) => setTimeout(resolve, 1000))
    }

    // Sem dados da conta por falha de conexão/servidor: não presume clínica ausente.
    if (authStore.sessionValidationUnavailable && !authStore.user?.clinic) {
      loadFailed.value = true
      return
    }

    if (!authStore.user?.clinic) {
      currentStep.value = 1
      return
    }

    // Pagamento recusado (retorno de sucesso com falha na cobrança). Quem volta pelo
    // "cancelar/voltar" da Stripe não tentou pagar: nunca mostra "pagamento falhou".
    if (paymentIssue.value && isPaymentSuccessReturn.value && !canceledReturn) {
      returnState.value = 'declined'
      currentStep.value = 4
      return
    }

    if (hasActiveSubscription.value) {
      if (isPaymentSuccessReturn.value) {
        currentStep.value = 5
        return
      }

      router.replace('/')
      return
    }

    if (canceledReturn) {
      returnState.value = 'canceled'
      // O aviso não deve voltar num recarregamento.
      router.replace({ query: { ...route.query, payment: undefined } })
    }

    if (isPaymentSuccessReturn.value) currentStep.value = 5
    else if (canceledReturn) currentStep.value = 4
    // Recarregou no meio: volta para os horários se ainda não foram salvos.
    else currentStep.value = resumeStep(authStore.user.clinic)
  } finally {
    isCheckingPayment.value = false
  }
}

function openSupport() {
  openSupportChat()
}

function goToDashboard() {
  router.push('/')
}

// Consulta leve usada pela tela de sucesso enquanto o webhook confirma o
// pagamento (não troca para o skeleton, para não reiniciar a animação).
async function refreshPaymentStatus() {
  await authStore.fetchUser()
  subscriptionStatus.value = authStore.user?.clinic?.subscriptionStatus || null
}

// Os dados já foram recarregados ao salvar os horários: não chama o /me de novo
// nem espera um tempo artificial antes de mostrar os planos.
async function finishOnboarding() {
  subscriptionStatus.value = authStore.user?.clinic?.subscriptionStatus || null
  if (hasActiveSubscription.value) {
    isPreparingPlans.value = true
    await router.push('/')
    return
  }
  currentStep.value = 4
}


onMounted(syncOnboardingStep)

// Prévia ao vivo da clínica (painel à direita): enquanto a pessoa digita vem do
// formulário; nas demais etapas, da clínica já salva.
const livePreview = ref(null)
const preview = computed(() => {
  if (currentStep.value === 1 && livePreview.value) return livePreview.value
  const c = clinic.value || {}
  return { name: c.name, responsibleName: c.responsibleName, address: c.address || {}, photoUrl: c.logoUrl || '' }
})

const imageUrl = new URL('@/assets/clinic2.webp', import.meta.url).href
const secondImageUrl = new URL('@/assets/clinic1.webp', import.meta.url).href
</script>

<template>
  <SubscriptionOwnerOnly v-if="needsOwnerForSubscription" />

  <StepSubscription
    v-else-if="currentStep === 4 && !isCheckingPayment && !loadFailed"
    :installation-fee-charged="installationFeeCharged"
    :return-state="returnState"
    @back="previousStep"
    @dashboard="goToDashboard"
  />

  <PaymentSuccess
    v-else-if="currentStep === 5 && !isCheckingPayment && !loadFailed"
    :confirmed="hasActiveSubscription"
    :trialing="(subscriptionStatus || clinic?.subscriptionStatus) === 'trialing'"
    :campaign-trial="authStore.user?.signupCampaignTrial || null"
    :user-name="authStore.user?.name || ''"
    :clinic-name="clinic?.name || ''"
    @refresh="refreshPaymentStatus"
    @dashboard="goToDashboard"
    @navigate="(target) => router.push(target)"
  />

  <OnboardingShell
    v-else
    :steps="steps"
    :current-step="Math.min(currentStep, steps.length)"
    :preview="preview"
    :image-url="imageUrl"
    :second-image-url="secondImageUrl"
    :celebrate="currentStep === 3 && !isCheckingPayment"
  >
    <div v-if="loadFailed" class="ob-fail" role="alert">
      <span class="ob-fail-ico"><AlertCircle :size="26" aria-hidden="true" /></span>
      <strong>Não foi possível carregar os planos.</strong>
      <p>Não conseguimos buscar as informações da sua conta agora. Os dados da clínica continuam salvos; tente de novo em instantes.</p>
      <div class="ob-fail-act">
        <button type="button" class="ob-notice-btn" :disabled="isCheckingPayment" @click="syncOnboardingStep">Tentar novamente</button>
        <button type="button" class="ob-notice-btn" @click="openSupport">Falar com o suporte</button>
      </div>
    </div>

    <div v-else-if="isCheckingPayment" class="ob-skeleton" aria-busy="true" aria-label="Carregando onboarding">
      <div class="ob-sk" style="height: 40px; width: 78%"></div>
      <div class="ob-sk" style="height: 16px; width: 92%"></div>
      <div class="ob-sk" style="height: 120px"></div>
      <div class="ob-sk" style="height: 220px"></div>
    </div>

    <Transition v-else name="step-slide" mode="out-in">
      <StepCreateClinic v-if="currentStep === 1" key="s1" @success="nextStep" @preview="livePreview = $event" />
      <StepWorkingHours v-else-if="currentStep === 2" key="s2" @success="nextStep" @back="currentStep = 1" />
      <StepReady v-else-if="currentStep === 3" key="s3" :preparing="isPreparingPlans" @continue="finishOnboarding" @back="currentStep = 2" />
    </Transition>
  </OnboardingShell>
</template>

<style scoped>
.ob-skeleton { display: flex; flex-direction: column; gap: 16px; }
.ob-fail { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; padding: 44px 24px; border: 1px dashed var(--ds-slate-300); border-radius: 20px; background: rgba(255, 255, 255, 0.8); }
.ob-fail-ico { width: 56px; height: 56px; border-radius: 16px; background: var(--ds-red-50); color: var(--ds-red-600); display: flex; align-items: center; justify-content: center; }
.ob-fail strong { font-size: 20px; }
.ob-fail p { margin: 0; max-width: 44ch; color: var(--ds-slate-500); font-size: 15px; line-height: 1.5; }
.ob-fail-act { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; margin-top: 6px; color: var(--azul-principal); }

/* Troca de etapa: só opacity/transform */
.step-slide-enter-active,
.step-slide-leave-active {
  transition:
    opacity 0.22s ease,
    transform 0.22s ease;
}
.step-slide-enter-from { opacity: 0; transform: translateY(10px); }
.step-slide-leave-to { opacity: 0; transform: translateY(-8px); }
</style>

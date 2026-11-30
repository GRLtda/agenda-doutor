<script setup>
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import OnboardingShell from '@/components/pages/onboarding/OnboardingShell.vue'
import StepCreateClinic from '@/components/pages/onboarding/steps/StepCreateClinic.vue'
import StepWorkingHours from '@/components/pages/onboarding/steps/StepWorkingHours.vue'
import StepSubscription from '@/components/pages/onboarding/steps/StepSubscription.vue'
import StepReady from '@/components/pages/onboarding/steps/StepReady.vue'
import PaymentSuccess from '@/components/pages/onboarding/PaymentSuccess.vue'
import { Building, Clock, CheckCircle } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const currentStep = ref(1)
const subscriptionStatus = ref(null)
const isCheckingPayment = ref(false)
const isPreparingPlans = ref(false)

const activeSubscriptionStatuses = ['active', 'trialing', 'lifetime', 'past_due']

const steps = [
  { name: 'Dados da Clínica', subtitle: 'Informações principais', icon: Building },
  { name: 'Horário', subtitle: 'Funcionamento', icon: Clock },
  { name: 'Concluído', subtitle: 'Tudo pronto', icon: CheckCircle },
]

const clinic = computed(() => authStore.user?.clinic || null)
const isPaymentSuccessReturn = computed(() => route.query.payment === 'success')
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
  try {
    const maxAttempts = isPaymentSuccessReturn.value ? 4 : 1

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await authStore.fetchUser()
      subscriptionStatus.value = authStore.user?.clinic?.subscriptionStatus || null

      if (!authStore.user?.clinic || hasActiveSubscription.value || attempt === maxAttempts - 1) {
        break
      }

      await new Promise((resolve) => setTimeout(resolve, 1000))
    }

    if (!authStore.user?.clinic) {
      currentStep.value = 1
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

    currentStep.value = isPaymentSuccessReturn.value ? 5 : 4
  } finally {
    isCheckingPayment.value = false
  }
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

async function finishOnboarding() {
  isPreparingPlans.value = true

  try {
    await authStore.fetchUser()
    subscriptionStatus.value = authStore.user?.clinic?.subscriptionStatus || null

    if (hasActiveSubscription.value) {
      await router.push('/')
      return
    }

    prepareTimeout = window.setTimeout(() => {
      currentStep.value = 4
      isPreparingPlans.value = false
    }, 2000)
  } catch {
    prepareTimeout = window.setTimeout(() => {
      currentStep.value = 4
      isPreparingPlans.value = false
    }, 2000)
  }
}

let prepareTimeout

onMounted(syncOnboardingStep)
onUnmounted(() => clearTimeout(prepareTimeout))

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
  <StepSubscription
    v-if="currentStep === 4 && !isCheckingPayment"
    :installation-fee-charged="installationFeeCharged"
    @back="previousStep"
    @dashboard="goToDashboard"
  />

  <PaymentSuccess
    v-else-if="currentStep === 5 && !isCheckingPayment"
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
    <div v-if="isCheckingPayment" class="ob-skeleton" aria-busy="true" aria-label="Carregando onboarding">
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

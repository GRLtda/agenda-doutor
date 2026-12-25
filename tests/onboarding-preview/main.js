import { createApp, h, ref } from 'vue'
import '@/assets/css/normalize.css'
import '@/assets/css/global.css'
import OnboardingShell from '@/components/pages/onboarding/OnboardingShell.vue'
import StepCreateClinic from '@/components/pages/onboarding/steps/StepCreateClinic.vue'
import StepWorkingHours from '@/components/pages/onboarding/steps/StepWorkingHours.vue'
import StepReady from '@/components/pages/onboarding/steps/StepReady.vue'
import StepSubscription from '@/components/pages/onboarding/steps/StepSubscription.vue'
import PaymentSuccess from '@/components/pages/onboarding/PaymentSuccess.vue'
import InvitationView from '@/views/pages/autenticacao/InvitationView.vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { Building, Clock, CheckCircle } from 'lucide-vue-next'
const q = new URLSearchParams(location.search); const v = q.get('v') || '1'
const steps = [{ name: 'Dados da Clínica', subtitle: 'Informações principais', icon: Building },{ name: 'Horário', subtitle: 'Funcionamento', icon: Clock },{ name: 'Concluído', subtitle: 'Tudo pronto', icon: CheckCircle }]
const a = new URL('../../src/assets/clinic2.webp', import.meta.url).href, b = new URL('../../src/assets/clinic1.webp', import.meta.url).href
const app = createApp({ setup() { const pv = ref({ name: 'Clínica Sorriso Vivo', responsibleName: 'Marina Alves', address: { street: 'Av. Brasil', number: '123', city: 'São Paulo', state: 'SP' } })
  return () => {
    if (v === 'invite') return h(InvitationView)
    if (v === 'plans') return h(StepSubscription, { returnState: q.get('rs'), onBack(){}, onDashboard(){} })
    if (v === 'success' || v === 'pending') return h(PaymentSuccess, { confirmed: v === 'success', userName: 'Marina Alves' })
    const n = Number(v)
    return h(OnboardingShell, { steps, currentStep: n, preview: pv.value, imageUrl: a, secondImageUrl: b, celebrate: n === 3 }, () =>
      n === 1 ? h(StepCreateClinic, { onPreview: (e) => (pv.value = e) }) : n === 2 ? h(StepWorkingHours) : h(StepReady))
  } } })
app.directive('click-outside', {})
// ?v=invite: tela /convite/:token
const page = { render: () => null }
const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/convite/:token', component: page }, { path: '/login', name: 'login', component: page }, { path: '/:rest(.*)*', component: page }] })
app.use(router)
router.push('/convite/abc').then(() => app.mount('#app'))

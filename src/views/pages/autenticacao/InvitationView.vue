<script setup>
/**
 * /convite/:token: quem já tem conta aceita (saindo da clínica atual) ou recusa o convite.
 * Usa a casca do onboarding. Documentação: docs/equipe.md#convite-para-quem-já-tem-conta
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, ArrowRight, CalendarDays, Check, Loader2, Lock, Mail, Timer, TriangleAlert } from 'lucide-vue-next'
import OnboardingShell from '@/components/pages/onboarding/OnboardingShell.vue'
import OnboardingNotice from '@/components/pages/onboarding/OnboardingNotice.vue'
import ClinicAvatar from '@/components/pages/onboarding/ClinicAvatar.vue'
import { useAuthStore } from '@/stores/auth'
import { acceptInvitation, declineInvitation, previewInvitation } from '@/api/employees'
import { apiMessage, parseApiError } from '@/utils/apiError'

// Tempo para ler o que muda antes de liberar a troca de clínica.
const WAIT_SECONDS = 10
const imageUrl = new URL('@/assets/clinic1.webp', import.meta.url).href

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const token = String(route.params.token)
const loginLink = { name: 'login', query: { redirect: route.fullPath } }

const loggedIn = computed(() => authStore.isAuthenticated)
const invitation = ref(null)
const notice = ref(null)
const otherAccount = ref(false)
const busy = ref('')
const loading = ref(loggedIn.value)
// 'invite' | 'confirm' | 'accepted' | 'declined'
const step = ref('invite')
const secondsLeft = ref(0)
const content = ref(null)
let timer = null

// "da Clínica Aurora", mas "de Sorriso Vivo": só dá para saber o artigo quando o nome começa com "Clínica".
const startsWithClinic = (name) => /^cl[ií]nica\s/i.test(name || '')
const ofClinic = (name) => `${startsWithClinic(name) ? 'da' : 'de'} ${name}`
const toClinic = (name) => `${startsWithClinic(name) ? 'à' : 'a'} ${name}`
const withClinic = (name) => `${startsWithClinic(name) ? 'com a' : 'com'} ${name}`

const expiresOn = computed(() => {
  const date = new Date(invitation.value?.expiresAt || NaN)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('pt-BR')
})
const appointmentsText = computed(() => {
  const total = invitation.value?.futureAppointments || 0
  if (!total) return ''
  return `Você tem ${total === 1 ? '1 atendimento marcado' : `${total} atendimentos marcados`} lá`
})
const aside = computed(() => {
  const i = invitation.value
  if (!i) return null
  if (step.value === 'declined') {
    return i.currentClinicName ? { kicker: 'Sua clínica atual', name: i.currentClinicName, photo: i.currentClinicLogoUrl, line: 'Você continua na equipe' } : null
  }
  return {
    kicker: step.value === 'accepted' ? 'Sua nova clínica' : 'Convite de equipe',
    name: i.clinicName,
    photo: i.clinicLogoUrl,
    line: `Cargo: ${i.roleName}`,
  }
})

function showError(title, err, fallback, actions = []) {
  notice.value = { kind: 'error', icon: parseApiError(err).offline ? 'wifi' : 'alert', title, message: apiMessage(err, fallback), actions }
}

async function load() {
  loading.value = true
  notice.value = null
  try {
    invitation.value = await previewInvitation(token)
  } catch (err) {
    const { code, status, offline } = parseApiError(err)
    otherAccount.value = code === 'INVITATION_OTHER_ACCOUNT'
    showError('Não foi possível abrir o convite', err, 'Verifique sua conexão e tente de novo.', offline || status >= 500 ? ['retry'] : [])
  } finally {
    loading.value = false
  }
}
onMounted(() => { if (loggedIn.value) load() })

function stopTimer() {
  clearInterval(timer)
  timer = null
}
onBeforeUnmount(stopTimer)

async function goTo(next) {
  stopTimer()
  notice.value = null
  step.value = next
  if (next === 'confirm') {
    secondsLeft.value = WAIT_SECONDS
    timer = setInterval(() => {
      secondsLeft.value -= 1
      if (secondsLeft.value <= 0) stopTimer()
    }, 1000)
  }
  await nextTick()
  content.value?.querySelector('h1')?.focus()
}

// Sem clínica atual não há troca para confirmar: aceita direto.
function start() {
  if (invitation.value.currentClinicName) goTo('confirm')
  else accept()
}

async function accept() {
  if (busy.value || secondsLeft.value > 0) return
  busy.value = 'accept'
  notice.value = null
  try {
    await acceptInvitation(token)
    await goTo('accepted')
  } catch (err) {
    showError('Não foi possível aceitar o convite', err, 'Verifique sua conexão e tente de novo.')
  } finally {
    busy.value = ''
  }
}

async function decline() {
  if (busy.value) return
  busy.value = 'decline'
  notice.value = null
  try {
    await declineInvitation(token)
    await goTo('declined')
  } catch (err) {
    showError('Não foi possível recusar o convite', err, 'Verifique sua conexão e tente de novo.')
  } finally {
    busy.value = ''
  }
}

// Recarrega tudo: clínica, cargo e permissões mudaram.
const openPanel = () => window.location.assign('/')

async function switchAccount() {
  await authStore.logout()
  router.push(loginLink)
}
</script>

<template>
  <OnboardingShell hero aside-label="Clínica do convite" :image-url="imageUrl" :celebrate="step === 'accepted'">
    <div ref="content" class="invite" :class="{ 'is-center': step === 'accepted' || step === 'declined' }">
      <!-- Sem login -->
      <template v-if="!loggedIn">
        <header class="hd">
          <h1 class="ob-h1">Você recebeu um <span class="ob-acc">convite<svg class="ob-sq" viewBox="0 0 120 9" preserveAspectRatio="none" aria-hidden="true"><path d="M2 5.5C20 1 35 8.5 55 4.5S95 1.5 118 5" /></svg></span></h1>
          <p class="ob-sub">Entre com a conta do e-mail convidado para aceitar ou recusar.</p>
        </header>
        <router-link class="ob-cta" :to="loginLink"><span>Entrar para responder</span><ArrowRight :size="20" aria-hidden="true" /></router-link>
      </template>

      <div v-else-if="loading" class="sk" aria-busy="true" aria-label="Carregando o convite">
        <div class="ob-sk" style="height: 40px; width: 78%"></div>
        <div class="ob-sk" style="height: 16px; width: 92%"></div>
        <div class="ob-sk" style="height: 206px"></div>
        <div class="ob-sk" style="height: 52px"></div>
      </div>

      <!-- Convite que não abriu -->
      <template v-else-if="!invitation">
        <header class="hd"><h1 class="ob-h1">Convite de equipe</h1></header>
        <OnboardingNotice v-if="notice" :notice="notice" @action="load" />
        <button v-if="otherAccount" type="button" class="ob-cta" @click="switchAccount"><span>Entrar com outra conta</span><ArrowRight :size="20" aria-hidden="true" /></button>
        <button v-else type="button" class="ob-ghost" @click="openPanel">Voltar ao início</button>
      </template>

      <template v-else-if="step === 'invite' || step === 'confirm'">
        <header v-if="step === 'invite'" key="invite" class="hd ob-rise">
          <h1 class="ob-h1" tabindex="-1">Você recebeu um <span class="ob-acc">convite<svg class="ob-sq" viewBox="0 0 120 9" preserveAspectRatio="none" aria-hidden="true"><path d="M2 5.5C20 1 35 8.5 55 4.5S95 1.5 118 5" /></svg></span></h1>
          <p class="ob-sub">
            {{ invitation.clinicName }} chamou você para a equipe no cargo de {{ invitation.roleName }}.
            <template v-if="invitation.canAccept && invitation.currentClinicName">Para entrar, você precisa sair {{ ofClinic(invitation.currentClinicName) }}.</template>
          </p>
        </header>
        <header v-else key="confirm" class="hd ob-rise">
          <h1 class="ob-h1" tabindex="-1">Confirme a <span class="ob-acc">troca<svg class="ob-sq" viewBox="0 0 120 9" preserveAspectRatio="none" aria-hidden="true"><path d="M2 5.5C20 1 35 8.5 55 4.5S95 1.5 118 5" /></svg></span></h1>
          <p class="ob-sub">Leia o que muda antes de sair {{ ofClinic(invitation.currentClinicName) }}.</p>
        </header>

        <div class="swap">
          <template v-if="invitation.currentClinicName">
            <div class="side">
              <ClinicAvatar :src="invitation.currentClinicLogoUrl || ''" :name="invitation.currentClinicName" />
              <div class="side-t"><span>{{ step === 'confirm' ? 'Você sai de' : 'Sua clínica atual' }}</span><strong>{{ invitation.currentClinicName }}</strong></div>
            </div>
            <div class="arrow" aria-hidden="true"><span><ArrowRight :size="18" /></span></div>
          </template>
          <div class="side">
            <ClinicAvatar :src="invitation.clinicLogoUrl || ''" :name="invitation.clinicName" highlight />
            <div class="side-t"><span>{{ step === 'confirm' ? 'Você entra em' : 'Convidou você' }}</span><strong>{{ invitation.clinicName }}</strong></div>
          </div>
        </div>

        <template v-if="step === 'confirm'">
          <div v-if="appointmentsText" class="ob-notice warning">
            <span class="ob-notice-ico"><CalendarDays :size="20" aria-hidden="true" /></span>
            <div><strong>{{ appointmentsText }}</strong><p>Combine {{ withClinic(invitation.currentClinicName) }} quem vai atender esses pacientes.</p></div>
          </div>
          <ul class="list">
            <li><i><Lock :size="15" aria-hidden="true" /></i><div><strong>Você perde o acesso {{ toClinic(invitation.currentClinicName) }}</strong><span>Agenda, pacientes e prontuários de lá deixam de aparecer para você.</span></div></li>
            <li><i><Mail :size="15" aria-hidden="true" /></i><div><strong>Para voltar, só com um novo convite</strong><span>A clínica será avisada da sua saída.</span></div></li>
          </ul>
        </template>

        <div v-if="!invitation.canAccept" class="ob-notice warning" role="status">
          <span class="ob-notice-ico"><TriangleAlert :size="20" aria-hidden="true" /></span>
          <div><strong>Não dá para aceitar este convite agora</strong><p>{{ invitation.reason }}</p></div>
        </div>

        <OnboardingNotice v-if="notice" :notice="notice" />

        <div class="actions">
          <template v-if="step === 'confirm'">
            <button v-if="secondsLeft > 0" type="button" class="ob-cta is-waiting" disabled><Timer :size="20" aria-hidden="true" /><span>Confirmar em {{ secondsLeft }}s</span></button>
            <button v-else type="button" class="ob-cta" :class="{ 'is-busy': busy }" :disabled="!!busy" @click="accept">
              <template v-if="busy"><Loader2 :size="20" class="ob-spin" aria-hidden="true" /><span>Trocando de clínica...</span></template>
              <template v-else><span>Confirmar troca</span><span class="ob-cta-arrow"><ArrowRight :size="20" aria-hidden="true" /></span></template>
            </button>
            <button type="button" class="ob-ghost" :disabled="!!busy" @click="goTo('invite')"><ArrowLeft :size="16" aria-hidden="true" />Voltar ao convite</button>
            <span class="sr" role="status">{{ secondsLeft > 0 ? '' : 'Você já pode confirmar a troca.' }}</span>
          </template>
          <template v-else>
            <button v-if="invitation.canAccept" type="button" class="ob-cta" :class="{ 'is-busy': busy === 'accept' }" :disabled="!!busy" @click="start">
              <template v-if="busy === 'accept'"><Loader2 :size="20" class="ob-spin" aria-hidden="true" /><span>Entrando na equipe...</span></template>
              <template v-else><span>Aceitar convite</span><span class="ob-cta-arrow"><ArrowRight :size="20" aria-hidden="true" /></span></template>
            </button>
            <button type="button" class="ob-ghost" :disabled="!!busy" @click="decline">
              <Loader2 v-if="busy === 'decline'" :size="16" class="ob-spin" aria-hidden="true" />{{ busy === 'decline' ? 'Recusando...' : 'Recusar convite' }}
            </button>
            <p v-if="expiresOn" class="note">Você pode responder até {{ expiresOn }}.</p>
          </template>
        </div>
      </template>

      <template v-else-if="step === 'accepted'">
        <div class="ob-ok-ring" aria-hidden="true">
          <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
        </div>
        <header class="hd ob-rise">
          <h1 class="ob-h1" tabindex="-1">Tudo <span class="ob-acc">pronto!<svg class="ob-sq" viewBox="0 0 120 9" preserveAspectRatio="none" aria-hidden="true"><path d="M2 5.5C20 1 35 8.5 55 4.5S95 1.5 118 5" /></svg></span></h1>
          <p class="ob-sub">Agora você faz parte da equipe {{ ofClinic(invitation.clinicName) }}.</p>
        </header>
        <div class="card">
          <ClinicAvatar size="sm" :src="invitation.clinicLogoUrl || ''" :name="invitation.clinicName" />
          <div class="card-t"><strong>{{ invitation.clinicName }}</strong><span class="role">{{ invitation.roleName }}</span></div>
        </div>
        <ul class="list is-done">
          <li><i><Check :size="15" aria-hidden="true" /></i><span>Convite aceito</span></li>
          <li><i><Check :size="15" aria-hidden="true" /></i><span>Seu acesso {{ toClinic(invitation.clinicName) }} está liberado</span></li>
          <li v-if="invitation.currentClinicName"><i><Check :size="15" aria-hidden="true" /></i><span>Sua clínica anterior foi avisada da sua saída</span></li>
        </ul>
        <div class="actions"><button type="button" class="ob-cta" @click="openPanel"><span>Ir para o painel</span><span class="ob-cta-arrow"><ArrowRight :size="20" aria-hidden="true" /></span></button></div>
      </template>

      <template v-else>
        <header class="hd ob-rise">
          <h1 class="ob-h1" tabindex="-1">Convite <span class="ob-acc">recusado<svg class="ob-sq" viewBox="0 0 120 9" preserveAspectRatio="none" aria-hidden="true"><path d="M2 5.5C20 1 35 8.5 55 4.5S95 1.5 118 5" /></svg></span></h1>
          <p class="ob-sub">Nada mudou na sua conta. <template v-if="invitation.currentClinicName">Você continua na equipe {{ ofClinic(invitation.currentClinicName) }}.</template></p>
        </header>
        <div v-if="invitation.currentClinicName" class="card">
          <ClinicAvatar size="sm" :src="invitation.currentClinicLogoUrl || ''" :name="invitation.currentClinicName" />
          <div class="card-t"><strong>{{ invitation.currentClinicName }}</strong><span>Sua clínica atual</span></div>
        </div>
        <div class="actions"><button type="button" class="ob-cta" @click="openPanel"><span>Voltar ao painel</span><span class="ob-cta-arrow"><ArrowRight :size="20" aria-hidden="true" /></span></button></div>
      </template>
    </div>

    <template #aside>
      <template v-if="aside">
        <span class="kicker">{{ aside.kicker }}</span>
        <div class="glass">
          <ClinicAvatar size="md" :src="aside.photo || ''" />
          <div class="glass-t"><strong>{{ aside.name }}</strong><span>{{ aside.line }}</span></div>
        </div>
      </template>
    </template>
  </OnboardingShell>
</template>

<style scoped>
.invite { display: flex; flex-direction: column; gap: 28px; }
.invite.is-center { align-items: center; text-align: center; gap: 20px; }
.hd { display: flex; flex-direction: column; gap: 12px; }
.is-center .hd { align-items: center; }
.hd h1:focus { outline: none; }
.sk { display: flex; flex-direction: column; gap: 16px; }

.swap { display: flex; align-items: flex-start; justify-content: center; gap: 8px; padding: 18px; border: 1px solid var(--ds-border); border-radius: 18px; background: rgba(255, 255, 255, 0.7); }
.side { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; }
.side-t { display: flex; flex-direction: column; gap: 2px; max-width: 100%; }
.side-t span { font-size: 13px; color: var(--ds-text-muted); }
.side-t strong { font-size: 15px; line-height: 1.3; overflow-wrap: anywhere; }
.arrow { flex: none; height: 116px; display: flex; align-items: center; }
.arrow span { width: 38px; height: 38px; display: flex; align-items: center; justify-content: center; border: 1px solid var(--ds-border); border-radius: 50%; background: var(--branco); color: var(--azul-principal); }

.list { list-style: none; margin: 0; padding: 0 6px; width: 100%; box-sizing: border-box; display: flex; flex-direction: column; gap: 12px; text-align: left; }
.list li { display: flex; gap: 12px; }
.list i { flex: none; width: 26px; height: 26px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--ds-indigo-50); color: var(--azul-principal); }
.list div { display: flex; flex-direction: column; gap: 2px; padding-top: 2px; min-width: 0; }
.list strong { font-size: 15px; font-weight: 500; line-height: 1.4; overflow-wrap: anywhere; }
.list div span { font-size: 13px; line-height: 1.45; color: var(--ds-text-muted); }
.list.is-done li { align-items: center; font-size: 15px; font-weight: 500; }
.list.is-done i { background: var(--ds-emerald-100); color: var(--ds-emerald-600); }

.actions { display: flex; flex-direction: column; gap: 8px; width: 100%; }
.note { margin: 0; text-align: center; font-size: 13px; color: var(--ds-text-muted); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

.card { display: flex; align-items: center; gap: 14px; width: 100%; box-sizing: border-box; padding: 14px 16px; border: 1px solid var(--ds-border); border-radius: 18px; background: var(--branco); box-shadow: 0 8px 24px rgba(15, 23, 42, 0.08); text-align: left; }
.card-t { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.card-t strong { font-size: 17px; overflow-wrap: anywhere; }
.card-t span { font-size: 13px; font-weight: 600; color: var(--ds-text-muted); }
.card-t .role { color: var(--azul-principal); }

.kicker { font-size: 12px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; opacity: 0.85; }
.glass { display: flex; align-items: center; gap: 16px; padding: 20px; border: 1px solid rgba(255, 255, 255, 0.28); border-radius: 20px; background: rgba(15, 23, 42, 0.38); }
.glass-t { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.glass-t strong { font-size: 20px; line-height: 1.2; letter-spacing: -0.01em; overflow-wrap: anywhere; }
.glass-t span { font-size: 14px; opacity: 0.9; }
</style>

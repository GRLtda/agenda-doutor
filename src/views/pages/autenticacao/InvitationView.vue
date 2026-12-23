<script setup>
/** /convite/:token — quem já tem conta aceita (saindo da clínica atual) ou recusa o convite. */
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AuthHeader from '@/components/auth/AuthHeader.vue'
import AuthBanner from '@/components/auth/AuthBanner.vue'
import AppButton from '@/components/global/AppButton.vue'
import { useAuthStore } from '@/stores/auth'
import { acceptInvitation, declineInvitation, previewInvitation } from '@/api/employees'
import { apiMessage, parseApiError } from '@/utils/apiError'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const token = String(route.params.token)

const invitation = ref(null)
const error = ref('')
const otherAccount = ref(false)
const declined = ref(false)
const busy = ref('')
const loading = ref(false)
const loggedIn = computed(() => authStore.isAuthenticated)
const loginLink = { name: 'login', query: { redirect: route.fullPath } }

onMounted(async () => {
  if (!loggedIn.value) return
  loading.value = true
  try {
    invitation.value = await previewInvitation(token)
  } catch (err) {
    otherAccount.value = parseApiError(err).code === 'INVITATION_OTHER_ACCOUNT'
    error.value = apiMessage(err, 'Não foi possível abrir o convite. Tente de novo.')
  } finally {
    loading.value = false
  }
})

async function accept() {
  busy.value = 'accept'
  error.value = ''
  try {
    await acceptInvitation(token)
    // Recarrega tudo: clínica, cargo e permissões mudaram.
    window.location.assign('/')
  } catch (err) {
    error.value = apiMessage(err, 'Não foi possível aceitar o convite. Tente de novo.')
    busy.value = ''
  }
}

async function decline() {
  busy.value = 'decline'
  error.value = ''
  try {
    await declineInvitation(token)
    declined.value = true
  } catch (err) {
    error.value = apiMessage(err, 'Não foi possível recusar o convite. Tente de novo.')
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <div class="invitation">
    <AuthHeader before="Seu" accent="convite" subtitle="Você foi convidado para uma equipe no Agenda Doutor." />

    <AuthBanner v-if="error" tone="error">{{ error }}</AuthBanner>

    <template v-if="!loggedIn">
      <p>Entre com a conta do e-mail convidado para aceitar ou recusar.</p>
      <AppButton variant="primary" :to="loginLink">Entrar para responder</AppButton>
    </template>

    <p v-else-if="loading" role="status">Carregando o convite...</p>

    <template v-else-if="declined">
      <AuthBanner tone="success">Convite recusado. Nada mudou na sua conta.</AuthBanner>
      <AppButton variant="primary" to="/">Voltar ao início</AppButton>
    </template>

    <AppButton v-else-if="otherAccount" variant="primary" @click="authStore.logout().then(() => router.push(loginLink))">
      Entrar com outra conta
    </AppButton>

    <template v-else-if="invitation">
      <p><strong>{{ invitation.clinicName }}</strong> convidou você como {{ invitation.roleName }}.</p>
      <AuthBanner v-if="!invitation.canAccept" tone="warning">{{ invitation.reason }}</AuthBanner>
      <AuthBanner v-else-if="invitation.currentClinicName" tone="warning">
        Ao aceitar, você sai de {{ invitation.currentClinicName }} e perde o acesso aos dados dela.
        <template v-if="invitation.futureAppointments">
          Você tem {{ invitation.futureAppointments === 1 ? '1 atendimento marcado' : `${invitation.futureAppointments} atendimentos marcados` }} lá. Combine com a clínica quem vai atender.
        </template>
      </AuthBanner>
      <div class="actions">
        <AppButton v-if="invitation.canAccept" variant="primary" :loading="busy === 'accept'" :disabled="!!busy" @click="accept">
          {{ invitation.currentClinicName ? 'Sair da clínica atual e aceitar' : 'Aceitar convite' }}
        </AppButton>
        <AppButton variant="outline" :loading="busy === 'decline'" :disabled="!!busy" @click="decline">Recusar convite</AppButton>
      </div>
    </template>

    <AppButton v-else variant="outline" to="/">Voltar ao início</AppButton>
  </div>
</template>

<style scoped>
.invitation { display: grid; gap: 1rem; width: 100%; }
.actions { display: grid; gap: 0.5rem; }
</style>

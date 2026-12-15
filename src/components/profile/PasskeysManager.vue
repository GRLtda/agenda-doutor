<script setup>
/**
 * Cartão "Chaves de acesso" da aba Segurança do perfil.
 *
 * - Lista as chaves cadastradas (nome, desde quando, último uso, sincronizada ou
 *   só do dispositivo) e permite criar, renomear e remover.
 * - Ações sensíveis (criar/remover) exigem confirmação de identidade recente,
 *   como conectar/desconectar o Google: pela própria chave (biometria), pela
 *   senha ou pelo provedor conectado (retoma a ação ao voltar).
 * - Navegador sem suporte mostra o cartão com aviso (sem esconder que o recurso existe).
 * - Erros inline, em português, sem termos técnicos.
 *
 * Visual: o root usa as classes de cartão da aba (content-card/simple-section/sec-card,
 * herdadas do ProfileView); todo o interior usa classes próprias `pk-*` com tokens.
 */
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import {
  AlertTriangle,
  Fingerprint,
  Plus,
  Pencil,
  ShieldCheck,
  Trash2,
  Cloud,
  Laptop,
  Check,
} from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { removeWebAuthnCredential, renameWebAuthnCredential } from '@/api/webauthn'
import { beginOAuthLink, parseOAuthApiError } from '@/composables/useOAuth'
import { passkeyRegister, parsePasskeyApiError, usePasskeyStatus, deviceSupportsPasskeys } from '@/composables/usePasskeys'
import AppButton from '@/components/global/AppButton.vue'
import FormInput from '@/components/global/FormInput.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'
import StepUpPanel from '@/components/profile/StepUpPanel.vue'
import SecurityModal from '@/components/global/SecurityModal.vue'
import SecurityCard from '@/components/profile/SecurityCard.vue'
import SecurityRow from '@/components/profile/SecurityRow.vue'
import StatusPill from '@/components/global/StatusPill.vue'
import FormAlert from '@/components/global/FormAlert.vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'

const PENDING_KEY = 'passkey_pending_action'
const RESULT_KEY = 'oauth_result' // mesma chave escrita pelo retorno do provedor (/auth/callback)

const route = useRoute()
const authStore = useAuthStore()
const { status: webauthnStatus, load } = usePasskeyStatus()

const isLoading = ref(true)
const feedback = ref(null) // { type: 'success' | 'error', title, text }
const busy = ref(false) // cerimônia de criação em andamento
const isRemoving = ref(false)

// Confirmação de identidade (reauth) antes de criar/remover — painel compartilhado.
const pending = ref(null) // { type: 'register' } | { type: 'remove', credentialId, name }

// Renomeação inline.
const renamingId = ref(null)
const renameValue = ref('')
const renameError = ref('')
const isRenaming = ref(false)

const passkeys = computed(() => authStore.passkeys || [])
const hasPassword = computed(() => authStore.hasPassword)
const identities = computed(() => authStore.connectedIdentities)
const showCard = computed(() => webauthnStatus.value.enabled)

function formatDate(value) {
  if (!value) return ''
  try {
    return new Date(value).toLocaleDateString('pt-BR')
  } catch {
    return ''
  }
}

function setFeedback(type, title, text) {
  feedback.value = { type, title, text }
}

function setError(error) {
  const parsed = typeof error?.message === 'string' && error.code ? error : parsePasskeyApiError(error)
  setFeedback('error', '', parsed.message)
  return parsed
}

function clearFeedback() {
  feedback.value = null
}

// ---------------------------------------------------------------- confirmação de identidade
function openPending(action) {
  clearFeedback()
  renamingId.value = null
  pending.value = action
}

/** Rótulo do reforço conforme a ação pendente. */
const actionLabel = computed(() => {
  if (!pending.value) return ''
  return pending.value.type === 'register'
    ? 'adicionar uma chave de acesso'
    : `remover "${pending.value.name}"`
})

function startAction(type, credential = null) {
  if (type === 'register') {
    clearFeedback()
    renamingId.value = null
    openModal()
    return
  }
  openPending({ type: 'remove', credentialId: credential.id, name: credential.name })
}

function cancelPending() {
  pending.value = null
}

/** Nível do reforço: com 2FA ativa, as ações críticas pedem `strong` (TOTP/código de recuperação). */
const reauthLevel = computed(() => (authStore.twoFactor?.enabled ? 'strong' : 'base'))

// ---------------------------------------------------------------- confirmação pelo provedor
/** Sem senha: confirma passando de novo pelo provedor conectado e retoma ao voltar. */
async function confirmWithProvider() {
  const existing = identities.value[0]
  // Criar chave acontece no modal (sem `pending`); remover usa o painel em linha.
  const action = pending.value || (modalOpen.value ? { type: 'register' } : null)
  if (!existing || !action) {
    setFeedback('error', '', 'Por segurança, defina uma senha antes de continuar.')
    return
  }
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(action))
  } catch {
    // sem sessionStorage: o usuário repete a ação ao voltar
  }
  const result = await beginOAuthLink(existing.provider, { intent: 'reauth', returnTo: route.fullPath || '/perfil' })
  if (!result.ok) {
    try {
      sessionStorage.removeItem(PENDING_KEY)
    } catch {
      // nada a limpar
    }
    setError(result.error)
  }
}

// ---------------------------------------------------------------- ações confirmadas
async function proceed(action) {
  if (!action) return
  if (action.type === 'register') await resumeRegister()
  else await runRemove(action)
}

// ---------------------------------------------------------------- modal de criação
// Identidade → nome e criação (biometria no dispositivo) → pronto. Docs: docs/security-modal.md
const modalOpen = ref(false)
const modalStep = ref(0)
const modalError = ref('')
const modalErrorTone = ref('error')
const keyName = ref('')
const nameError = ref('')
const createdName = ref('')
const stepUpRef = ref(null)

const MODAL_COPY = [
  ['Confirme sua identidade', 'Primeiro, uma checagem rápida de segurança.'],
  ['Nova chave de acesso', 'Entre com biometria ou PIN, sem senha.'],
  ['Agora você está mais protegido', 'Sua chave de acesso está pronta para o próximo login.'],
]
const MODAL_NEXT = ['Confirmar', 'Criar chave de acesso', 'Concluir']
const modalCopy = computed(() => MODAL_COPY[modalStep.value])
const modalDone = computed(() => modalStep.value === 2)
const modalBusy = computed(() => busy.value || Boolean(stepUpRef.value?.busy))

function openModal(step = 0) {
  modalError.value = ''
  nameError.value = ''
  keyName.value = ''
  createdName.value = ''
  modalStep.value = step
  modalOpen.value = true
}

function closeModal() {
  const created = modalDone.value
  modalOpen.value = false
  modalStep.value = 0
  if (created) setFeedback('success', 'Chave de acesso adicionada.', 'Agora você pode entrar com a biometria, o rosto ou o PIN deste dispositivo.')
}

function onModalClose() {
  if (modalBusy.value) return
  closeModal()
}

function onModalBack() {
  closeModal()
}

function onModalNext() {
  modalError.value = ''
  if (modalStep.value === 0) stepUpRef.value?.submit()
  else if (modalStep.value === 1) runRegister()
  else closeModal()
}

function onStepUpFailed(parsed) {
  modalError.value = parsed.message
  modalErrorTone.value = parsed.code === 'rate_limited' ? 'warning' : 'error'
}

function onModalIdentityConfirmed() {
  modalError.value = ''
  modalStep.value = 1
}

/** Voltou do provedor (Google): a identidade já foi confirmada, segue direto para a criação. */
async function resumeRegister() {
  openModal(1)
  await runRegister()
}

async function runRegister() {
  nameError.value = ''
  const name = keyName.value.trim()
  if (name && (name.length < 2 || name.length > 60)) {
    nameError.value = 'Informe de 2 a 60 caracteres.'
    return
  }
  modalError.value = ''
  busy.value = true
  try {
    const result = await passkeyRegister()
    if (!result.ok) {
      if (result.error.code === 'reauth_required') {
        modalStep.value = 0
        modalError.value = result.error.message
      } else {
        modalError.value = result.error.message
        // Cancelar no dispositivo não é falha do sistema: aviso discreto.
        modalErrorTone.value = result.error.code === 'user_cancelled' ? 'warning' : 'error'
      }
      return
    }
    createdName.value = result.credential?.name || ''
    // Nome escolhido pelo usuário: a chave já existe, então um erro aqui não desfaz a criação.
    if (name && result.credential?.id && name !== result.credential.name) {
      try {
        await renameWebAuthnCredential(result.credential.id, name)
        createdName.value = name
      } catch {
        createdName.value = result.credential.name || ''
        setFeedback('error', '', 'A chave foi criada, mas não conseguimos salvar o nome escolhido. Use “Renomear” na lista para trocar.')
      }
    }
    try { await authStore.fetchUser() } catch { /* a lista atualiza ao fechar */ }
    modalStep.value = 2
  } finally {
    busy.value = false
  }
}

async function runRemove(action) {
  isRemoving.value = true
  try {
    try {
      await removeWebAuthnCredential(action.credentialId)
    } catch (error) {
      const parsed = parsePasskeyApiError(error)
      if (parsed.code === 'reauth_required') openPending({ type: 'remove', credentialId: action.credentialId, name: action.name })
      else setError(parsed)
      return
    }
    await authStore.fetchUser()
    setFeedback('success', 'Chave de acesso removida.', `"${action.name}" não pode mais ser usada para entrar.`)
  } finally {
    isRemoving.value = false
    cancelPending()
  }
}

// ---------------------------------------------------------------- renomear
function startRename(credential) {
  clearFeedback()
  renamingId.value = credential.id
  renameValue.value = credential.name
  renameError.value = ''
}

function cancelRename() {
  renamingId.value = null
  renameValue.value = ''
  renameError.value = ''
}

async function saveRename(credential) {
  renameError.value = ''
  const name = renameValue.value.trim()
  if (name.length < 2 || name.length > 60) {
    renameError.value = 'Informe de 2 a 60 caracteres.'
    return
  }
  if (name === credential.name) {
    cancelRename()
    return
  }
  isRenaming.value = true
  try {
    try {
      await renameWebAuthnCredential(credential.id, name)
    } catch (error) {
      const parsed = parsePasskeyApiError(error)
      if (parsed.fields?.name) renameError.value = parsed.fields.name
      else setError(parsed)
      return
    }
    await authStore.fetchUser()
    cancelRename()
  } finally {
    isRenaming.value = false
  }
}

// ---------------------------------------------------------------- retorno do provedor
async function resumeAfterRedirect() {
  let result = null
  let saved = null
  try {
    saved = JSON.parse(sessionStorage.getItem(PENDING_KEY) || 'null')
    result = JSON.parse(sessionStorage.getItem(RESULT_KEY) || 'null')
    sessionStorage.removeItem(PENDING_KEY)
    sessionStorage.removeItem(RESULT_KEY)
  } catch {
    return
  }
  if (!saved || !result || Date.now() - (result.at || 0) > 5 * 60 * 1000) return
  if (result.kind === 'reauth') {
    await proceed(saved)
  }
}

onMounted(async () => {
  await load()
  isLoading.value = false
  await resumeAfterRedirect()
})
</script>

<template>
  <SecurityCard
    v-if="showCard"
    :icon="Fingerprint"
    title="Chaves de acesso"
    title-id="sec-passkeys-title"
    description="Entre com biometria, reconhecimento facial ou PIN do dispositivo, sem digitar senha. É o jeito mais seguro de acessar."
    :active="passkeys.length > 0"
  >
    <template #badge>
      <StatusPill v-if="passkeys.length" tone="success">{{ passkeys.length === 1 ? '1 chave' : `${passkeys.length} chaves` }}</StatusPill>
      <StatusPill v-else-if="!isLoading" tone="warning">Recomendado</StatusPill>
    </template>
    <template v-if="deviceSupportsPasskeys()" #actions>
      <AppButton
        variant="primary"
        :loading="busy"
        :disabled="Boolean(pending) || Boolean(renamingId) || isRemoving"
        @click="startAction('register')"
      >
        <Plus :size="16" aria-hidden="true" /> Adicionar chave
      </AppButton>
    </template>

    <FormAlert v-if="feedback" borderless :variant="feedback.type === 'success' ? 'success' : 'error'" :title="feedback.title">{{ feedback.text }}</FormAlert>

    <FormAlert v-if="!deviceSupportsPasskeys()" borderless variant="info" :icon="AlertTriangle">
      Este navegador ainda não suporta chaves de acesso. Use uma versão atualizada ou entre com e-mail e senha.
    </FormAlert>

    <!-- Carregando: skeleton no formato das linhas -->
    <div v-if="isLoading" class="pk-loading" role="status" aria-busy="true">
      <span class="pk-sr-only">Carregando suas chaves de acesso...</span>
      <AppSkeleton v-for="n in 2" :key="n" height="64px" border-radius="12px" aria-hidden="true" />
    </div>

    <AppEmptyState
      v-else-if="!passkeys.length"
      :icon="Fingerprint"
      title="Nenhuma chave de acesso"
      text="Adicione uma para entrar com biometria, rosto ou PIN, sem digitar senha."
    />

    <template v-else>
      <SecurityRow
        v-for="credential in passkeys"
        :key="credential.id"
        :icon="credential.backedUp ? Cloud : Laptop"
        :title="credential.name"
        :meta="`Desde ${formatDate(credential.createdAt)}${credential.lastUsedAt ? ` · último uso em ${formatDate(credential.lastUsedAt)}` : ''}`"
      >
        <template v-if="renamingId === credential.id" #default>
          <div class="pk-rename">
            <FormInput
              v-model="renameValue"
              label="Nome da chave"
              :error="renameError"
              :disabled="isRenaming"
              @input="renameError = ''"
            />
            <div class="pk-rename-actions">
              <AppButton variant="primary" size="sm" :loading="isRenaming" @click="saveRename(credential)">Salvar</AppButton>
              <AppButton variant="ghost" size="sm" :disabled="isRenaming" @click="cancelRename">Cancelar</AppButton>
            </div>
          </div>
        </template>
        <template v-if="renamingId !== credential.id" #badge>
          <StatusPill :tone="credential.backedUp ? 'success' : 'neutral'">{{ credential.backedUp ? 'Sincronizada' : 'Neste dispositivo' }}</StatusPill>
        </template>
        <template v-if="renamingId !== credential.id" #actions>
          <AppButton
            variant="ghost"
            size="sm"
            :disabled="Boolean(pending) || busy || isRemoving"
            aria-label="Renomear chave"
            @click="startRename(credential)"
          >
            <Pencil :size="16" aria-hidden="true" /><span class="pk-action-label">Renomear</span>
          </AppButton>
          <AppButton
            variant="ghost"
            size="sm"
            :disabled="Boolean(pending) || busy || isRemoving"
            aria-label="Remover chave"
            @click="startAction('remove', credential)"
          >
            <Trash2 :size="16" aria-hidden="true" /><span class="pk-action-label">Remover</span>
          </AppButton>
        </template>
      </SecurityRow>
    </template>

      <!-- Remoção: confirmação de identidade (reforço) em linha — painel compartilhado -->
      <StepUpPanel
        v-if="pending"
        :level="reauthLevel"
        :has-password="hasPassword"
        :has-passkeys="passkeys.length > 0"
        :has-two-factor="authStore.twoFactor?.enabled === true"
        :provider-id="(identities[0]?.provider || '')"
        provider-name="Google"
        :action-label="actionLabel"
        :return-to="route.fullPath || '/perfil'"
        @confirmed="proceed(pending)"
        @cancelled="cancelPending"
        @confirm-provider="confirmWithProvider"
      />

      <SecurityModal
        :open="modalOpen"
        flow="passkey"
        :title="modalCopy[0]"
        :subtitle="modalCopy[1]"
        :steps="3"
        :step="modalStep"
        :done="modalDone"
        :busy="modalBusy"
        :error="modalError"
        :error-tone="modalErrorTone"
        :back-label="'Cancelar'"
        :next-label="MODAL_NEXT[modalStep]"
        :hide-back="modalDone"
        @close="onModalClose"
        @back="onModalBack"
        @next="onModalNext"
      >
        <template v-if="modalStep === 0">
          <p class="pkm-lead"><ShieldCheck :size="16" aria-hidden="true" /> Por segurança, confirme sua identidade para adicionar uma chave de acesso.</p>
          <StepUpPanel
            ref="stepUpRef"
            embedded
            :level="reauthLevel"
            :has-password="hasPassword"
            :has-passkeys="passkeys.length > 0"
            :has-two-factor="authStore.twoFactor?.enabled === true"
            :provider-id="(identities[0]?.provider || '')"
            provider-name="Google"
            action-label="adicionar uma chave de acesso"
            :return-to="route.fullPath || '/perfil'"
            @confirmed="onModalIdentityConfirmed"
            @failed="onStepUpFailed"
            @confirm-provider="confirmWithProvider"
          />
        </template>
        <template v-else-if="modalStep === 1">
          <p class="pkm-text">Dê um nome para reconhecer esta chave depois (opcional). Em seguida, o dispositivo pede sua biometria ou PIN.</p>
          <FormInput v-model="keyName" label="Nome da chave" placeholder="Ex.: Notebook do consultório" data-sm-autofocus :error="nameError" :disabled="busy" @input="nameError = ''" />
          <div class="pkm-bio" :class="{ 'is-waiting': busy }" role="status">
            <span class="pkm-pulse"><Fingerprint :size="26" aria-hidden="true" /></span>
            <strong>{{ busy ? 'Confirme no seu dispositivo' : 'Pronto para criar' }}</strong>
            <span>{{ busy ? 'Use a biometria ou o PIN quando o sistema pedir.' : 'Toque em “Criar chave de acesso” e confirme no seu dispositivo.' }}</span>
          </div>
        </template>
        <template v-else>
          <ul class="pkm-done">
            <li><Check :size="18" aria-hidden="true" /><span>Chave <strong>{{ createdName || 'de acesso' }}</strong> criada neste dispositivo</span></li>
            <li><Check :size="18" aria-hidden="true" /><span>Próximo login: biometria ou PIN, sem digitar senha</span></li>
            <li><Check :size="18" aria-hidden="true" /><span>Renomeie ou remova a chave quando quiser, na lista abaixo</span></li>
          </ul>
        </template>
      </SecurityModal>

      <p class="pk-footnote">
        <ShieldCheck :size="14" aria-hidden="true" />
        <span>
          A chave privada nunca sai do seu dispositivo. Avisamos por e-mail sempre que uma chave é adicionada ou removida.
        </span>
      </p>
  </SecurityCard>
</template>

<style scoped>
.pk-action-label {
  display: none;
}
/* Renomeação inline */
.pk-rename {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-2);
}
.pk-rename-actions {
  display: flex;
  gap: var(--ds-space-2);
}
/* Rodapé */
.pk-footnote {
  display: flex;
  align-items: flex-start;
  gap: var(--ds-space-2);
  margin: 0;
  padding-top: var(--ds-space-2);
  color: var(--ds-text-muted);
  font-size: var(--ds-font-sm);
  line-height: 1.45;
}
.pk-footnote svg {
  flex: none;
  margin-top: 2px;
}
.pk-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
@media (max-width: 600px) {
  .pk-action-label {
    display: inline;
  }
}
/* ---- conteúdo do SecurityModal ---- */
.pkm-lead { display: flex; align-items: flex-start; gap: var(--ds-space-2); margin: 0; color: var(--ds-text-secondary); font-size: var(--ds-font-base); font-weight: 500; line-height: 1.45; }
.pkm-lead svg { flex: none; margin-top: 2px; color: var(--azul-principal); }
.pkm-text { margin: 0; color: var(--ds-text-muted); font-size: var(--ds-font-base); line-height: 1.5; }
.pkm-bio { display: flex; flex-direction: column; align-items: center; gap: var(--ds-space-2); padding: var(--ds-space-4); border: 1px dashed var(--ds-border); border-radius: var(--ds-radius-md); background: var(--ds-surface-subtle); color: var(--ds-text-secondary); font-size: var(--ds-font-base); line-height: 1.5; text-align: center; }
.pkm-bio strong { color: var(--ds-text); }
.pkm-pulse { display: grid; place-content: center; width: 52px; height: 52px; border-radius: var(--ds-radius-full); background: var(--ds-surface-brand); color: var(--azul-principal); }
.pkm-bio.is-waiting .pkm-pulse { animation: pkm-breathe 1.6s ease-in-out infinite; }
.pkm-done { display: flex; flex-direction: column; gap: 10px; margin: 0; padding: 0; list-style: none; }
.pkm-done li { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border: 1px solid var(--ds-border); border-radius: var(--ds-radius-md); color: var(--ds-text-secondary); font-size: var(--ds-font-base); }
.pkm-done li svg { flex: none; color: var(--azul-principal); }
.pkm-done li strong { color: var(--ds-text); }
@keyframes pkm-breathe { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.08); } }
@media (prefers-reduced-motion: reduce) { .pkm-bio.is-waiting .pkm-pulse { animation: none; }
}
.pk-loading { display: flex; flex-direction: column; gap: var(--ds-space-2); }
</style>

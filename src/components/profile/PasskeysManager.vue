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
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Fingerprint,
  Plus,
  Pencil,
  ShieldCheck,
  Trash2,
  Cloud,
  HardDrive,
} from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { removeWebAuthnCredential, renameWebAuthnCredential } from '@/api/webauthn'
import { reauthWithPassword } from '@/api/oauth'
import { beginOAuthLink, parseOAuthApiError } from '@/composables/useOAuth'
import { passkeyRegister, passkeyReauth, parsePasskeyApiError, usePasskeyStatus, deviceSupportsPasskeys } from '@/composables/usePasskeys'
import AppButton from '@/components/global/AppButton.vue'
import FormInput from '@/components/global/FormInput.vue'
import AppEmptyState from '@/components/global/AppEmptyState.vue'

const PENDING_KEY = 'passkey_pending_action'
const RESULT_KEY = 'oauth_result' // mesma chave escrita pelo retorno do provedor (/auth/callback)

const route = useRoute()
const authStore = useAuthStore()
const { status: webauthnStatus, load } = usePasskeyStatus()

const isLoading = ref(true)
const feedback = ref(null) // { type: 'success' | 'error', title, text }
const busy = ref(false) // cerimônia de criação em andamento
const isRemoving = ref(false)

// Confirmação de identidade (reauth) antes de criar/remover.
const pending = ref(null) // { type: 'register' } | { type: 'remove', credentialId, name }
const password = ref('')
const passwordError = ref('')
const isConfirming = ref(false)
const isConfirmingWithPasskey = ref(false)

// Renomeação inline.
const renamingId = ref(null)
const renameValue = ref('')
const renameError = ref('')
const isRenaming = ref(false)

const passkeys = computed(() => authStore.passkeys || [])
const hasPassword = computed(() => authStore.hasPassword)
const identities = computed(() => authStore.connectedIdentities)
const canConfirmWithPasskey = computed(() => passkeys.value.length > 0)
const canConfirmWithProvider = computed(() => identities.value.length > 0)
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
  password.value = ''
  passwordError.value = ''
  renamingId.value = null
  pending.value = action
}

function startAction(type, credential = null) {
  openPending(type === 'register' ? { type: 'register' } : { type: 'remove', credentialId: credential.id, name: credential.name })
}

function cancelPending() {
  pending.value = null
  password.value = ''
  passwordError.value = ''
}

async function confirmWithPasskey() {
  if (isConfirmingWithPasskey.value) return
  isConfirmingWithPasskey.value = true
  try {
    const result = await passkeyReauth()
    if (!result.ok) {
      setError(result.error)
      return
    }
    const action = pending.value
    cancelPending()
    await proceed(action)
  } finally {
    isConfirmingWithPasskey.value = false
  }
}

async function confirmWithPassword() {
  passwordError.value = ''
  if (!password.value) {
    passwordError.value = 'Informe sua senha.'
    return
  }
  isConfirming.value = true
  try {
    await reauthWithPassword(password.value)
    const action = pending.value
    password.value = ''
    cancelPending()
    await proceed(action)
  } catch (error) {
    const parsed = parseOAuthApiError(error)
    if (parsed.code === 'reauth_invalid_password') passwordError.value = parsed.fields.password || parsed.message
    else setError(parsed)
  } finally {
    isConfirming.value = false
  }
}

/** Sem senha e sem chave: confirma passando de novo pelo provedor conectado e retoma ao voltar. */
async function confirmWithProvider() {
  const existing = identities.value[0]
  if (!existing) {
    setFeedback('error', '', 'Por segurança, defina uma senha antes de continuar.')
    return
  }
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending.value))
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
  if (action.type === 'register') await runRegister()
  else await runRemove(action)
}

async function runRegister() {
  busy.value = true
  try {
    const result = await passkeyRegister()
    if (!result.ok) {
      if (result.error.code === 'reauth_required') openPending({ type: 'register' })
      else setError(result.error)
      return
    }
    await authStore.fetchUser()
    setFeedback('success', 'Chave de acesso adicionada.', 'Agora você pode entrar com a biometria, o rosto ou o PIN deste dispositivo.')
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
  <section v-if="showCard" class="content-card simple-section sec-card pk-card" aria-labelledby="sec-passkeys-title">
    <header class="pk-head">
      <span class="pk-tile" aria-hidden="true"><Fingerprint :size="20" /></span>
      <div class="pk-head-text">
        <h2 id="sec-passkeys-title">Chaves de acesso</h2>
        <p>Entre com biometria, reconhecimento facial ou PIN do dispositivo, sem digitar senha.</p>
      </div>
      <AppButton
        v-if="deviceSupportsPasskeys()"
        variant="primary"
        size="sm"
        :loading="busy"
        :disabled="Boolean(pending) || Boolean(renamingId) || isRemoving"
        @click="startAction('register')"
      >
        <Plus :size="15" aria-hidden="true" /> Adicionar
      </AppButton>
    </header>

    <div class="pk-body">
      <p v-if="feedback" class="pk-banner" :class="`is-${feedback.type}`" :role="feedback.type === 'success' ? 'status' : 'alert'">
        <CheckCircle2 v-if="feedback.type === 'success'" :size="18" aria-hidden="true" />
        <AlertCircle v-else :size="18" aria-hidden="true" />
        <span><strong v-if="feedback.title">{{ feedback.title }}</strong> {{ feedback.text }}</span>
      </p>

      <div v-if="!deviceSupportsPasskeys()" class="pk-banner is-info" role="status">
        <AlertTriangle :size="18" aria-hidden="true" />
        <span>Este navegador ainda não suporta chaves de acesso. Use uma versão atualizada ou entre com e-mail e senha.</span>
      </div>

      <!-- Carregando: skeleton no formato das linhas -->
      <div v-if="isLoading" class="pk-list" role="status" aria-busy="true">
        <span class="pk-sr-only">Carregando suas chaves de acesso...</span>
        <div v-for="n in 2" :key="n" class="pk-row" aria-hidden="true">
          <Fingerprint :size="18" class="pk-row-icon" />
          <div class="pk-row-info">
            <span class="pk-skeleton-line"></span>
            <span class="pk-skeleton-line is-short"></span>
          </div>
        </div>
      </div>

      <AppEmptyState
        v-else-if="!passkeys.length"
        class="pk-empty"
        :icon="Fingerprint"
        title="Nenhuma chave de acesso"
        text="Adicione uma para entrar com biometria, rosto ou PIN, sem digitar senha."
      />

      <ul v-else class="pk-list">
        <li v-for="credential in passkeys" :key="credential.id" class="pk-row">
          <Fingerprint :size="18" class="pk-row-icon" aria-hidden="true" />
          <div class="pk-row-info">
            <div v-if="renamingId === credential.id" class="pk-rename">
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
            <template v-else>
              <div class="pk-row-title">
                <strong>{{ credential.name }}</strong>
                <span class="pk-badge" :class="{ 'is-synced': credential.backedUp }">
                  <Cloud v-if="credential.backedUp" :size="11" aria-hidden="true" />
                  <HardDrive v-else :size="11" aria-hidden="true" />
                  {{ credential.backedUp ? 'Sincronizada' : 'Neste dispositivo' }}
                </span>
              </div>
              <p class="pk-row-meta">
                Desde {{ formatDate(credential.createdAt) }}
                <template v-if="credential.lastUsedAt"> · último uso em {{ formatDate(credential.lastUsedAt) }}</template>
              </p>
            </template>
          </div>
          <div v-if="renamingId !== credential.id" class="pk-row-actions">
            <AppButton
              variant="ghost"
              size="sm"
              :disabled="Boolean(pending) || busy || isRemoving"
              aria-label="Renomear chave"
              @click="startRename(credential)"
            >
              <Pencil :size="14" aria-hidden="true" /><span class="pk-action-label">Renomear</span>
            </AppButton>
            <AppButton
              variant="ghost"
              size="sm"
              :disabled="Boolean(pending) || busy || isRemoving"
              aria-label="Remover chave"
              @click="startAction('remove', credential)"
            >
              <Trash2 :size="14" aria-hidden="true" /><span class="pk-action-label">Remover</span>
            </AppButton>
          </div>
        </li>
      </ul>

      <!-- Confirmação de identidade (como conectar/desconectar o Google) -->
      <div v-if="pending" class="pk-confirm" role="group" aria-label="Confirmação de identidade">
        <p class="pk-confirm-title">
          <ShieldCheck :size="16" aria-hidden="true" />
          <span>
            Por segurança, confirme sua identidade para
            {{ pending.type === 'register' ? 'adicionar uma chave de acesso' : `remover "${pending.name}"` }}.
          </span>
        </p>

        <AppButton
          v-if="canConfirmWithPasskey"
          variant="primary"
          size="sm"
          :loading="isConfirmingWithPasskey"
          @click="confirmWithPasskey"
        >
          <Fingerprint :size="15" aria-hidden="true" /> Confirmar com a chave de acesso
        </AppButton>

        <form v-if="hasPassword" class="pk-confirm-password" novalidate @submit.prevent="confirmWithPassword">
          <FormInput
            v-model="password"
            type="password"
            label="Senha atual"
            autocomplete="current-password"
            :error="passwordError"
            @input="passwordError = ''"
          />
          <div class="pk-confirm-actions">
            <AppButton type="submit" variant="primary" size="sm" :loading="isConfirming">Confirmar senha</AppButton>
            <AppButton type="button" variant="ghost" size="sm" :disabled="isConfirming || isConfirmingWithPasskey" @click="cancelPending">Cancelar</AppButton>
          </div>
        </form>

        <AppButton
          v-if="!hasPassword && canConfirmWithProvider"
          variant="outline"
          size="sm"
          :disabled="isConfirmingWithPasskey"
          @click="confirmWithProvider"
        >
          <ShieldCheck :size="15" aria-hidden="true" /> Confirmar pelo Google
        </AppButton>

        <AppButton v-if="!hasPassword && !canConfirmWithProvider && !canConfirmWithPasskey" variant="outline" size="sm" @click="cancelPending">
          Voltar
        </AppButton>
      </div>

      <p class="pk-footnote">
        <ShieldCheck :size="14" aria-hidden="true" />
        <span>
          A chave privada nunca sai do seu dispositivo. Avisamos por e-mail sempre que uma chave é adicionada ou removida.
        </span>
      </p>
    </div>
  </section>
</template>

<style scoped>
/* Cabeçalho no padrão dos cartões da aba Segurança (ícone em tile, título, subtítulo). */
.pk-head {
  display: flex;
  align-items: flex-start;
  gap: 0.9rem;
  padding: 1.35rem 1.5rem;
  border-bottom: 1px solid var(--ds-border-subtle);
  flex-wrap: wrap;
}
.pk-tile {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: var(--ds-indigo-50);
  color: var(--azul-principal);
}
.pk-head-text {
  flex: 1;
  min-width: 180px;
}
.pk-head-text h2 {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
  color: var(--ds-text);
}
.pk-head-text p {
  margin: 0.2rem 0 0;
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--ds-text-muted);
}

/* Corpo */
.pk-body {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
  padding: 1.35rem 1.5rem 1.5rem;
}

/* Avisos do cartão: informação, erro e sucesso (sempre com ícone e texto) */
.pk-banner {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  margin: 0;
  padding: 0.75rem 0.9rem;
  border: 1px solid;
  border-radius: 10px;
  font-size: 0.875rem;
  line-height: 1.45;
}
.pk-banner svg {
  flex: none;
  margin-top: 1px;
}
.pk-banner.is-info {
  background: var(--ds-brand-75);
  border-color: var(--ds-brand-100);
  color: var(--ds-brand-700);
}
.pk-banner.is-success {
  background: var(--ds-success-bg);
  border-color: var(--ds-success-border);
  color: var(--ds-success-text);
}
.pk-banner.is-error {
  background: var(--ds-danger-bg);
  border-color: var(--ds-danger-border);
  color: var(--ds-danger-text);
}

/* Lista de chaves */
.pk-list {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
.pk-row {
  display: flex;
  align-items: flex-start;
  gap: var(--ds-space-3);
  padding: var(--ds-space-3);
  border: 1px solid var(--ds-border-subtle);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-subtle);
}
.pk-row-icon {
  flex: none;
  margin-top: 2px;
  color: var(--azul-principal);
}
.pk-row-info {
  flex: 1;
  min-width: 0;
}
.pk-row-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ds-space-2);
}
.pk-row-title strong {
  color: var(--ds-text);
  font-size: var(--ds-font-md);
  font-weight: 600;
  overflow-wrap: anywhere;
}
.pk-row-meta {
  margin: 2px 0 0;
  color: var(--ds-text-muted);
  font-size: var(--ds-font-sm);
  line-height: 1.4;
}
.pk-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: var(--ds-radius-full);
  background: var(--ds-surface-muted);
  color: var(--ds-text-muted);
  font-size: var(--ds-font-xs);
  font-weight: 600;
  line-height: 1.4;
}
.pk-badge.is-synced {
  background: var(--ds-success-bg);
  color: var(--ds-success-text);
  box-shadow: inset 0 0 0 1px var(--ds-success-border);
}
.pk-row-actions {
  display: flex;
  flex: none;
  gap: var(--ds-space-1);
}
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

/* Confirmação de identidade */
.pk-confirm {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--ds-space-3);
  padding: var(--ds-space-4);
  border: 1px solid var(--ds-border);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-subtle);
}
.pk-confirm-title {
  display: flex;
  align-items: flex-start;
  gap: var(--ds-space-2);
  margin: 0;
  color: var(--ds-text-secondary);
  font-size: var(--ds-font-base);
  line-height: 1.45;
}
.pk-confirm-title svg {
  flex: none;
  margin-top: 2px;
  color: var(--ds-border-focus);
}
.pk-confirm-password {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-2);
  width: 100%;
}
.pk-confirm-actions {
  display: flex;
  gap: var(--ds-space-2);
}

/* Rodapé */
.pk-footnote {
  display: flex;
  align-items: flex-start;
  gap: var(--ds-space-2);
  margin: 0;
  padding-top: var(--ds-space-3);
  border-top: 1px solid var(--ds-border-subtle);
  color: var(--ds-text-muted);
  font-size: var(--ds-font-sm);
  line-height: 1.45;
}
.pk-footnote svg {
  flex: none;
  margin-top: 2px;
}

/* Vazio e carregando */
.pk-empty {
  padding: var(--ds-space-5) 0;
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
.pk-skeleton-line {
  display: block;
  height: 14px;
  width: 45%;
  border-radius: 6px;
  background: var(--ds-surface-muted);
}
.pk-skeleton-line.is-short {
  width: 70%;
  height: 12px;
  margin-top: 8px;
}

/* Celular: alvos de toque de 44px+, ações com rótulo em linha própria. */
@media (max-width: 600px) {
  .pk-row {
    flex-wrap: wrap;
  }
  .pk-row-info {
    flex-basis: calc(100% - 18px - var(--ds-space-3));
  }
  .pk-row-actions {
    width: 100%;
  }
  .pk-row-actions :deep(.app-button) {
    flex: 1;
    min-height: 44px;
  }
  .pk-action-label {
    display: inline;
  }
  .pk-confirm-actions :deep(.app-button) {
    flex: 1;
    min-height: 44px;
  }
  .pk-confirm :deep(.app-button) {
    width: 100%;
    min-height: 44px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .pk-banner,
  .pk-confirm {
    transition: none;
  }
}
</style>

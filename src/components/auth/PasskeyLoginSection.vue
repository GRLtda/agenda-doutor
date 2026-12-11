<script setup>
/**
 * Bloco "Entrar com chave de acesso" das telas de acesso.
 *
 * - Só aparece quando o recurso está ativo no ambiente E o navegador suporta WebAuthn
 *   (biometria, rosto, PIN ou chave física). Caso contrário some: o login por
 *   e-mail/senha segue normal, sem poluir a tela.
 * - Cerimônia inteira na própria página: o navegador/messenger do dispositivo pede a
 *   biometria, a API abre a sessão e ESTE COMPONENTE salva os tokens
 *   (`authStore.loginWithTokens`), igual ao retorno do login social. Só então emite
 *   `success` para a tela decidir o destino — sem a sessão salva o guard devolveria
 *   para o login.
 * - Todo erro vira mensagem amigável inline (nunca toast, nunca texto técnico).
 */
import { onMounted, ref, computed } from 'vue'
import { Fingerprint } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { passkeyLogin, usePasskeyStatus, deviceSupportsPasskeys, getPasskeyErrorMessage } from '@/composables/usePasskeys'

const props = defineProps({
  // Bloqueia enquanto o formulário principal está enviando.
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits(['success', 'error'])

const { status, load } = usePasskeyStatus()
const authStore = useAuthStore()
const isLoading = ref(false)
const errorState = ref(null) // { code, message, action }
const supported = ref(true)

const visible = computed(() => status.value.enabled && supported.value)

onMounted(async () => {
  supported.value = deviceSupportsPasskeys()
  await load()
})

async function handleClick() {
  if (isLoading.value || props.disabled) return
  errorState.value = null
  isLoading.value = true

  const result = await passkeyLogin()

  if (!result.ok) {
    isLoading.value = false
    errorState.value = result.error
    emit('error', result.error)
    return
  }

  // A biometria passou; agora a sessão abre de verdade (mesmo caminho do login por senha).
  // Só emite "success" com a sessão salva — sem isso o guard devolveria para o login.
  const session = await authStore.loginWithTokens(result.tokens)
  if (!session.success) {
    isLoading.value = false
    errorState.value = { code: 'unknown', message: getPasskeyErrorMessage('unknown'), action: 'retry', fields: {} }
    emit('error', errorState.value)
    return
  }
  isLoading.value = false
  emit('success')
}
</script>

<template>
  <section v-if="visible" class="passkey-login-section" aria-label="Entrar com chave de acesso">
    <button
      type="button"
      class="passkey-button"
      :class="{ 'is-loading': isLoading }"
      :disabled="disabled || isLoading"
      :aria-busy="isLoading ? 'true' : 'false'"
      @click="handleClick"
    >
      <Fingerprint class="passkey-icon" :size="20" aria-hidden="true" />
      <span>{{ isLoading ? 'Confirmando no dispositivo...' : 'Entrar com chave de acesso' }}</span>
    </button>

    <p v-if="errorState" class="passkey-error" role="alert" aria-live="assertive">
      <Fingerprint :size="16" aria-hidden="true" />
      <span>{{ errorState.message || getPasskeyErrorMessage(errorState.code) }}</span>
    </p>
  </section>
</template>

<style scoped>
.passkey-login-section {
  /* Junto ao bloco de provedores: a mesma folga da lista de botões sociais. */
  margin-top: var(--ds-space-2);
}
/* Mesma altura, raio e estados do botão de provedor (SocialLoginButton) e do AppButton lg. */
.passkey-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  height: var(--ds-control-height-lg);
  padding: 0 12px;
  border: 1px solid var(--ds-border-control);
  border-radius: var(--ds-radius-sm);
  background: var(--ds-surface);
  color: var(--ds-text);
  font: inherit;
  font-size: 1rem;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  box-shadow: var(--ds-shadow-xs);
  transition:
    background-color var(--ds-duration-base) var(--ds-ease),
    border-color var(--ds-duration-base) var(--ds-ease),
    box-shadow var(--ds-duration-base) var(--ds-ease),
    transform var(--ds-duration-fast) var(--ds-ease);
}
.passkey-button:hover:not(:disabled) {
  background: var(--ds-surface-subtle);
  border-color: var(--ds-border-control-hover);
  box-shadow: var(--ds-shadow-sm);
}
.passkey-button:active:not(:disabled) {
  background: var(--ds-surface-muted);
  box-shadow: none;
  transform: scale(0.99);
}
.passkey-button:focus-visible {
  outline: 2px solid var(--ds-border-focus);
  outline-offset: 2px;
}
.passkey-button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
  box-shadow: none;
}
.passkey-button.is-loading:disabled {
  cursor: progress;
  opacity: 1;
  color: var(--ds-text-muted);
  background: var(--ds-surface-subtle);
}
.passkey-icon {
  flex: none;
}
.passkey-error {
  display: flex;
  align-items: flex-start;
  gap: var(--ds-space-2);
  margin: var(--ds-space-3) 0 0;
  color: var(--ds-danger-text);
  font-size: var(--ds-font-sm);
  line-height: 1.45;
}
.passkey-error svg {
  flex: none;
  margin-top: 2px;
}

/* Toque mínimo de 44px no celular. */
@media (max-width: 900px) {
  .passkey-button {
    min-height: 44px;
    height: 52px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .passkey-button {
    transition: none;
  }
  .passkey-button:active:not(:disabled) {
    transform: none;
  }
}
</style>

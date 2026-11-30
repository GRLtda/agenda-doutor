<script setup>
import { AlertCircle, ArrowRight, Info, MessageCircle, RefreshCw, ServerCrash, ShieldAlert, Timer, WifiOff } from 'lucide-vue-next'

// Aviso padrão do onboarding (contrato em src/utils/onboardingErrors.js).
// Emite `action` com o nome da ação escolhida; cada etapa decide o que fazer.
defineProps({
  notice: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  retryAfter: { type: Number, default: 0 },
})
const emit = defineEmits(['action'])
const icons = { wifi: WifiOff, server: ServerCrash, clock: Timer, shield: ShieldAlert, info: Info, alert: AlertCircle }
const labels = {
  retry: 'Tentar novamente',
  support: 'Falar com o suporte',
  login: 'Entrar novamente',
  panel: 'Ir para o painel',
  skip_photo: 'Continuar sem foto',
  update_card: 'Atualizar cartão',
}
</script>

<template>
  <div class="ob-notice" :class="notice.kind" :role="notice.kind === 'info' ? 'status' : 'alert'" tabindex="-1">
    <span class="ob-notice-ico"><component :is="icons[notice.icon] || AlertCircle" :size="20" aria-hidden="true" /></span>
    <div class="ob-notice-body">
      <strong>{{ notice.title }}</strong>
      <p class="error-message">{{ notice.message }}</p>
      <div v-if="notice.actions?.length" class="ob-notice-act">
        <button
          v-for="action in notice.actions"
          :key="action"
          type="button"
          class="ob-notice-btn"
          :disabled="busy || (action === 'retry' && retryAfter > 0)"
          @click="emit('action', action)"
        >
          <RefreshCw v-if="action === 'retry'" :size="15" aria-hidden="true" />
          <MessageCircle v-else-if="action === 'support'" :size="15" aria-hidden="true" />
          <span>{{ action === 'retry' && retryAfter > 0 ? `Tentar novamente em ${retryAfter}s` : labels[action] }}</span>
          <ArrowRight v-if="action === 'panel'" :size="15" aria-hidden="true" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ob-notice-body { min-width: 0; }
.ob-notice-body .error-message { margin: 3px 0 0; font-size: 14px; line-height: 1.45; color: inherit; text-align: left; }
</style>

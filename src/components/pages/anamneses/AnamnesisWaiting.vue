<script setup>
// Anamnese sem resposta: quando saiu, quando vence, copiar o link e enviar de novo.
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import CopyLinkButton from '@/components/global/CopyLinkButton.vue'
import { formatDate } from '@/utils/format'
defineProps({
  isExpired: Boolean,
  sentAt: { type: [String, Date], default: null },
  expiresAt: { type: [String, Date], default: null },
  link: { type: String, default: '' }, // vazio: sem o botão de copiar
  canResend: Boolean,
  isQuiet: Boolean, // a tela já tem um botão principal: enviar de novo fica branco
  disabled: Boolean,
  loading: Boolean,
})
defineEmits(['resend'])
</script>

<template>
  <div class="unanswered ds-enter">
    <strong>{{ isExpired ? 'O paciente não respondeu a tempo' : 'Esperando o paciente responder' }}</strong>
    <ol :class="{ late: isExpired }">
      <li><small>Enviada</small><b>{{ formatDate(sentAt) }}</b></li>
      <li><small>{{ isExpired ? 'Venceu' : 'Vence' }}</small><b>{{ formatDate(expiresAt) }}</b></li>
    </ol>
    <slot />
    <div v-if="canResend || (link && !isExpired)" class="again">
      <CopyLinkButton v-if="link && !isExpired" :link="link" />
      <AppButton v-if="canResend" size="sm" :variant="isExpired && !isQuiet ? 'primary' : 'outline'" :disabled="disabled" :loading="loading" @click="$emit('resend')"><AnimatedIcon name="send" :size="16" />Enviar de novo</AppButton>
    </div>
  </div>
</template>

<style scoped>
.unanswered { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ds-space-3); padding: var(--ds-space-6, 32px) var(--ds-space-4); text-align: center; }
strong { font-size: var(--ds-font-base); font-weight: 600; }
.again { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--ds-space-2); }
ol { display: grid; grid-template-columns: repeat(2, 130px); margin: var(--ds-space-1) 0 var(--ds-space-2); padding: 0; list-style: none; }
ol li { position: relative; display: grid; gap: 2px; padding-top: 20px; }
ol li::before { content: ''; position: absolute; z-index: 1; top: 0; left: calc(50% - 6px); box-sizing: border-box; width: 12px; height: 12px; border: 3px solid var(--ds-emerald-500); border-radius: 50%; }
ol li:last-child::before { border: 2px dashed var(--ds-amber-500); }
ol.late li:last-child::before { border: 3px solid var(--ds-slate-400); }
ol li:first-child::after { content: ''; position: absolute; top: 5px; left: calc(50% + 10px); width: calc(100% - 20px); height: 2px; background: var(--ds-border); }
ol small { font-size: var(--ds-font-xs); color: var(--ds-text-muted); }
ol b { font-size: var(--ds-font-sm); font-weight: 600; font-variant-numeric: tabular-nums; }
</style>

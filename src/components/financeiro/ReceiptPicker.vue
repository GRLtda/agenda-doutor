<script setup>
/** Escolha do comprovante da baixa (PDF ou imagem). Só escolhe e confere: quem envia é a tela. */
import { ref } from 'vue'
import { Paperclip } from 'lucide-vue-next'
import AppButton from '@/components/global/AppButton.vue'

defineProps({
  label: { type: String, default: 'Anexar comprovante' },
  loading: { type: Boolean, default: false },
})
const emit = defineEmits(['select'])

const MAX_BYTES = 10 * 1024 * 1024
const TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
const input = ref(null)
const error = ref('')

function choose(event) {
  const [file] = event.target.files || []
  event.target.value = ''
  if (!file) return
  error.value = ''
  if (!TYPES.includes(file.type)) error.value = 'O comprovante precisa ser PDF, PNG, JPG ou WEBP.'
  else if (file.size > MAX_BYTES) error.value = 'O comprovante passa de 10 MB. Envie um arquivo menor.'
  else emit('select', file)
}
</script>

<template>
  <div class="receipt-picker">
    <input ref="input" type="file" :accept="TYPES.join(',')" hidden aria-label="Arquivo do comprovante" @change="choose" />
    <AppButton type="button" variant="outline" size="sm" :loading="loading" @click="input.click()">
      <Paperclip :size="14" /> {{ label }}
    </AppButton>
    <span v-if="error" class="receipt-error" role="alert">{{ error }}</span>
  </div>
</template>

<style scoped>
.receipt-picker { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.receipt-error { font-size: 0.8125rem; color: var(--ds-red-600); }
</style>

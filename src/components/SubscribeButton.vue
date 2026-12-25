<script setup>
import { ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useToast } from '@/lib/toast'

const authStore = useAuthStore()
const toast = useToast()
const isLoading = ref(false)

async function handleSubscribe() {
  isLoading.value = true
  try {
    const result = await authStore.subscribe()
    if (!result.success) {
      toast.error(result.error || 'O pagamento não foi aberto. Tente de novo em instantes.')
    }
  } catch (error) {
    toast.error('O pagamento não foi aberto porque a conexão caiu. Confira a internet e tente de novo.')
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <button
    @click="handleSubscribe"
    :disabled="isLoading"
    class="subscribe-btn"
  >
    <span v-if="isLoading">Processando...</span>
    <span v-else>Assinar Agora</span>
  </button>
</template>

<style scoped>
.subscribe-btn {
  background-color: var(--primary-color, var(--azul-principal));
  color: white;
  border: none;
  padding: 0.75rem 1.5rem;
  border-radius: 0.5rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.2s;
}

.subscribe-btn:hover {
  background-color: var(--primary-color-dark, var(--ds-brand-700));
}

.subscribe-btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}
</style>

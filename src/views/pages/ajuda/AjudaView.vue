<script setup>
import { computed } from 'vue'
import { MessageCircle } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import AppButton from '@/components/global/AppButton.vue'
import TutorialLibrary from '@/features/tutorials/components/TutorialLibrary.vue'

const auth = useAuthStore()
const userId = computed(() => String(auth.user?._id || auth.user?.id || ''))
function support() {
  window.open('https://wa.me/5511921923978', '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <div class="learning-page">
    <header class="learning-header">
      <div>
        <h1 class="title">Aprenda a usar o Agenda Doutor</h1>
        <p class="subtitle">
          Vídeos para facilitar o dia a dia da sua clínica.
        </p>
      </div>
      <AppButton variant="outline" @click="support"
        ><MessageCircle :size="16" aria-hidden="true" /> Suporte pelo WhatsApp</AppButton
      >
    </header>
    <div class="learning-content">
      <TutorialLibrary :user-id="userId" />
    </div>
  </div>
</template>

<style scoped>
.learning-page {
  width: 100%;
  min-width: 0;
  color: var(--ds-text);
}
.learning-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 24px;
  padding: 8px 0 0;
}
.title {
  font-size: 2rem;
  font-weight: 700;
  margin: 0 0 0.25rem;
}
.subtitle {
  color: var(--cinza-texto);
  margin: 0;
}
.learning-content {
  min-width: 0;
}
@media (max-width: 520px) {
  .learning-header {
    padding-bottom: 0;
    gap: 16px;
  }
}
</style>

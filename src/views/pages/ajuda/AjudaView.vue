<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { BookOpen, LifeBuoy, MessageCircle, Video } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import AppButton from '@/components/global/AppButton.vue'
import AppTabs from '@/components/global/AppTabs.vue'
import TutorialLibrary from '@/features/tutorials/components/TutorialLibrary.vue'
import HelpFaq from '@/features/tutorials/components/HelpFaq.vue'

const route = useRoute(),
  router = useRouter(),
  auth = useAuthStore()
const tab = computed({
  get: () => (route.query.aba === 'perguntas' ? 'perguntas' : 'tutoriais'),
  set: (value) =>
    router.push({
      name: 'ajuda',
      query: {
        ...route.query,
        aba: value === 'perguntas' ? 'perguntas' : undefined,
        aula: undefined,
      },
    }),
})
const userId = computed(() => String(auth.user?._id || auth.user?.id || ''))
const tabs = [
  { label: 'Vídeos', value: 'tutoriais', icon: Video },
  { label: 'Perguntas frequentes', value: 'perguntas', icon: MessageCircle },
]
function support() {
  window.open('https://wa.me/5511921923978', '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <div class="learning-page">
    <header class="learning-header">
      <div>
        <p class="page-eyebrow"><BookOpen :size="15" aria-hidden="true" /> Central de ajuda</p>
        <h1>Aprenda a usar o Agenda Doutor</h1>
        <p class="page-description">
          Vídeos e respostas para facilitar o dia a dia da sua clínica.
        </p>
      </div>
      <AppButton variant="outline" @click="support"
        ><LifeBuoy :size="16" aria-hidden="true" /> Falar com o suporte</AppButton
      >
    </header>
    <div class="learning-content">
      <div class="help-tabs"><AppTabs v-model="tab" :items="tabs" /></div>
      <TutorialLibrary v-if="tab === 'tutoriais'" :user-id="userId" /><HelpFaq v-else />
    </div>
  </div>
</template>

<style scoped>
.learning-page {
  width: 100%;
  max-width: 1440px;
  min-width: 0;
  color: var(--ds-text);
}
.learning-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 24px;
  padding: 8px 0 32px;
}
.page-eyebrow {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 12px;
  font-size: 0.8125rem;
  color: var(--ds-text-muted);
}
.page-eyebrow svg {
  color: var(--azul-principal);
}
h1 {
  font-size: var(--ds-font-2xl);
  font-weight: 600;
  letter-spacing: -0.035em;
  line-height: 1.2;
  margin: 0 0 12px;
}
.page-description {
  color: var(--ds-text-muted);
  font-size: 0.9375rem;
  margin: 0;
  line-height: 1.7;
}
.help-tabs {
  max-width: 430px;
}
.learning-content {
  min-width: 0;
}
@media (max-width: 520px) {
  .learning-header {
    padding-bottom: 24px;
    gap: 16px;
  }
  .help-tabs {
    max-width: 100%;
  }
}
</style>

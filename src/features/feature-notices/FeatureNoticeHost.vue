<script setup lang="ts">
/** Mostra o próximo aviso do catálogo. Montado uma única vez, no DefaultLayout (docs/avisos-funcionalidades.md). */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FeatureBalloon from '@/components/global/FeatureBalloon.vue'
import { useFeatureNoticesStore } from '@/stores/featureNotices'

/** `paused`: algo já ocupa a tela (menu do celular, Configurações, perfil). */
defineProps<{ paused?: boolean }>()

const store = useFeatureNoticesStore()
const route = useRoute()
const router = useRouter()

const isMobile = ref(false)
let media: MediaQueryList | null = null
const syncViewport = () => { isMobile.value = Boolean(media?.matches) }

onMounted(() => {
  media = window.matchMedia('(max-width: 1024px)')
  syncViewport()
  media.addEventListener('change', syncViewport)
})
onBeforeUnmount(() => media?.removeEventListener('change', syncViewport))

// Quem não tem aviso para ver nem consulta a API.
watch(() => store.eligible.length > 0, (hasNotices) => { if (hasNotices) void store.load() }, { immediate: true })

const notice = computed(() => store.balloon)

function openFeature(): void {
  const current = notice.value
  if (!current) return
  void store.open(current.key)
  void router.push(current.to.path ? current.to : { query: { ...route.query, ...current.to.query } })
}
</script>

<template>
  <FeatureBalloon
    v-if="notice && !paused"
    :key="notice.key"
    :anchor="isMobile ? notice.anchor.mobile : notice.anchor.desktop"
    :placement="isMobile ? 'bottom' : 'right'"
    :icon="notice.icon"
    :title="notice.title"
    :text="notice.text"
    :action-label="notice.actionLabel"
    @action="openFeature"
    @dismiss="store.dismiss(notice.key)"
  />
</template>

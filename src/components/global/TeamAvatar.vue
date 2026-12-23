<script setup>
// Avatar de quem é ou já foi da equipe: foto, inicial ou, para quem saiu, ícone em fundo cinza (docs/equipe.md#avatar-da-equipe).
import { computed, ref } from 'vue'
import { UserMinus } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { useClinicStore } from '@/stores/clinic'

const FORMER_LABEL = 'Não faz mais parte da equipe'

const props = defineProps({
  // { _id, name, photoUrl | profilePhotoUrl?, isFormer? }. Só com _id e nome, a foto e a situação vêm da equipe atual.
  person: { type: Object, default: null },
  size: { type: Number, default: 30 },
})

const authStore = useAuthStore()
const clinicStore = useClinicStore()

const id = computed(() => String(props.person?._id || props.person?.id || ''))
const isSelf = computed(() => !!id.value && id.value === String(authStore.user?._id || ''))
const member = computed(() => clinicStore.currentClinic?.staff?.find((item) => String(item._id) === id.value))

const isFormer = computed(() => {
  if (typeof props.person?.isFormer === 'boolean') return props.person.isFormer
  // Sem a equipe carregada não dá para afirmar que a pessoa saiu.
  return !!id.value && !!clinicStore.currentClinic?.staff?.length && !member.value && !isSelf.value
})

const failedUrl = ref(null)
const photo = computed(() => {
  if (isFormer.value) return null
  const url = props.person?.photoUrl || props.person?.profilePhotoUrl
    || (isSelf.value && authStore.user?.profilePhotoUrl) || member.value?.profilePhotoUrl
  return url && url !== failedUrl.value ? url : null
})
const initial = computed(() => (props.person?.name || '').trim().charAt(0).toUpperCase() || '?')
const style = computed(() => ({ width: `${props.size}px`, height: `${props.size}px`, fontSize: `${Math.max(9, Math.round(props.size * 0.4))}px` }))
</script>

<template>
  <span v-if="isFormer" class="team-avatar is-former" :style="style" role="img" :aria-label="FORMER_LABEL" :title="FORMER_LABEL">
    <UserMinus :size="Math.max(10, Math.round(size * 0.5))" :stroke-width="1.75" aria-hidden="true" />
  </span>
  <span v-else class="team-avatar" :style="style" aria-hidden="true">
    <img v-if="photo" :src="photo" alt="" @error="failedUrl = photo" />
    <template v-else>{{ initial }}</template>
  </span>
</template>

<style scoped>
.team-avatar {
  align-items: center;
  background: var(--ds-surface-brand);
  border-radius: var(--ds-radius-full);
  color: var(--azul-principal);
  display: inline-flex;
  flex-shrink: 0;
  font-weight: 600;
  justify-content: center;
  line-height: 1;
  overflow: hidden;
}
.team-avatar.is-former {
  background: var(--ds-border);
  color: var(--ds-text-muted);
}
.team-avatar img {
  height: 100%;
  object-fit: cover;
  width: 100%;
}
</style>

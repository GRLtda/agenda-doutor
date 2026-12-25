<script setup lang="ts">
// SÓ PRÉVIA: a faixa fixa com Clínica e CRM. Volta para a última tela aberta em cada área.
import { computed, reactive, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-vue-next'
import AppIcon from '@/components/global/AppIcon.vue'
import { useChatStore } from '@/stores/chat'
import { area, isCrmPath } from './menuIdeas'
import type { Area } from './menuIdeas'

defineProps<{ collapsed: boolean; hover: boolean }>()
const emit = defineEmits<{ toggle: []; peek: [] }>()
const route = useRoute()
const router = useRouter()
const chat = useChatStore()
const last = reactive<Record<Area, string>>({ clinica: '/atendimentos', crm: '/marketing/chat' })
const current = computed<Area>(() => (isCrmPath(route.path) ? 'crm' : 'clinica'))
const unread = computed(() => Number(chat.unreadBadge) || 0)
const areas: { key: Area; label: string; icon: string }[] = [{ key: 'clinica', label: 'Clínica', icon: 'stethoscope' }, { key: 'crm', label: 'CRM', icon: 'chat' }]
watch(() => route.path, path => { if (path === '/') return; area.value = current.value; last[current.value] = path }, { immediate: true })

function show(key: Area) { area.value = key; emit('peek') }
function choose(key: Area) {
  if (key === current.value) show(key)
  else router.push(last[key])
}
</script>

<template>
  <nav class="rail" aria-label="Áreas do sistema">
    <button v-for="item in areas" :key="item.key" type="button" class="rail__item" :class="{ 'is-active': current === item.key }" :aria-current="current === item.key || undefined" :aria-label="item.label" :title="item.label" @mouseenter="hover && show(item.key)" @click="choose(item.key)">
      <AppIcon :name="item.icon" :size="20" /><b v-if="item.key === 'crm' && unread" :aria-label="`${unread} mensagens não lidas`">{{ unread > 99 ? '99+' : unread }}</b>
    </button>
    <button type="button" class="rail__item rail__toggle" :title="collapsed ? 'Abrir menu' : 'Minimizar menu'" :aria-label="collapsed ? 'Abrir menu' : 'Minimizar menu'" :aria-expanded="!collapsed" @click="emit('toggle')"><component :is="collapsed ? PanelLeftOpen : PanelLeftClose" :size="20" /></button>
  </nav>
</template>

<style scoped>
.rail { position: relative; z-index: 2; display: flex; flex-shrink: 0; flex-direction: column; align-items: center; gap: 0.5rem; width: 60px; padding: 1.25rem 0 1rem; border-right: 1px solid var(--ds-slate-200); background: var(--branco); }
.rail__item { position: relative; display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; border: 0; border-radius: 0.625rem; background: none; color: var(--ds-slate-500); cursor: pointer; transition: background-color 0.2s ease; }
.rail__item:hover { background: var(--ds-slate-100); color: var(--azul-principal); }
.rail__item.is-active { background: var(--ds-indigo-50); color: var(--azul-principal); }
.rail__item:focus-visible { outline: 2px solid var(--azul-principal); outline-offset: 2px; }
.rail__item b { position: absolute; top: -4px; right: -6px; min-width: 20px; height: 20px; padding: 0 5px; border: 2px solid var(--branco); border-radius: 999px; background: var(--ds-red-500); font-size: 0.65rem; line-height: 16px; text-align: center; color: var(--branco); }
.rail__toggle { margin-top: auto; }
@media (max-width: 1024px) { .rail__toggle { display: none; } }
</style>

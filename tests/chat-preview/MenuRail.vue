<script setup lang="ts">
// SÓ PRÉVIA: a faixa com Clínica e CRM. Volta para a última tela aberta em cada área.
import { computed, reactive, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-vue-next'
import AppIcon from '@/components/global/AppIcon.vue'
import { useChatStore } from '@/stores/chat'
import { area, isCrmPath } from './menuIdeas'
import type { Area } from './menuIdeas'

const props = defineProps<{ look: number; collapsed: boolean }>()
const emit = defineEmits<{ toggle: [] }>()
const route = useRoute()
const router = useRouter()
const chat = useChatStore()
const last = reactive<Record<Area, string>>({ clinica: '/atendimentos', crm: '/marketing/chat' })
const unread = computed(() => Number(chat.unreadBadge) || 0)
const areas: { key: Area; label: string; icon: string }[] = [{ key: 'clinica', label: 'Clínica', icon: 'stethoscope' }, { key: 'crm', label: 'CRM', icon: 'chat' }]
watch(() => route.path, path => { if (path === '/') return; area.value = isCrmPath(path) ? 'crm' : 'clinica'; last[area.value] = path }, { immediate: true })

// Bola da área aberta abre e fecha o menu; a outra troca de área e deixa o menu aberto no modelo 1.
function choose(key: Area) {
  if (key === area.value) { emit('toggle'); return }
  router.push(last[key])
  if (props.look === 1 && props.collapsed) emit('toggle')
}
</script>

<template>
  <nav class="rail" :class="[`is-look-${look}`, { 'is-collapsed': collapsed }]" aria-label="Áreas do sistema">
    <button v-for="item in areas" :key="item.key" type="button" class="rail__item" :class="{ 'is-active': area === item.key }" :aria-current="area === item.key || undefined" :aria-label="item.label" :title="look === 3 ? item.label : undefined" @click="choose(item.key)">
      <span class="rail__ball"><AppIcon :name="item.icon" :size="look === 3 ? 20 : 22" /><b v-if="item.key === 'crm' && unread" :aria-label="`${unread} mensagens não lidas`">{{ unread > 99 ? '99+' : unread }}</b></span>
      <span v-if="look !== 3" class="rail__label">{{ item.label }}</span>
    </button>
    <button type="button" class="rail__toggle" :title="collapsed ? 'Abrir menu' : 'Fechar menu'" :aria-label="collapsed ? 'Abrir menu' : 'Fechar menu'" @click="emit('toggle')"><component :is="collapsed ? PanelLeftOpen : PanelLeftClose" :size="20" /></button>
  </nav>
</template>

<style scoped>
.rail { --rail-bg: var(--ds-slate-50); --rail-text: var(--ds-slate-500); --rail-on: var(--azul-principal); display: flex; flex-shrink: 0; flex-direction: column; gap: 0.75rem; width: 72px; padding: 1.25rem 0 1rem; border-right: 1px solid var(--ds-slate-200); background: var(--rail-bg); }
.rail__item { position: relative; display: flex; flex-direction: column; align-items: center; gap: 0.25rem; border: 0; background: none; cursor: pointer; color: var(--rail-text); }
.rail__item::before { content: ''; position: absolute; top: 24px; left: 0; width: 4px; height: 0; border-radius: 0 4px 4px 0; background: var(--rail-on); transform: translateY(-50%); transition: height 0.2s ease; }
.rail__item:hover::before { height: 16px; }
.rail__item.is-active::before { height: 32px; }
.rail__ball { position: relative; display: flex; align-items: center; justify-content: center; width: 48px; height: 48px; border: 1px solid var(--ds-slate-200); border-radius: 50%; background: var(--branco); transition: all 0.2s ease; }
.rail__item:hover .rail__ball, .rail__item.is-active .rail__ball { border-radius: 16px; }
.rail__item.is-active .rail__ball { border-color: var(--azul-principal); background: var(--azul-principal); color: var(--branco); }
.rail__ball b { position: absolute; top: -4px; right: -6px; min-width: 20px; height: 20px; padding: 0 5px; border: 2px solid var(--rail-bg); border-radius: 999px; background: var(--ds-red-500); font-size: 0.65rem; line-height: 16px; text-align: center; color: var(--branco); }
.rail__label { font-size: 0.7rem; font-weight: 600; }
.rail__item.is-active .rail__label { color: var(--rail-on); }
.rail__toggle { display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; margin: auto auto 0; border: 0; border-radius: 0.5rem; background: none; color: var(--rail-text); cursor: pointer; }
.rail__toggle:hover { background: color-mix(in srgb, var(--rail-on) 12%, transparent); color: var(--rail-on); }
.rail__item:focus-visible, .rail__toggle:focus-visible { outline: 2px solid var(--rail-on); outline-offset: -2px; }

.is-look-2 { --rail-bg: var(--azul-principal); --rail-text: color-mix(in srgb, var(--branco) 80%, transparent); --rail-on: var(--branco); border-right: 0; }
.is-look-2 .rail__ball { border-color: transparent; background: color-mix(in srgb, var(--branco) 16%, transparent); color: var(--branco); }
.is-look-2 .rail__item.is-active .rail__ball { border-color: var(--branco); background: var(--branco); color: var(--azul-principal); }

.is-look-3 { --rail-bg: var(--branco); gap: 0.5rem; width: 60px; }
.is-look-3 .rail__item::before { display: none; }
.is-look-3 .rail__ball { width: 40px; height: 40px; border-color: transparent; border-radius: 0.625rem; background: transparent; }
.is-look-3 .rail__item:hover .rail__ball { border-radius: 0.625rem; background: var(--ds-slate-100); }
.is-look-3 .rail__item.is-active .rail__ball { border-color: transparent; border-radius: 0.625rem; background: var(--ds-indigo-50); color: var(--azul-principal); }
@media (min-width: 1025px) {
  .is-look-3.is-collapsed { width: 72px; padding-bottom: 0.75rem; border-right: 0; border-bottom: 1px solid var(--ds-slate-200); }
  .is-look-3.is-collapsed .rail__toggle { margin-top: 0; }
}
@media (max-width: 1024px) { .rail__toggle { display: none; } }
</style>

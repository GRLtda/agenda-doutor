<script setup>
// Filtro por profissional: botão com funil que abre a lista de nomes. Com alguém escolhido, o botão mostra quem é.
import { computed, ref } from 'vue'
import { Check, X } from 'lucide-vue-next'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import TeamAvatar from '@/components/global/TeamAvatar.vue'
const props = defineProps({ doctors: { type: Array, required: true } }) // { value, label, image, isFormer }
const selected = defineModel({ type: String, default: '' })
const open = ref(false)
// Sem o "Dr." na frente, senão a inicial de todo mundo seria D.
const people = computed(() => props.doctors.map(({ value, label, image, isFormer }) => ({ value, label, person: { _id: value, name: label.replace(/^(dra?|prof[aª]?)\.?\s+/i, ''), photoUrl: image, isFormer } })))
const current = computed(() => people.value.find(({ value }) => value === selected.value))
function choose(value) { selected.value = value; open.value = false }
</script>

<template>
  <div class="filter" :class="{ 'is-on': current }">
    <PopoverRoot v-model:open="open">
      <PopoverTrigger as-child>
        <AppButton size="sm" variant="outline" class="trigger" :aria-label="current ? `Filtro: ${current.label}` : 'Filtrar por profissional'"><AnimatedIcon name="filter" :size="16" /><span class="label">{{ current?.label || 'Filtrar' }}</span></AppButton>
      </PopoverTrigger>
      <PopoverPortal>
        <!-- O visual fica na caixa interna: a raiz do PopoverContent não recebe o CSS com escopo. -->
        <PopoverContent align="end" :side-offset="8" :collision-padding="12" style="z-index: 1200; outline: none" aria-label="Filtrar por profissional">
          <div class="menu">
            <p>Profissional</p>
            <button type="button" :aria-pressed="!selected" @click="choose('')"><span class="name">Todos</span><Check v-if="!selected" :size="16" /></button>
            <button v-for="item in people" :key="item.value" type="button" :aria-pressed="selected === item.value" @click="choose(item.value)"><TeamAvatar :person="item.person" :size="28" /><span class="name">{{ item.label }}</span><Check v-if="selected === item.value" :size="16" /></button>
          </div>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
    <AppButton v-if="current" size="sm" variant="outline" class="clear" aria-label="Tirar filtro de profissional" @click="selected = ''"><X :size="16" /></AppButton>
  </div>
</template>

<style scoped>
.filter { display: flex; flex-shrink: 0; align-items: center; gap: 4px; }
.is-on .trigger { border-color: var(--azul-principal); background: var(--ds-surface-brand); color: var(--azul-principal); }
.label { max-width: 170px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.clear { width: var(--ds-control-height-sm); padding: 0; }
.menu { width: 260px; max-height: 340px; overflow-y: auto; padding: 6px; border: 1px solid var(--ds-border); border-radius: 16px; background: var(--ds-surface); box-shadow: var(--ds-shadow-xl); font-family: var(--fonte-principal); font-size: var(--ds-font-base); color: var(--ds-text); animation: menu-in var(--ds-duration-fast) var(--ds-ease-out); }
@keyframes menu-in { from { opacity: 0; transform: translateY(-4px) scale(.98); } }
.menu p { margin: 0; padding: 6px 10px; font-size: var(--ds-font-xs); font-weight: 600; color: var(--ds-text-muted); }
.menu button { border: 0; background: none; font: inherit; color: inherit; cursor: pointer; display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 6px 10px; border-radius: 10px; text-align: left; }
.menu button:focus-visible { outline: 2px solid var(--ds-border-focus); }
.menu button:hover { background: var(--ds-surface-subtle); }
.menu button[aria-pressed='true'] { font-weight: 500; }
.menu svg { flex-shrink: 0; color: var(--azul-principal); }
.name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (max-width: 768px) { .trigger, .clear { height: var(--ds-control-height-md); } .clear { width: var(--ds-control-height-md); } }
@media (max-width: 640px) { .label { max-width: 92px; } }
@media (prefers-reduced-motion: reduce) { .menu { animation: none; } }
</style>

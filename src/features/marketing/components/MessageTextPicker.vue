<script setup lang="ts">
// Escolha do texto de uma mensagem automática entre os modelos da clínica. No computador abre um menu; no celular, uma gaveta.
import { computed, ref, Teleport } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { PopoverAnchor, PopoverContent, PopoverPortal, PopoverRoot } from 'reka-ui'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import BottomSheet from '@/components/global/BottomSheet.vue'
import { plainText } from '@/features/chat/chatFormat'
import { sampleMessage, type MessageTemplate } from '../messagePreview'

defineProps<{ templates: MessageTemplate[]; clinicName: string; modelValue?: string; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [id: string]; create: [] }>()
const open = defineModel<boolean>('open', { default: false })
const isPhone = useMediaQuery('(max-width: 768px)')
const surface = computed(() => (isPhone.value ? BottomSheet : 'div'))
// O menu fica fora do botão: clicar no botão com ele aberto só fecha.
const trigger = ref<{ $el: HTMLElement } | null>(null)
function keepTrigger(event: Event) { if (trigger.value?.$el.contains(event.target as Node)) event.preventDefault() }
function choose(id: string) { open.value = false; emit('update:modelValue', id) }
</script>

<template>
  <PopoverRoot :open="open && !isPhone" @update:open="open = $event">
    <PopoverAnchor as-child>
      <AppButton ref="trigger" size="sm" variant="outline" :disabled="disabled" :aria-expanded="open" @click="open = !open"><AnimatedIcon name="transfer" :size="16" />{{ modelValue ? 'Trocar texto' : 'Escolher texto' }}</AppButton>
    </PopoverAnchor>
    <component :is="isPhone ? Teleport : PopoverPortal" to="body">
      <component
        :is="isPhone ? 'div' : PopoverContent"
        v-if="open"
        v-bind="isPhone ? {} : { align: 'end', sideOffset: 8, collisionPadding: 12, style: 'z-index: 12000; outline: none', 'aria-label': 'Escolher o texto', onInteractOutside: keepTrigger }"
      >
        <component :is="surface" v-bind="isPhone ? { title: 'Escolher o texto', onClose: () => (open = false) } : { class: 'menu' }">
          <div class="texts">
            <button v-for="template in templates" :key="template._id" type="button" :aria-pressed="template._id === modelValue" @click="choose(template._id)"><strong>{{ template.name }}</strong><small>{{ plainText(sampleMessage(template, clinicName).content) }}</small></button>
            <AppButton size="sm" variant="outline" class="create" @click="open = false; emit('create')"><AnimatedIcon name="add" :size="16" />Escrever um novo</AppButton>
          </div>
        </component>
      </component>
    </component>
  </PopoverRoot>
</template>

<style scoped>
.menu { overflow-y: auto; box-sizing: border-box; width: 380px; max-width: calc(100vw - 24px); max-height: min(460px, var(--reka-popover-content-available-height)); padding: var(--ds-space-2); border: 1px solid var(--ds-border); border-radius: 16px; background: var(--ds-surface); box-shadow: var(--ds-shadow-xl); }
.texts { display: grid; gap: 2px; font-family: var(--fonte-principal); color: var(--ds-text); }
button[aria-pressed] { display: block; min-width: 0; padding: 10px var(--ds-space-3); border: 0; border-radius: var(--ds-radius-sm); background: none; font: inherit; text-align: left; color: inherit; cursor: pointer; }
button[aria-pressed]:hover { background: var(--ds-surface-subtle); }
button[aria-pressed='true'], button[aria-pressed='true']:hover { background: var(--ds-surface-brand); }
button[aria-pressed='true'] strong { color: var(--azul-principal); }
button[aria-pressed]:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -2px; }
:is(strong, small) { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
strong { font-size: var(--ds-font-base); font-weight: 500; }
small { margin-top: 2px; font-size: var(--ds-font-sm); color: var(--ds-text-muted); }
.create { position: sticky; bottom: 0; margin-top: var(--ds-space-1); }
@media (max-width: 768px) { .create { position: static; height: var(--ds-control-height-md); } button[aria-pressed] { min-height: 56px; } }
</style>

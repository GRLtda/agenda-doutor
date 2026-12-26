<script setup>
// Um dia só: digita dd/mm/aaaa ou escolhe no mês (menu no computador, folha de baixo no celular).
// Entra e sai 'aaaa-mm-dd'; vazio ou incompleto sai ''. Documentação: docs/componentes-compartilhados.md#appdatefield
import { computed, onMounted, ref, useId, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { PopoverAnchor, PopoverContent, PopoverPortal, PopoverRoot } from 'reka-ui'
import AnimatedIcon from './AnimatedIcon.vue'
import BottomSheet from './BottomSheet.vue'
import CalendarMini from '@/components/pages/calendario/CalendarMini.vue'

const props = defineProps({
  label: { type: String, default: '' },
  ariaLabel: { type: String, default: '' }, // quando não há label à vista
  required: Boolean,
  disabled: Boolean,
  error: { type: String, default: '' },
  min: { type: String, default: '' }, // primeiro dia aceito, 'aaaa-mm-dd'
})
const model = defineModel({ type: String, default: '' })
const id = useId()

const parse = (value) => {
  const [, year, month, day] = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/) || []
  const date = year >= 1900 ? new Date(year, month - 1, day) : null
  return date?.getMonth() === month - 1 && date.getDate() === Number(day) ? date : null
}
const toModel = (date) => [String(date.getFullYear()).padStart(4, '0'), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
const toText = (value) => (parse(value) ? String(value).slice(0, 10).split('-').reverse().join('/') : '')
const date = computed(() => parse(model.value))

const text = ref(toText(model.value))
const wasLeft = ref(false) // só reclama depois de sair do campo
let sent = model.value
watch(model, (value) => { if (value !== sent) { text.value = toText(value); sent = value } })
function send(value) { sent = value; if (value !== model.value) model.value = value }
function type(event) {
  const isErasing = event.inputType?.startsWith('delete')
  const digits = event.target.value.replace(/\D/g, '').slice(0, 8)
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/')
  text.value = isErasing ? event.target.value.slice(0, 10) : parts + (digits.length === 2 || digits.length === 4 ? '/' : '')
  event.target.value = text.value
  wasLeft.value = false
  const typed = digits.length === 8 ? `${digits.slice(4)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}` : ''
  send(parse(typed) ? typed : '')
}
const shownError = computed(() => {
  if (wasLeft.value && text.value && !date.value) return 'Use uma data que exista, como 31/01/2027.'
  if (props.error) return props.error
  return wasLeft.value && date.value && props.min && model.value.slice(0, 10) < props.min ? `Escolha a partir de ${toText(props.min)}.` : ''
})
const firstDay = computed(() => parse(props.min) || undefined)

const open = ref(false)
const isPhone = useMediaQuery('(max-width: 768px)')
const root = ref(null)
const target = ref('body')
onMounted(() => { target.value = root.value?.closest('dialog') || 'body' })
function choose(day) {
  open.value = false
  wasLeft.value = false
  send(toModel(day))
  text.value = toText(sent)
}
// Clicar no botão com o menu aberto só fecha.
function keepButton(event) { if (root.value?.contains(event.target)) event.preventDefault() }
</script>

<template>
  <div ref="root" class="date-field">
    <label v-if="label" :for="id" class="label">{{ label }}<span v-if="required" aria-hidden="true"> *</span></label>
    <PopoverRoot :open="open && !isPhone" @update:open="open = $event">
      <PopoverAnchor as-child>
        <div class="control">
          <input
            :id="id" type="text" class="ds-control" :class="{ 'has-error': shownError }" inputmode="numeric" autocomplete="off" placeholder="dd/mm/aaaa"
            :value="text" :disabled="disabled" :aria-label="label ? undefined : ariaLabel || 'Data'" :aria-invalid="shownError ? 'true' : undefined" :aria-describedby="shownError ? `${id}-erro` : undefined"
            @input="type" @blur="wasLeft = true"
          >
          <button type="button" :disabled="disabled" title="Abrir calendário" :aria-label="`Abrir calendário${label ? `: ${label}` : ''}`" :aria-expanded="open" @click="open = !open"><AnimatedIcon name="calendar" :size="18" /></button>
        </div>
      </PopoverAnchor>
      <PopoverPortal :to="target">
        <!-- O visual fica na caixa interna: a raiz do PopoverContent não recebe o CSS com escopo. -->
        <PopoverContent align="end" :side-offset="8" :collision-padding="12" style="z-index: 12000; outline: none" :aria-label="label || ariaLabel || 'Data'" @interact-outside="keepButton">
          <div class="menu"><CalendarMini :min="firstDay" :model-value="date || new Date()" :blank="!date" free focus @update:model-value="choose" /></div>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
    <Teleport v-if="isPhone && open" :to="target">
      <BottomSheet :title="label || ariaLabel || 'Data'" @close="open = false"><div class="sheet"><CalendarMini :min="firstDay" :model-value="date || new Date()" :blank="!date" free focus @update:model-value="choose" /></div></BottomSheet>
    </Teleport>
    <p v-if="shownError" :id="`${id}-erro`" class="error error-message" role="alert">{{ shownError }}</p>
  </div>
</template>

<style scoped>
.date-field { min-width: 0; text-align: left; }
.label { display: block; margin-bottom: 0.5rem; font-size: 0.875rem; font-weight: 500; }
.label span { color: var(--ds-text-danger); }
.control { position: relative; }
input { width: 100%; height: var(--ds-control-height); padding: 0 48px 0 1rem; font-size: 1rem; font-variant-numeric: tabular-nums; }
button { position: absolute; top: 50%; right: 2px; display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: var(--ds-radius-control); background: none; color: var(--ds-text-muted); transform: translateY(-50%); cursor: pointer; }
button:hover:not(:disabled) { color: var(--ds-text); }
button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: -4px; }
button:disabled { cursor: not-allowed; opacity: .5; }
.error { margin: 0.375rem 0 0; font-size: 0.75rem; font-weight: 500; color: var(--ds-text-danger); }
.menu { --day: min(40px, calc((100vw - 58px) / 7)); padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: var(--ds-radius-lg); background: var(--ds-surface); box-shadow: var(--ds-shadow-xl); font-family: var(--fonte-principal); color: var(--ds-text); animation: menu-in var(--ds-duration-fast) var(--ds-ease-out); }
.sheet { --day: calc((100vw - 32px) / 7); --day-height: 44px; padding-bottom: var(--ds-space-4); font-family: var(--fonte-principal); color: var(--ds-text); }
@keyframes menu-in { from { opacity: 0; transform: translateY(-4px) scale(.98); } }
@media (prefers-reduced-motion: reduce) { .menu { animation: none; } }
</style>

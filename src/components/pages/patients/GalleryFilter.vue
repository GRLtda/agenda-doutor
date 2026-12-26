<script setup>
// Botão "Filtrar" da galeria: tags, quando e tipo num lugar só. No computador abre um menu; no celular, uma gaveta.
import { computed, ref, Teleport, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { PopoverAnchor, PopoverContent, PopoverPortal, PopoverRoot } from 'reka-ui'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppPeriodMonth from '@/components/global/AppPeriodMonth.vue'
import BottomSheet from '@/components/global/BottomSheet.vue'
import { periodLabel } from '@/utils/periodLabel'

const props = defineProps({
  tagOptions: { type: Array, default: () => [] }, // { value, label }
  typeOptions: { type: Array, default: () => [] }, // { value, label }; vazio esconde a parte
  count: { type: Number, default: 0 },
  disabled: Boolean,
})
const emit = defineEmits(['clear'])
const tags = defineModel('tags', { type: Array, default: () => [] })
const type = defineModel('type', { type: String, default: 'all' })
const period = defineModel('period', { type: Array, default: null })

const open = ref(false)
const isPhone = useMediaQuery('(max-width: 768px)')
const surface = computed(() => (isPhone.value ? BottomSheet : 'div'))
const picking = ref(false)
watch(open, () => { picking.value = false })

const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()
const periods = computed(() => {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return [
    { label: 'Qualquer data', value: null },
    { label: 'Hoje', value: [today, today] },
    { label: 'Últimos 30 dias', value: [new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29), today] },
    { label: 'Este ano', value: [new Date(now.getFullYear(), 0, 1), today] },
  ]
})
const isPeriod = ({ value }) => (value && period.value ? sameDay(value[0], period.value[0]) && sameDay(value[1], period.value[1]) : !value && !period.value)
const isCustom = computed(() => Boolean(period.value) && !periods.value.some(isPeriod))
function toggleTag(tag) { tags.value = tags.value.includes(tag) ? tags.value.filter((item) => item !== tag) : [...tags.value, tag] }
function choosePeriod(value) { period.value = value; picking.value = false }
// O menu fica fora do botão: clicar no botão com ele aberto só fecha.
const trigger = ref(null)
function keepTrigger(event) { if (trigger.value?.$el.contains(event.target)) event.preventDefault() }
</script>

<template>
  <PopoverRoot :open="open && !isPhone" @update:open="open = $event">
    <PopoverAnchor as-child>
      <AppButton ref="trigger" size="sm" variant="outline" class="trigger" :class="{ 'is-on': count }" :disabled="disabled" :aria-expanded="open" :aria-label="count ? `Filtrar, ${count} em uso` : 'Filtrar'" @click="open = !open">
        <AnimatedIcon name="filter" :size="16" /><span class="label">Filtrar</span><b v-if="count">{{ count }}</b>
      </AppButton>
    </PopoverAnchor>
    <component :is="isPhone ? Teleport : PopoverPortal" to="body">
      <component
        :is="isPhone ? 'div' : PopoverContent"
        v-if="open"
        v-bind="isPhone ? {} : { align: 'end', sideOffset: 8, collisionPadding: 12, style: 'z-index: 12000; outline: none', 'aria-label': 'Filtrar fotos', onInteractOutside: keepTrigger }"
      >
        <component :is="surface" v-bind="isPhone ? { title: 'Filtrar', onClose: () => (open = false) } : { class: 'menu' }">
          <div class="body">
            <template v-if="picking">
              <button type="button" class="back" @click="picking = false"><AnimatedIcon name="back" :size="18" />Escolher datas</button>
              <AppPeriodMonth class="month" :model-value="period" @update:model-value="choosePeriod" />
            </template>
            <template v-else>
              <div v-if="tagOptions.length" role="group" aria-label="Tags">
                <p>Tags</p>
                <div class="chips"><button v-for="tag in tagOptions" :key="tag.value" type="button" :aria-pressed="tags.includes(tag.value)" @click="toggleTag(tag.value)">{{ tag.label }}</button></div>
              </div>
              <div role="group" aria-label="Quando">
                <p>Quando</p>
                <div class="chips">
                  <button v-for="option in periods" :key="option.label" type="button" :aria-pressed="isPeriod(option)" @click="choosePeriod(option.value)">{{ option.label }}</button>
                  <button type="button" :aria-pressed="isCustom" @click="picking = true"><AnimatedIcon name="calendar" :size="16" />{{ isCustom ? periodLabel(period) : 'Escolher datas' }}</button>
                </div>
              </div>
              <div v-if="typeOptions.length" role="group" aria-label="Tipo">
                <p>Tipo</p>
                <div class="chips"><button v-for="option in typeOptions" :key="option.value" type="button" :aria-pressed="type === option.value" @click="type = option.value">{{ option.label }}</button></div>
              </div>
              <button v-if="count" type="button" class="clear" @click="emit('clear')">Limpar filtros</button>
            </template>
          </div>
        </component>
      </component>
    </component>
  </PopoverRoot>
</template>

<style scoped>
.trigger { flex-shrink: 0; }
.trigger b { display: grid; place-items: center; min-width: 18px; height: 18px; margin-right: -4px; border-radius: 6px; background: var(--azul-principal); font-size: 12px; font-weight: 600; color: var(--branco); }
.trigger.is-on, .trigger.is-on:hover { border-color: var(--azul-principal); background: var(--ds-surface-brand); color: var(--azul-principal); }
.body button { border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }
.body button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
.menu { width: 432px; max-width: calc(100vw - 24px); padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: 16px; background: var(--ds-surface); box-shadow: var(--ds-shadow-xl); animation: menu-in var(--ds-duration-fast) var(--ds-ease-out); }
@keyframes menu-in { from { opacity: 0; transform: translateY(-4px) scale(.98); } }
.body { display: grid; gap: var(--ds-space-4); font-family: var(--fonte-principal); font-size: var(--ds-font-sm); color: var(--ds-text); }
p { margin: 0 0 var(--ds-space-2); font-weight: 600; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
/* Mesma forma do AppChoice e dos botões: cantos do sistema e borda. */
.body .chips button { display: inline-flex; align-items: center; gap: 6px; height: var(--ds-control-height-sm); padding: 0 var(--ds-space-3); border: 1px solid var(--ds-border-control); border-radius: var(--ds-radius-control); background: var(--ds-control-bg); color: var(--ds-text-secondary); transition: border-color var(--ds-duration-base) ease, background-color var(--ds-duration-base) ease, color var(--ds-duration-base) ease; }
.body .chips button:hover { border-color: var(--ds-border-control-hover); }
.body .chips button[aria-pressed='true'] { border-color: var(--azul-principal); background: var(--ds-surface-brand); font-weight: 500; color: var(--azul-principal); }
.body .clear { justify-self: start; min-height: 32px; padding: 0; font-weight: 500; color: var(--azul-principal); }
.month { min-height: 330px; }
.body .back { display: flex; justify-self: start; align-items: center; gap: var(--ds-space-2); min-height: 32px; padding: 0; font-weight: 600; }
.month { justify-self: center; }
@media (max-width: 768px) {
  .body { padding: 0 var(--ds-space-2) var(--ds-space-2); font-size: var(--ds-font-base); }
  .chips { gap: var(--ds-space-2); }
  .trigger { height: var(--ds-control-height-md); }
  .body .chips button { height: var(--ds-control-height-md); padding: 0 var(--ds-space-4); }
  .body :is(.clear, .back) { min-height: 44px; }
}
@container (max-width: 620px) {
  .trigger { min-width: 40px; padding: 0; }
  .label { display: none; }
  .trigger.is-on { padding: 0 10px; }
  .trigger b { margin-right: 0; }
}
@media (prefers-reduced-motion: reduce) { .menu { animation: none; } .chips button { transition: none; } }
</style>

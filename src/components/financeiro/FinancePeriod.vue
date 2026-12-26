<script setup>
// Período do Financeiro: setas para o anterior e o próximo, e um botão com os atalhos, o calendário e o profissional.
import { computed, ref, Teleport, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { PopoverAnchor, PopoverContent, PopoverPortal, PopoverRoot } from 'reka-ui'
import AnimatedIcon from '@/components/global/AnimatedIcon.vue'
import AppButton from '@/components/global/AppButton.vue'
import AppPeriodMonth from '@/components/global/AppPeriodMonth.vue'
import BottomSheet from '@/components/global/BottomSheet.vue'
import { fullMonths, monthPeriod, periodName, samePeriod, stepPeriod, yearPeriod } from '@/utils/financePeriod'
import { subMonths } from 'date-fns'

const props = defineProps({
  professionals: { type: Array, default: () => [] }, // { value, label }; vazio esconde a parte
  situations: { type: Array, default: () => [] }, // { value, label }: situações que não estão nos números do topo; vazio esconde a parte
})
const period = defineModel({ type: Array, required: true })
const professional = defineModel('professional', { type: String, default: '' })
const situation = defineModel('situation', { type: String, default: '' })

const open = ref(false)
const picking = ref(false)
watch(open, () => { picking.value = false })
const isPhone = useMediaQuery('(max-width: 768px)')
const surface = computed(() => (isPhone.value ? BottomSheet : 'div'))
const name = computed(() => periodName(period.value))
const shortcuts = computed(() => {
  const now = new Date()
  return [
    { label: 'Este mês', value: monthPeriod(now) },
    { label: 'Mês passado', value: monthPeriod(subMonths(now, 1)) },
    { label: 'Últimos 3 meses', value: monthPeriod(now, 3) },
    { label: 'Este ano', value: yearPeriod(now) },
  ]
})
const isFiltered = computed(() => Boolean(professional.value || props.situations.some(({ value }) => value === situation.value)))
const heading = computed(() => (props.professionals.length || props.situations.length ? 'Período e filtros' : 'Período'))
const isCustom = computed(() => !fullMonths(period.value))
function choose(value) { period.value = value; open.value = false }
// O menu fica fora do botão: clicar no botão com ele aberto só fecha.
const trigger = ref(null)
function keepTrigger(event) { if (trigger.value?.$el.contains(event.target)) event.preventDefault() }
</script>

<template>
  <div class="finance-period">
    <AppButton class="arrow" size="sm" variant="outline" aria-label="Período anterior" title="Período anterior" @click="period = stepPeriod(period, -1)"><AnimatedIcon class="flipped" name="next" :size="16" /></AppButton>
    <AppButton class="arrow" size="sm" variant="outline" aria-label="Próximo período" title="Próximo período" @click="period = stepPeriod(period, 1)"><AnimatedIcon name="next" :size="16" /></AppButton>
    <PopoverRoot :open="open && !isPhone" @update:open="open = $event">
      <PopoverAnchor as-child>
        <AppButton ref="trigger" class="trigger" size="sm" variant="outline" :aria-expanded="open" :aria-label="`${heading}: ${name}${isFiltered ? ', com filtro' : ''}`" @click="open = !open"><AnimatedIcon name="calendar" :size="16" />{{ name }}<i v-if="isFiltered" class="mark" /></AppButton>
      </PopoverAnchor>
      <component :is="isPhone ? Teleport : PopoverPortal" to="body">
        <component
          :is="isPhone ? 'div' : PopoverContent"
          v-if="open"
          v-bind="isPhone ? {} : { align: 'end', sideOffset: 8, collisionPadding: 12, style: 'z-index: 12000; outline: none', 'aria-label': heading, onInteractOutside: keepTrigger }"
        >
          <component :is="surface" v-bind="isPhone ? { title: heading, onClose: () => (open = false) } : { class: 'menu' }">
            <div class="body">
              <template v-if="picking">
                <button type="button" class="back" @click="picking = false"><AnimatedIcon name="back" :size="18" />Escolher datas</button>
                <AppPeriodMonth class="month" :model-value="period" @update:model-value="choose" />
              </template>
              <template v-else>
                <div role="group" aria-label="Quando">
                  <p>Quando</p>
                  <div class="chips">
                    <button v-for="option in shortcuts" :key="option.label" type="button" :aria-pressed="samePeriod(option.value, period)" @click="choose(option.value)">{{ option.label }}</button>
                    <button type="button" :aria-pressed="isCustom" @click="picking = true">{{ isCustom ? name : 'Escolher datas' }}</button>
                  </div>
                </div>
                <div v-if="professionals.length" class="professionals" role="group" aria-label="Profissional">
                  <p>Profissional</p>
                  <div class="chips"><button v-for="option in professionals" :key="option.value" type="button" :aria-pressed="professional === option.value" @click="professional = option.value; open = false">{{ option.value ? option.label : 'Todos' }}</button></div>
                </div>
                <div v-if="situations.length" class="situations" role="group" aria-label="Situação">
                  <p>Situação</p>
                  <div class="chips"><button v-for="option in situations" :key="option.value" type="button" :aria-pressed="situation === option.value" @click="situation = situation === option.value ? '' : option.value; open = false">{{ option.label }}</button></div>
                </div>
              </template>
            </div>
          </component>
        </component>
      </component>
    </PopoverRoot>
  </div>
</template>

<style scoped>
.finance-period { display: flex; align-items: center; gap: var(--ds-space-2); min-width: 0; }
.arrow { width: var(--ds-control-height-sm); padding: 0; }
.flipped { transform: scaleX(-1); }
.trigger { min-width: 132px; }
.mark { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--azul-principal); }
.menu { overflow-y: auto; max-height: var(--reka-popover-content-available-height); width: 384px; max-width: calc(100vw - 24px); padding: var(--ds-space-4); border: 1px solid var(--ds-border); border-radius: 16px; background: var(--ds-surface); box-shadow: var(--ds-shadow-xl); animation: menu-in var(--ds-duration-fast) var(--ds-ease-out); }
@keyframes menu-in { from { opacity: 0; transform: translateY(-4px) scale(.98); } }
.body { display: grid; gap: var(--ds-space-4); font-family: var(--fonte-principal); font-size: var(--ds-font-sm); color: var(--ds-text); }
p { margin: 0 0 var(--ds-space-2); font-weight: 600; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.body button { border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }
.body button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 1px; }
.body .chips button { height: var(--ds-control-height-sm); padding: 0 var(--ds-space-3); border: 1px solid var(--ds-border-control); border-radius: var(--ds-radius-control); background: var(--ds-control-bg); color: var(--ds-text-secondary); transition: border-color var(--ds-duration-base) ease, background-color var(--ds-duration-base) ease; }
.body .chips button:hover { border-color: var(--ds-border-control-hover); }
.body .chips button[aria-pressed='true'] { border-color: var(--azul-principal); background: var(--ds-surface-brand); font-weight: 500; color: var(--azul-principal); }
.body .back { display: flex; justify-self: start; align-items: center; gap: var(--ds-space-2); min-height: 32px; padding: 0; font-weight: 600; }
.month { justify-self: center; min-height: 330px; }
@media (max-width: 768px) {
  .arrow { width: var(--ds-control-height-md); }
  .finance-period .app-button { height: var(--ds-control-height-md); }
  .trigger { flex: 1; }
  .body { padding: 0 var(--ds-space-2) var(--ds-space-2); font-size: var(--ds-font-base); }
  .chips { gap: var(--ds-space-2); }
  .body .chips button { height: var(--ds-control-height-md); padding: 0 var(--ds-space-4); }
  .body .back { min-height: 44px; }
}
@media (prefers-reduced-motion: reduce) { .menu { animation: none; } .chips button { transition: none; } }
</style>

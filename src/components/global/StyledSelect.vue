<script setup>
import { ref, computed, watch, nextTick, onUnmounted, useId } from 'vue'
import { ChevronDown, Users } from 'lucide-vue-next'
import TeamAvatar from '@/components/global/TeamAvatar.vue'

const props = defineProps({
  modelValue: [String, Number],
  label: String,
  ariaLabel: String,
  overlay: { type: Boolean, default: false },
  options: { type: Array, required: true },
  required: { type: Boolean, default: false },
  // String antes de Boolean: com [Boolean, String] o Vue converte '' em true e o campo ficava vermelho sem erro.
  error: { type: [String, Boolean], default: false },
  placeholder: { type: String, default: 'Selecione' },
  disabled: { type: Boolean, default: false },
  dark: { type: Boolean, default: false },
  // Prefixo padrão dos seletores de filtro ("Status:", "Profissional:"): quem lê vê o que está filtrando
  // sem abrir a lista. Use sempre que o seletor não tiver um <label> acima. O slot #prefix continua valendo.
  prefix: { type: String, default: '' },
  prefixIcon: { type: [Object, Function], default: null },
  dropdownMinWidth: { type: Number, default: 0 },
  dropdownDirection: {
    type: String,
    default: 'auto',
    validator: (value) => ['auto', 'up', 'down'].includes(value)
  },
})
const emit = defineEmits(['update:modelValue', 'open', 'update:open'])

const isOpen = ref(false)
const selectButtonRef = ref(null)
const optionsListRef = ref(null) // 2. Criar ref para a lista de opções
const dropdownStyle = ref({})
const dropdownTarget = ref('body')
const isDropdownUpward = ref(false)
const isPositioned = ref(false)
const listId = useId()
const activeIndex = ref(-1)

const selectedOption = computed(() => {
  return props.options.find((opt) => opt.value === props.modelValue)
})

const selectedLabel = computed(() => {
  return selectedOption.value?.label || props.placeholder
})

const selectedImage = computed(() => {
  return selectedOption.value?.image || null
})

const selectedIcon = computed(() => {
  return selectedOption.value?.icon || null
})

const hasImages = computed(() => {
  return props.options.some((opt) => opt.image)
})

// Opção com `person` mostra o avatar da equipe (foto, inicial ou ícone de quem saiu).
const hasPeople = computed(() => props.options.some((opt) => opt.person))

const hasIcons = computed(() => {
  return props.options.some((opt) => opt.icon)
})

function getInitial(label) {
  if (!label || label === 'Selecione') return ''
  // Remove "Dr. " ou "Dra. " para pegar a inicial real do nome se preferir,
  // mas por enquanto pegamos a primeira letra da label.
  return label.trim().charAt(0).toUpperCase()
}

async function updateDropdownPosition() {
  if (!isOpen.value || !selectButtonRef.value) return
  await nextTick()
  if (!optionsListRef.value) return
  const rect = selectButtonRef.value.getBoundingClientRect()
  const dropdownHeight = optionsListRef.value.offsetHeight || 200
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight
  const spaceAbove = rect.top
  const spaceBelow = viewportHeight - rect.bottom

  const shouldOpenUp =
    props.dropdownDirection === 'up' ||
    (props.dropdownDirection === 'auto' && spaceBelow < dropdownHeight + 8 && spaceAbove > spaceBelow)

  isDropdownUpward.value = shouldOpenUp

  const calculatedTop = shouldOpenUp
    ? Math.max(8, rect.top - dropdownHeight - 4)
    : Math.min(viewportHeight - dropdownHeight - 8, rect.bottom + 4)

  const viewportWidth = window.innerWidth || document.documentElement.clientWidth
  const width = Math.min(Math.max(rect.width, props.dropdownMinWidth), viewportWidth - 16)
  dropdownStyle.value = {
    position: 'fixed',
    top: `${calculatedTop}px`,
    left: `${Math.max(8, Math.min(rect.left, viewportWidth - width - 8))}px`,
    width: `${width}px`,
    transformOrigin: shouldOpenUp ? 'bottom center' : 'top center',
  }
  isPositioned.value = true
}

// 3. Função para tratar o clique fora
const handleClickOutside = (event) => {
  if (
    selectButtonRef.value &&
    !selectButtonRef.value.contains(event.target) &&
    optionsListRef.value &&
    !optionsListRef.value.contains(event.target)
  ) {
    isOpen.value = false
  }
}

// 4. Atualizar o watch para adicionar e remover o listener de clique
watch(isOpen, (newValue) => {
  emit('update:open', newValue)
  if (newValue) {
    dropdownTarget.value = selectButtonRef.value?.closest('dialog') || (document.fullscreenElement?.contains(selectButtonRef.value) ? document.fullscreenElement : 'body')
    emit('open')
    activeIndex.value = props.options.findIndex(option => option.value === props.modelValue)
    isPositioned.value = false
    dropdownStyle.value = {}
    updateDropdownPosition()
    requestAnimationFrame(updateDropdownPosition)
    window.addEventListener('scroll', updateDropdownPosition, true)
    window.addEventListener('resize', updateDropdownPosition)
    // Adiciona o listener de clique no próximo 'tick'
    nextTick(() => {
      document.addEventListener('click', handleClickOutside)
    })
  } else {
    isPositioned.value = false
    // Remove os listeners
    window.removeEventListener('scroll', updateDropdownPosition, true)
    window.removeEventListener('resize', updateDropdownPosition)
    document.removeEventListener('click', handleClickOutside)
  }
})

// 5. Garantir a remoção do listener quando o componente for destruído
watch(() => props.disabled, disabled => { if (disabled) isOpen.value = false })
watch(() => props.options, () => { if (isOpen.value) updateDropdownPosition() })
onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside)
  window.removeEventListener('scroll', updateDropdownPosition, true)
  window.removeEventListener('resize', updateDropdownPosition)
})

function selectOption(option) {
  if (props.disabled) return
  emit('update:modelValue', option.value)
  isOpen.value = false
}

function handleKeydown(event) {
  if (props.disabled) return
  if (event.key === 'Escape') {
    isOpen.value = false
    return
  }
  if (event.key === 'Tab') {
    isOpen.value = false
    return
  }
  if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) return
  event.preventDefault()
  if (!isOpen.value) {
    isOpen.value = true
    return
  }
  if (event.key === 'Enter' || event.key === ' ') {
    if (props.options[activeIndex.value]) selectOption(props.options[activeIndex.value])
    return
  }
  const count = props.options.length
  if (!count) return
  activeIndex.value = activeIndex.value < 0
    ? (event.key === 'ArrowDown' ? 0 : count - 1)
    : (activeIndex.value + (event.key === 'ArrowDown' ? 1 : -1) + count) % count
  nextTick(() => optionsListRef.value?.querySelector(`#${listId}-option-${activeIndex.value}`)?.scrollIntoView({ block: 'nearest' }))
}

defineExpose({
  focus: () => selectButtonRef.value?.focus(),
  selectButtonRef,
})
</script>

<template>
  <div class="form-group" :class="{ 'is-dark': dark, 'is-overlay': overlay }">
    <label v-if="label" class="form-label">
      <slot name="label-prefix"></slot>
      {{ label }}
      <span v-if="required" class="required-asterisk">*</span>
    </label>
    <div class="styled-select">
      <button
        ref="selectButtonRef"
        type="button"
        class="select-button ds-control"
        role="combobox"
        aria-haspopup="listbox"
        :aria-label="ariaLabel || label || placeholder"
        :aria-expanded="isOpen"
        :disabled="disabled"
        :aria-controls="isOpen ? listId : undefined"
        :aria-activedescendant="isOpen && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined"
        :class="{ 'has-error': !!error, 'is-open': isOpen }"
        @click="isOpen = !isOpen"
        @keydown="handleKeydown"
      >
        <div class="flex items-center overflow-hidden w-full gap-2">
          <slot name="prefix">
            <span v-if="prefix" class="select-prefix">
              <component :is="prefixIcon" v-if="prefixIcon" :size="14" aria-hidden="true" />{{ prefix }}
            </span>
          </slot>
          <TeamAvatar v-if="selectedOption?.person" :person="selectedOption.person" :size="24" />
          <div v-if="selectedImage || hasImages" class="avatar-wrapper">
            <img v-if="selectedImage" :src="selectedImage" class="select-avatar" alt="" />
            <div v-else-if="hasImages && selectedOption" class="select-avatar-placeholder">
              {{ getInitial(selectedLabel) }}
            </div>
          </div>
          <component v-if="selectedIcon" :is="selectedIcon" :size="16" class="option-icon" />
          <span v-else-if="hasIcons" class="option-icon option-icon-placeholder"></span>
          <slot name="selected-label" :option="selectedOption" :label="selectedLabel">
            <span class="truncate">{{ selectedLabel }}</span>
          </slot>
        </div>
        <ChevronDown :size="16" class="arrow-icon" :class="{ 'is-open': isOpen }" />
      </button>

      <Teleport :to="dropdownTarget">
        <Transition name="ds-menu">
          <ul
            v-if="isOpen"
            ref="optionsListRef"
            :id="listId"
            role="listbox"
            :aria-label="ariaLabel || label || placeholder"
            class="options-list ds-scroll"
            :class="{ 'opens-upward': isDropdownUpward, 'is-positioned': isPositioned, 'is-dark': dark }"
            :style="dropdownStyle"
          >
            <li v-if="options.length === 0" class="no-options">
              <slot name="empty">
                Nenhum registro encontrado
              </slot>
            </li>
            <li
              v-else
              v-for="(option, index) in options"
              :key="option.value"
              :id="`${listId}-option-${index}`"
              role="option"
              :aria-selected="option.value === modelValue"
              :class="{ 'is-active': index === activeIndex }"
              @mousedown.prevent="selectOption(option)"
              class="option-item flex items-center gap-2"
            >
              <TeamAvatar v-if="option.person" :person="option.person" />
              <span v-else-if="hasPeople" class="everyone-avatar" aria-hidden="true"><Users :size="15" /></span>
              <div v-if="option.image || hasImages" class="avatar-wrapper">
                <img v-if="option.image" :src="option.image" class="select-avatar" alt="" />
                <div v-else class="select-avatar-placeholder">
                  {{ getInitial(option.label) }}
                </div>
              </div>
              <component v-if="option.icon" :is="option.icon" :size="16" class="option-icon" />
              <span v-else-if="hasIcons" class="option-icon option-icon-placeholder"></span>
              <slot name="option-label" :option="option">
                <span class="option-label">{{ option.label }}</span>
              </slot>
              <slot name="option-action" :option="option"></slot>
            </li>
            <li v-if="$slots.footer" class="options-footer" @mousedown.stop>
              <slot name="footer"></slot>
            </li>
          </ul>
        </Transition>
      </Teleport>
    </div>
    <Transition name="fade-error">
      <span v-if="typeof error === 'string' && error" class="error-message">{{ error }}</span>
    </Transition>
  </div>
</template>

<style scoped>
.is-dark .form-label { color: var(--ds-slate-300); }
.is-dark .select-button, .options-list.is-dark { background: var(--ds-slate-800); border-color: var(--ds-slate-700); color: var(--ds-slate-100); }
.options-list.is-dark .option-item:hover, .options-list.is-dark .option-item.is-active { background: var(--ds-slate-800); }
.is-dark .arrow-icon { color: var(--ds-slate-300); }
.option-item.is-active { background-color: var(--ds-slate-100); }
.is-overlay .select-button {
  min-height: 36px;
  padding: 0 6px;
  border: 0;
  border-radius: var(--ds-radius-sm);
  background: transparent;
  box-shadow: none;
  color: var(--branco);
  font-weight: 600;
}
.is-overlay .select-button:hover { background: var(--ds-overlay); }
.is-overlay .select-button:focus-visible { outline: 2px solid var(--ds-border-focus); outline-offset: 2px; }
.is-overlay .arrow-icon { color: inherit; }
.form-group {
  text-align: left;
}
.form-label {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  margin-bottom: 0.5rem;
  font-weight: 500;
  font-size: 0.875rem;
}
.required-asterisk {
  color: var(--ds-red-500);
  margin-left: 0.25rem;
}
.styled-select {
  position: relative;
  width: 100%;
}
.select-button {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  padding: 0 var(--ds-control-padding-x);
  /* Borda, fundo, raio, altura, hover, foco, erro: .ds-control (controls.css). */
  font-size: 0.95rem;
  line-height: 1.2;
  cursor: pointer;
  text-align: left;
}
/* Prefixo padrão (prop prefix). Telas com #prefix próprio continuam usando o estilo local delas. */
.select-prefix {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  flex-shrink: 0;
  color: var(--ds-slate-500);
  font-size: 0.8125rem;
  font-weight: 600;
  white-space: nowrap;
}
.arrow-icon {
  color: var(--ds-control-icon);
  transition: transform 0.2s ease;
}
.arrow-icon.is-open {
  transform: rotate(180deg);
}
.options-list {
  position: fixed;
  max-height: 280px;
  background-color: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.75rem;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.12);
  z-index: 50000;
  padding: 0.375rem;
  list-style: none;
  margin: 0;
  /* Escondido com visibility (e não opacity) até posicionar: opacity aqui venceria a saída .ds-menu. */
  visibility: hidden;
  pointer-events: none;
}
.options-list.is-positioned {
  visibility: visible;
  pointer-events: auto;
}
.options-list.opens-upward {
  --ds-menu-shift: 8px;
}
.option-item {
  padding: 0.75rem 0.875rem;
  border-radius: 0.5rem;
  cursor: pointer;
  font-weight: 500;
}
.option-label {
  min-width: 0;
  flex: 1;
}
.option-item:hover {
  background-color: var(--ds-slate-100);
}
.no-options {
  padding: 0.75rem;
  color: var(--ds-slate-500);
  text-align: center;
  font-size: 0.875rem;
}
.options-footer {
  position: sticky;
  bottom: 0;
  z-index: 1;
  background: var(--branco);
  margin-top: 0.25rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--ds-slate-200);
  list-style: none;
}
.error-message {
  color: var(--ds-red-500);
  display: block;
  font-size: 0.75rem;
  font-weight: 500;
  margin-top: 0.375rem;
}
.fade-error-enter-active,
.fade-error-leave-active {
  transition: all 0.2s ease;
}
.fade-error-enter-from,
.fade-error-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}

.select-avatar {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  object-fit: cover;
  background-color: var(--ds-slate-100);
  border: 1px solid var(--ds-slate-200);
}

.avatar-wrapper {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.select-avatar-placeholder {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background-color: var(--ds-brand-75); /* Azul bem claro */
  color: var(--azul-principal); /* Azul vibrante */
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  font-weight: 700;
  border: none;
}

/* "Todos os profissionais" numa lista de pessoas: mantém os nomes alinhados. */
.everyone-avatar {
  align-items: center;
  background: var(--ds-surface-muted);
  border-radius: var(--ds-radius-full);
  color: var(--ds-text-muted);
  display: inline-flex;
  flex-shrink: 0;
  height: 30px;
  justify-content: center;
  width: 30px;
}

.option-icon {
  color: var(--ds-slate-600);
  flex-shrink: 0;
}

.option-icon-placeholder {
  width: 16px;
  height: 16px;
}

.gap-2 {
  gap: 0.5rem;
}

.flex {
  display: flex;
}

.items-center {
  align-items: center;
}
</style>

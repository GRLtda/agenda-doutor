<script>
import { shallowRef } from 'vue'

// Shared between rows and their desktop/mobile representations.
const activeMenu = shallowRef(null)
</script>

<script setup>
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { ChevronDown, MoreHorizontal } from 'lucide-vue-next'

const props = defineProps({
  disabled: { type: Boolean, default: false },
  menuWidth: { type: String, default: '180px' },
  contextMenu: { type: Boolean, default: false },
  // Com texto, o gatilho vira um botão "Ações ▾" (usado na barra de seleção das tabelas);
  // sem texto, continua o botão de três pontos das linhas.
  label: { type: String, default: '' },
  // Visual do gatilho com texto: 'outline' (branco com borda) ou 'primary' (gradiente azul do AppButton).
  labelVariant: { type: String, default: 'outline', validator: (v) => ['outline', 'primary'].includes(v) },
  // Três pontos com a borda e a altura dos botões ao lado (topo de uma tela).
  boxed: { type: Boolean, default: false },
})
const menuId = Symbol('actions-menu')
const isOpen = computed(() => activeMenu.value === menuId)
const trigger = ref(null)
const panel = ref(null)
const panelStyle = ref({})
const contextPoint = ref(null)
const isUpward = ref(false)
let contextTrigger = null

function close() {
  if (isOpen.value) activeMenu.value = null
}

function toggle() {
  if (!props.disabled) activeMenu.value = isOpen.value ? null : menuId
}

function openContextMenu(event) {
  if (!props.contextMenu || props.disabled) return
  event.preventDefault()
  contextTrigger = event.target.closest('button') || event.currentTarget.querySelector('button')
  const keyboard = event.type === 'keydown'
  const rect = contextTrigger?.getBoundingClientRect()
  contextPoint.value = keyboard
    ? { x: rect?.left || 0, y: rect?.bottom || 0 }
    : { x: event.clientX, y: event.clientY }
  activeMenu.value = menuId
  updatePosition()
  nextTick(() => panel.value?.querySelector('button:not(:disabled), a[href]')?.focus())
}

function handleContextKey(event) {
  if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) openContextMenu(event)
}

async function updatePosition() {
  await nextTick()
  if (!isOpen.value || !panel.value) return
  if (contextPoint.value) {
    const { width, height } = panel.value.getBoundingClientRect()
    panelStyle.value = {
      left: `${Math.max(8, Math.min(contextPoint.value.x, window.innerWidth - width - 8))}px`,
      top: `${Math.max(8, Math.min(contextPoint.value.y, window.innerHeight - height - 8))}px`,
      visibility: 'visible',
    }
    return
  }
  if (!trigger.value) return
  const rect = trigger.value.getBoundingClientRect()
  if (!rect.width || rect.bottom < 0 || rect.top > window.innerHeight) return close()
  const { width, height } = panel.value.getBoundingClientRect()
  const openUp =
    window.innerHeight - rect.bottom < height + 8 && rect.top > window.innerHeight - rect.bottom
  isUpward.value = openUp
  panelStyle.value = {
    left: `${Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8))}px`,
    top: `${Math.max(8, Math.min(openUp ? rect.top - height - 4 : rect.bottom + 4, window.innerHeight - height - 8))}px`,
    visibility: 'visible',
  }
}

function handleOutside(event) {
  if (!trigger.value?.contains(event.target) && !panel.value?.contains(event.target)) close()
}

function handleKey(event) {
  if (event.key === 'Escape') {
    close()
    ;(contextTrigger || trigger.value)?.focus()
  }
  if (props.contextMenu && event.key === 'Tab') close()
  if (props.contextMenu && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
    event.preventDefault()
    const items = [...(panel.value?.querySelectorAll('button:not(:disabled), a[href]') || [])]
    if (!items.length) return
    const current = items.indexOf(document.activeElement)
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
    items[next]?.focus()
  }
}

function handleViewportChange() {
  if (props.contextMenu) close()
  else updatePosition()
}

function removeListeners() {
  document.removeEventListener('click', handleOutside, true)
  document.removeEventListener('contextmenu', handleOutside, true)
  document.removeEventListener('keydown', handleKey)
  window.removeEventListener('scroll', handleViewportChange, true)
  window.removeEventListener('resize', handleViewportChange)
}

watch(isOpen, (open) => {
  removeListeners()
  if (!open) return
  panelStyle.value = { visibility: 'hidden' }
  updatePosition()
  document.addEventListener('click', handleOutside, true)
  document.addEventListener('contextmenu', handleOutside, true)
  document.addEventListener('keydown', handleKey)
  window.addEventListener('scroll', handleViewportChange, true)
  window.addEventListener('resize', handleViewportChange)
})
watch(
  () => props.disabled,
  (disabled) => {
    if (disabled) close()
  },
)
onUnmounted(() => {
  close()
  removeListeners()
})
</script>

<template>
  <div
    class="actions-wrapper"
    @click.stop
    @contextmenu="openContextMenu"
    @keydown="handleContextKey"
  >
    <slot name="trigger">
      <button
        v-if="!contextMenu"
        ref="trigger"
        type="button"
        class="btn-icon"
        :class="{ 'has-label': label || boxed, 'is-boxed': boxed, 'is-primary': label && labelVariant === 'primary' }"
        :aria-label="label || 'Abrir ações'"
        :aria-expanded="isOpen"
        :disabled="disabled"
        @click.stop="toggle"
      >
        <template v-if="label">{{ label }}<ChevronDown :size="16" aria-hidden="true" /></template>
        <slot v-else name="icon"><MoreHorizontal :size="20" /></slot>
      </button>
    </slot>
    <Teleport to="body">
      <Transition name="ds-menu">
        <div
          v-if="isOpen"
          ref="panel"
          class="actions-dropdown ds-scroll"
          :class="{ 'opens-upward': isUpward }"
          :role="contextMenu ? 'menu' : undefined"
          :style="{ width: menuWidth, ...panelStyle }"
          @click.stop
        >
          <slot :close="close" />
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.actions-wrapper {
  display: inline-block;
}
.btn-icon {
  background: none;
  border: none;
  cursor: pointer;
  padding: 0.5rem;
  border-radius: var(--ds-radius-control);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--cinza-texto);
}
.btn-icon:hover {
  background-color: var(--ds-slate-100);
}
.btn-icon.has-label {
  height: var(--ds-control-height-sm);
  gap: 0.375rem;
  padding: 0 0.75rem;
  border: 1px solid var(--ds-border-control);
  border-radius: var(--ds-radius-control);
  background-color: var(--ds-control-bg);
  box-shadow: var(--ds-control-shadow);
  color: var(--ds-slate-700);
  font-size: 0.875rem;
  font-weight: 500;
}
.btn-icon.is-boxed { width: var(--ds-control-height-sm); padding: 0; }
@media (max-width: 768px) { .btn-icon.is-boxed { width: var(--ds-control-height-md); height: var(--ds-control-height-md); } }
.btn-icon.has-label.is-primary {
  border-color: transparent;
  background: linear-gradient(180deg, var(--ds-brand-400) 0%, var(--azul-principal) 100%);
  box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05), 0 0 0 1px color-mix(in srgb, var(--azul-principal) 10%, transparent), inset 0 1px 0 0 rgba(255, 255, 255, 0.1);
  color: var(--branco);
  transition: transform var(--ds-duration-fast) ease, box-shadow var(--ds-duration-fast) ease;
}
.btn-icon.has-label.is-primary:hover {
  background: linear-gradient(180deg, var(--ds-brand-400) 0%, var(--ds-brand-400) 100%);
  border-color: transparent;
  color: var(--branco);
  transform: translateY(-1px);
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
}
.btn-icon.has-label:hover {
  background-color: var(--ds-slate-50);
  border-color: var(--ds-border-control-hover);
  color: var(--ds-slate-900);
}
.btn-icon:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.actions-dropdown {
  position: fixed;
  background-color: var(--branco);
  border: 1px solid var(--ds-slate-200);
  border-radius: 0.75rem;
  box-shadow: 0 4px 10px rgb(0 0 0 / 10%);
  z-index: 10000;
  max-width: calc(100vw - 16px);
  max-height: calc(100vh - 16px);
  padding: 0.5rem;
}
.actions-dropdown.opens-upward {
  --ds-menu-shift: 8px;
}
.actions-dropdown :deep(.dropdown-item) {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem;
  border-radius: 0.5rem;
  width: 100%;
  background: none;
  border: none;
  cursor: pointer;
  text-decoration: none;
  text-align: left;
  color: var(--ds-slate-700);
  font-size: 0.875rem;
  font-weight: 500;
}
.actions-dropdown :deep(.dropdown-item:hover:not(:disabled)) {
  background-color: var(--ds-slate-100);
}
.actions-dropdown :deep(.dropdown-item:disabled) {
  opacity: 0.5;
  cursor: not-allowed;
}
.actions-dropdown :deep(.dropdown-item.delete),
.actions-dropdown :deep(.dropdown-item.delete-item) {
  color: var(--ds-red-500);
}
.actions-dropdown :deep(.dropdown-item.delete:hover:not(:disabled)),
.actions-dropdown :deep(.dropdown-item.delete-item:hover:not(:disabled)) {
  background-color: var(--ds-red-100);
}
.actions-dropdown :deep(.dropdown-item.success) {
  color: var(--ds-green-600);
}
.actions-dropdown :deep(.dropdown-item.primary) {
  color: var(--azul-principal);
}
/* Retomar o que está em andamento: par da variante progress do AppButton. */
.actions-dropdown :deep(.dropdown-item.progress) {
  color: var(--ds-violet-600);
}
</style>

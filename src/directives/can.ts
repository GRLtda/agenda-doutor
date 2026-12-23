/**
 * Diretiva `v-can`: remove o elemento do DOM quando falta permissão.
 *
 *   <button v-can="'financeiro.baixar'">Registrar pagamento</button>
 *   <section v-can="['estoque.view', 'estoque.edit']">…</section>       (qualquer uma)
 *   <section v-can.all="['financeiro.view', 'financeiro.valores']">…</section> (todas)
 *
 * O elemento é trocado por um comentário (não é `display:none` nem `disabled`)
 * e volta sozinho se a permissão for concedida com a tela aberta. A troca
 * acontece em `mounted`, antes da pintura, então não há "piscada".
 * Para componentes inteiros prefira `v-if="can(...)"` (não monta nada).
 */
import { watchEffect } from 'vue'
import type { Directive, WatchStopHandle } from 'vue'
import { usePermissionsStore } from '@/stores/permissions'
import type { PermissionKey } from '@/permissions/catalog'

export type CanBinding = PermissionKey | readonly PermissionKey[]

interface CanState { placeholder: Comment; stop: WatchStopHandle; value: CanBinding; all: boolean }
const STATE = new WeakMap<HTMLElement, CanState>()

const evaluate = (value: CanBinding, all: boolean): boolean => {
  const store = usePermissionsStore()
  const keys = typeof value === 'string' ? [value] : value
  return all ? store.canAll(keys) : store.canAny(keys)
}

const swap = (el: HTMLElement, state: CanState, allowed: boolean): void => {
  if (allowed && state.placeholder.parentNode) state.placeholder.replaceWith(el)
  else if (!allowed && el.parentNode) el.replaceWith(state.placeholder)
}

export const vCan: Directive<HTMLElement, CanBinding> = {
  mounted(el, binding) {
    const state: CanState = { placeholder: document.createComment('v-can'), stop: () => undefined, value: binding.value, all: Boolean(binding.modifiers.all) }
    STATE.set(el, state)
    state.stop = watchEffect(() => swap(el, state, evaluate(state.value, state.all)), { flush: 'sync' })
  },
  updated(el, binding) {
    const state = STATE.get(el)
    if (!state) return
    state.value = binding.value
    swap(el, state, evaluate(state.value, state.all))
  },
  beforeUnmount(el) {
    const state = STATE.get(el)
    if (!state) return
    state.stop()
    // Devolve o elemento ao lugar para o Vue conseguir desmontar normalmente.
    if (state.placeholder.parentNode) state.placeholder.replaceWith(el)
    STATE.delete(el)
  },
}

export default vCan

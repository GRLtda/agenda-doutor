import { inject, onScopeDispose, provide, ref, shallowRef, toValue, watchEffect } from 'vue'

// Conversa entre a janela de Configurações e a parte aberta nela.
const KEY = Symbol('configuracoes')

/** Na janela: diz se há mudança sem salvar e se a parte abriu algo por cima (um cargo, um endereço). */
export function provideSettingsWindow() {
  const shared = { isDirty: ref(false), level: shallowRef(null) }
  provide(KEY, shared)
  return shared
}

/** Na parte: com mudança sem salvar, a janela pergunta antes de sair. */
export function useUnsavedSettings(isDirty) {
  const shared = inject(KEY, null)
  if (!shared) return
  watchEffect(() => { shared.isDirty.value = Boolean(toValue(isDirty)) })
  onScopeDispose(() => { shared.isDirty.value = false })
}

/** Na parte: o que está aberto por cima da lista. No celular, o voltar da janela fecha isso primeiro. */
export function useSettingsLevel(isOpen, { label, back }) {
  const shared = inject(KEY, null)
  if (!shared) return
  watchEffect(() => { shared.level.value = toValue(isOpen) ? { label, back } : null })
  onScopeDispose(() => { shared.level.value = null })
}

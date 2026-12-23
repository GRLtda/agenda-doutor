import { defineAsyncComponent, h } from 'vue'
import AppSkeleton from '@/components/global/AppSkeleton.vue'
import LazyLoadError from '@/components/global/LazyLoadError.vue'

const MAX_RETRIES = 2

/**
 * Componente pesado que só baixa quando aparece na tela.
 * Mostra esqueleto na espera e um aviso com ação se a conexão falhar.
 * `overlay: true` para modais e gavetas: não reserva espaço e o aviso cobre a tela.
 */
export function lazyComponent(loader, { overlay = false } = {}) {
  return defineAsyncComponent({
    loader,
    delay: 150,
    loadingComponent: overlay ? undefined : () => h(AppSkeleton, { height: '160px' }),
    errorComponent: (props, { attrs }) => h(LazyLoadError, { ...attrs, overlay }),
    onError(error, retry, fail, attempts) {
      if (attempts <= MAX_RETRIES) setTimeout(retry, 400 * attempts)
      else fail()
    },
  })
}

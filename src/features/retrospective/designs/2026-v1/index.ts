// Design da Retrospectiva 2026 (designKey "2026-v1"). Todo o visual do ano mora nesta pasta.
import { defineAsyncComponent } from 'vue'
import type { RetrospectiveDesign } from '../index'
import { lazyComponent } from '@/utils/lazyComponent'

const design: RetrospectiveDesign = {
  key: '2026-v1',
  Player: lazyComponent(() => import('./Player.vue'), { overlay: true }),
  // Convite opcional do painel: se não baixar, o painel segue sem ele.
  Banner: defineAsyncComponent(() => import('./Banner.vue').catch(() => ({ render: () => null }) as never)),
  StatusScreen: lazyComponent(() => import('./StatusScreen.vue'), { overlay: true }),
}

export default design

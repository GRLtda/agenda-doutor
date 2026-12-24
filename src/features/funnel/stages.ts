// Cor e ícone de cada etapa: as mesmas cores das colunas de Atendimentos.
import type { Component } from 'vue'
import { CalendarDays, Check, FileText, MessageCircle, UserPlus } from 'lucide-vue-next'
import type { FunnelStage } from './funnel'

const LOOK: Record<FunnelStage, { icon: Component; color: string }> = {
  new: { icon: UserPlus, color: '--ds-blue-500' },
  talking: { icon: MessageCircle, color: '--ds-violet-600' },
  scheduled: { icon: CalendarDays, color: '--ds-green-500' },
  deciding: { icon: FileText, color: '--ds-amber-500' },
  won: { icon: Check, color: '--ds-emerald-500' },
}
export const stageIcon = (stage: FunnelStage): Component => LOOK[stage].icon
/** Variáveis `--column-color` e `--column-bg` para o elemento e os filhos. */
export const stageVars = (stage: FunnelStage): Record<string, string> => ({
  '--column-color': `var(${LOOK[stage].color})`,
  '--column-bg': `color-mix(in srgb, var(${LOOK[stage].color}) 8%, var(--ds-surface))`,
})

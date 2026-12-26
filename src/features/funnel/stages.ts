// Cor e ícone de cada etapa: as mesmas cores das colunas de Atendimentos.
import type { Component } from 'vue'
import { CalendarDays, Check, FileText, MessageCircle, UserPlus } from 'lucide-vue-next'
import type { CardAlert, FunnelStage } from './funnel'

const LOOK: Record<FunnelStage, { icon: Component; color: string }> = {
  new: { icon: UserPlus, color: '--ds-blue-500' },
  talking: { icon: MessageCircle, color: '--ds-violet-600' },
  scheduled: { icon: CalendarDays, color: '--ds-green-500' },
  deciding: { icon: FileText, color: '--ds-amber-500' },
  won: { icon: Check, color: '--ds-emerald-500' },
}
export const stageIcon = (stage: FunnelStage): Component => LOOK[stage].icon
export const stageColor = (stage: FunnelStage): string => `var(${LOOK[stage].color})`
/** Vermelho é grave, âmbar pede atenção; o resto fica na cor de quem chama. */
export const toneColor = (tone: CardAlert['tone'] | '', calm: string): string => (tone === 'danger' ? 'var(--ds-red-500)' : tone === 'warning' ? 'var(--ds-amber-600)' : calm)

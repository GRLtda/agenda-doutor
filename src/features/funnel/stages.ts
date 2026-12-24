// Cor e ícone de cada etapa, no mesmo desenho do quadro de Atendimentos.
import type { Component } from 'vue'
import { CalendarCheck, CircleCheck, MessageCircle, Scale, Sparkles } from 'lucide-vue-next'
import type { FunnelStage } from './funnel'

const LOOK: Record<FunnelStage, { icon: Component; color: string; bg: string }> = {
  new: { icon: Sparkles, color: '--azul-principal', bg: '--ds-brand-75' },
  talking: { icon: MessageCircle, color: '--ds-violet-600', bg: '--ds-violet-100' },
  scheduled: { icon: CalendarCheck, color: '--ds-sky-700', bg: '--ds-sky-100' },
  deciding: { icon: Scale, color: '--ds-amber-700', bg: '--ds-amber-100' },
  won: { icon: CircleCheck, color: '--ds-emerald-700', bg: '--ds-emerald-100' },
}
export const stageIcon = (stage: FunnelStage): Component => LOOK[stage].icon
/** Variáveis `--stage` e `--stage-bg` para o elemento e os filhos. */
export const stageVars = (stage: FunnelStage): Record<string, string> => ({ '--stage': `var(${LOOK[stage].color})`, '--stage-bg': `var(${LOOK[stage].bg})` })
